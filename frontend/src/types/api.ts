// TypeScript mirrors of the backend DTOs. Property names are the JSON (camelCase) names the API sends and accepts.
// Source of truth: src/ExamProctoring.Application/Auth/*.cs and src/ExamProctoring.Application/Exams/*.cs.

// ---- Authentication (Application/Auth/TokenResponse.cs, MeResponse.cs) ----

export type Role = 'Admin' | 'Instructor' | 'Student';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: Role;
}

export interface TokenResponse {
  tokenType: string; // "Bearer"
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  mustChangePassword: boolean;
  user: AuthUser;
}

// ---- Exams (Application/Exams/ExamRequest.cs, ExamResponse.cs, ExamListResponse.cs) ----

// 'Finished' is not sent by the backend yet (it currently has Draft, Published and Cancelled). The frontend is ready to
// show it as soon as the API returns it; see docs/Frontend_Pending_Backend.md.
export type ExamStatus = 'Draft' | 'Published' | 'Cancelled' | 'Finished';
export type ExamPhase = 'Upcoming' | 'Open' | 'Closed';

export interface Exam {
  id: string;
  title: string;
  description: string | null;
  startsAt: string; // ISO 8601, always UTC (+00:00) in responses
  durationMinutes: number;
  endsAt: string;
  status: ExamStatus;
  phase: ExamPhase;
  warningLimit: number; // set by the system, never sent by the client
  publishedAt: string | null;
}

export interface ExamPage {
  items: Exam[];
  page: number;
  pageSize: number;
  totalCount: number;
}

// startsAt must carry an explicit offset (Z or +hh:mm); the server converts it to UTC.
export interface ExamRequest {
  title: string;
  description: string | null;
  startsAt: string;
  durationMinutes: number;
}

// ---- Questions (Application/Exams/QuestionRequest.cs, QuestionResponse.cs) ----

// Code questions live on the backend like the others (QuestionRequest / QuestionResponse). TextQuestionType is what the
// text-based form and the Word import handle.
export type QuestionType = 'Mcq' | 'Essay' | 'Code';
export type TextQuestionType = 'Mcq' | 'Essay';

// CodeTestCaseResponse (instructor only: hidden tests included). The ids and positions are the server's; a request never sends them.
export interface CodeTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  weight: number;
  position: number;
}

// CodeTestCaseRequest: a missing isHidden means hidden and a missing weight means 1 on the server; the form always sends both.
export interface CodeTestCaseRequest {
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  weight: number;
}

export interface QuestionOption {
  id: string;
  text: string;
  isCorrect: boolean;
  position: number;
}

export interface Question {
  id: string;
  examId: string;
  type: QuestionType;
  text: string;
  marks: number | null; // null: not set yet (a Draft question only); never 0
  modelAnswer: string | null;
  position: number;
  options: QuestionOption[];
  // true for an MCQ with more than one correct option
  allowsMultipleAnswers?: boolean;
  // Code questions only; null (or absent) for Mcq and Essay. languages are the ids c, cpp, java, python, javascript.
  languages?: string[] | null;
  defaultLanguage?: string | null;
  autoCompletionEnabled?: boolean | null;
  starterCode?: string | null;
  timeLimitSeconds?: number | null;
  testCases?: CodeTestCase[] | null;
}

export interface QuestionList {
  items: Question[];
}

export interface QuestionOptionRequest {
  text: string;
  isCorrect: boolean;
}

export interface QuestionRequest {
  type: QuestionType;
  text: string;
  marks: number | null;
  modelAnswer: string | null;
  options: QuestionOptionRequest[];
  // Code questions only. An update replaces all of them, so an edit must send back what the server stored (starter code,
  // time limit, every test), not only what the form shows.
  languages?: string[];
  defaultLanguage?: string;
  autoCompletionEnabled?: boolean;
  starterCode?: string | null;
  timeLimitSeconds?: number | null;
  testCases?: CodeTestCaseRequest[];
}

// ---- Word import (Application/Exams/Import/QuestionImportModels.cs) ----

export type ImportSeverity = 'error' | 'warning';

// A problem found in the Word document. code is stable; message is the backend's English text. question is the number
// written in the document, line the position among its non-empty lines.
export interface ImportIssue {
  code: string;
  severity: ImportSeverity;
  message: string;
  question: number | null;
  line: number | null;
}

export interface ImportedOption {
  label: string; // A, B, C ...
  text: string;
  isCorrect: boolean;
}

export interface ImportedQuestion {
  number: number;
  line: number;
  type: TextQuestionType;
  text: string;
  marks: number;
  marksDefaulted: boolean;
  modelAnswer: string | null;
  options: ImportedOption[];
  issues: ImportIssue[];
}

// POST /api/questions/import/preview: nothing is saved.
export interface QuestionImportPreview {
  examTitle: string | null;
  defaultMarks: number;
  maxOptions: number;
  isValid: boolean;
  questions: ImportedQuestion[];
  issues: ImportIssue[];
}

// POST /api/exams/{examId}/questions/import: the reviewed questions, saved all or none.
export interface QuestionImportRequest {
  questions: QuestionRequest[];
}

// ---- Errors (RFC 9457 ProblemDetails with the backend's stable "code" extension) ----

export interface ProblemDetails {
  status?: number;
  title?: string;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

// ---- Administration (Application/Accounts/*.cs). Admin endpoints list and manage Students and Instructors only. ----

export type AccountStatus = 'Active' | 'Deactivated';
export type ManagedRole = 'Student' | 'Instructor';

// AccountSummaryResponse: one account in the list and in the detail view.
export interface AccountSummary {
  id: string;
  fullName: string;
  email: string;
  role: ManagedRole;
  accountStatus: AccountStatus;
  mustChangePassword: boolean;
  temporaryPasswordExpiresAt: string | null;
  isLockedOut: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  statusChangedAt: string | null;
  statusReason: string | null;
}

// AccountListResponse
export interface AccountPage {
  items: AccountSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
}

// GET /api/admin/accounts?role=&status=&page=&pageSize= (every value optional; pageSize 1-100, default 20)
export interface AccountListParams {
  role?: ManagedRole;
  search?: string; // part of the name or email, or an exact id (at most 200 characters)
  status?: AccountStatus;
  page?: number;
  pageSize?: number;
}

// POST /api/admin/instructors: exactly these two fields.
export interface CreateInstructorRequest {
  fullName: string;
  email: string;
}

// 201 body. The only time the temporary password is returned.
export interface CreateInstructorResponse {
  id: string;
  fullName: string;
  email: string;
  role: string;
  temporaryPassword: string;
  temporaryPasswordExpiresAt: string;
}

// 200 body of POST /api/admin/accounts/{id}/temporary-password. The only time the password is returned.
export interface TemporaryPasswordResponse {
  temporaryPassword: string;
  temporaryPasswordExpiresAt: string;
}

// ---- Subjects ("courses") and groups: AcademicsController / AcademicDtos.cs. Ids are GUID strings. ----

export type SubjectStatus = 'Active' | 'Archived';

// PersonResponse
export interface Person {
  id: string;
  fullName: string;
  email: string;
}

// SubjectSummaryResponse. responsibleInstructorId is null until one is set.
export interface SubjectSummary {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  instructorCount: number;
  studentCount: number;
  createdAt: string;
  academicYear: string | null;
  semester: string | null;
  status: SubjectStatus;
  updatedAt: string;
  archivedAt: string | null;
  responsibleInstructorId: string | null;
}

// SubjectDetailResponse (the instructors and students are the complete lists, not paged).
export interface SubjectDetail {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  createdAt: string;
  instructors: Person[];
  students: Person[];
  academicYear: string | null;
  semester: string | null;
  status: SubjectStatus;
  updatedAt: string;
  archivedAt: string | null;
  responsibleInstructor: Person | null;
}

// SubjectRequest. On an update a field left out keeps its value and an empty string clears it.
export interface SubjectRequest {
  name: string;
  code: string;
  description: string;
  academicYear: string;
  semester: string;
}

export interface SubjectListParams {
  search?: string;
  status?: SubjectStatus;
  page?: number;
  pageSize?: number;
}

export interface GroupListParams {
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface GroupSummary {
  id: string;
  name: string;
  subjectId: string | null;
  subjectName: string | null;
  instructorCount: number;
  studentCount: number;
  createdAt: string;
}

export interface GroupDetail {
  id: string;
  name: string;
  subjectId: string | null;
  subjectName: string | null;
  createdAt: string;
  instructors: Person[];
  students: Person[];
}

export interface GroupRequest {
  name: string;
  subjectId: string | null;
}

// MembersResult: ids that were already members are skipped, not an error.
export interface MembersResult {
  added: number;
  alreadyAssigned: number;
}

// PageResponse<T>
export interface PageResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

// ---- Instructor: DashboardController.cs / DashboardService.cs, and SubjectOptionResponse ----

// Exams by the status clients see: Published = not yet ended, Finished = published and ended.
export interface ExamStatusCounts {
  draft: number;
  published: number;
  finished: number;
  cancelled: number;
  total: number;
}

// DashboardExam: one of the instructor's next published exams. status and phase are the server's words.
export interface DashboardExam {
  id: string;
  title: string;
  subjectName: string | null;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  status: string;
  phase: ExamPhase;
}

// InstructorDashboardResponse (GET /api/instructor/dashboard)
export interface InstructorDashboard {
  exams: ExamStatusCounts;
  examsOpenNow: number;
  nextExams: DashboardExam[];
  attemptsInProgress: number;
  attemptsToGrade: number;
  answersToGrade: number;
  examsAwaitingRelease: number;
  examsReadyToRelease: number;
  pendingIncidents: number;
  unreadNotifications: number;
  serverNow: string;
}

// SubjectOptionResponse (GET /api/subjects): isResponsible is true for the course the instructor is responsible for,
// false where they are a co-instructor.
export interface SubjectOption {
  id: string;
  name: string;
  code: string | null;
  status: SubjectStatus;
  isResponsible: boolean | null;
}
