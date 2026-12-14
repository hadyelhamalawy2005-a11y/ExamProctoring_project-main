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
  // True while a student still signs in with the initial password (their National ID): recommend a change, block nothing.
  usesInitialPassword: boolean;
  user: AuthUser;
}

// GET /api/auth/me: the caller's own account.
export interface MeResponse extends AuthUser {
  mustChangePassword: boolean;
  usesInitialPassword: boolean;
  emailConfirmed: boolean;
}

// 201 body of POST /api/auth/register (student sign-up). Never a password or a token: the student signs in after.
export interface RegisterStudentResponse {
  id: string;
  fullName: string;
  email: string;
  role: Role;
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
  // Additive fields of the current API (PUT /api/exams/{id}/settings). Null when not set.
  subjectId?: string | null;
  subjectName?: string | null;
  plannedTotalMarks?: number | null;
  instructions?: string | null;
  passMarkPercent?: number | null;
  randomizeQuestions?: boolean;
  randomizeOptions?: boolean;
  allowBackNavigation?: boolean;
  assignSubjectStudents?: boolean;
  accessMode?: ExamAccessMode;
  creationMethod?: string;
  resultsPublishedAt?: string | null;
  requireIdentityVerification?: boolean;
}

// How a published exam reaches students. New exams are always CourseEnrollment (set by publishing); the other three
// are kept for exams published before Phase 12.
export type ExamAccessMode = 'CourseEnrollment' | 'SpecificStudents' | 'SpecificGroups' | 'AllActiveStudents';

// PUT /api/exams/{id}/settings is a full replacement: a missing boolean becomes false/false/true/false.
export interface ExamSettingsRequest {
  subjectId?: string | null;
  plannedTotalMarks?: number | null;
  instructions?: string | null;
  passMarkPercent?: number | null;
  randomizeQuestions?: boolean;
  randomizeOptions?: boolean;
  allowBackNavigation?: boolean;
  requireIdentityVerification?: boolean;
  creationMethod?: string | null;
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

// PendingActivation (Phase 10/11): an instructor or student who has not set a password yet (activation link emailed).
export type AccountStatus = 'Active' | 'Deactivated' | 'PendingActivation';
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

// POST /api/admin/instructors: fullName, email and optionally up to 50 course ids. No password is created or returned;
// the instructor activates the account through the emailed link (email is off on staging, so this cannot complete there).
export interface CreateInstructorRequest {
  fullName: string;
  email: string;
  courseIds?: string[];
}

// 201 body of POST /api/admin/instructors (Phase 10).
export interface CreateInstructorResponse {
  id: string;
  fullName: string;
  email: string;
  role: string;
  accountStatus: AccountStatus;
  activationLinkExpiresAt: string;
  courseIds: string[];
}

// POST /api/admin/students: multipart/form-data. The email is built by the server as {academicId}@{university domain}.
export interface CreateStudentRequest {
  fullName: string;
  academicId: string;
  nationalIdNumber: string;
  nationalIdImage?: File | null;
  collegeStudentId?: string;
  collegeIdImage?: File | null;
  subjectId?: string | null;
}

// 201 body of POST /api/admin/students (Phase 11). initialPassword says how the student gets the first one:
// 'national_id' (sign in with the National ID) or 'activation_link' (a single-use link was emailed).
export interface CreateStudentResponse {
  id: string;
  fullName: string;
  email: string;
  role: string;
  academicId: string;
  accountStatus: AccountStatus;
  initialPassword: 'national_id' | 'activation_link' | string;
  subjectId: string | null;
}

// 202 body of the password-reset and activation-email routes: a message and when the link stops working. No token,
// no link and no password is ever returned.
export interface EmailLinkResponse {
  message: string;
  linkExpiresAt: string;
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

// ==================== Student exams and attempts (Application/Attempts/AttemptDtos.cs) ====================

export type StudentExamFilter = 'all' | 'upcoming' | 'available' | 'completed' | 'missed' | 'terminated';

// StudentAttemptSummary: the student's single attempt, once it exists.
export interface StudentAttemptSummary {
  id: string;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
}

// StudentExamResponse. instructions, proctoringConsentGiven and identityVerifiedUntil come with the details only.
export interface StudentExam {
  id: string;
  title: string;
  description: string | null;
  subjectName: string | null;
  startsAt: string;
  durationMinutes: number;
  endsAt: string;
  phase: ExamPhase;
  status: ExamStatus;
  questionCount: number;
  totalMarks: number;
  allowBackNavigation: boolean;
  attempt: StudentAttemptSummary | null;
  // True while the exam is open and not submitted: starting again resumes the same attempt.
  canStart: boolean;
  // True once the instructor released the results and the student has an attempt.
  resultAvailable: boolean;
  instructions?: string | null;
  proctoringConsentGiven?: boolean | null;
  requiresIdentityVerification?: boolean;
  identityVerifiedUntil?: string | null;
}

export interface StudentExamPage {
  items: StudentExam[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export type AttemptStatus = 'InProgress' | 'Submitted' | 'AutoSubmitted' | 'Terminated';
export type GradingStatus = 'NotGraded' | 'Pending' | 'Graded';

export interface StudentOption {
  id: string;
  text: string;
}

export interface StudentAnswer {
  selectedOptionIds: string[];
  text: string | null;
  code: string | null;
  language: string | null;
  revision: number;
  savedAt: string;
}

// StudentQuestionView: never correct options, model answers or hidden tests.
export interface StudentQuestion {
  id: string;
  position: number;
  type: QuestionType;
  text: string;
  marks: number;
  allowsMultipleAnswers: boolean;
  options: StudentOption[];
  // With back navigation off, questions before the furthest one reached can no longer be changed.
  locked: boolean;
  answer: StudentAnswer | null;
  languages?: string[] | null;
  defaultLanguage?: string | null;
  autoCompletionEnabled?: boolean | null;
  starterCode?: string | null;
  timeLimitSeconds?: number | null;
  exampleTests?: Array<{ input: string; expectedOutput: string }> | null;
}

export interface StudentAttempt {
  id: string;
  examId: string;
  examTitle: string;
  instructions: string | null;
  status: AttemptStatus;
  startedAt: string;
  deadline: string;
  serverNow: string;
  remainingSeconds: number;
  submittedAt: string | null;
  allowBackNavigation: boolean;
  currentPosition: number;
  questions: StudentQuestion[];
  warningCount: number;
  warningLimit: number;
  heartbeatIntervalSeconds: number;
}

// GET /api/attempts/{id}/time, PUT /progress and POST /submit share this shape.
export interface AttemptTime {
  attemptId: string;
  status: AttemptStatus;
  serverNow: string;
  deadline: string;
  remainingSeconds: number;
  submittedAt: string | null;
  // Submit response only: true when the result can be read now.
  resultAvailable?: boolean | null;
}

export interface SaveAnswerRequest {
  selectedOptionIds?: string[] | null;
  text?: string | null;
  code?: string | null;
  language?: string | null;
  revision?: number | null;
}

export interface SaveAnswerResponse {
  questionId: string;
  revision: number;
  savedAt: string;
  // true when a save with a lower revision arrived after a newer one and was ignored.
  stale: boolean;
  remainingSeconds: number;
}

// POST /api/exams/{id}/consent
export interface ConsentResponse {
  examId: string;
  consentedAt: string;
}

// POST /api/attempts/{id}/events and /heartbeat
export type ProctoringEventType =
  | 'TabOrWindowSwitch'
  | 'FullscreenExit'
  | 'CopyPasteAttempt'
  | 'ContextMenuAttempt'
  | 'ScreenshotKeyPressed'
  | 'NoFaceDetected'
  | 'MultipleFacesDetected'
  | 'LookingAway'
  | 'VoiceDetected'
  | 'CameraOrMicLost'
  | 'PhoneDetected'
  | 'SpoofSuspected';

export interface ProctoringState {
  attemptId: string;
  warningCount: number;
  warningLimit: number;
  terminated: boolean;
  status: AttemptStatus;
  serverNow: string;
  remainingSeconds: number;
}

// POST /api/attempts/{id}/answers/{questionId}/run: the visible tests only.
export interface StudentCodeRun {
  questionId: string;
  language: string;
  passed: number;
  total: number;
  tests: Array<{
    position: number;
    input: string;
    expectedOutput: string;
    actualOutput: string | null;
    passed: boolean;
    outcome: string;
    error: string | null;
    timeSeconds: number | null;
  }>;
}

// ==================== Student results (Application/Grading/GradingDtos.cs) ====================

export interface StudentResultSummary {
  attemptId: string;
  examId: string;
  examTitle: string;
  subjectName: string | null;
  submittedAt: string | null;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean | null; // null when the exam has no pass mark
  releasedAt: string;
  releaseMode: string; // always 'released'
}

export interface StudentResultQuestion {
  position: number;
  questionId: string;
  type: QuestionType;
  text: string;
  marks: number;
  awardedMarks: number;
  feedback: string | null;
  selectedOptionIds: string[];
  textAnswer: string | null;
  code: string | null;
  language: string | null;
}

export interface StudentResult {
  summary: StudentResultSummary;
  questions: StudentResultQuestion[];
}

// GET /api/me/performance
export interface StudentPerformance {
  official: {
    results: number;
    averagePercent: number | null;
    bestPercent: number | null;
    latestPercent: number | null;
    recentChange: number | null;
    passed: number;
    withPassMark: number;
  };
  timeline: Array<{
    attemptId: string;
    examId: string;
    examTitle: string;
    subjectName: string | null;
    date: string;
    percent: number;
    passed: boolean | null;
    releaseMode: string;
  }>;
  bySubject: Array<{ subjectName: string; results: number; averagePercent: number | null; bestPercent: number | null; latestPercent: number | null }>;
  missedExams: number;
  serverNow: string;
  practice: {
    practiceExams: number;
    attempts: number;
    averagePercent: number | null;
    bestPercent: number | null;
    latestPercent: number | null;
    recent: Array<{ attemptId: string; practiceExamId: string; title: string; submittedAt: string; percent: number }>;
  };
}

// GET /api/me/face and /api/admin/accounts/{id}/face
export interface FaceStatus {
  registered: boolean;
  registeredAt: string | null;
  serviceEnabled: boolean;
  registeredBySelf?: boolean | null;
  qualityScore?: number | null;
  livenessScore?: number | null;
  model?: string | null;
}

// ==================== Notifications (Application/Notifications) ====================

export type NotificationType = 'exam_published' | 'exam_cancelled' | 'results_released' | 'attempt_terminated' | 'grading_needed' | 'proctoring_alert';

export interface Notification {
  id: string;
  type: NotificationType | string;
  title: string;
  body: string;
  examId: string | null;
  attemptId: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationPage {
  items: Notification[];
  page: number;
  pageSize: number;
  totalCount: number;
  unreadCount: number;
}

// ==================== Instructor: grading, reports, proctoring (GradingDtos.cs, ProctoringDtos.cs) ====================

export interface InstructorAttemptSummary {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  status: AttemptStatus;
  gradingStatus: GradingStatus;
  startedAt: string;
  submittedAt: string | null;
  totalScore: number | null;
  maxScore: number;
  answersToGrade: number;
}

export interface InstructorAttemptList {
  examId: string;
  examTitle: string;
  resultsReleasedAt: string | null;
  items: InstructorAttemptSummary[];
}

export interface ReviewOption {
  id: string;
  text: string;
  isCorrect: boolean;
  selected: boolean;
}

export interface ReviewAnswer {
  questionId: string;
  position: number;
  type: QuestionType;
  text: string;
  marks: number;
  modelAnswer: string | null;
  options: ReviewOption[];
  selectedOptionIds: string[];
  textAnswer: string | null;
  code: string | null;
  language: string | null;
  autoScore: number | null;
  awardedMarks: number | null;
  feedback: string | null;
  tests: Array<{ input: string; expectedOutput: string; isHidden: boolean; weight: number; passed?: boolean | null; actualOutput?: string | null }>;
  codeGradingStatus?: string | null;
  codeTestsPassed?: number | null;
  codeTestsTotal?: number | null;
}

export interface AttemptReview {
  attempt: InstructorAttemptSummary;
  examId: string;
  examTitle: string;
  answers: ReviewAnswer[];
}

export interface MarkAnswerResponse {
  attemptId: string;
  questionId: string;
  awardedMarks: number;
  feedback: string | null;
  gradingStatus: GradingStatus;
  totalScore: number | null;
}

export interface ResultsReleaseResponse {
  examId: string;
  resultsReleasedAt: string;
  releasedAttempts: number;
}

export interface ExamReport {
  examId: string;
  title: string;
  status: ExamStatus;
  startsAt: string;
  endsAt: string;
  maxScore: number;
  passMarkPercent: number | null;
  eligibleStudents: number;
  attempts: number;
  inProgress: number;
  submitted: number;
  graded: number;
  averageScore: number | null;
  highestScore: number | null;
  lowestScore: number | null;
  passed: number | null;
  resultsReleasedAt: string | null;
  questions: Array<{
    questionId: string;
    position: number;
    type: QuestionType;
    text: string;
    marks: number;
    answered: number;
    averageMarks: number | null;
    fullMarks: number;
  }>;
}

export type IncidentDecision = 'Pending' | 'Dismissed' | 'Confirmed';

export interface Incident {
  id: string;
  attemptId: string;
  examId: string;
  studentId: string;
  studentName: string;
  type: ProctoringEventType | string;
  source: 'Browser' | 'Server' | string;
  occurredAt: string | null;
  receivedAt: string;
  weight: number;
  countedAsWarning: boolean;
  details: string | null;
  decision: IncidentDecision;
  decidedAt: string | null;
  decisionNote: string | null;
  confidence: number | null;
  evidenceReference: string | null;
}

export interface IncidentPage {
  items: Incident[];
  page: number;
  pageSize: number;
  totalCount: number;
}

// ==================== Dashboards (Dashboards/DashboardService.cs) ====================

export interface StudentDashboard {
  upcomingExams: number;
  availableExams: number;
  completedExams: number;
  nextExams: StudentExam[];
  resultsReleased: number;
  averagePercent: number | null;
  resultsPassed: number;
  unreadNotifications: number;
  serverNow: string;
  missedExams: number;
  terminatedExams: number;
}

export interface AdminDashboard {
  users: Array<{ role: string; total: number; active: number; deactivated: number; pendingActivation: number }>;
  exams: { draft: number; published: number; finished: number; cancelled: number; total: number };
  examsOpenNow: number;
  attemptsInProgress: number;
  subjects: number;
  groups: number;
  pendingIncidents: number;
  serverNow: string;
}

// GET /api/ai/status
export interface AiStatus {
  starterCode: { enabled: boolean; provider: string; model: string | null };
}
