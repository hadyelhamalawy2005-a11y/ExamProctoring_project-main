import type { AdminDashboard, StudentDashboard } from '../types/api';
import { apiRequest } from './client';

// DashboardController: counts for the three home screens, computed from the database on every call.
// The instructor dashboard lives in instructor.ts next to the rest of the instructor reads.

// GET /api/student/dashboard
export const getStudentDashboard = (signal?: AbortSignal) =>
  apiRequest<StudentDashboard>('/api/student/dashboard', { signal });

// GET /api/admin/dashboard
export const getAdminDashboard = (signal?: AbortSignal) =>
  apiRequest<AdminDashboard>('/api/admin/dashboard', { signal });
