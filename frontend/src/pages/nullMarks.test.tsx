import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { saveExtras } from '../local/examExtras';
import { callsTo, chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { exam, jsonResponse, problem, tokenResponse } from '../test/fixtures';
import type { Question } from '../types/api';
import { emptyCodeQuestion } from '../types/code';
import { totalKnownMarks } from '../utils/marks';
import { marksMessage } from '../utils/validation';

// A Draft question can have marks: null ("not set yet"). It is shown as such, skipped in totals (never counted as 0),
// shown as an empty input in the form, and sent back as null when the input is left empty.

const EXAM = 'GET /api/exams/e1';
const QUESTIONS = 'GET /api/exams/e1/questions';

const question = (id: string, position: number, marks: number | null): Question => ({
  id,
  examId: 'e1',
  type: 'Essay',
  text: `Explain ${position}`,
  marks,
  modelAnswer: null,
  position,
  options: [],
});

const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string) as Record<string, unknown>;

const openWith = (items: Question[]) => {
  saveExtras('e1', { method: 'manual' });
  return mockApi({
    [EXAM]: [() => jsonResponse(200, exam())],
    [QUESTIONS]: [() => jsonResponse(200, { items })],
    'PUT /api/questions/q1': [() => jsonResponse(200, items[0])],
  });
};

beforeEach(() => {
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse());
});

describe('totals', () => {
  it('skip null marks instead of counting them as 0, and say how many are missing', () => {
    expect(totalKnownMarks([{ marks: 2.5 }, { marks: null }, { marks: 1.1 }, { marks: null }])).toEqual({ total: 3.6, missing: 2 });
    expect(totalKnownMarks([{ marks: null }])).toEqual({ total: 0, missing: 1 });
    expect(totalKnownMarks([])).toEqual({ total: 0, missing: 0 });
  });
});

describe('the questions list with null marks', () => {
  it('shows "No marks yet" (not 0), totals only the set marks and counts the questions without marks', async () => {
    openWith([question('q1', 1, null), question('q2', 2, 4), question('q3', 3, null)]);
    renderApp('/exams/e1');
    await screen.findByText('Explain 1');
    expect(screen.getAllByText(en['questions.noMarks'])).toHaveLength(2);
    expect(screen.getByText('4.00 marks')).toBeInTheDocument();
    expect(screen.queryByText('0.00 marks')).not.toBeInTheDocument();
    expect(screen.getByText(/3 questions · 4\.00 marks in total · 2 without marks/)).toBeInTheDocument();
  });

  it('says nothing about missing marks when every question has marks', async () => {
    openWith([question('q1', 1, 2), question('q2', 2, 3)]);
    renderApp('/exams/e1');
    expect(await screen.findByText(/5\.00 marks in total/)).toBeInTheDocument();
    expect(screen.queryByText(/without marks/)).not.toBeInTheDocument();
  });

  it('is translated to Arabic', async () => {
    chooseLanguage('ar');
    openWith([question('q1', 1, null)]);
    renderApp('/exams/e1');
    await screen.findByText('Explain 1');
    expect(screen.getByText(ar['questions.noMarks'])).toBeInTheDocument();
  });

  it('the student preview shows "No marks yet" and a total of the marks that are set', async () => {
    saveExtras('e1', { codeQuestions: [{ ...emptyCodeQuestion('c1'), text: 'Write a loop.', marks: 3 }] });
    mockApi({
      [EXAM]: [() => jsonResponse(200, exam())],
      [QUESTIONS]: [() => jsonResponse(200, { items: [question('q1', 1, null), question('q2', 2, 4)] })],
    });
    renderApp('/exams/e1/preview');
    await screen.findByText('Explain 1');
    expect(screen.getByText(en['questions.noMarks'])).toBeInTheDocument();
    const total = screen.getByText(en['preview.totalMarks']).nextElementSibling as HTMLElement;
    expect(total).toHaveTextContent('7.00');
    expect(total).toHaveTextContent('1 without marks');
  });
});

describe('editing a question with null marks', () => {
  const edit = async (items: Question[]) => {
    const fetchMock = openWith(items);
    const user = userEvent.setup();
    renderApp('/exams/e1');
    await user.click((await screen.findAllByRole('button', { name: en['questions.edit'] }))[0]);
    const input = screen.getByLabelText(en['qform.marks'], { selector: '#q-q1-marks' }) as HTMLInputElement;
    return { fetchMock, user, input };
  };

  it('loads null as an empty marks input (not 0 and not "null")', async () => {
    const { input } = await edit([question('q1', 1, null)]);
    expect(input).toHaveValue('');
  });

  it('still loads set marks as before', async () => {
    const { input } = await edit([question('q1', 1, 2.5)]);
    expect(input).toHaveValue('2.50');
  });

  it('sends marks: null when the input is left empty', async () => {
    const { fetchMock, user } = await edit([question('q1', 1, null)]);
    await user.click(screen.getByRole('button', { name: en['qform.saveQuestion'] }));
    await screen.findByText(en['questions.saved']);
    const body = bodyOf(callsTo(fetchMock, 'PUT /api/questions/q1')[0]);
    expect(body.marks).toBeNull();
  });

  it('sends null when a value is cleared, and a number when one is typed', async () => {
    const { fetchMock, user, input } = await edit([question('q1', 1, 3)]);
    await user.clear(input);
    await user.click(screen.getByRole('button', { name: en['qform.saveQuestion'] }));
    await screen.findByText(en['questions.saved']);
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/questions/q1')[0]).marks).toBeNull();
  });

  it('sends the typed number', async () => {
    const { fetchMock, user, input } = await edit([question('q1', 1, null)]);
    await user.type(input, '2.5');
    await user.click(screen.getByRole('button', { name: en['qform.saveQuestion'] }));
    await screen.findByText(en['questions.saved']);
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/questions/q1')[0]).marks).toBe(2.5);
  });

  it.each([
    ['0', en['val.marksPositive']],
    ['0.00', en['val.marksPositive']],
    ['-1', en['val.marksNumber']],
    ['abc', en['val.marksNumber']],
    ['1e3', en['val.marksNumber']],
    ['10000', en['val.marksMax']],
    ['9999.99', null],
    ['1.234', en['val.marksDecimals']],
  ])('validates the typed marks %s before calling the API', async (typed, message) => {
    const { fetchMock, user, input } = await edit([question('q1', 1, null)]);
    await user.type(input, typed);
    await user.click(screen.getByRole('button', { name: en['qform.saveQuestion'] }));
    if (message === null) {
      await screen.findByText(en['questions.saved']);
      expect(callsTo(fetchMock, 'PUT /api/questions/q1')).toHaveLength(1);
      return;
    }
    expect(within(input.closest('.field') as HTMLElement).getByText(message.replace('{max}', '9999.99'))).toBeInTheDocument();
    expect(callsTo(fetchMock, 'PUT /api/questions/q1')).toHaveLength(0);
  });
});

describe('the marks rules', () => {
  it('reject 0, negatives, text, too large and too many decimals; accept the limits; empty only when allowed', () => {
    for (const bad of ['0', '-0.5', 'x', '10000', '9999.991', '1.234']) expect(marksMessage(bad, true)).not.toBeNull();
    for (const good of ['0.01', '1', '9999.99', '2.50']) expect(marksMessage(good)).toBeNull();
    expect(marksMessage('')).not.toBeNull(); // required elsewhere (Word import review)
    expect(marksMessage('  ', true)).toBeNull();
  });
});

describe('publishing an exam with questions that have no marks', () => {
  const publish = async (lang: 'en' | 'ar') => {
    chooseLanguage(lang);
    saveExtras('e1', { method: 'manual' });
    const fetchMock = mockApi({
      [EXAM]: [() => jsonResponse(200, exam())],
      [QUESTIONS]: [() => jsonResponse(200, { items: [question('q1', 1, null)] })],
      'POST /api/exams/e1/publish': [() => problem(409, 'exam_not_publishable', 'Question 1 has invalid marks.')],
    });
    const user = userEvent.setup();
    renderApp('/exams/e1');
    const label = lang === 'en' ? en['actions.publish'] : ar['actions.publish'];
    await user.click(await screen.findByRole('button', { name: label }));
    await user.click(screen.getAllByRole('button', { name: label }).at(-1)!);
    return fetchMock;
  };

  it('explains in English that every question needs marks', async () => {
    const fetchMock = await publish('en');
    expect(await screen.findByRole('alert')).toHaveTextContent('Question 1 has missing or invalid marks. Every question needs marks greater than 0');
    expect(callsTo(fetchMock, 'POST /api/exams/e1/publish')).toHaveLength(1);
  });

  it('explains it in Arabic', async () => {
    await publish('ar');
    expect(await screen.findByRole('alert')).toHaveTextContent('درجة السؤال 1 غير محدّدة أو غير صالحة');
  });
});

describe('a backend that does not accept null marks yet', () => {
  it('shows its "Marks are required." refusal on the marks field instead of failing silently', async () => {
    saveExtras('e1', { method: 'manual' });
    mockApi({
      [EXAM]: [() => jsonResponse(200, exam())],
      [QUESTIONS]: [() => jsonResponse(200, { items: [question('q1', 1, null)] })],
      'PUT /api/questions/q1': [() => problem(400, 'validation_failed', 'One or more fields are invalid.', { marks: ['Marks are required.'] })],
    });
    const user = userEvent.setup();
    renderApp('/exams/e1');
    await user.click((await screen.findAllByRole('button', { name: en['questions.edit'] }))[0]);
    await user.click(screen.getByRole('button', { name: en['qform.saveQuestion'] }));
    expect(await screen.findByText(en['val.marksRequired'])).toBeInTheDocument();
  });
});
