import type {
  AttemptTime,
  ConsentResponse,
  FaceStatus,
  ProctoringEventType,
  ProctoringState,
  SaveAnswerRequest,
  SaveAnswerResponse,
  StudentAttempt,
  StudentCodeRun,
  StudentExam,
  StudentExamFilter,
  StudentExamPage,
  StudentPerformance,
  StudentResult,
  StudentResultSummary,
} from '../types/api';
import { apiRequest } from './client';

// StudentExamsController, ProctoringController (student side) and StudentResultService.
// Listing and reading exams works from any client. Everything about an attempt is web-only on the server: the session
// must have been opened from http://localhost:5173 (or a deployed origin the backend allows), which is why the dev
// server must run on that port. Another origin gets 403 web_client_required.

const enc = encodeURIComponent;

export interface StudentExamListParams {
  filter?: StudentExamFilter;
  page?: number;
  pageSize?: number;
}

// GET /api/student/exams?filter=&page=&pageSize=
export function listStudentExams(params: StudentExamListParams = {}, signal?: AbortSignal): Promise<StudentExamPage> {
  const query = new URLSearchParams();
  if (params.filter && params.filter !== 'all') query.set('filter', params.filter);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  const text = query.toString();
  return apiRequest<StudentExamPage>(`/api/student/exams${text ? `?${text}` : ''}`, { signal });
}

// GET /api/student/exams/{id}: the same item plus instructions and the consent state. Never the questions.
export const getStudentExam = (id: string, signal?: AbortSignal) =>
  apiRequest<StudentExam>(`/api/student/exams/${enc(id)}`, { signal });

// POST /api/exams/{id}/consent, body { accepted: true }. Required before starting when the server requires consent.
export const acceptProctoringConsent = (examId: string) =>
  apiRequest<ConsentResponse>(`/api/exams/${enc(examId)}/consent`, { method: 'POST', body: { accepted: true } });

// POST /api/exams/{id}/attempts: starts the attempt, or resumes the one already started.
export const startAttempt = (examId: string) =>
  apiRequest<StudentAttempt>(`/api/exams/${enc(examId)}/attempts`, { method: 'POST' });

// GET /api/attempts/{id}: questions in the attempt's order, the deadline and the proctoring limits.
export const getAttempt = (attemptId: string, signal?: AbortSignal) =>
  apiRequest<StudentAttempt>(`/api/attempts/${enc(attemptId)}`, { signal });

// GET /api/attempts/{id}/time: the server's clock is the only deadline that counts.
export const getAttemptTime = (attemptId: string, signal?: AbortSignal) =>
  apiRequest<AttemptTime>(`/api/attempts/${enc(attemptId)}/time`, { signal });

// PUT /api/attempts/{id}/answers/{questionId}: autosave. A revision lower than the stored one is ignored (stale: true).
export const saveAnswer = (attemptId: string, questionId: string, body: SaveAnswerRequest) =>
  apiRequest<SaveAnswerResponse>(`/api/attempts/${enc(attemptId)}/answers/${enc(questionId)}`, { method: 'PUT', body });

// PUT /api/attempts/{id}/progress: the 1-based position the student is on (for resuming).
export const saveProgress = (attemptId: string, position: number) =>
  apiRequest<AttemptTime>(`/api/attempts/${enc(attemptId)}/progress`, { method: 'PUT', body: { position } });

// POST /api/attempts/{id}/submit: idempotent.
export const submitAttempt = (attemptId: string) =>
  apiRequest<AttemptTime>(`/api/attempts/${enc(attemptId)}/submit`, { method: 'POST' });

// POST /api/attempts/{id}/events: a proctoring event the page detected. The server counts the warnings and may
// terminate the attempt at the exam's limit.
export const recordProctoringEvent = (attemptId: string, type: ProctoringEventType, details?: string) =>
  apiRequest<ProctoringState>(`/api/attempts/${enc(attemptId)}/events`, {
    method: 'POST',
    body: { type, occurredAt: new Date().toISOString(), details },
  });

// POST /api/attempts/{id}/heartbeat: every heartbeatIntervalSeconds while the attempt is open.
export const sendHeartbeat = (attemptId: string) =>
  apiRequest<ProctoringState>(`/api/attempts/${enc(attemptId)}/heartbeat`, { method: 'POST' });

// POST /api/attempts/{id}/answers/{questionId}/run: runs the student's code against the visible tests only.
// 503 code_execution_unavailable when no runner is configured (staging).
export const runAnswerCode = (attemptId: string, questionId: string, code: string, language: string) =>
  apiRequest<StudentCodeRun>(`/api/attempts/${enc(attemptId)}/answers/${enc(questionId)}/run`, {
    method: 'POST',
    body: { code, language },
  });

// GET /api/me/results: released results only.
export const listMyResults = (signal?: AbortSignal) =>
  apiRequest<{ items: StudentResultSummary[] }>('/api/me/results', { signal }).then((page) => page.items);

// GET /api/attempts/{id}/result: 404 result_not_available until the instructor releases the exam's results.
export const getAttemptResult = (attemptId: string, signal?: AbortSignal) =>
  apiRequest<StudentResult>(`/api/attempts/${enc(attemptId)}/result`, { signal });

// GET /api/me/performance: official figures, the timeline, per-subject averages and the practice summary.
export const getMyPerformance = (signal?: AbortSignal) =>
  apiRequest<StudentPerformance>('/api/me/performance', { signal });

// GET /api/me/face: whether a reference face is registered and whether the service is on (off on staging).
export const getMyFace = (signal?: AbortSignal) => apiRequest<FaceStatus>('/api/me/face', { signal });
