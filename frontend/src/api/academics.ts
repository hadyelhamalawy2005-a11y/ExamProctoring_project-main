import type {
  GroupDetail,
  GroupListParams,
  GroupRequest,
  GroupSummary,
  MembersResult,
  PageResponse,
  SubjectDetail,
  SubjectListParams,
  SubjectRequest,
  SubjectSummary,
} from '../types/api';
import { apiRequest } from './client';

// AdminAcademicsController (Admin only), src/ExamProctoring.Api/Controllers/AcademicsController.cs. A subject is what the
// screens call a course. Search matches the name or code (subjects) or the name (groups); the page size is 1-100.

const enc = encodeURIComponent;
const withQuery = (path: string, entries: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  Object.entries(entries).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  });
  const text = query.toString();
  return text ? `${path}?${text}` : path;
};

export const listSubjects = (params: SubjectListParams = {}, signal?: AbortSignal) =>
  apiRequest<PageResponse<SubjectSummary>>(withQuery('/api/admin/subjects', { ...params }), { signal });

export const getSubject = (id: string, signal?: AbortSignal) => apiRequest<SubjectDetail>(`/api/admin/subjects/${enc(id)}`, { signal });

// 201 with the detail. 409 duplicate_subject (same name or code); 400 field errors name, code, description, academicYear, semester.
export const createSubject = (request: SubjectRequest) => apiRequest<SubjectDetail>('/api/admin/subjects', { method: 'POST', body: request });

export const updateSubject = (id: string, request: SubjectRequest) =>
  apiRequest<SubjectDetail>(`/api/admin/subjects/${enc(id)}`, { method: 'PUT', body: request });

// 204. 409 subject_in_use while exams belong to the subject.
export const deleteSubject = (id: string) => apiRequest<void>(`/api/admin/subjects/${enc(id)}`, { method: 'DELETE' });

// 200 with the detail. 409 subject_status_unchanged when it already is in that state.
export const archiveSubject = (id: string) => apiRequest<SubjectDetail>(`/api/admin/subjects/${enc(id)}/archive`, { method: 'POST' });
export const restoreSubject = (id: string) => apiRequest<SubjectDetail>(`/api/admin/subjects/${enc(id)}/restore`, { method: 'POST' });

// 409 subject_archived. Every id must be an existing instructor (or student) account, else 400 on userIds.
export const addSubjectInstructors = (id: string, userIds: string[]) =>
  apiRequest<MembersResult>(`/api/admin/subjects/${enc(id)}/instructors`, { method: 'POST', body: { userIds } });
export const addSubjectStudents = (id: string, userIds: string[]) =>
  apiRequest<MembersResult>(`/api/admin/subjects/${enc(id)}/students`, { method: 'POST', body: { userIds } });

// 204. 409 responsible_instructor_required for the responsible instructor: assign another one first.
export const removeSubjectInstructor = (id: string, userId: string) =>
  apiRequest<void>(`/api/admin/subjects/${enc(id)}/instructors/${enc(userId)}`, { method: 'DELETE' });
export const removeSubjectStudent = (id: string, userId: string) =>
  apiRequest<void>(`/api/admin/subjects/${enc(id)}/students/${enc(userId)}`, { method: 'DELETE' });

// 200 with the detail. Also allowed on an archived subject. 409 responsible_instructor_unchanged.
export const setResponsibleInstructor = (id: string, instructorId: string, keepFormerAsCoInstructor: boolean) =>
  apiRequest<SubjectDetail>(`/api/admin/subjects/${enc(id)}/responsible-instructor`, {
    method: 'PUT',
    body: { instructorId, keepFormerAsCoInstructor },
  });

export const listGroups = (params: GroupListParams = {}, signal?: AbortSignal) =>
  apiRequest<PageResponse<GroupSummary>>(withQuery('/api/admin/groups', { ...params }), { signal });

export const getGroup = (id: string, signal?: AbortSignal) => apiRequest<GroupDetail>(`/api/admin/groups/${enc(id)}`, { signal });
export const createGroup = (request: GroupRequest) => apiRequest<GroupDetail>('/api/admin/groups', { method: 'POST', body: request });
export const updateGroup = (id: string, request: GroupRequest) =>
  apiRequest<GroupDetail>(`/api/admin/groups/${enc(id)}`, { method: 'PUT', body: request });
export const deleteGroup = (id: string) => apiRequest<void>(`/api/admin/groups/${enc(id)}`, { method: 'DELETE' });

export const addGroupInstructors = (id: string, userIds: string[]) =>
  apiRequest<MembersResult>(`/api/admin/groups/${enc(id)}/instructors`, { method: 'POST', body: { userIds } });
export const addGroupStudents = (id: string, userIds: string[]) =>
  apiRequest<MembersResult>(`/api/admin/groups/${enc(id)}/students`, { method: 'POST', body: { userIds } });
export const removeGroupInstructor = (id: string, userId: string) =>
  apiRequest<void>(`/api/admin/groups/${enc(id)}/instructors/${enc(userId)}`, { method: 'DELETE' });
export const removeGroupStudent = (id: string, userId: string) =>
  apiRequest<void>(`/api/admin/groups/${enc(id)}/students/${enc(userId)}`, { method: 'DELETE' });
