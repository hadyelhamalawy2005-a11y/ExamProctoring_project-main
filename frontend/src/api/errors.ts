import { localizeServerMessage } from '../i18n/serverMessages';
import { englishI18n, type I18n } from '../i18n/translate';
import type { ProblemDetails } from '../types/api';

export type ApiErrorKind = 'http' | 'network' | 'aborted';

// One error type for every failed call. For HTTP errors, code, detail and fieldErrors come from the backend's
// ProblemDetails body (application/problem+json). The code is the stable machine value the UI switches on; the detail
// text is the backend's English and is never shown raw (it is translated when known, see serverMessages.ts).
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number; // 0 when no response was received
  readonly code?: string;
  readonly detail?: string;
  readonly fieldErrors: Record<string, string[]>;

  constructor(kind: ApiErrorKind, status: number, problem: ProblemDetails = {}) {
    super(problem.detail ?? (kind === 'network' ? 'Network error' : `HTTP ${status}`));
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.code = problem.code;
    this.detail = problem.detail;
    this.fieldErrors = problem.errors ?? {};
  }
}

// The codes the screens react to. The full list is in the API documentation ("Error codes added"); an unknown code is
// still carried on the error, this type only names the ones with their own handling.
export type ApiErrorCode =
  | 'validation_failed'
  | 'invalid_credentials'
  | 'account_locked'
  | 'account_deactivated'
  | 'account_pending_activation'
  | 'token_invalid'
  | 'refresh_token_reused'
  | 'password_change_required'
  | 'web_client_required'
  | 'exam_not_found'
  | 'exam_not_available'
  | 'exam_not_publishable'
  | 'exam_course_required'
  | 'exam_audience_required'
  | 'exam_audience_by_course'
  | 'exam_not_editable'
  | 'attempt_not_found'
  | 'attempt_closed'
  | 'back_navigation_disabled'
  | 'proctoring_consent_required'
  | 'identity_verification_required'
  | 'identity_verification_not_required'
  | 'identity_verification_limit'
  | 'face_not_registered'
  | 'face_not_accepted'
  | 'face_already_registered'
  | 'result_not_available'
  | 'results_not_ready'
  | 'notification_not_found'
  | 'incident_not_found'
  | 'ai_not_configured'
  | 'ai_service_unavailable'
  | 'ai_failed'
  | 'code_execution_unavailable'
  | 'student_accounts_not_configured'
  | 'duplicate_account'
  | 'subject_archived'
  | 'account_not_active'
  | 'account_not_pending'
  | 'activation_token_invalid'
  | 'activation_token_expired'
  | 'reset_token_invalid'
  | 'reset_token_expired'
  | 'email_confirmation_token_invalid'
  | 'email_confirmation_token_expired'
  | 'email_already_confirmed';

export const errorCodeOf = (error: unknown): string | undefined =>
  error instanceof ApiError ? error.code : undefined;

export function hasCode(error: unknown, ...codes: ApiErrorCode[]): boolean {
  const code = errorCodeOf(error);
  return code !== undefined && codes.includes(code as ApiErrorCode);
}

// A feature that is switched off on this server (staging turns off AI, face verification and code execution). The
// screens show a plain "not available on this server" message instead of a generic failure.
export function isFeatureUnavailable(error: unknown): boolean {
  return hasCode(error, 'ai_not_configured', 'ai_service_unavailable', 'code_execution_unavailable', 'student_accounts_not_configured');
}

export function isAbortError(error: unknown): boolean {
  return error instanceof ApiError && error.kind === 'aborted';
}

// Network errors, rate limits and server errors say nothing about the request itself or about the credentials.
export function isTemporaryFailure(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.kind === 'network' || error.kind === 'aborted' || error.status === 429 || error.status >= 500;
}

type Translation = Pick<I18n, 't' | 'lang'>;

// A message that is safe to show to the user, in the active language (English when none is given). The switch is on the
// error code, never on the message text.
export function describeError(error: unknown, i18n: Translation = englishI18n): string {
  const { t } = i18n;
  if (!(error instanceof ApiError)) return t('error.generic');

  if (error.kind === 'network') return t('error.network');

  const detail = error.detail ? localizeServerMessage(error.detail, i18n) : undefined;

  // Switched-off features come first: 503 with a stable code, whatever the screen.
  switch (error.code) {
    case 'ai_not_configured':
      return t('error.aiNotConfigured');
    case 'ai_service_unavailable':
      return t('error.aiUnavailable');
    case 'code_execution_unavailable':
      return t('error.codeExecutionOff');
    case 'student_accounts_not_configured':
      return t('error.studentAccountsOff');
    case 'web_client_required':
      return t('error.webOnly');
    case 'account_pending_activation':
      return t('error.accountPending');
    default:
      break;
  }

  switch (error.status) {
    case 400:
      return detail ?? t('error.badRequest');
    case 401:
      if (error.code === 'invalid_credentials') return t('error.signInFailed');
      return error.code === 'token_invalid' || !error.code ? t('error.sessionEnded') : (detail ?? t('error.signInFailed'));
    case 403:
      if (error.code === 'password_change_required') return t('error.passwordChangeRequired');
      if (error.code) return detail ?? t('error.notAllowed');
      // A role failure carries no code: the account simply has no access to this endpoint.
      return t('error.noAccess');
    case 404:
      if (error.code === 'exam_not_found') return t('error.examNotFound');
      if (error.code === 'question_not_found') return t('error.questionNotFound');
      if (error.code === 'attempt_not_found') return t('error.attemptNotFound');
      if (error.code === 'result_not_available') return t('error.resultNotAvailable');
      return t('error.notFound');
    case 409:
      if (error.code === 'proctoring_consent_required') return t('error.consentRequired');
      if (error.code === 'identity_verification_required') return t('error.identityRequired');
      if (error.code === 'exam_course_required') return t('error.courseRequired');
      if (error.code === 'exam_audience_required') return t('error.audienceRequired');
      if (error.code === 'exam_audience_by_course') return t('error.audienceByCourse');
      return detail ?? t('error.conflict');
    case 413:
      return t('error.tooLarge');
    case 422:
      return detail ?? t('error.rejected');
    case 429:
      return detail ?? t('error.tooMany');
    case 502:
      return t('error.aiFailed');
    default:
      return error.status >= 500 ? t('error.server') : (detail ?? t('error.requestFailed', { status: error.status }));
  }
}
