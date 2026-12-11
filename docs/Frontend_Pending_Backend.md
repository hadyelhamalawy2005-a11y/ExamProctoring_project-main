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
| Courses | Admin CRUD, archive, instructors and students now exist (section 6). Still missing for the frontend: exam counts per course, the Instructor's own course screens, and tying exams to a course in the exam form | Instructor assigned courses, exam step "Select course" |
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

## 6. Admin courses and groups (integrated)

The backend now has `AcademicsController` (a "course" on the screens is a "subject" in the API). The Admin screens
`/admin/courses` (Courses and Groups tabs), `/admin/courses/:id` and `/admin/groups/:id` use these endpoints, all Admin only:

- Subjects: `GET /api/admin/subjects?search=&status=&page=&pageSize=`, `GET|PUT|DELETE /api/admin/subjects/{id}`,
  `POST /api/admin/subjects`, `POST /api/admin/subjects/{id}/archive|restore`.
- Subject members: `POST /api/admin/subjects/{id}/instructors|students` (body `{ userIds }`),
  `DELETE /api/admin/subjects/{id}/instructors|students/{userId}`, `PUT /api/admin/subjects/{id}/responsible-instructor`
  (`{ instructorId, keepFormerAsCoInstructor }`).
- Groups: `GET|POST /api/admin/groups`, `GET|PUT|DELETE /api/admin/groups/{id}`, and the same member endpoints under
  `/api/admin/groups/{id}/instructors|students`.
- Member candidates: `GET /api/admin/accounts?role=&search=` (the existing accounts list).

Not integrated, because of what the API does or does not offer:

- The subject list returns `responsibleInstructorId` but no name; the responsible instructor's name is only shown on the
  detail screen (`responsibleInstructor`). A name in the list item would let the list show it.
- The subject detail returns every instructor and student in one response, unpaged. A very large course will make that
  response (and the page) large; a paged `GET /api/admin/subjects/{id}/students` for Admins would fix it (the existing
  `GET /api/subjects/{id}/students` is Instructor only).
- There is no search or filter inside a course's member lists, and no bulk "remove all".
- Adding members is one at a time from the account search, although the API accepts up to 500 ids. A bulk picker
  (or the Excel import, section 5.2) would use that.
- The groups list has no status filter and the group list item has no subject status.
- Deleting a course with exams is refused (`subject_in_use`); the screen offers Archive instead.
- Enrolment through Excel import, student identity data and the student-facing course screens are covered by the other
  sections of this document.

## 7. Instructor phase 1: dashboard, courses, groups and students (integrated, with gaps)

Integrated (Instructor only; the backend scopes every one of them to the signed-in instructor):

- `GET /api/instructor/dashboard` (home screen; one request replaces the three exam-list counts the page used before).
- `GET /api/subjects` (the instructor's courses), `GET /api/groups` (the instructor's groups, paged, search by name),
  `GET /api/groups/{id}`, `GET /api/subjects/{id}/students` (paged, search by name or email; 404 for a course that is
  not the instructor's), `GET /api/instructor/students` (paged, search by name or email).

Gaps (nothing was invented to cover them):

- `GET /api/subjects` returns only `id, name, code, status, isResponsible`. It is not paged, has no search and there is no
  instructor-readable subject detail, so the course page cannot show the description, academic year, semester or counts
  that an Admin sees. An instructor-readable `GET /api/subjects/{id}` (or the same fields on the list) would add them.
- `GET /api/groups/{id}` returns every instructor and student of the group in one unpaged response, with no search.
- The instructor's course page has no list of the groups of that course, and no exam count per course.
- The dashboard's `finished` count exists, but the exam list cannot filter by Finished yet (`VITE_FINISHED_STATUS`, section 4),
  so the Finished card is not a link until it can.
- Instructors can add and remove group students (`POST|DELETE /api/groups/{id}/students`). The frontend does not offer it
  yet, because phase 1 is read-only.
