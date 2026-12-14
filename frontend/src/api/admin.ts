import type {
  AccountListParams,
  AccountPage,
  AccountSummary,
  CreateInstructorRequest,
  CreateInstructorResponse,
  CreateStudentResponse,
  EmailLinkResponse,
} from '../types/api';
import { apiRequest } from './client';

// AdminAccountsController (Admin role only). It lists and manages Student and Instructor accounts; Admin accounts are
// never returned or changed. search matches part of the name or email, or an exact account id.
// Phase 10/11: an admin never receives or sets a password. Instructors and imported students activate the account
// through an emailed link, and a password reset is an emailed link too.

export function listAccounts(params: AccountListParams = {}, signal?: AbortSignal): Promise<AccountPage> {
  const query = new URLSearchParams();
  if (params.role) query.set('role', params.role);
  if (params.search) query.set('search', params.search);
  if (params.status) query.set('status', params.status);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  const text = query.toString();
  return apiRequest<AccountPage>(`/api/admin/accounts${text ? `?${text}` : ''}`, { signal });
}

export function getAccount(id: string, signal?: AbortSignal): Promise<AccountSummary> {
  return apiRequest<AccountSummary>(`/api/admin/accounts/${encodeURIComponent(id)}`, { signal });
}

// 201. Duplicate email -> 409 duplicate_account. No password is created or returned: the instructor activates the
// account through the emailed link, which email being off on staging prevents (the API still answers 201).
export function createInstructor(request: CreateInstructorRequest): Promise<CreateInstructorResponse> {
  return apiRequest<CreateInstructorResponse>('/api/admin/instructors', {
    method: 'POST',
    body: { fullName: request.fullName, email: request.email, courseIds: request.courseIds ?? [] },
  });
}

// The student endpoints exist now (Phase 11), so the screen always sends the request.
export const studentCreationSupported = (): boolean => true;

// POST /api/admin/students: multipart/form-data. The email is built by the server from the Academic ID and the
// university domain, so it is not sent.
export function createStudent(form: FormData): Promise<CreateStudentResponse> {
  return apiRequest<CreateStudentResponse>('/api/admin/students', { method: 'POST', body: form });
}

// 202. Emails the account owner a single-use reset link (the same link as forgot password). No password and no link is
// returned. Student or Instructor only; 409 account_not_active for an account that is not Active.
export function sendPasswordResetEmail(id: string): Promise<EmailLinkResponse> {
  return apiRequest<EmailLinkResponse>(`/api/admin/accounts/${encodeURIComponent(id)}/password-reset`, { method: 'POST' });
}

// 202. A new activation link for a pending instructor (or an imported student created with the activation-link first
// password). Earlier links stop working.
export function sendActivationEmail(id: string): Promise<EmailLinkResponse> {
  return apiRequest<EmailLinkResponse>(`/api/admin/instructors/${encodeURIComponent(id)}/activation-email`, { method: 'POST' });
}

export function sendStudentActivationEmail(id: string): Promise<EmailLinkResponse> {
  return apiRequest<EmailLinkResponse>(`/api/admin/students/${encodeURIComponent(id)}/activation-email`, { method: 'POST' });
}

// 204. The reason is required (1-500 characters). 409 account_status_unchanged when already deactivated.
export function deactivateAccount(id: string, reason: string): Promise<void> {
  return apiRequest<void>(`/api/admin/accounts/${encodeURIComponent(id)}/deactivate`, { method: 'POST', body: { reason } });
}

// 204. The reason is optional. 409 account_status_unchanged when already active.
export function reactivateAccount(id: string, reason?: string): Promise<void> {
  return apiRequest<void>(`/api/admin/accounts/${encodeURIComponent(id)}/reactivate`, {
    method: 'POST',
    body: reason ? { reason } : {},
  });
}

// 204. Ends every session of the account without changing its password.
export function revokeSessions(id: string): Promise<void> {
  return apiRequest<void>(`/api/admin/accounts/${encodeURIComponent(id)}/revoke-sessions`, { method: 'POST' });
}
