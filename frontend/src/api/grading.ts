import type { AttemptReview, ExamReport, InstructorAttemptList, MarkAnswerResponse, ResultsReleaseResponse } from '../types/api';
import { apiRequest } from './client';

// GradingController: the instructor's view of one exam's attempts, marking, the results release and the report.
// Every route answers 404 for an exam the caller does not manage.

const enc = encodeURIComponent;

// GET /api/exams/{id}/attempts
export const listExamAttempts = (examId: string, signal?: AbortSignal) =>
  apiRequest<InstructorAttemptList>(`/api/exams/${enc(examId)}/attempts`, { signal });

// GET /api/attempts/{id}/review: every question with the correct options, the student's answer and the marks.
export const getAttemptReview = (attemptId: string, signal?: AbortSignal) =>
  apiRequest<AttemptReview>(`/api/attempts/${enc(attemptId)}/review`, { signal });

// PUT /api/attempts/{id}/answers/{questionId}/marks: overrides the automatic score too. 409 attempt_not_submitted.
export const markAnswer = (attemptId: string, questionId: string, marks: number, feedback: string | null) =>
  apiRequest<MarkAnswerResponse>(`/api/attempts/${enc(attemptId)}/answers/${enc(questionId)}/marks`, {
    method: 'PUT',
    body: { marks, feedback },
  });

// POST /api/exams/{id}/results/release: only after the exam ended and every attempt is graded (409 results_not_ready).
export const releaseResults = (examId: string) =>
  apiRequest<ResultsReleaseResponse>(`/api/exams/${enc(examId)}/results/release`, { method: 'POST' });

// GET /api/exams/{id}/report
export const getExamReport = (examId: string, signal?: AbortSignal) =>
  apiRequest<ExamReport>(`/api/exams/${enc(examId)}/report`, { signal });

// GET /api/exams/{id}/report/attempts.csv: UTF-8 CSV with a BOM.
export const getAttemptsCsv = (examId: string, signal?: AbortSignal) =>
  apiRequest<string>(`/api/exams/${enc(examId)}/report/attempts.csv`, { signal, responseType: 'text' });
