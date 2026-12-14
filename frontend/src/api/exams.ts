import type { Exam, ExamPage, ExamRequest, ExamSettingsRequest, ExamStatus } from '../types/api';
import { apiRequest } from './client';

// ExamsController (instructor only; the backend returns only the caller's own exams).

export interface ExamListParams {
  status?: ExamStatus;
  page: number; // from 1
  pageSize: number; // 1-100
}

// The API reports Finished for a published exam that has ended (status is Draft, Published, Cancelled or Finished,
// computed from the server clock), and accepts it as a list filter. Kept as a function so callers do not change.
export const finishedStatusSupported = (): boolean => true;

export function listExams(params: ExamListParams, signal?: AbortSignal): Promise<ExamPage> {
  const query = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) });
  if (params.status) query.set('status', params.status);
  return apiRequest<ExamPage>(`/api/exams?${query.toString()}`, { signal });
}

export function getExam(id: string, signal?: AbortSignal): Promise<Exam> {
  return apiRequest<Exam>(`/api/exams/${encodeURIComponent(id)}`, { signal });
}

export function createExam(request: ExamRequest): Promise<Exam> {
  return apiRequest<Exam>('/api/exams', { method: 'POST', body: request });
}

// Full replacement of title, description, start time and duration.
export function updateExam(id: string, request: ExamRequest): Promise<Exam> {
  return apiRequest<Exam>(`/api/exams/${encodeURIComponent(id)}`, { method: 'PUT', body: request });
}

// Drafts only; deletes the exam's questions too. 204.
export function deleteExam(id: string): Promise<void> {
  return apiRequest<void>(`/api/exams/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export type LifecycleAction = 'publish' | 'unpublish' | 'cancel';

// POST /api/exams/{id}/publish | /unpublish | /cancel. No body; 200 with the updated exam.
export function runLifecycleAction(id: string, action: LifecycleAction): Promise<Exam> {
  return apiRequest<Exam>(`/api/exams/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
}

// PUT /api/exams/{id}/settings: a full replacement. The subject must be a course the instructor teaches; publishing
// needs one with at least one active enrolled student (409 exam_course_required / exam_audience_required).
// Missing booleans become false/false/true/false on the server, so every one of them is always sent.
export function updateExamSettings(id: string, settings: ExamSettingsRequest): Promise<Exam> {
  return apiRequest<Exam>(`/api/exams/${encodeURIComponent(id)}/settings`, { method: 'PUT', body: settings });
}
