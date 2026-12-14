import type { Incident, IncidentDecision, IncidentPage } from '../types/api';
import { apiRequest } from './client';

// ProctoringController (instructor side): the incidents of the instructor's own exams and their review decisions.
// The integrity score is advisory and never changes a grade.

const enc = encodeURIComponent;

export interface IncidentListParams {
  examId?: string;
  attemptId?: string;
  decision?: IncidentDecision;
  page?: number;
  pageSize?: number;
}

export function listIncidents(params: IncidentListParams = {}, signal?: AbortSignal): Promise<IncidentPage> {
  const query = new URLSearchParams();
  if (params.examId) query.set('examId', params.examId);
  if (params.attemptId) query.set('attemptId', params.attemptId);
  if (params.decision) query.set('decision', params.decision);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  const text = query.toString();
  return apiRequest<IncidentPage>(`/api/incidents${text ? `?${text}` : ''}`, { signal });
}

export const getIncident = (id: string, signal?: AbortSignal) =>
  apiRequest<Incident>(`/api/incidents/${enc(id)}`, { signal });

// A dismissed event no longer counts in the integrity score; the warning count does not go back.
export const decideIncident = (id: string, decision: Exclude<IncidentDecision, 'Pending'>, note?: string) =>
  apiRequest<Incident>(`/api/incidents/${enc(id)}/decision`, { method: 'PUT', body: { decision, note } });
