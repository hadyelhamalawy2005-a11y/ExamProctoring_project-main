import type { Exam, Question, Role, TokenResponse, InstructorDashboard } from '../types/api';

export function tokenResponse(overrides: { role?: Role; mustChangePassword?: boolean; accessToken?: string } = {}): TokenResponse {
  return {
    tokenType: 'Bearer',
    accessToken: overrides.accessToken ?? 'access-1',
    accessTokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    refreshToken: 'refresh-1',
    refreshTokenExpiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    mustChangePassword: overrides.mustChangePassword ?? false,
    usesInitialPassword: false,
    user: { id: 'u1', fullName: 'Test Instructor', email: 'instructor@example.test', role: overrides.role ?? 'Instructor' },
  };
}

export function exam(overrides: Partial<Exam> = {}): Exam {
  return {
    id: 'e1',
    title: 'Midterm',
    description: null,
    startsAt: '2030-01-01T09:00:00+00:00',
    durationMinutes: 90,
    endsAt: '2030-01-01T10:30:00+00:00',
    status: 'Draft',
    phase: 'Upcoming',
    warningLimit: 20,
    publishedAt: null,
    ...overrides,
  };
}

export function jsonResponse(status: number, body?: unknown, contentType = 'application/json'): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: body === undefined ? {} : { 'Content-Type': contentType },
  });
}

export function problem(status: number, code: string | undefined, detail: string, errors?: Record<string, string[]>): Response {
  return jsonResponse(status, { status, detail, code, errors }, 'application/problem+json');
}

// InstructorDashboardResponse as GET /api/instructor/dashboard returns it (DashboardService.InstructorAsync).
export function instructorDashboard(overrides: Partial<InstructorDashboard> = {}): InstructorDashboard {
  return {
    exams: { draft: 0, published: 0, finished: 0, cancelled: 0, total: 0 },
    examsOpenNow: 0,
    nextExams: [],
    attemptsInProgress: 0,
    attemptsToGrade: 0,
    answersToGrade: 0,
    examsAwaitingRelease: 0,
    examsReadyToRelease: 0,
    pendingIncidents: 0,
    unreadNotifications: 0,
    serverNow: '2030-01-01T09:00:00+00:00',
    ...overrides,
  };
}

// A code question as the owning instructor receives it: every test, hidden ones included.
export function codeQuestionFixture(overrides: Partial<Question> = {}): Question {
  return {
    id: 'c1',
    examId: 'e1',
    type: 'Code',
    text: 'Write a loop.',
    marks: 4,
    modelAnswer: null,
    position: 3,
    options: [],
    allowsMultipleAnswers: false,
    languages: ['python', 'java'],
    defaultLanguage: 'python',
    autoCompletionEnabled: false,
    starterCode: 'print(1)',
    timeLimitSeconds: 7,
    testCases: [
      { id: 't1', input: '3', expectedOutput: '1 2 Fizz', isHidden: false, weight: 1, position: 1 },
      { id: 't2', input: '5', expectedOutput: '1 2 Fizz 4 Buzz', isHidden: true, weight: 2, position: 2 },
    ],
    ...overrides,
  };
}
