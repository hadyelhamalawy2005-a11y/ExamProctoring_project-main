import type { CodeTestCaseRequest, Question, QuestionRequest } from '../types/api';
import { CODE_LANGUAGES, CODE_LIMITS, emptyCodeQuestion, type CodeLanguageId, type CodeQuestion, type CodeTest } from '../types/code';

const isLanguage = (id: string): id is CodeLanguageId => CODE_LANGUAGES.some((language) => language.id === id);

// A code question as the server returned it (Question with type "Code"), in the form's shape. Languages the app does not
// know are dropped (the server only stores known ones); every test is kept, hidden ones included (this is the instructor's data).
export function codeQuestionFromServer(question: Question): CodeQuestion {
  const base = emptyCodeQuestion(question.id);
  const languages = (question.languages ?? []).filter(isLanguage);
  const defaultLanguage = question.defaultLanguage && isLanguage(question.defaultLanguage) ? question.defaultLanguage : (languages[0] ?? base.defaultLanguage);
  return {
    id: question.id,
    text: question.text,
    marks: question.marks,
    languages,
    defaultLanguage,
    autoCompletionEnabled: question.autoCompletionEnabled ?? true,
    tests: (question.testCases ?? []).map((test) => ({ input: test.input, expectedOutput: test.expectedOutput, isHidden: test.isHidden, weight: test.weight })),
    timeLimitSeconds: question.timeLimitSeconds ?? null,
    starterCode: question.starterCode ?? null,
    modelAnswer: question.modelAnswer,
  };
}

// POST / PUT body of a code question. Everything the server replaces on an update is sent: the languages, the default, the
// auto-completion flag, the starter code and the time limit as stored, and every test (ids and positions are the server's).
export function codeQuestionToRequest(question: CodeQuestion): QuestionRequest {
  return {
    type: 'Code',
    text: question.text.trim(),
    marks: question.marks,
    modelAnswer: question.modelAnswer,
    options: [],
    languages: question.languages,
    defaultLanguage: question.defaultLanguage,
    autoCompletionEnabled: question.autoCompletionEnabled,
    starterCode: question.starterCode,
    timeLimitSeconds: question.timeLimitSeconds,
    testCases: question.tests.map((test): CodeTestCaseRequest => ({ input: test.input, expectedOutput: test.expectedOutput, isHidden: test.isHidden, weight: test.weight })),
  };
}

// The request that stores a question again with other marks (the marks planner). A code question keeps its whole code setup.
export function questionToRequest(question: Question, marks: number | null = question.marks): QuestionRequest {
  if (question.type === 'Code') return codeQuestionToRequest({ ...codeQuestionFromServer(question), marks });
  return {
    type: question.type,
    text: question.text,
    marks,
    modelAnswer: question.modelAnswer,
    options: question.options.map((option) => ({ text: option.text, isCorrect: option.isCorrect })),
  };
}

export type TestProblem = { input?: 'inputLong'; expected?: 'expectedRequired' | 'expectedLong'; weight?: 'weight' };

// Checks one test with the backend's rules (input and expected output at most 20000 characters, weight a whole number from 1 to
// 100). The expected output may be empty or only whitespace (the program is then expected to print nothing; the server only
// rejects a missing value, and compares output ignoring trailing whitespace), so only null or undefined is refused. Nothing is
// trimmed here: the text is sent exactly as typed. `weight` is the text typed.
export function validateTest(test: Omit<CodeTest, 'weight'> & { weight: string }): TestProblem {
  const problem: TestProblem = {};
  if (test.input.length > CODE_LIMITS.testInputMax) problem.input = 'inputLong';
  const expected = test.expectedOutput as string | null | undefined;
  if (expected === null || expected === undefined) problem.expected = 'expectedRequired';
  else if (expected.length > CODE_LIMITS.testOutputMax) problem.expected = 'expectedLong';
  const weight = test.weight.trim();
  if (!/^\d+$/.test(weight) || Number(weight) < CODE_LIMITS.weightMin || Number(weight) > CODE_LIMITS.weightMax) problem.weight = 'weight';
  return problem;
}
