# Frontend features waiting for the backend or an AI service

The React frontend shows these features, but they do not work end to end yet. None of them pretends to: nothing is
simulated, no fake data is shown, and no request is sent to an endpoint that does not exist.

## 1. Student accounts are created by an administrator, with identity documents

The public student sign-up page (`/register`, `POST /api/auth/register` from the web app) was removed from the frontend.
Student login is unchanged. The backend sign-up endpoint still exists and was not touched.

The Administrator screen **New student** (`/admin/students/new`, in the admin navigation and on the accounts screen) is
built. It asks for the full name, the email and identity documents:

- **National ID card:** a photo and the National ID number printed on it.
- **College ID card:** a photo and the college student ID printed on it.
- At least one complete pair (photo and number) is required; both may be given. A number without its photo, or a photo
  without its number, is refused. Photos must be JPG, PNG or WebP and at most 5 MB. These are convenience checks in the
  browser only; the backend must repeat every one of them.

**The backend has no student creation endpoint** (`AdminAccountsController` has only `POST /api/admin/instructors`, which is
JSON and has no document fields), so by default the form checks the input and says that nothing was created or uploaded.
It sends no request, shows no success and stores nothing. The identity images and numbers are kept in memory only (never in
localStorage or sessionStorage, never logged); preview URLs are released as soon as a file is replaced, removed or the page
closes. Create Instructor is unchanged.

### Backend work needed

`POST /api/admin/students`, Admin role only, `Content-Type: multipart/form-data`:

| Part | Type | Rule |
|---|---|---|
| `fullName` | text | required; same rules as `CreateInstructorRequest` |
| `email` | text | required; same rules; unique |
| `nationalIdNumber` | text | optional, but required together with `nationalIdImage` |
| `nationalIdImage` | file | optional, but required together with `nationalIdNumber` |
| `collegeStudentId` | text | optional, but required together with `collegeIdImage` |
| `collegeIdImage` | file | optional, but required together with `collegeStudentId` |

- At least one complete pair (`nationalIdNumber` with `nationalIdImage`, or `collegeStudentId` with `collegeIdImage`) must be
  present; both pairs are allowed. Otherwise `400` with field errors keyed by the part names above.
- The frontend sends a pair only when both of its parts are filled in, and sends no role.
- Validate each file on the server: allowed types by content (JPG, PNG, WebP), not by file name or the client's
  `Content-Type`; a size limit (the frontend uses 5 MB); reject empty or corrupt images. Validate the ID numbers' length and
  characters (the frontend allows at most 30 characters, no control characters, and does not assume a national format).
- Store the images securely (outside the web root or in protected storage, random file names, encrypted at rest where
  possible), and the numbers as sensitive data. Do not serve them publicly. Only authorized Admins may read them, through an
  authenticated and audited endpoint. Do not log their contents or the ID numbers.
- Response `201`: `{ id, fullName, email, role: "Student", temporaryPassword, temporaryPasswordExpiresAt }`. It must not
  contain the images, their paths or URLs, or the ID numbers. The account is `Active` and must change its temporary password
  at first sign-in. The role is set by the server from the endpoint.
- `409 duplicate_account` for an existing email. Consider also rejecting an ID number already used by another student.
- Create the account and store the documents atomically: if storing a document fails, no account is created.
- Rate-limit the endpoint and set a request-size limit for the multipart body.

To switch the screen on after the backend ships: build the frontend with `VITE_ADMIN_CREATE_STUDENT=true`. Keep it off
until then.

Optional later: an Admin screen to view a student's identity documents (not built, and not part of the creation response).

## 2. Auto-Completion setting of a code question

- Frontend property: `autoCompletionEnabled: boolean` (`src/types/code.ts`). It replaces the old `autocomplete` flag and the
  removed Evaluation option (`evaluation`). Questions saved earlier in the browser are read into the new shape.
- It controls the editor's own suggestions (CodeMirror: words from the code and the language's keywords). It is not AI
  code completion and it is not grading.
- Code questions are still stored in the browser only (`src/local/examExtras.ts`); no API field is sent.
- Future contract: a boolean `autoCompletionEnabled` on the code question resource, defaulting to `true`.

## 3. Starter code

The manual Starter Code field was removed. The form shows a note that starter code will be generated automatically.
Students currently start with an empty editor.

Needed: an AI service that returns starter code from the question text and the selected language, and a backend endpoint
that stores or serves it. The frontend has no generation call and no sample output.

## 4. Finished exam status

Frontend: `ExamStatus` includes `'Finished'`; the status badge, the Finished tab in Exam Management and the actions of a
finished exam (no publish, unpublish, cancel, delete or edit; an explanatory note) are in place. The browser clock is never
used to decide that an exam is finished.

Backend change needed to activate it:

1. `GET /api/exams` and `GET /api/exams/{id}` return `status: "Finished"` when the exam's scheduled end (`startsAt` plus
   `durationMinutes`) has passed. It should be derived or persisted by the server, not set by clients.
2. `GET /api/exams?status=Finished` is accepted as a filter. Today the backend rejects it ("Status must be Draft, Published
   or Cancelled.").
3. Decide how Finished relates to Cancelled (a cancelled exam should stay Cancelled) and to the existing `phase` value.

Until then the Finished tab is shown but never asks the server for it, and says that the server does not report finished
exams. When the backend is ready, build the frontend with `VITE_FINISHED_STATUS=true` so the tab sends
`status=Finished`. The Home page has no Finished card for the same reason.

## 5. Gap analysis against the full Examora scope (audited 2026-12-05)

The backend today has five controllers: `AuthController` (login, refresh, logout, change-password, me, register),
`AdminAccountsController` (accounts list/detail, create instructor, temporary password, deactivate, reactivate),
`ExamsController` (instructor exam CRUD, publish, unpublish, cancel), `QuestionsController` and `QuestionImportController`
(MCQ/Essay questions, Word import). The domain has only users, refresh tokens, exams, questions and options.
Everything below is therefore **not implemented in the backend**, and the frontend deliberately shows an
"unavailable" state for it rather than mock data. Each item lists the screen that is waiting.

| Area | Missing backend capability | Screen waiting |
|---|---|---|
| Courses | `courses` entity; CRUD, archive, instructor assignment, enrollment and exam counts (Admin); assigned-courses list/detail (Instructor); exams linked to a course (`courseId` on exam create/update) | Admin course management, Instructor assigned courses, exam step "Select course" |
| Students | `GET /api/admin/students` (list, search, filters, paging, masked national ID), details, `POST /api/admin/students` (see section 1), enrollment of an existing student in a course | Admin student management, course enrollment |
| Excel import | template download, upload+preview (`POST .../students/import/preview`), confirm, summary, history, error report. Must share the identity/duplicate rules of manual creation (the backend decides identity, never the browser) | Admin course > Import students |
| Instructor activation | email-link activation (`GET/POST /api/auth/activate` with token: new password; expired/invalid/used token codes) and resend-activation. Today `POST /api/admin/instructors` returns a temporary password instead of emailing a link | Activation page, Instructor management |
| Password recovery | `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` (no such endpoints; the forgot-password screen explains the admin-issued temporary password) | Forgot / reset password |
| Admin dashboard | totals of courses, exams, active exams, pending activations, recent imports, recent admin activity (an audit log). Only account totals exist (see below) | Admin dashboard |
| Student exams | list of exams of the student's enrolled courses with server time and eligibility, exam preparation/consent/system check, attempts (start, answers autosave, submit, status, server-side deadline), terminated/missed states, answer payloads that never include correct answers | Student dashboard, preparation, exam player |
| Results and grading | per-exam results, auto MCQ scoring, manual Essay/Coding grading with feedback, publish results, student result view (published only) | Instructor results, Student results |
| Coding questions | a `Code` question type, languages, auto-completion flag (section 2) and storage; today they live in the browser only | Question editor |
| AI proctoring | session start/status, violation event ingestion, warning policy, termination decision, evidence storage with authorised access, review status | Exam player, Instructor violations |
| Notifications | list, unread count, mark read / mark all read, deep-link target; no real-time channel exists, so polling would be used | Notification bell |

### Security finding

`POST /api/auth/register` is still `[AllowAnonymous]` in `AuthController` and creates Student accounts. The frontend
no longer links to or routes to registration, but anyone can still call the API directly. If student accounts must be
created only by an Admin, this endpoint should be removed or restricted by the backend.

### What the frontend already integrates

Login, refresh, logout, forced password change, profile (`/api/auth/*`); Admin accounts list/detail/deactivate/
reactivate/temporary password and create instructor; instructor exam CRUD, publish/unpublish/cancel; MCQ/Essay
questions with nullable marks; Word import; and the Admin dashboard, which shows real totals read from
`GET /api/admin/accounts` (`totalCount` for each role and for Deactivated accounts).

### 5.1 Student list: what the backend would need to add for the full Student Management page

The Students page (`/admin/students`) uses `GET /api/admin/accounts?role=Student&status=&page=&pageSize=` and shows name,
email, status, lockout, must-change-password and last sign-in. The list cannot yet offer:

- **Search** by name, email or ID: add a `search` query parameter to `GET /api/admin/accounts` (or a dedicated students endpoint).
- **National ID / College ID**, masked (for example the last 4 characters only), and the Admin-only audited access to the
  document images described in section 1.
- **Course enrolment** per student (needs the courses entity, section 5).

### 5.2 Excel student import (not in the backend)

The Students page shows the import as unavailable: the button is disabled and no file can be chosen. Proposed contract,
sharing one set of identity and duplicate rules with `POST /api/admin/students` (the backend decides who is the same student):

1. `GET /api/admin/students/import/template`: the `.xlsx` template with the columns Student Name, Academic ID, National ID (and Email if required).
2. `POST /api/admin/courses/{courseId}/students/import/preview` (multipart, `.xlsx`, size limit): nothing is saved. Response:
   `importId`, totals (rows, newStudents, existingStudents, newEnrollments, alreadyEnrolled, invalid, conflicts, duplicates) and per-row
   status with an error code and message, with National IDs masked.
3. `POST /api/admin/students/import/{importId}/confirm`: creates only valid rows, reuses existing accounts and creates only the missing
   enrolments. Response: accountsCreated, accountsReused, enrollmentsCreated, alreadyEnrolled, skipped, failed, and delivery status of any notification.
4. `GET /api/admin/students/imports` (history) and `GET /api/admin/students/imports/{importId}/errors` (error report download).

Because the files include National IDs, the backend must validate and store them securely and audit access, as in section 1.

## 6. Admin courses (the backend has no courses at all)

Audited 2026-12-05: there is no course entity, controller, DTO, migration or test in the backend, and no course data in the
OpenAPI output. `/admin/courses` therefore shows "Not available yet" and the three needs below; it requests nothing, lists
nothing and offers no create, edit, archive, assign or enrol action. (The "subject" shown on exams is a fixed list kept in the
browser, `frontend/src/data/subjects.ts`. It is not a course.)

Endpoints the page is waiting for (Admin only unless stated; Problem Details errors as everywhere else):

| Operation | Request | Response / rules |
|---|---|---|
| List | `GET /api/admin/courses?search=&status=&academicYear=&semester=&instructorId=&page=&pageSize=` | `{ items: CourseSummary[], page, pageSize, totalCount }` |
| Detail | `GET /api/admin/courses/{id}` | `CourseSummary` plus the assigned instructor |
| Create | `POST /api/admin/courses` `{ code, name, academicYear, semester, description?, instructorId? }` | 201 `CourseSummary`; 400 field errors; 409 `duplicate_course` for an existing code in the same year and semester |
| Edit | `PUT /api/admin/courses/{id}` same body | 200 `CourseSummary`; 404; 409 |
| Archive / restore | `POST /api/admin/courses/{id}/archive` and `/restore` | 204; 409 `course_status_unchanged`; archiving must not delete exams or enrolments |
| Assign instructor | `PUT /api/admin/courses/{id}/instructor` `{ instructorId }` (or null to unassign) | 204; 400 when the account is not an active Instructor |
| Enrolled students | `GET /api/admin/courses/{id}/students?page=&pageSize=`, `POST .../students` `{ studentId }`, `DELETE .../students/{studentId}` | enrolling an existing student must reuse the account and only add the enrolment; 409 `already_enrolled` |

`CourseSummary` = `{ id, code, name, description, academicYear, semester, status: "Active" | "Archived", instructor: { id, fullName } | null, studentCount, examCount, createdAt }`.

An instructor's own list (`GET /api/courses/mine`) and `courseId` on exams (create, update and list filter) are also needed
before exams can be tied to courses and shown to enrolled students only.
