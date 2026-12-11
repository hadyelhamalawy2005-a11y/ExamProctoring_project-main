# Code questions are stored by the backend (integrated, instructor side)

The instructor screens no longer keep code questions in the browser. They use the same question endpoints as MCQ and Essay:
`GET /api/exams/{id}/questions`, `POST /api/exams/{id}/questions`, `PUT /api/questions/{id}`, `DELETE /api/questions/{id}`.

| Form field | JSON field (request and response) | Notes |
|---|---|---|
| Question text | `text` | required, at most the question text limit |
| Marks | `marks` | empty = `null` (Draft only); otherwise greater than 0, at most 9999.99, 2 decimals |
| Allowed languages | `languages` | `c`, `cpp`, `java`, `python`, `javascript`; at least one, no repeats |
| Default language | `defaultLanguage` | one of `languages` |
| Auto-Completion switch | `autoCompletionEnabled` | |
| (no control) starter code | `starterCode` | not edited; sent back as the server returned it, because a `PUT` replaces it |
| (no control) time limit | `timeLimitSeconds` | `null` on a new question (the server's default, 1-20 s applies); sent back unchanged on an edit |
| Tests | `testCases[]` = `{ input, expectedOutput, isHidden, weight }` | at most 50; input and expected output at most 20000 characters; weight a whole number 1-100; new tests are hidden. The ids and positions in the response are never sent |

A `PUT` replaces the whole question, its starter code and its tests. Every edit and every marks-planner save therefore sends all of
them again. An expected output may be empty or only whitespace (the server rejects only `null`; it compares output ignoring trailing
whitespace on each line and trailing blank lines). The form sends it exactly as typed and never trims it.

Code questions an earlier version kept in `localStorage` (`examExtras.<examId>`) are not read as questions any more. The exam page
offers "Save them to the exam", which posts the questions one after the other and forgets each browser copy only after the server
accepted it. A failed or untried question stays in the browser and is offered again ("Try saving the rest"); one already saved is never
sent again. A 400 (that question is invalid) does not stop the others; any other failure stops the run. The run is guarded against
repeated clicks in the tab, and by a Web Lock per exam where the browser has `navigator.locks` (it reads the stored list again, so a
second tab finds nothing left to send). For an exam that can no longer be changed, or any time, "Download a copy (JSON)" saves what is
still only in the browser; nothing is removed by it.

**Remaining duplicate risk (needs the backend):** if a POST succeeds on the server but its answer never reaches the page (network
cut, tab closed), the copy stays in the browser and saving again creates a second question. The frontend cannot tell, and comparing
question texts would be a guess, so it does not try. Ruling it out needs an idempotency key or a client-supplied id on
`POST /api/exams/{id}/questions`.

Instructor code execution: `api/codeExecution.ts` has `GET /api/code-execution/status` and `POST /api/questions/{id}/run` (instructor
only; returns every test, hidden ones included). No screen offers "Run" yet. When one does, it must check `enabled` first.

Not done (needs the student phase): the student answer, run and submit endpoints. Nothing in the frontend sends an instructor
`QuestionResponse` (with hidden tests, starter code or model answers) to a student screen; the preview shows only the editor.

Note: `docs/Frontend_Pending_Backend.md` still describes code questions as browser-only (sections 2 and 5). That file is outside
`frontend/`, which this task was not allowed to change, so it is out of date until someone updates it from this note.
