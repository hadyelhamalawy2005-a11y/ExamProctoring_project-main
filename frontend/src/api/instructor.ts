import type {
  GroupDetail,
  GroupListParams,
  GroupSummary,
  InstructorDashboard,
  PageResponse,
  Person,
  SubjectOption,
} from '../types/api';
import { apiRequest } from './client';

// What an instructor can read, scoped by the backend to the signed-in instructor (DashboardController.cs and
// AcademicsController.cs: InstructorAcademicsController, SubjectsController). Nothing here writes.

const enc = encodeURIComponent;
const withQuery = (path: string, entries: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  Object.entries(entries).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  });
  const text = query.toString();
  return text ? `${path}?${text}` : path;
};

export interface PersonListParams {
  search?: string; // part of the name or email, at most 200 characters
  page?: number;
  pageSize?: number; // 1-100, default 20
}

// 200. Every number is counted by the server on each call, for the instructor's own exams only.
export const getInstructorDashboard = (signal?: AbortSignal) => apiRequest<InstructorDashboard>('/api/instructor/dashboard', { signal });

// 200 { items }: the subjects the instructor teaches. Not paged and without search.
export const listMySubjects = (signal?: AbortSignal) => apiRequest<{ items: SubjectOption[] }>('/api/subjects', { signal });

// Paged. Only the groups the instructor is assigned to; the search matches the group name.
export const listMyGroups = (params: GroupListParams = {}, signal?: AbortSignal) =>
  apiRequest<PageResponse<GroupSummary>>(withQuery('/api/groups', { ...params }), { signal });

// 404 group_not_found for a group the instructor is not assigned to.
export const getMyGroup = (id: string, signal?: AbortSignal) => apiRequest<GroupDetail>(`/api/groups/${enc(id)}`, { signal });

// Paged: the active students of one of the instructor's courses. 404 subject_not_found for any other course.
export const listCourseStudents = (subjectId: string, params: PersonListParams = {}, signal?: AbortSignal) =>
  apiRequest<PageResponse<Person>>(withQuery(`/api/subjects/${enc(subjectId)}/students`, { ...params }), { signal });

// Paged: the active students in the instructor's courses and groups.
export const listMyStudents = (params: PersonListParams = {}, signal?: AbortSignal) =>
  apiRequest<PageResponse<Person>>(withQuery('/api/instructor/students', { ...params }), { signal });
