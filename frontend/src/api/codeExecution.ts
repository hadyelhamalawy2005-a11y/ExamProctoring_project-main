import { apiRequest } from './client';

// CodeExecutionController.cs. Only the instructor side is here: nothing in the student screens may call it, and a student's
// own run endpoint (attempts/{id}/answers/{questionId}/run) belongs to the student exam phase, not to this module.

// GET /api/code-execution/status: whether running code is available. When Enabled is false the editor must not offer "Run".
export interface CodeExecutionStatus {
  enabled: boolean;
  provider: string;
  languages: string[]; // empty when disabled
}

// CodeTestRunView. An instructor's run reports every test, hidden ones included, and says which are hidden.
export interface CodeTestRun {
  position: number;
  input: string;
  expectedOutput: string;
  actualOutput: string | null;
  passed: boolean;
  outcome: string;
  error: string | null;
  timeSeconds: number | null;
  isHidden?: boolean;
}

export interface CodeRunResult {
  questionId: string;
  language: string;
  passed: number;
  total: number;
  tests: CodeTestRun[];
}

export const getCodeExecutionStatus = (signal?: AbortSignal) => apiRequest<CodeExecutionStatus>('/api/code-execution/status', { signal });

// POST /api/questions/{id}/run (instructor only, own questions): runs `code` in `language` against all the question's tests.
// 400 on a bad language or empty code, 404 for another instructor's question, 503 when code execution is not available.
export const runQuestionAsInstructor = (questionId: string, code: string, language: string) =>
  apiRequest<CodeRunResult>(`/api/questions/${encodeURIComponent(questionId)}/run`, { method: 'POST', body: { code, language } });
