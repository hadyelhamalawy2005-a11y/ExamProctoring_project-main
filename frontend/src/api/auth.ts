import type { MeResponse, RegisterStudentResponse, TokenResponse } from '../types/api';
import { apiRequest } from './client';

// POST /api/auth/login (AuthController). Anonymous; rate-limited per IP by the backend.
export function login(email: string, password: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>('/api/auth/login', { method: 'POST', body: { email, password }, auth: false });
}

// POST /api/auth/change-password. Allowed while a password change is pending; returns a new token pair and ends
// every earlier session of the account.
export function changePassword(currentPassword: string, newPassword: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>('/api/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
}

// POST /api/auth/logout: ends the session (token family) of the given refresh token. 204 on success.
export function logout(refreshToken: string): Promise<void> {
  return apiRequest<void>('/api/auth/logout', { method: 'POST', body: { refreshToken } });
}

// GET /api/auth/me: the caller's own account, including mustChangePassword, usesInitialPassword and emailConfirmed.
export function getMe(signal?: AbortSignal): Promise<MeResponse> {
  return apiRequest<MeResponse>('/api/auth/me', { signal });
}

// POST /api/auth/register (anonymous, 5/min per IP): student sign-up with exactly these four fields. No tokens are
// returned; the student signs in afterwards. The server also emails a confirmation link (email is off on staging).
export interface RegisterStudentRequest {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export function registerStudent(request: RegisterStudentRequest): Promise<RegisterStudentResponse> {
  return apiRequest<RegisterStudentResponse>('/api/auth/register', { method: 'POST', body: request, auth: false });
}

// POST /api/auth/forgot-password: always the same message, whether or not the address exists. 5/min per IP.
export function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: { email }, auth: false });
}

// POST /api/auth/reset-password: 204. Ends every session of the account.
export function resetPassword(token: string, newPassword: string, confirmPassword: string): Promise<void> {
  return apiRequest<void>('/api/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword, confirmPassword },
    auth: false,
  });
}

// POST /api/auth/activate: 204. Sets the first password of an instructor (or an imported student) from the emailed link.
export function activateAccount(token: string, newPassword: string, confirmPassword: string): Promise<void> {
  return apiRequest<void>('/api/auth/activate', {
    method: 'POST',
    body: { token, newPassword, confirmPassword },
    auth: false,
  });
}

// POST /api/auth/confirm-email: 204. Single use; the newest link only. Does not sign in.
export function confirmEmail(token: string): Promise<void> {
  return apiRequest<void>('/api/auth/confirm-email', { method: 'POST', body: { token }, auth: false });
}

// POST /api/auth/confirm-email/resend (signed in): 409 email_already_confirmed, 429 email_confirmation_limit.
export function resendEmailConfirmation(): Promise<void> {
  return apiRequest<void>('/api/auth/confirm-email/resend', { method: 'POST' });
}
