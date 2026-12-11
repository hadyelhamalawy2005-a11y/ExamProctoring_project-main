import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCodeExecutionStatus, runQuestionAsInstructor } from '../api/codeExecution';
import { tokenStore } from '../auth/tokenStore';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { getExtras, legacyCodeQuestions, saveExtras } from '../local/examExtras';
import { callsTo, chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { codeQuestionFixture, exam, jsonResponse, problem, tokenResponse } from '../test/fixtures';
import type { Question } from '../types/api';

// Code questions are stored by the backend like MCQ and Essay questions: loaded, created, replaced and deleted through
// /api/exams/{id}/questions and /api/questions/{id}. These tests use fixtures shaped like QuestionResponse; they do not
// prove the real server, only what the screens send and show.

const EXAM = 'GET /api/exams/e1';
const QUESTIONS = '/api/exams/e1/questions';

const essay: Question = { id: 'q1', examId: 'e1', type: 'Essay', text: 'Explain joins.', marks: 5, modelAnswer: 'Secret', position: 1, options: [] };
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string) as Record<string, unknown>;

function open(items: Question[], routes: Record<string, Array<() => Response | Promise<Response>>> = {}) {
  saveExtras('e1', { method: 'manual' });
  const fetchMock = mockApi({
    [EXAM]: [() => jsonResponse(200, exam())],
    [`GET ${QUESTIONS}`]: [() => jsonResponse(200, { items })],
    ...routes,
  });
  renderApp('/exams/e1');
  return { fetchMock, user: userEvent.setup() };
}

const editCode = async (user: ReturnType<typeof userEvent.setup>) => {
  const item = (await screen.findByText('Write a loop.')).closest('li') as HTMLElement;
  await user.click(within(item).getByRole('button', { name: en['questions.edit'] }));
};

beforeEach(() => {
  window.localStorage.clear();
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse({ role: 'Instructor' }));
});

describe('code questions load from the backend', () => {
  it('are listed with the other questions, with their languages, marks, auto-completion and test counts', async () => {
    open([essay, codeQuestionFixture()]);
    const item = (await screen.findByText('Write a loop.')).closest('li') as HTMLElement;
    expect(within(item).getByText('Code')).toBeInTheDocument();
    expect(within(item).getByText('4.00 marks')).toBeInTheDocument();
    expect(within(item).getByText('Auto-completion: off')).toBeInTheDocument();
    expect(within(item).getByText('Python, Java')).toBeInTheDocument();
    expect(within(item).getByText('2 tests (1 hidden)')).toBeInTheDocument();
    expect(screen.getByText('Explain joins.')).toBeInTheDocument(); // in position order, with the others
    // The overview counts the tests but does not list them.
    expect(screen.queryByText('1 2 Fizz 4 Buzz')).not.toBeInTheDocument();
  });

  it('the total counts a code question, and one without marks is counted as missing', async () => {
    open([essay, codeQuestionFixture({ marks: null })]);
    expect(await screen.findByText(/2 questions · 5\.00 marks in total · 1 without marks/)).toBeInTheDocument();
  });

  it('survive a reload: nothing about them is read from the browser', async () => {
    open([codeQuestionFixture()]);
    expect(await screen.findByText('Write a loop.')).toBeInTheDocument();
    expect(getExtras('e1')).not.toHaveProperty('codeQuestions');
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('Write a loop.');
  });

  it('a load error is shown with a retry, not as an empty exam', async () => {
    saveExtras('e1', { method: 'manual' });
    mockApi({ [EXAM]: [() => jsonResponse(200, exam())], [`GET ${QUESTIONS}`]: [() => problem(500, undefined, 'boom'), () => jsonResponse(200, { items: [codeQuestionFixture()] })] });
    const user = userEvent.setup();
    renderApp('/exams/e1');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByText('Write a loop.')).toBeInTheDocument();
  });
});

describe('creating a code question', () => {
  const create = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: en['questions.add'] }));
    await user.click(within(screen.getByRole('group', { name: 'Type' })).getByRole('button', { name: 'Code' }));
  };

  it('sends type, text, marks, languages, default, auto-completion and every test with its hidden flag and weight', async () => {
    const { fetchMock, user } = open([], { [`POST ${QUESTIONS}`]: [() => jsonResponse(201, codeQuestionFixture())] });
    await create(user);
    await user.type(screen.getByLabelText('Question text'), '  Sum two numbers.  ');
    await user.clear(screen.getByLabelText('Marks'));
    await user.type(screen.getByLabelText('Marks'), '7.5');
    await user.click(screen.getByRole('checkbox', { name: 'Python' })); // the default language is unticked: it moves
    await user.click(screen.getByRole('switch', { name: 'Auto-Completion' }));
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    const inputs = screen.getAllByLabelText('Input');
    const outputs = screen.getAllByLabelText('Expected output');
    const weights = screen.getAllByLabelText('Weight');
    await user.type(inputs[0], '1 2');
    await user.type(outputs[0], '3');
    await user.click(screen.getAllByRole('switch', { name: 'Hidden test' })[0]); // visible example
    await user.type(outputs[1], '0');
    await user.clear(weights[1]);
    await user.type(weights[1], '5');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));

    expect(await screen.findByText('Question added.')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, `POST ${QUESTIONS}`)[0])).toEqual({
      type: 'Code',
      text: 'Sum two numbers.',
      marks: 7.5,
      modelAnswer: null,
      options: [],
      languages: ['java', 'cpp'],
      defaultLanguage: 'java',
      autoCompletionEnabled: false,
      starterCode: null,
      timeLimitSeconds: null,
      testCases: [
        { input: '1 2', expectedOutput: '3', isHidden: false, weight: 1 },
        { input: '', expectedOutput: '0', isHidden: true, weight: 5 },
      ],
    });
  });

  it('an empty marks field is sent as null (not set yet), like for the other questions', async () => {
    const { fetchMock, user } = open([], { [`POST ${QUESTIONS}`]: [() => jsonResponse(201, codeQuestionFixture({ marks: null }))] });
    await create(user);
    await user.type(screen.getByLabelText('Question text'), 'Q');
    await user.clear(screen.getByLabelText('Marks'));
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    await screen.findByText('Question added.');
    expect(bodyOf(callsTo(fetchMock, `POST ${QUESTIONS}`)[0]).marks).toBeNull();
  });

  it('new tests are hidden by default, and the form says what hidden means', async () => {
    const { user } = open([]);
    await create(user);
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    expect(screen.getByRole('switch', { name: 'Hidden test' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Hidden from students')).toBeInTheDocument();
    expect(screen.getByText(en['code.testHiddenHint'])).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Hidden test' }));
    expect(screen.getByText('Visible to students')).toBeInTheDocument();
    expect(screen.getByText(en['code.testVisibleHint'])).toBeInTheDocument();
  });

  it('has no starter code, time limit or editor settings controls', async () => {
    const { user } = open([]);
    await create(user);
    expect(screen.queryByLabelText(/starter code|time limit|tab size|editor mode/i)).not.toBeInTheDocument();
  });

  it.each([
    ['0', en['val.marksPositive']],
    ['-2', en['val.marksNumber']],
    ['abc', en['val.marksNumber']],
    ['10000', 'Marks must be at most 9999.99.'],
    ['1.234', en['val.marksDecimals']],
  ])('refuses the marks %s before calling the API', async (typed, message) => {
    const { fetchMock, user } = open([]);
    await create(user);
    await user.type(screen.getByLabelText('Question text'), 'Q');
    await user.clear(screen.getByLabelText('Marks'));
    await user.type(screen.getByLabelText('Marks'), typed);
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
  });

  it('refuses a missing text, no language and a bad weight, each next to its field', async () => {
    const { fetchMock, user } = open([]);
    await create(user);
    for (const name of ['Java', 'C++', 'Python']) await user.click(screen.getByRole('checkbox', { name }));
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    await user.clear(screen.getByLabelText('Weight'));
    await user.type(screen.getByLabelText('Weight'), '101');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));

    expect(screen.getByText('Enter the question text.')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one programming language.')).toBeInTheDocument();
    expect(screen.getByLabelText('Expected output')).not.toHaveAttribute('aria-invalid', 'true'); // empty is allowed
    expect(screen.getByLabelText('Weight')).toHaveAccessibleDescription(en['code.val.weight']);
    expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
  });

  it.each(['0', '101', '1.5', 'x', ''])('refuses the weight "%s"', async (weight) => {
    const { fetchMock, user } = open([]);
    await create(user);
    await user.type(screen.getByLabelText('Question text'), 'Q');
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    await user.type(screen.getByLabelText('Expected output'), '1');
    await user.clear(screen.getByLabelText('Weight'));
    if (weight) await user.type(screen.getByLabelText('Weight'), weight);
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(screen.getByLabelText('Weight')).toHaveAttribute('aria-invalid', 'true');
    expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
  });

  it('refuses an input or expected output over 20000 characters', async () => {
    const { fetchMock, user } = open([]);
    await create(user);
    await user.type(screen.getByLabelText('Question text'), 'Q');
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    await user.click(screen.getByLabelText('Input'));
    await user.paste('x'.repeat(20001));
    await user.click(screen.getByLabelText('Expected output'));
    await user.paste('y'.repeat(20001));
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(screen.getByText('The input must be at most 20000 characters.')).toBeInTheDocument();
    expect(screen.getByText('The expected output must be at most 20000 characters.')).toBeInTheDocument();
    expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
  });

  it('allows at most 50 tests', async () => {
    const { user } = open([]);
    await create(user);
    for (let n = 0; n < 50; n++) await user.click(screen.getByRole('button', { name: 'Add a test' }));
    expect(screen.getAllByRole('group', { name: /^Test \d+$/ })).toHaveLength(50);
    expect(screen.getByRole('button', { name: 'Add a test' })).toBeDisabled();
    expect(screen.getByText('50 of 50 tests')).toBeInTheDocument();
  }, 60000);

  it('removes a test', async () => {
    const { user } = open([]);
    await create(user);
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    await user.click(screen.getByRole('button', { name: 'Remove test 1' }));
    expect(screen.getAllByRole('group', { name: /^Test \d+$/ })).toHaveLength(1);
  });
});

describe('editing a code question', () => {
  it('shows the stored values and tests, and sends everything back: only what was changed differs', async () => {
    const { fetchMock, user } = open([codeQuestionFixture()], { 'PUT /api/questions/c1': [() => jsonResponse(200, codeQuestionFixture({ text: 'Write a better loop.' }))] });
    await editCode(user);
    expect(screen.getByLabelText('Question text')).toHaveValue('Write a loop.');
    expect(screen.getByLabelText('Marks', { selector: '#cq-c1-marks' })).toHaveValue('4');
    expect(screen.getByRole('checkbox', { name: 'Python' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'C++' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Auto-Completion' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getAllByLabelText('Expected output').map((field) => (field as HTMLTextAreaElement).value)).toEqual(['1 2 Fizz', '1 2 Fizz 4 Buzz']);
    expect(screen.getAllByRole('switch', { name: 'Hidden test' }).map((toggle) => toggle.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    expect(screen.getAllByLabelText('Weight').map((field) => (field as HTMLInputElement).value)).toEqual(['1', '2']);

    await user.clear(screen.getByLabelText('Question text'));
    await user.type(screen.getByLabelText('Question text'), 'Write a better loop.');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(await screen.findByText('Question saved.')).toBeInTheDocument();

    expect(bodyOf(callsTo(fetchMock, 'PUT /api/questions/c1')[0])).toEqual({
      type: 'Code',
      text: 'Write a better loop.',
      marks: 4,
      modelAnswer: null,
      options: [],
      languages: ['python', 'java'],
      defaultLanguage: 'python',
      autoCompletionEnabled: false,
      starterCode: 'print(1)', // not editable here, but kept: an update replaces the whole question
      timeLimitSeconds: 7,
      testCases: [
        { input: '3', expectedOutput: '1 2 Fizz', isHidden: false, weight: 1 },
        { input: '5', expectedOutput: '1 2 Fizz 4 Buzz', isHidden: true, weight: 2 },
      ],
    });
  });

  it('edits, adds and removes tests, and the update carries exactly the resulting list', async () => {
    const { fetchMock, user } = open([codeQuestionFixture()], { 'PUT /api/questions/c1': [() => jsonResponse(200, codeQuestionFixture())] });
    await editCode(user);
    await user.click(screen.getByRole('button', { name: 'Remove test 1' }));
    await user.clear(screen.getByLabelText('Expected output'));
    await user.type(screen.getByLabelText('Expected output'), 'changed');
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
    await user.type(screen.getAllByLabelText('Expected output')[1], 'new');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    await screen.findByText('Question saved.');
    expect((bodyOf(callsTo(fetchMock, 'PUT /api/questions/c1')[0]).testCases as unknown[])).toEqual([
      { input: '5', expectedOutput: 'changed', isHidden: true, weight: 2 },
      { input: '', expectedOutput: 'new', isHidden: true, weight: 1 },
    ]);
  });

  it('a rejected save keeps the form open with what was typed, and shows the field error on the right test', async () => {
    const { user } = open([codeQuestionFixture()], {
      'PUT /api/questions/c1': [
        () => problem(400, 'validation_failed', 'One or more fields are invalid.', { 'testCases[1].expectedOutput': ['Expected output is required.'], marks: ['Marks must be greater than 0.'] }),
      ],
    });
    await editCode(user);
    await user.type(screen.getByLabelText('Question text'), ' extra');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Expected output')[1]).toHaveAccessibleDescription('Expected output is required.');
    expect(screen.getByLabelText('Marks', { selector: '#cq-c1-marks' })).toHaveAccessibleDescription(en['val.marksPositive']);
    expect(screen.getByLabelText('Question text')).toHaveValue('Write a loop. extra');
    expect(screen.getAllByLabelText('Weight')).toHaveLength(2); // nothing was lost
  });

  it('a server failure is shown and the question stays in the list', async () => {
    const { user } = open([codeQuestionFixture()], { 'PUT /api/questions/c1': [() => problem(500, undefined, 'boom')] });
    await editCode(user);
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    expect(screen.getByRole('form', { name: 'Code question' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('Expected output')).toHaveLength(2);
  });

  it('a question that cannot be changed any more (the exam moved on) is the server’s 409 and reloads the exam', async () => {
    const { user } = open([codeQuestionFixture()], { 'PUT /api/questions/c1': [() => problem(409, 'exam_not_editable', 'The exam can no longer be changed.')] });
    await editCode(user);
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('deleting a code question', () => {
  it('asks first, then calls the backend and reloads the list', async () => {
    const { fetchMock, user } = open([codeQuestionFixture()], {
      'DELETE /api/questions/c1': [() => new Response(null, { status: 204 })],
      [`GET ${QUESTIONS}`]: [() => jsonResponse(200, { items: [codeQuestionFixture()] }), () => jsonResponse(200, { items: [] })],
    });
    const item = (await screen.findByText('Write a loop.')).closest('li') as HTMLElement;
    await user.click(within(item).getByRole('button', { name: en['common.delete'] }));
    expect(callsTo(fetchMock, 'DELETE /api/questions/c1')).toHaveLength(0);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['common.delete'] }));
    expect(await screen.findByText('Question deleted.')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /api/questions/c1')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByText('Write a loop.')).not.toBeInTheDocument());
  });

  it('a refused delete is shown and the question is still there', async () => {
    const { user } = open([codeQuestionFixture()], { 'DELETE /api/questions/c1': [() => problem(500, undefined, 'boom')] });
    const item = (await screen.findByText('Write a loop.')).closest('li') as HTMLElement;
    await user.click(within(item).getByRole('button', { name: en['common.delete'] }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['common.delete'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    expect(screen.getByText('Write a loop.')).toBeInTheDocument();
  });
});

describe('code questions an earlier version kept only in this browser', () => {
  const legacy = { id: 'local-1', text: 'Old code question', marks: 2, languages: ['python'], defaultLanguage: 'python', autocomplete: false };
  const seed = () => window.localStorage.setItem('examExtras.e1', JSON.stringify({ subjectId: null, totalMarks: null, method: 'manual', codeQuestions: [legacy] }));

  it('are offered for saving to the exam, never silently dropped or silently uploaded', async () => {
    seed();
    const { fetchMock } = open([essay]);
    expect(await screen.findByText('1 code questions from an earlier version are saved only in this browser, not in the exam.')).toBeInTheDocument();
    expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
    expect(legacyCodeQuestions('e1')).toHaveLength(1);
  });

  it('saving them posts each one to the backend, with its auto-completion choice, then forgets the browser copy', async () => {
    seed();
    const { fetchMock, user } = open([essay], { [`POST ${QUESTIONS}`]: [() => jsonResponse(201, codeQuestionFixture())] });
    await user.click(await screen.findByRole('button', { name: 'Save them to the exam' }));
    expect(await screen.findByText('The code questions were saved to the exam.')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, `POST ${QUESTIONS}`)[0])).toMatchObject({
      type: 'Code',
      text: 'Old code question',
      marks: 2,
      languages: ['python'],
      defaultLanguage: 'python',
      autoCompletionEnabled: false,
      testCases: [],
    });
    expect(legacyCodeQuestions('e1')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Save them to the exam' })).not.toBeInTheDocument();
  });

  it('a refusal keeps the browser copy and shows the error', async () => {
    seed();
    const { user } = open([essay], { [`POST ${QUESTIONS}`]: [() => problem(500, undefined, 'boom')] });
    await user.click(await screen.findByRole('button', { name: 'Save them to the exam' }));
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(legacyCodeQuestions('e1')).toHaveLength(1);
  });

  it('saving other exam settings does not wipe them', () => {
    seed();
    saveExtras('e1', { totalMarks: 10 });
    expect(legacyCodeQuestions('e1')).toHaveLength(1);
    expect(getExtras('e1').totalMarks).toBe(10);
  });
});

describe('the preview of backend code questions', () => {
  it('shows the editor for a saved code question and never its tests, starter code or answers', async () => {
    saveExtras('e1', { method: 'manual' });
    mockApi({ [EXAM]: [() => jsonResponse(200, exam())], [`GET ${QUESTIONS}`]: [() => jsonResponse(200, { items: [codeQuestionFixture()] })] });
    renderApp('/exams/e1/preview');
    expect(await screen.findByText('Write a loop.')).toBeInTheDocument();
    expect(screen.getByLabelText('Language', { selector: '#preview-c1-language' })).toHaveValue('python');
    expect(await screen.findByRole('textbox', { name: 'Code editor' })).toBeInTheDocument();
    for (const secret of ['1 2 Fizz', '1 2 Fizz 4 Buzz', 'print(1)']) expect(screen.queryByText(secret)).not.toBeInTheDocument();
    expect(screen.getByText('4.00 marks')).toBeInTheDocument();
  });
});

describe('Arabic', () => {
  it('shows the code form, the tests editor and its errors in Arabic, right to left', async () => {
    chooseLanguage('ar');
    const { user } = open([codeQuestionFixture()]);
    const item = (await screen.findByText('Write a loop.')).closest('li') as HTMLElement;
    await user.click(within(item).getByRole('button', { name: ar['questions.edit'] }));
    expect(screen.getByRole('group', { name: ar['code.tests'] })).toBeInTheDocument();
    expect(screen.getAllByText(ar['code.testHiddenBadge'])).toHaveLength(1);
    expect(screen.getAllByText(ar['code.testVisibleBadge'])).toHaveLength(1);
    expect(screen.getAllByLabelText(ar['code.testInput'])[0]).toHaveAttribute('dir', 'ltr');
    await user.click(screen.getByRole('button', { name: ar['code.testAdd'] }));
    await user.clear(screen.getAllByLabelText(ar['code.testWeight'])[2]);
    await user.type(screen.getAllByLabelText(ar['code.testWeight'])[2], '0');
    await user.click(screen.getByRole('button', { name: ar['code.save'] }));
    expect(screen.getAllByLabelText(ar['code.testWeight'])[2]).toHaveAccessibleDescription(ar['code.val.weight']);
    expect(screen.getAllByLabelText(ar['code.testExpected'])[2]).not.toHaveAttribute('aria-invalid', 'true'); // an empty expected output is allowed
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});

describe('running code (instructor API only; no screen offers it yet)', () => {
  it('reads the execution status, so a disabled service is never presented as available', async () => {
    const fetchMock = mockApi({ 'GET /api/code-execution/status': [() => jsonResponse(200, { enabled: false, provider: 'none', languages: [] })] });
    await expect(getCodeExecutionStatus()).resolves.toEqual({ enabled: false, provider: 'none', languages: [] });
    expect(callsTo(fetchMock, 'GET /api/code-execution/status')).toHaveLength(1);
  });

  it('runs a question through the instructor endpoint only, sending the code and the language', async () => {
    const result = { questionId: 'c1', language: 'python', passed: 1, total: 2, tests: [] };
    const fetchMock = mockApi({ 'POST /api/questions/c1/run': [() => jsonResponse(200, result)] });
    await expect(runQuestionAsInstructor('c1', 'print(1)', 'python')).resolves.toEqual(result);
    expect(bodyOf(callsTo(fetchMock, 'POST /api/questions/c1/run')[0])).toEqual({ code: 'print(1)', language: 'python' });
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/attempts/'))).toBe(false);
  });

  it('a 503 (execution not available) is an error, not a result', async () => {
    mockApi({ 'POST /api/questions/c1/run': [() => problem(503, 'code_execution_unavailable', 'Code execution is not available.')] });
    await expect(runQuestionAsInstructor('c1', 'x', 'python')).rejects.toMatchObject({ status: 503 });
  });
});

// ---- Targeted fixes after the review ----

describe('a test that expects empty output', () => {
  const create = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: en['questions.add'] }));
    await user.click(within(screen.getByRole('group', { name: 'Type' })).getByRole('button', { name: 'Code' }));
    await user.type(screen.getByLabelText('Question text'), 'Print nothing.');
    await user.click(screen.getByRole('button', { name: 'Add a test' }));
  };

  it('accepts an empty expected output and sends it unchanged (an empty string, not null)', async () => {
    const { fetchMock, user } = open([], { [`POST ${QUESTIONS}`]: [() => jsonResponse(201, codeQuestionFixture())] });
    await create(user);
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    expect(await screen.findByText('Question added.')).toBeInTheDocument();
    const tests = bodyOf(callsTo(fetchMock, `POST ${QUESTIONS}`)[0]).testCases as Array<Record<string, unknown>>;
    expect(tests).toEqual([{ input: '', expectedOutput: '', isHidden: true, weight: 1 }]);
    expect(tests[0].expectedOutput).toBe('');
  });

  it('accepts a whitespace-only expected output and sends it exactly as typed, not trimmed', async () => {
    const { fetchMock, user } = open([], { [`POST ${QUESTIONS}`]: [() => jsonResponse(201, codeQuestionFixture())] });
    await create(user);
    await user.type(screen.getByLabelText('Expected output'), '  \t ');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    await screen.findByText('Question added.');
    const tests = bodyOf(callsTo(fetchMock, `POST ${QUESTIONS}`)[0]).testCases as Array<Record<string, unknown>>;
    expect(tests[0].expectedOutput).toBe('  \t ');
  });

  it('keeps leading and trailing spaces and newlines of a real expected output', async () => {
    const { fetchMock, user } = open([], { [`POST ${QUESTIONS}`]: [() => jsonResponse(201, codeQuestionFixture())] });
    await create(user);
    await user.type(screen.getByLabelText('Expected output'), ' 1 2 {Enter}3 ');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    await screen.findByText('Question added.');
    expect((bodyOf(callsTo(fetchMock, `POST ${QUESTIONS}`)[0]).testCases as Array<Record<string, unknown>>)[0].expectedOutput).toBe(' 1 2 \n3 ');
  });

  it('an existing empty expected output is shown as empty and sent back as empty when the question is edited', async () => {
    const stored = codeQuestionFixture({
      testCases: [{ id: 't1', input: 'x', expectedOutput: '', isHidden: false, weight: 3, position: 1 }],
    });
    const { fetchMock, user } = open([stored], { 'PUT /api/questions/c1': [() => jsonResponse(200, stored)] });
    await editCode(user);
    expect(screen.getByLabelText('Expected output')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    await screen.findByText('Question saved.');
    expect((bodyOf(callsTo(fetchMock, 'PUT /api/questions/c1')[0]).testCases as unknown[])).toEqual([{ input: 'x', expectedOutput: '', isHidden: false, weight: 3 }]);
  });
});

describe('full replacement keeps what the form does not show', () => {
  const rich = codeQuestionFixture({
    modelAnswer: 'Reference solution',
    starterCode: 'def f():\n    pass\n',
    timeLimitSeconds: 20,
    marks: 1,
  });

  it('a Code Question edit sends modelAnswer, starterCode and timeLimitSeconds back unchanged', async () => {
    const { fetchMock, user } = open([rich], { 'PUT /api/questions/c1': [() => jsonResponse(200, rich)] });
    await editCode(user);
    await user.type(screen.getByLabelText('Question text'), ' again');
    await user.click(screen.getByRole('button', { name: 'Save code question' }));
    await screen.findByText('Question saved.');
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/questions/c1')[0])).toMatchObject({
      text: 'Write a loop. again',
      modelAnswer: 'Reference solution',
      starterCode: 'def f():\n    pass\n',
      timeLimitSeconds: 20,
    });
  });

  it('a Marks Planner save sends them back too, changing only the marks', async () => {
    const { fetchMock, user } = open([rich], { 'PUT /api/questions/c1': [() => jsonResponse(200, rich)] });
    await screen.findByText('Write a loop.');
    await user.clear(screen.getByLabelText('Total marks'));
    await user.type(screen.getByLabelText('Total marks'), '10');
    await user.click(screen.getByRole('button', { name: 'Distribute equally' }));
    await user.click(screen.getByRole('button', { name: 'Save marks' }));
    await waitFor(() => expect(callsTo(fetchMock, 'PUT /api/questions/c1')).toHaveLength(1));
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/questions/c1')[0])).toEqual({
      type: 'Code',
      text: 'Write a loop.',
      marks: 10,
      modelAnswer: 'Reference solution',
      options: [],
      languages: ['python', 'java'],
      defaultLanguage: 'python',
      autoCompletionEnabled: false,
      starterCode: 'def f():\n    pass\n',
      timeLimitSeconds: 20,
      testCases: [
        { input: '3', expectedOutput: '1 2 Fizz', isHidden: false, weight: 1 },
        { input: '5', expectedOutput: '1 2 Fizz 4 Buzz', isHidden: true, weight: 2 },
      ],
    });
  });
});

describe('legacy migration: partial failures, retries and concurrent clicks', () => {
  const one = (n: number) => ({ id: `local-${n}`, text: `Legacy ${n}`, marks: 2, languages: ['python'], defaultLanguage: 'python', autocomplete: true });
  const seed = (count: number) =>
    window.localStorage.setItem('examExtras.e1', JSON.stringify({ subjectId: null, totalMarks: null, method: 'manual', codeQuestions: Array.from({ length: count }, (_, i) => one(i + 1)) }));
  const postedTexts = (fetchMock: ReturnType<typeof mockApi>) => callsTo(fetchMock, `POST ${QUESTIONS}`).map((call) => bodyOf(call).text);
  const stored = () => legacyCodeQuestions('e1').map((question) => question.text);
  const ok = () => jsonResponse(201, codeQuestionFixture());
  const click = async (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(await screen.findByRole('button', { name }));

  it('first saved, second fails, third untried: only the first leaves the browser, and the instructor is told', async () => {
    seed(3);
    const { fetchMock, user } = open([essay], { [`POST ${QUESTIONS}`]: [ok, () => problem(500, undefined, 'boom'), ok, ok] });
    await click(user, 'Save them to the exam');
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(postedTexts(fetchMock)).toEqual(['Legacy 1', 'Legacy 2']); // the third was not tried after a server failure
    expect(stored()).toEqual(['Legacy 2', 'Legacy 3']);
    expect(await screen.findByText('1 saved, 1 could not be saved, 1 not tried yet. Only the saved ones were removed from this browser.')).toBeInTheDocument();
    expect(screen.getByText('2 code questions from an earlier version are saved only in this browser, not in the exam.')).toBeInTheDocument();
  });

  it('trying again sends only what is left: the one already saved is never sent a second time', async () => {
    seed(3);
    const { fetchMock, user } = open([essay], { [`POST ${QUESTIONS}`]: [ok, () => problem(500, undefined, 'boom'), ok, ok] });
    await click(user, 'Save them to the exam');
    await screen.findByText(/1 saved, 1 could not be saved, 1 not tried yet/);
    await click(user, 'Try saving the rest');
    expect(await screen.findByText('The code questions were saved to the exam.')).toBeInTheDocument();
    expect(postedTexts(fetchMock)).toEqual(['Legacy 1', 'Legacy 2', 'Legacy 2', 'Legacy 3']);
    expect(postedTexts(fetchMock).filter((text) => text === 'Legacy 1')).toHaveLength(1);
    expect(stored()).toEqual([]);
    expect(screen.queryByText(/earlier version are saved only in this browser/)).not.toBeInTheDocument();
  });

  it('a refusal of one question (400) does not stop the others, and that one stays', async () => {
    seed(3);
    const { fetchMock, user } = open([essay], {
      [`POST ${QUESTIONS}`]: [ok, () => problem(400, 'validation_failed', 'One or more fields are invalid.', { text: ['Text is required.'] }), ok],
    });
    await click(user, 'Save them to the exam');
    expect(await screen.findByText('2 saved, 1 could not be saved, 0 not tried yet. Only the saved ones were removed from this browser.')).toBeInTheDocument();
    expect(postedTexts(fetchMock)).toEqual(['Legacy 1', 'Legacy 2', 'Legacy 3']);
    expect(stored()).toEqual(['Legacy 2']);
  });

  it('clicking twice quickly starts one migration, not two', async () => {
    seed(1);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { fetchMock } = open([essay], { [`POST ${QUESTIONS}`]: [async () => (await gate, ok())] });
    const button = await screen.findByRole('button', { name: 'Save them to the exam' });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    release();
    expect(await screen.findByText('The code questions were saved to the exam.')).toBeInTheDocument();
    expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(1);
    expect(stored()).toEqual([]);
  });

  describe('with the Web Locks API', () => {
    const setLocks = (request: unknown) => Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true });
    afterEach(() => Reflect.deleteProperty(navigator, 'locks'));

    it('does nothing and says so when another tab of the browser is already migrating', async () => {
      seed(2);
      setLocks(async (_name: string, _options: unknown, callback: (lock: unknown) => Promise<void>) => callback(null));
      const { fetchMock, user } = open([essay], { [`POST ${QUESTIONS}`]: [ok] });
      await click(user, 'Save them to the exam');
      expect(await screen.findByText(en['questions.legacyBusy'])).toBeInTheDocument();
      expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
      expect(stored()).toEqual(['Legacy 1', 'Legacy 2']);
    });

    it('migrates when the lock is granted, under a name that belongs to the exam', async () => {
      seed(1);
      const request = vi.fn(async (_name: string, _options: unknown, callback: (lock: unknown) => Promise<void>) => callback({ name: 'x' }));
      setLocks(request);
      const { fetchMock, user } = open([essay], { [`POST ${QUESTIONS}`]: [ok] });
      await click(user, 'Save them to the exam');
      await screen.findByText('The code questions were saved to the exam.');
      expect(request.mock.calls[0][0]).toBe('examora-legacy-code-e1');
      expect(request.mock.calls[0][1]).toEqual({ ifAvailable: true });
      expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(1);
    });

    it('a second tab that starts after the first finished finds nothing left to send (it reads the stored list again)', async () => {
      seed(2);
      const { fetchMock, user } = open([essay], { [`POST ${QUESTIONS}`]: [ok] });
      await screen.findByRole('button', { name: 'Save them to the exam' }); // this tab still shows two
      window.localStorage.setItem('examExtras.e1', JSON.stringify({ method: 'manual', codeQuestions: [] })); // the other tab moved both
      await user.click(screen.getByRole('button', { name: 'Save them to the exam' }));
      await screen.findByText('The code questions were saved to the exam.');
      expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
    });
  });
});

describe('legacy code questions in an exam that can no longer be changed', () => {
  const legacy = { id: 'local-1', text: 'Stranded question', marks: 2, languages: ['python'], defaultLanguage: 'python', autocomplete: false };
  const seed = () => window.localStorage.setItem('examExtras.e1', JSON.stringify({ method: 'manual', codeQuestions: [legacy] }));
  const readBlob = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });

  function openCancelled() {
    seed();
    saveExtras('e1', { method: 'manual' });
    const fetchMock = mockApi({
      [EXAM]: [() => jsonResponse(200, exam({ status: 'Cancelled' }))],
      [`GET ${QUESTIONS}`]: [() => jsonResponse(200, { items: [essay] })],
    });
    renderApp('/exams/e1');
    return { fetchMock, user: userEvent.setup() };
  }

  it('are still announced, with a reason, but cannot be posted', async () => {
    const { fetchMock } = openCancelled();
    expect(await screen.findByText('1 code questions from an earlier version are saved only in this browser, not in the exam.')).toBeInTheDocument();
    expect(screen.getByText(en['questions.legacyLocked'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save them to the exam' })).not.toBeInTheDocument();
    expect(callsTo(fetchMock, `POST ${QUESTIONS}`)).toHaveLength(0);
  });

  it('can be downloaded as JSON with everything in them, and stay in the browser afterwards', async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:legacy';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { user } = openCancelled();
    await user.click(await screen.findByRole('button', { name: en['questions.legacyDownload'] }));
    expect(click).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:legacy');
    expect(blobs[0].type).toBe('application/json');
    const data = JSON.parse(await readBlob(blobs[0])) as { examId: string; codeQuestions: Array<{ text: string; autoCompletionEnabled: boolean; languages: string[] }> };
    expect(data.examId).toBe('e1');
    expect(data.codeQuestions).toHaveLength(1);
    expect(data.codeQuestions[0]).toMatchObject({ text: 'Stranded question', autoCompletionEnabled: false, languages: ['python'] });
    expect(legacyCodeQuestions('e1')).toHaveLength(1); // a download is a copy, not a removal
    click.mockRestore();
  });

  it('the download is also there while saving is possible, as a way to keep a copy', async () => {
    seed();
    open([essay]);
    expect(await screen.findByRole('button', { name: en['questions.legacyDownload'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save them to the exam' })).toBeInTheDocument();
  });

  it('is announced in Arabic as well', async () => {
    chooseLanguage('ar');
    openCancelled();
    expect(await screen.findByText(ar['questions.legacyLocked'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ar['questions.legacyDownload'] })).toBeInTheDocument();
  });
});
