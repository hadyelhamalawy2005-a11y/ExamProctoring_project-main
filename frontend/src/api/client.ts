import { tokenStore } from '../auth/tokenStore';
import type { ProblemDetails, TokenResponse } from '../types/api';
import { ApiError, isTemporaryFailure } from './errors';

// The API address comes from .env (VITE_API_BASE_URL), never from the code: staging is
// https://examora-api.runasp.net. An empty value means "same origin", which is what the optional dev proxy gives.
// See .env.example for the two supported setups.
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

// Refresh a little before the access token expires instead of waiting for a 401.
const REFRESH_MARGIN_MS = 30_000;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  // false for the anonymous endpoints (login, register, refresh, the reset links).
  auth?: boolean;
  // 'json' (default) parses the body; 'text' returns it raw, for the CSV report.
  responseType?: 'json' | 'text';
}

// Every API call goes through here: JSON in and out, the bearer token, ProblemDetails errors, and one transparent
// token refresh when the access token has expired.
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth ?? true;

  if (useAuth) {
    const session = tokenStore.getSession();
    if (session && session.accessTokenExpiresAt - Date.now() < REFRESH_MARGIN_MS) {
      try {
        await refreshSession();
      } catch (error) {
        // The refresh failed temporarily (no answer, 429 or 5xx); the session is kept. The request may still go ahead
        // with the current access token, but only while that token has not expired. An expired token is never sent.
        const current = tokenStore.getSession();
        if (!current || current.accessTokenExpiresAt <= Date.now()) throw error;
      }
    }
  }

  try {
    return await send<T>(path, options);
  } catch (error) {
    const expired =
      useAuth &&
      error instanceof ApiError &&
      error.status === 401 &&
      (!error.code || error.code === 'token_invalid') &&
      tokenStore.getRefreshToken() !== null;
    if (expired && (await refreshSession())) {
      return send<T>(path, options);
    }
    throw error;
  }
}

let refreshInFlight: Promise<boolean> | null = null;

// Exchanges the stored refresh token for a new token pair. Only one refresh runs at a time: the backend rotates
// refresh tokens, and presenting an already-used one ends the whole session (401 refresh_token_reused).
// Resolves false (and signs out) when the refresh token is rejected; throws on network errors.
export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = runRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function runRefresh(): Promise<boolean> {
  const refreshToken = tokenStore.getRefreshToken();
  if (!refreshToken) {
    tokenStore.clear();
    return false;
  }

  try {
    const tokens = await send<TokenResponse>('/api/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
    });
    tokenStore.setFromTokenResponse(tokens);
    return true;
  } catch (error) {
    if (isTemporaryFailure(error)) {
      throw error; // the server could not answer right now; keep the session and let the caller report it
    }
    // The server answered and rejected the refresh token (401 token_invalid / refresh_token_reused, 403 for a
    // deactivated account, or an unusable token): the session is over. The sign-in page then says so.
    tokenStore.clear('sessionEnded');
    return false;
  }
}

async function send<T>(path: string, options: RequestOptions): Promise<T> {
  const { method = 'GET', body, signal, auth = true, responseType = 'json' } = options;

  const headers: Record<string, string> = { Accept: responseType === 'text' ? 'text/plain, */*' : 'application/json' };
  // A FormData (file upload) is sent as it is: the browser sets "multipart/form-data" with the right boundary itself, so
  // Content-Type must not be set here. Everything else is JSON.
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  const accessToken = auth ? tokenStore.getSession()?.accessToken : undefined;
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      // No cookies are used: the tokens travel in the Authorization header, so nothing is sent with credentials.
      credentials: 'omit',
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal,
    });
  } catch {
    throw new ApiError(signal?.aborted ? 'aborted' : 'network', 0);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();

  if (!response.ok) {
    // Every error is ProblemDetails (application/problem+json) with a stable code. A non-JSON body (a proxy's HTML
    // error page, for example) still becomes an ApiError with the HTTP status and no code.
    let problem: ProblemDetails = {};
    try {
      const parsed: unknown = text ? JSON.parse(text) : undefined;
      if (typeof parsed === 'object' && parsed !== null) problem = parsed as ProblemDetails;
    } catch {
      problem = {};
    }
    if (signal?.aborted) throw new ApiError('aborted', 0);
    throw new ApiError('http', response.status, problem);
  }

  if (responseType === 'text') return text as T;

  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError('http', response.status, { detail: 'The server sent a response that is not JSON.' });
  }
}
