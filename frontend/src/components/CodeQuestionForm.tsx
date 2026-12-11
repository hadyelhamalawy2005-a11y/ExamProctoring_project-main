import { useRef, useState, type FormEvent } from 'react';
import { ApiError, describeError } from '../api/errors';
import { useI18n } from '../i18n/LanguageContext';
import { msg, resolveMsg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import {
  CODE_LANGUAGES,
  CODE_LIMITS,
  validateCodeQuestion,
  type CodeLanguageId,
  type CodeQuestion,
  type CodeQuestionProblem,
} from '../types/code';
import { validateTest } from '../utils/codeQuestion';
import { focusFirstInvalid } from '../utils/focus';
import { parseMarks } from '../utils/marks';
import { LIMITS, marksMessage } from '../utils/validation';
import { Alert } from './Feedback';
import { FormField, describedBy } from './FormField';
import { Switch } from './Switch';

interface CodeQuestionFormProps {
  question: CodeQuestion;
  // Stores the question on the server. A rejection is shown in the form (field errors on their fields) and the form stays open.
  onSubmit(question: CodeQuestion): Promise<void>;
  onCancel(): void;
}

interface TestDraft {
  key: number;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  weight: string; // as typed
}

const toggle = <T,>(list: readonly T[], item: T): T[] => (list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item]);

// The teacher's setup for one code question, stored by the backend like any other question. Every list needs at least one
// entry and the default must be one of them. The tests are what a program's output is compared with: each has an input
// and an expected output, a weight (its share of the marks) and whether students may see it. A hidden test is never shown to
// students. There is no starter code field: it will be generated from the question and the language once the backend has an
// AI service; a starter code the server already holds is kept as it is, and so is the time limit.
export function CodeQuestionForm({ question, onSubmit, onCancel }: CodeQuestionFormProps) {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const nextKey = useRef(0);
  const draftOf = (test: CodeQuestion['tests'][number]): TestDraft => ({ key: nextKey.current++, ...test, weight: String(test.weight) });
  const [draft, setDraft] = useState<CodeQuestion>(question);
  const [tests, setTests] = useState<TestDraft[]>(() => question.tests.map(draftOf));
  const [marksText, setMarksText] = useState(question.marks === null ? '' : String(question.marks));
  const [problems, setProblems] = useState<CodeQuestionProblem[]>([]);
  const [marksError, setMarksError] = useState<Msg | null>(null);
  const [testErrors, setTestErrors] = useState<Record<number, ReturnType<typeof validateTest>>>({});
  const [serverErrors, setServerErrors] = useState<Record<string, Msg>>({});
  const [failure, setFailure] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const id = `cq-${question.id}`;

  const update = (patch: Partial<CodeQuestion>) => setDraft((previous) => ({ ...previous, ...patch }));
  const updateTest = (key: number, patch: Partial<TestDraft>) => setTests((previous) => previous.map((test) => (test.key === key ? { ...test, ...patch } : test)));

  // Unticking the option that was the default moves the default to the first one left.
  const setLanguages = (languages: CodeLanguageId[]) =>
    setDraft((previous) => ({
      ...previous,
      languages,
      defaultLanguage: languages.includes(previous.defaultLanguage) || languages.length === 0 ? previous.defaultLanguage : languages[0],
    }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setFailure(null);
    setServerErrors({});

    const marksProblem = marksMessage(marksText, true); // empty = not set yet; the rest as for every question
    setMarksError(marksProblem);
    const marks = marksText.trim() === '' ? null : parseMarks(marksText);
    const candidate: CodeQuestion = {
      ...draft,
      text: draft.text.trim(),
      marks,
      tests: tests.map((test) => ({ input: test.input, expectedOutput: test.expectedOutput, isHidden: test.isHidden, weight: Number(test.weight) })),
    };
    const found = validateCodeQuestion(candidate).filter((problem) => problem !== 'marks');
    if (candidate.text.length > LIMITS.questionTextMax && !found.includes('text')) found.push('text');
    const byTest = Object.fromEntries(tests.map((test) => [test.key, validateTest(test)]));
    setTestErrors(byTest);
    setProblems(found);
    const testsInvalid = Object.values(byTest).some((problem) => Object.keys(problem).length > 0);
    if (marksProblem || found.length > 0 || testsInvalid) {
      // the fields are re-rendered with their errors first, then the first one gets the focus
      setTimeout(() => focusFirstInvalid(form), 0);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(candidate);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setServerErrors(serverFieldMsgs(error.fieldErrors));
        setTimeout(() => focusFirstInvalid(form), 0);
      }
      setFailure(error);
    } finally {
      setSubmitting(false);
    }
  };

  const problemMessage = (problem: CodeQuestionProblem): Msg | undefined => {
    if (problem === 'text' && draft.text.trim().length > LIMITS.questionTextMax) return msg('val.textMax', { max: LIMITS.questionTextMax });
    return problems.includes(problem) ? msg(`code.problem.${problem}`) : undefined;
  };
  const textError = problemMessage('text') ?? serverErrors.text;
  const languagesError = problemMessage('languages') ?? serverErrors.languages;
  const defaultsError = problemMessage('defaults') ?? serverErrors.defaultLanguage;

  const testMessage = (code: 'inputLong' | 'expectedRequired' | 'expectedLong' | 'weight'): Msg => msg(`code.val.${code}`, { max: CODE_LIMITS.testInputMax });

  return (
    <form className="question-form" onSubmit={(event) => void handleSubmit(event)} noValidate aria-label={t('code.formLabel')}>
      {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}

      <FormField id={`${id}-marks`} label={t('qform.marks')} error={marksError ?? serverErrors.marks} hint={t('qform.marksHint')}>
        <input
          id={`${id}-marks`}
          dir="ltr"
          inputMode="decimal"
          value={marksText}
          disabled={submitting}
          onChange={(event) => setMarksText(event.target.value)}
          aria-invalid={Boolean(marksError ?? serverErrors.marks)}
          aria-describedby={describedBy(`${id}-marks`, marksError ?? serverErrors.marks, true)}
        />
      </FormField>

      <FormField id={`${id}-text`} label={t('qform.text')} error={textError}>
        <textarea
          id={`${id}-text`}
          dir="auto"
          rows={3}
          value={draft.text}
          disabled={submitting}
          onChange={(event) => update({ text: event.target.value })}
          aria-invalid={Boolean(textError)}
          aria-describedby={describedBy(`${id}-text`, textError)}
        />
      </FormField>

      <fieldset className="options-editor">
        <legend>{t('code.allowedLanguages')}</legend>
        <div className="check-row">
          {CODE_LANGUAGES.map((language) => (
            <label key={language.id} className="check">
              <input type="checkbox" checked={draft.languages.includes(language.id)} disabled={submitting} onChange={() => setLanguages(toggle(draft.languages, language.id))} />
              <bdi dir="ltr">{language.name}</bdi>
            </label>
          ))}
        </div>
        <label htmlFor={`${id}-deflang`}>
          <span>{t('code.defaultLanguage')}</span>
          <select id={`${id}-deflang`} dir="ltr" value={draft.defaultLanguage} disabled={submitting} onChange={(event) => update({ defaultLanguage: event.target.value as CodeLanguageId })}>
            {CODE_LANGUAGES.filter((language) => draft.languages.includes(language.id)).map((language) => (
              <option key={language.id} value={language.id}>
                {language.name}
              </option>
            ))}
          </select>
        </label>
        {languagesError && <p className="field-error">{resolveMsg(languagesError, i18n)}</p>}
        <p className="field-hint">{t('code.languagesNote')}</p>
      </fieldset>

      <div className="starter-placeholder" role="note">
        <strong>{t('code.starterAuto')}</strong>
        <p>{t('code.starterAutoBody')}</p>
      </div>

      <Switch
        id={`${id}-autocompletion`}
        label={t('code.autoCompletion')}
        hint={t('code.autoCompletionHint')}
        checked={draft.autoCompletionEnabled}
        onChange={(autoCompletionEnabled) => update({ autoCompletionEnabled })}
      />
      {defaultsError && <p className="field-error">{resolveMsg(defaultsError, i18n)}</p>}

      <fieldset className="options-editor code-tests">
        <legend>{t('code.tests')}</legend>
        <p className="field-hint">{t('code.testsIntro')}</p>
        {tests.length === 0 && <p className="muted">{t('code.testsEmpty')}</p>}
        {tests.map((test, index) => {
          const errors = testErrors[test.key] ?? {};
          const n = formatNumber(index + 1);
          const base = `${id}-test-${test.key}`;
          const inputError = errors.input ? testMessage(errors.input) : serverErrors[`testCases[${index}].input`];
          const expectedError = errors.expected ? testMessage(errors.expected) : serverErrors[`testCases[${index}].expectedOutput`];
          const weightError = errors.weight ? testMessage(errors.weight) : serverErrors[`testCases[${index}].weight`];
          return (
            <div key={test.key} className="code-test" role="group" aria-label={t('code.testN', { n })}>
              <div className="section-header">
                <h4>{t('code.testN', { n })}</h4>
                <span className={`badge ${test.isHidden ? 'badge-neutral' : 'badge-success'}`}>{test.isHidden ? t('code.testHiddenBadge') : t('code.testVisibleBadge')}</span>
              </div>
              <FormField id={`${base}-input`} label={t('code.testInput')} error={inputError} hint={t('code.testInputHint')}>
                <textarea
                  id={`${base}-input`}
                  dir="ltr"
                  rows={2}
                  spellCheck={false}
                  value={test.input}
                  disabled={submitting}
                  onChange={(event) => updateTest(test.key, { input: event.target.value })}
                  aria-invalid={Boolean(inputError)}
                  aria-describedby={describedBy(`${base}-input`, inputError, true)}
                />
              </FormField>
              <FormField id={`${base}-expected`} label={t('code.testExpected')} error={expectedError} hint={t('code.testExpectedHint')}>
                <textarea
                  id={`${base}-expected`}
                  dir="ltr"
                  rows={2}
                  spellCheck={false}
                  value={test.expectedOutput}
                  disabled={submitting}
                  onChange={(event) => updateTest(test.key, { expectedOutput: event.target.value })}
                  aria-invalid={Boolean(expectedError)}
                  aria-describedby={describedBy(`${base}-expected`, expectedError, true)}
                />
              </FormField>
              <FormField id={`${base}-weight`} label={t('code.testWeight')} error={weightError} hint={t('code.testWeightHint')}>
                <input
                  id={`${base}-weight`}
                  dir="ltr"
                  inputMode="numeric"
                  value={test.weight}
                  disabled={submitting}
                  onChange={(event) => updateTest(test.key, { weight: event.target.value })}
                  aria-invalid={Boolean(weightError)}
                  aria-describedby={describedBy(`${base}-weight`, weightError, true)}
                />
              </FormField>
              <Switch
                id={`${base}-hidden`}
                label={t('code.testHidden')}
                hint={test.isHidden ? t('code.testHiddenHint') : t('code.testVisibleHint')}
                checked={test.isHidden}
                onChange={(isHidden) => updateTest(test.key, { isHidden })}
              />
              <button
                type="button"
                className="button button-danger-outline button-small"
                disabled={submitting}
                aria-label={t('code.testRemove', { n })}
                onClick={() => setTests((previous) => previous.filter((entry) => entry.key !== test.key))}
              >
                {t('code.testRemoveShort')}
              </button>
            </div>
          );
        })}
        {serverErrors.testCases && <p className="field-error">{resolveMsg(serverErrors.testCases, i18n)}</p>}
        <button
          type="button"
          className="button button-secondary button-small"
          disabled={submitting || tests.length >= CODE_LIMITS.maxTests}
          onClick={() => setTests((previous) => [...previous, { key: nextKey.current++, input: '', expectedOutput: '', isHidden: true, weight: '1' }])}
        >
          {t('code.testAdd')}
        </button>
        <p className="field-hint">{t('code.testsCount', { n: formatNumber(tests.length), max: formatNumber(CODE_LIMITS.maxTests) })}</p>
      </fieldset>

      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={onCancel} disabled={submitting}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="button" disabled={submitting}>
          {submitting ? t('common.saving') : t('code.save')}
        </button>
      </div>
    </form>
  );
}
