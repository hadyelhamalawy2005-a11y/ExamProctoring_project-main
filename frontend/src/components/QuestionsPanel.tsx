import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, describeError } from '../api/errors';
import { createQuestion, deleteQuestion, listQuestions, updateQuestion } from '../api/questions';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/en';
import { getExtras, legacyCodeQuestions, newLocalId, removeLegacyCodeQuestion, saveExtras, type ExamExtras, type QuestionMethod } from '../local/examExtras';
import type { Exam, Question, QuestionRequest, QuestionType } from '../types/api';
import { CODE_LANGUAGES, emptyCodeQuestion, type CodeQuestion } from '../types/code';
import { codeQuestionFromServer, codeQuestionToRequest } from '../utils/codeQuestion';
import { downloadJson } from '../utils/download';
import { totalKnownMarks } from '../utils/marks';
import { CodeQuestionForm } from './CodeQuestionForm';
import { ConfirmDialog } from './ConfirmDialog';
import { Alert, EmptyState, Spinner } from './Feedback';
import { MarksPlanner } from './MarksPlanner';
import { QuestionForm } from './QuestionForm';

interface QuestionsPanelProps {
  exam: Exam;
  // The exam may have changed on the server (for example it started or was cancelled): reload it.
  onExamStale(): void;
}

// What the last write produced. Errors are kept as errors (not text) so they follow the active language.
type NewKind = QuestionType;

type Outcome = { tone: 'success'; text: TranslationKey } | { tone: 'error'; error: unknown };

// Questions can be read at any time. Writes are allowed only while the exam is Draft or Published and has not started;
// the server checks this on every write and answers 409 exam_not_editable otherwise.
export function QuestionsPanel({ exam, onExamStale }: QuestionsPanelProps) {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const questions = useLoader((signal) => listQuestions(exam.id, signal), [exam.id]);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Question | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const navigate = useNavigate();
  // Browser-only settings of this exam (see local/examExtras.ts): how questions are entered. Code questions are on the server.
  const [extras, setExtras] = useState<ExamExtras>(() => getExtras(exam.id));
  // Code questions an earlier version kept only in this browser: offered for saving to the exam.
  const [legacy, setLegacy] = useState<CodeQuestion[]>(() => legacyCodeQuestions(exam.id));
  const [moving, setMoving] = useState(false);
  const migrating = useRef(false); // set at once on the first click: a state update comes too late to stop a fast second click
  const [report, setReport] = useState<{ saved: number; failed: number; left: number } | null>(null);
  const [newKind, setNewKind] = useState<NewKind>('Mcq');

  const editable = exam.phase === 'Upcoming' && exam.status !== 'Cancelled';
  const twoDecimals = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

  const afterWrite = (text: TranslationKey) => {
    setEditing(null);
    setOutcome({ tone: 'success', text });
    questions.reload(); // positions may have changed: show the server's list
  };

  const handleFailure = (error: unknown) => {
    if (error instanceof ApiError && (error.status === 409 || error.status === 404)) onExamStale();
    throw error; // the form shows the message and field errors
  };

  const save = async (request: QuestionRequest, question?: Question) => {
    try {
      if (question) await updateQuestion(question.id, request);
      else await createQuestion(exam.id, request);
      afterWrite(question ? 'questions.saved' : 'questions.added');
    } catch (error) {
      handleFailure(error);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteQuestion(toDelete.id);
      setToDelete(null);
      afterWrite('questions.deleted');
    } catch (error) {
      setToDelete(null);
      setOutcome({ tone: 'error', error });
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) onExamStale();
    } finally {
      setDeleting(false);
    }
  };

  const items = questions.data?.items ?? [];
  const { total: totalMarks, missing: missingMarks } = totalKnownMarks(items);
  const questionCount = items.length;

  const chooseMethod = (chosen: QuestionMethod) => {
    setExtras(saveExtras(exam.id, { method: chosen }));
    if (chosen === 'word') navigate(`/import?examId=${encodeURIComponent(exam.id)}`);
    else setEditing('new');
  };

  // Saves the old browser-only code questions to the exam, one after the other. A question is forgotten here only after the
  // server has accepted it, so a failed or untried one stays in this browser and is offered again; the ones already saved are
  // never sent again. A 400 means that one question is invalid, so the others are still tried; any other failure (network,
  // server, exam no longer editable) stops the run, because it would hit every following question the same way.
  // Limit: if a POST succeeds on the server but its answer never arrives (network cut, tab closed), this page cannot know, the
  // copy stays, and saving again creates a second question. Only a backend idempotency key or client id can rule that out;
  // comparing texts would be a guess, so it is not done. The download below keeps a copy of whatever is left.
  const runMigration = async () => {
    const pending = legacyCodeQuestions(exam.id); // read again, in case another tab of this browser already moved some
    let saved = 0;
    let failed = 0;
    let left = 0;
    let firstError: unknown = null;
    for (let index = 0; index < pending.length; index++) {
      const question = pending[index];
      try {
        await createQuestion(exam.id, codeQuestionToRequest(question));
        removeLegacyCodeQuestion(exam.id, question.id);
        saved++;
      } catch (error) {
        failed++;
        firstError ??= error;
        if (error instanceof ApiError && error.status === 400) continue;
        if (error instanceof ApiError && (error.status === 409 || error.status === 404)) onExamStale();
        left = pending.length - index - 1;
        break;
      }
    }
    setReport(failed > 0 ? { saved, failed, left } : null);
    setOutcome(failed > 0 ? { tone: 'error', error: firstError } : { tone: 'success', text: 'questions.legacyMoved' });
  };

  const moveLegacy = async () => {
    if (migrating.current) return;
    migrating.current = true;
    setMoving(true);
    setOutcome(null);
    try {
      // One migration per exam across the tabs of this browser, where the browser has Web Locks; elsewhere the check above
      // (this tab) and the fresh read of the stored list are all there is.
      const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
      if (locks?.request) {
        await locks.request(`examora-legacy-code-${exam.id}`, { ifAvailable: true }, async (lock) => {
          if (!lock) setOutcome({ tone: 'success', text: 'questions.legacyBusy' });
          else await runMigration();
        });
      } else {
        await runMigration();
      }
    } finally {
      migrating.current = false;
      setMoving(false);
      setLegacy(legacyCodeQuestions(exam.id));
      questions.reload();
    }
  };

  // A copy of what is still only in this browser, for an exam that can no longer take it (or when saving keeps failing).
  const downloadLegacy = () => downloadJson(`examora-code-questions-${exam.id}.json`, { examId: exam.id, codeQuestions: legacyCodeQuestions(exam.id) });

  // The method is chosen once. Until then (and only for an exam with no questions) the choice is offered.
  const method = extras.method ?? (questionCount > 0 ? 'manual' : null);

  return (
    <section className="card" aria-labelledby="questions-heading">
      <div className="section-header">
        <div>
          <h2 id="questions-heading">{t('questions.title')}</h2>
          {questions.data && (
            <p className="muted">
              {t('questions.summary', {
                count: questionCount === 1 ? t('questions.countOne', { n: 1 }) : t('questions.countMany', { n: formatNumber(questionCount) }),
                marks: formatNumber(totalMarks, twoDecimals),
              })}
              {missingMarks > 0 && ` · ${t('questions.missingMarks', { n: formatNumber(missingMarks) })}`}
            </p>
          )}
        </div>
        <div className="button-row">
          <Link className="button button-secondary" to={`/exams/${encodeURIComponent(exam.id)}/preview`}>
            {t('preview.action')}
          </Link>
          {editable && editing !== 'new' && method !== null && (
            <>
              {method === 'word' ? (
                <Link className="button" to={`/import?examId=${encodeURIComponent(exam.id)}`}>
                  {t('nav.import')}
                </Link>
              ) : (
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    setNewKind('Mcq');
                    setEditing('new');
                  }}
                >
                  {t('questions.add')}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {editable && method !== null && editing !== 'new' && (
        <p className="muted method-note">
          {method === 'word' ? t('method.usingWord') : t('method.usingManual')}{' '}
          <button type="button" className="link-button" onClick={() => setExtras(saveExtras(exam.id, { method: method === 'word' ? 'manual' : 'word' }))}>
            {method === 'word' ? t('method.switchManual') : t('method.switchWord')}
          </button>
        </p>
      )}

      {!editable && (
        <p className="muted">{exam.status === 'Cancelled' ? t('questions.readOnlyCancelled') : t('questions.readOnlyStarted')}</p>
      )}

      {outcome && (
        <Alert tone={outcome.tone} onDismiss={() => setOutcome(null)}>
          {outcome.tone === 'success' ? t(outcome.text) : describeError(outcome.error, i18n)}
        </Alert>
      )}

      {editable && method === null && !questions.loading && editing !== 'new' && (
        <div className="method-chooser" role="group" aria-labelledby="method-heading">
          <h3 id="method-heading">{t('method.title')}</h3>
          <p className="muted">{t('method.intro')}</p>
          <div className="button-row">
            <button type="button" className="button" onClick={() => chooseMethod('manual')}>
              {t('method.manual')}
            </button>
            <button type="button" className="button button-secondary" onClick={() => chooseMethod('word')}>
              {t('method.word')}
            </button>
          </div>
        </div>
      )}

      {editing === 'new' && (
        <div className="question-editor">
          <h3>{t('questions.newHeading')}</h3>
          <div className="type-picker" role="group" aria-label={t('qform.type')}>
            {(['Mcq', 'Essay', 'Code'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className={`button ${newKind === kind ? '' : 'button-secondary'}`}
                aria-pressed={newKind === kind}
                onClick={() => setNewKind(kind)}
              >
                {t(`questions.type${kind}`)}
              </button>
            ))}
          </div>
          {newKind === 'Code' ? (
            <CodeQuestionForm key="new-code" question={emptyCodeQuestion(newLocalId())} onSubmit={(question) => save(codeQuestionToRequest(question))} onCancel={() => setEditing(null)} />
          ) : (
            <QuestionForm key={newKind} lockedType={newKind} onSubmit={(request) => save(request)} onCancel={() => setEditing(null)} />
          )}
        </div>
      )}

      {questions.loading && !questions.data && <Spinner label={t('questions.loading')} />}
      {questions.error != null && (
        <Alert tone="error">
          {describeError(questions.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={questions.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      )}

      {questions.data && questionCount === 0 && editing !== 'new' && method !== null && (
        <EmptyState title={t('questions.emptyTitle')}>
          <p>{editable ? t('questions.emptyEditable') : t('questions.emptyReadOnly')}</p>
        </EmptyState>
      )}

      {legacy.length > 0 && (
        <Alert tone="info">
          <p>{t('questions.legacyNotice', { n: formatNumber(legacy.length) })}</p>
          {!editable && <p>{t('questions.legacyLocked')}</p>}
          {report && (
            <p>
              {t('questions.legacyPartial', { saved: formatNumber(report.saved), failed: formatNumber(report.failed), left: formatNumber(report.left) })}
            </p>
          )}
          <div className="button-row">
            {editable && (
              <button type="button" className="button button-secondary button-small" disabled={moving} onClick={() => void moveLegacy()}>
                {moving ? t('common.saving') : report ? t('questions.legacyRetry') : t('questions.legacyMove')}
              </button>
            )}
            <button type="button" className="button button-secondary button-small" onClick={downloadLegacy}>
              {t('questions.legacyDownload')}
            </button>
          </div>
        </Alert>
      )}

      <ol className="question-list">
        {items.map((question) =>
          editing === question.id ? (
            <li key={question.id} className="question-item question-editor">
              <h3>{t('questions.editHeading', { n: formatNumber(question.position) })}</h3>
              {question.type === 'Code' ? (
                <CodeQuestionForm question={codeQuestionFromServer(question)} onSubmit={(edited) => save(codeQuestionToRequest(edited), question)} onCancel={() => setEditing(null)} />
              ) : (
                <QuestionForm question={question} onSubmit={(request) => save(request, question)} onCancel={() => setEditing(null)} />
              )}
            </li>
          ) : (
            <li key={question.id} className="question-item">
              <div className="question-head">
                <span className="question-number">Q{formatNumber(question.position)}</span>
                <span className="badge badge-neutral">{t(`questions.type${question.type}`)}</span>
                {question.type === 'Mcq' && question.options.filter((option) => option.isCorrect).length > 1 && (
                  <span className="muted">{t('questions.multipleAnswers')}</span>
                )}
                <span className="question-marks">
                  {question.marks === null ? t('questions.noMarks') : t('questions.marks', { marks: formatNumber(question.marks, twoDecimals) })}
                </span>
                {question.type === 'Code' && (
                  <span className="badge badge-neutral">{question.autoCompletionEnabled === false ? t('code.autocompleteOff') : t('code.autocompleteOn')}</span>
                )}
              </div>
              <p className="question-text" dir="auto">
                {question.text}
              </p>
              {question.type === 'Code' && <CodeSummary question={question} />}
              {question.type === 'Mcq' && (
                <ul className="option-list">
                  {question.options.map((option) => (
                    <li key={option.id} className={option.isCorrect ? 'option-correct' : undefined}>
                      <span dir="auto">{option.text}</span>
                      {option.isCorrect && <span className="sr-only"> {t('questions.correctSr')}</span>}
                      {option.isCorrect && <span aria-hidden="true"> ✓</span>}
                    </li>
                  ))}
                </ul>
              )}
              {question.modelAnswer && (
                <p className="model-answer">
                  <strong>{t('questions.modelAnswer')}</strong> <span dir="auto">{question.modelAnswer}</span>
                </p>
              )}
              {editable && (
                <div className="button-row">
                  <button type="button" className="button button-secondary button-small" onClick={() => setEditing(question.id)}>
                    {t('questions.edit')}
                  </button>
                  <button type="button" className="button button-danger-outline button-small" onClick={() => setToDelete(question)}>
                    {t('common.delete')}
                  </button>
                </div>
              )}
            </li>
          ),
        )}
      </ol>

      {editable && questions.data && questionCount > 0 && (
        <MarksPlanner
          questions={items}
          totalMarks={extras.totalMarks}
          onTotalChange={(total) => setExtras(saveExtras(exam.id, { totalMarks: total }))}
          onSaved={() => {
            setExtras(getExtras(exam.id));
            questions.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title={t('questions.deleteTitle')}
        confirmLabel={t('common.delete')}
        tone="danger"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete(null)}
      >
        <p>
          {t('questions.deleteBody', { n: formatNumber(toDelete?.position ?? 0) })}
          {exam.status === 'Published' && ` ${t('questions.deletePublishedNote')}`}
        </p>
      </ConfirmDialog>
    </section>
  );
}

// What an instructor sees of a code question in the list: the languages and how many tests it has, how many of them hidden.
function CodeSummary({ question }: { question: Question }) {
  const { t, formatNumber } = useI18n();
  const names = (question.languages ?? []).map((id) => CODE_LANGUAGES.find((language) => language.id === id)?.name ?? id);
  const tests = question.testCases ?? [];
  return (
    <p className="muted code-summary">
      <bdi dir="ltr">{names.join(', ')}</bdi> · <span>{t('code.testsSummary', { n: formatNumber(tests.length), hidden: formatNumber(tests.filter((test) => test.isHidden).length) })}</span>
    </p>
  );
}
