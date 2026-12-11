// Code questions. They are stored by the backend like every other question (POST/PUT/DELETE /api/.../questions); the
// instructor's form edits this shape and utils/codeQuestion.ts converts it to and from the API.

export type CodeLanguageId = 'java' | 'c' | 'cpp' | 'python' | 'javascript';

export const CODE_LANGUAGES: readonly { id: CodeLanguageId; name: string }[] = [
  { id: 'java', name: 'Java' },
  { id: 'c', name: 'C' },
  { id: 'cpp', name: 'C++' },
  { id: 'python', name: 'Python' },
  { id: 'javascript', name: 'JavaScript' },
];

// The indentation the editor uses for each language. It follows the language and is not a setting anyone chooses.
export const INDENT_SIZES: Record<CodeLanguageId, number> = { c: 4, cpp: 4, java: 4, python: 4, javascript: 2 };

// The backend's limits (QuestionRequest.cs, CodeTestCase.cs, QuestionRequestValidator.cs).
export const CODE_LIMITS = {
  maxTests: 50,
  testInputMax: 20000,
  testOutputMax: 20000,
  weightMin: 1,
  weightMax: 100,
  timeLimitMin: 1,
  timeLimitMax: 20,
} as const;

// One test of a code question: the program's standard input and the expected standard output. A hidden test is never shown
// to students; a visible one may be shown as an example. Weight (1-100) is its share of the question's marks.
export interface CodeTest {
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  weight: number;
}

export interface CodeQuestion {
  id: string;
  text: string;
  marks: number | null; // null: not set yet (a Draft exam only)
  languages: CodeLanguageId[]; // what students may pick (at least one)
  defaultLanguage: CodeLanguageId;
  // Editor suggestions while the student types (words from the code and the language's keywords). It is not AI code
  // generation and it is not grading. The teacher decides; the student only sees the state.
  autoCompletionEnabled: boolean;
  tests: CodeTest[];
  // Not edited in the form (starter code is meant to be generated, the time limit has no control). They are kept as the
  // server returned them and sent back unchanged, because an update replaces the whole question. null on a new one: the
  // server then uses its own default time limit.
  timeLimitSeconds: number | null;
  starterCode: string | null;
  modelAnswer: string | null;
}

// What a student chose in the editor. Kept for the session only.
export interface EditorPreferences {
  language: CodeLanguageId;
}

export const emptyCodeQuestion = (id: string): CodeQuestion => ({
  id,
  text: '',
  marks: 1,
  languages: ['java', 'cpp', 'python'],
  defaultLanguage: 'python',
  autoCompletionEnabled: true,
  tests: [],
  timeLimitSeconds: null,
  starterCode: null,
  modelAnswer: null,
});

// Code questions that earlier versions kept in this browser only carry fewer fields, and call the autocomplete flag
// `autocomplete`. Read them into the current shape; they are offered for saving to the exam (local/examExtras.ts).
export function normalizeCodeQuestion(stored: Partial<CodeQuestion> & { autocomplete?: boolean }): CodeQuestion {
  const base = emptyCodeQuestion(stored.id ?? '');
  return {
    ...base,
    text: stored.text ?? base.text,
    marks: stored.marks === undefined ? base.marks : stored.marks,
    languages: stored.languages ?? base.languages,
    defaultLanguage: stored.defaultLanguage ?? base.defaultLanguage,
    autoCompletionEnabled: stored.autoCompletionEnabled ?? stored.autocomplete ?? base.autoCompletionEnabled,
  };
}

export type CodeQuestionProblem = 'text' | 'marks' | 'languages' | 'defaults';

// The rules the form and the migration both rely on: a text, every list has at least one entry, and the default is in its list.
// Marks are checked by the form with the same rules as the other questions (empty is allowed: not set yet).
export function validateCodeQuestion(question: CodeQuestion): CodeQuestionProblem[] {
  const problems: CodeQuestionProblem[] = [];
  if (!question.text.trim()) problems.push('text');
  if (question.marks !== null && !(question.marks > 0)) problems.push('marks');
  if (question.languages.length === 0) problems.push('languages');
  if (!question.languages.includes(question.defaultLanguage)) problems.push('defaults');
  return problems;
}
