import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError, hasCode } from '../api/errors';
import {
  getAttempt,
  recordProctoringEvent,
  runAnswerCode,
  saveAnswer,
  saveProgress,
  sendHeartbeat,
  submitAttempt,
} from '../api/student';
import { CodeAnswerPanel } from '../components/CodeAnswerPanel';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Alert, PageLoader } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { ProctoringEventType, StudentAttempt, StudentCodeRun, StudentQuestion } from '../types/api';
import { CODE_LANGUAGES, type CodeLanguageId, type CodeQuestion } from '../types/code';

// One answer as the page holds it. revision counts this page's saves for the question; the server ignores a save whose
// revision is lower than the one it stored (a late autosave must not overwrite a newer answer).
interface AnswerState {
  selectedOptionIds: string[];
  text: string;
  code: string;
  language: string | null;
  revision: number;
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const AUTOSAVE_DELAY_MS = 800;
// One event of each type per window: the server counts every event as a warning, so the page must not flood it.
const EVENT_COOLDOWN_MS = 10_000;

const answerOf = (question: StudentQuestion): AnswerState => ({
  selectedOptionIds: question.answer?.selectedOptionIds ?? [],
  text: question.answer?.text ?? '',
  code: question.answer?.code ?? '',
  language: question.answer?.language ?? question.defaultLanguage ?? null,
  revision: question.answer?.revision ?? 0,
});

const codeQuestionOf = (question: StudentQuestion): CodeQuestion => {
  const allowed = (question.languages ?? []).filter((id): id is CodeLanguageId =>
    CODE_LANGUAGES.some((language) => language.id === id),
  );
  const languages: CodeLanguageId[] = allowed.length > 0 ? allowed : ['python'];
  return {
    id: question.id,
    text: question.text,
    marks: question.marks,
    languages,
    defaultLanguage: (question.defaultLanguage as CodeLanguageId | undefined) ?? languages[0],
    autoCompletionEnabled: question.autoCompletionEnabled !== false,
    tests: [],
    timeLimitSeconds: question.timeLimitSeconds ?? null,
    starterCode: question.starterCode ?? null,
    modelAnswer: null,
  };
};

const clock = (seconds: number): string => {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
};

// GET /api/attempts/{id} and the attempt operations: autosave (PUT answers), progress, submit, the heartbeat and the
// proctoring events. All of them are web-only on the server.
export function AttemptPage() {
  const i18n = useI18n();
  const { t, formatDateTime, formatNumber } = i18n;
  const { attemptId = '' } = useParams();
  const attempt = useLoader((signal) => getAttempt(attemptId, signal), [attemptId]);
  const data = attempt.data;

  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const answersRef = useRef<Record<string, AnswerState>>({});
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});
  const timers = useRef<Record<string, number>>({});
  const [position, setPosition] = useState(1);
  const [remaining, setRemaining] = useState(0);
  const [status, setStatus] = useState<StudentAttempt['status']>('InProgress');
  const [warningCount, setWarningCount] = useState(0);
  const [terminated, setTerminated] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resultAvailable, setResultAvailable] = useState(false);
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const [runs, setRuns] = useState<Record<string, StudentCodeRun | null>>({});
  const [running, setRunning] = useState<string | null>(null);
  const submittedRef = useRef(false);
  const eventTimes = useRef<Record<string, number>>({});
  const fullscreenWanted = useRef(false);

  // The attempt as the server sent it: answers, position, the deadline and the proctoring limits.
  useEffect(() => {
    if (!data) return;
    const initial: Record<string, AnswerState> = {};
    data.questions.forEach((question) => {
      initial[question.id] = answerOf(question);
    });
    answersRef.current = initial;
    setAnswers(initial);
    setPosition(Math.min(Math.max(1, data.currentPosition), Math.max(1, data.questions.length)));
    setRemaining(data.remainingSeconds);
    setStatus(data.status);
    setWarningCount(data.warningCount);
    setTerminated(data.status === 'Terminated');
  }, [data]);

  const open = status === 'InProgress' && !terminated;
  const questions = useMemo(() => data?.questions ?? [], [data]);
  const current = questions.find((question) => question.position === position) ?? questions[0];

  // ---- Saving ----

  const persist = useCallback(
    async (question: StudentQuestion) => {
      const answer = answersRef.current[question.id];
      if (!answer || !data) return;
      const nextRevision = answer.revision + 1;
      const body =
        question.type === 'Mcq'
          ? { selectedOptionIds: answer.selectedOptionIds, revision: nextRevision }
          : question.type === 'Code'
            ? { code: answer.code, language: answer.language, revision: nextRevision }
            : { text: answer.text, revision: nextRevision };
      setSaveState((previous) => ({ ...previous, [question.id]: 'saving' }));
      try {
        const saved = await saveAnswer(data.id, question.id, body);
        answersRef.current = {
          ...answersRef.current,
          [question.id]: { ...answersRef.current[question.id], revision: saved.revision },
        };
        setAnswers(answersRef.current);
        setSaveState((previous) => ({ ...previous, [question.id]: 'saved' }));
        setRemaining(saved.remainingSeconds);
      } catch (caught) {
        if (hasCode(caught, 'attempt_closed', 'back_navigation_disabled')) {
          setError({ cause: caught });
          setStatus('Submitted');
          return;
        }
        setSaveState((previous) => ({ ...previous, [question.id]: 'error' }));
        setError({ cause: caught });
      }
    },
    [data],
  );

  const queueSave = useCallback(
    (question: StudentQuestion, patch: Partial<AnswerState>) => {
      const previous = answersRef.current[question.id] ?? answerOf(question);
      const next = { ...previous, ...patch };
      answersRef.current = { ...answersRef.current, [question.id]: next };
      setAnswers(answersRef.current);
      setSaveState((state) => ({ ...state, [question.id]: 'saving' }));
      window.clearTimeout(timers.current[question.id]);
      timers.current[question.id] = window.setTimeout(() => void persist(question), AUTOSAVE_DELAY_MS);
    },
    [persist],
  );

  // Every pending autosave is sent before submitting, so no typed answer is lost.
  const flush = useCallback(async () => {
    const pending = questions.filter((question) => timers.current[question.id] !== undefined);
    pending.forEach((question) => {
      window.clearTimeout(timers.current[question.id]);
      delete timers.current[question.id];
    });
    await Promise.all(pending.map((question) => persist(question)));
  }, [persist, questions]);

  const doSubmit = useCallback(
    async (automatic: boolean) => {
      if (!data || submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setError(null);
      try {
        await flush();
        const time = await submitAttempt(data.id);
        setStatus(time.status);
        setResultAvailable(time.resultAvailable === true);
        setRemaining(time.remainingSeconds);
        if (automatic) setTerminated(false);
      } catch (caught) {
        submittedRef.current = false;
        setError({ cause: caught });
      } finally {
        setSubmitting(false);
        setConfirmSubmit(false);
      }
    },
    [data, flush],
  );

  // ---- Countdown, heartbeat and proctoring events ----

  useEffect(() => {
    if (!open) return;
    const tick = window.setInterval(() => {
      setRemaining((seconds) => {
        if (seconds <= 1) {
          window.clearInterval(tick);
          void doSubmit(true);
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [open, doSubmit]);

  useEffect(() => {
    if (!data || !open) return;
    const every = Math.max(10, data.heartbeatIntervalSeconds || 30);
    const beat = async () => {
      try {
        const state = await sendHeartbeat(data.id);
        setRemaining(state.remainingSeconds);
        setWarningCount(state.warningCount);
        setStatus(state.status);
        if (state.terminated) setTerminated(true);
      } catch {
        // A missed heartbeat is not an error for the student: the next one, or a save, resyncs the state.
      }
    };
    const timer = window.setInterval(() => void beat(), every * 1000);
    return () => window.clearInterval(timer);
  }, [data, open]);

  const sendEvent = useCallback(
    (type: ProctoringEventType, details?: string) => {
      if (!data || !open) return;
      const now = Date.now();
      if (now - (eventTimes.current[type] ?? 0) < EVENT_COOLDOWN_MS) return;
      eventTimes.current[type] = now;
      recordProctoringEvent(data.id, type, details)
        .then((state) => {
          setWarningCount(state.warningCount);
          setRemaining(state.remainingSeconds);
          setStatus(state.status);
          if (state.terminated) setTerminated(true);
        })
        .catch(() => {
          // The server refuses events on a closed attempt; nothing to show the student.
        });
    },
    [data, open],
  );

  useEffect(() => {
    if (!open) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') sendEvent('TabOrWindowSwitch');
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement && fullscreenWanted.current) sendEvent('FullscreenExit');
    };
    const onCopy = () => sendEvent('CopyPasteAttempt');
    const onContext = (event: MouseEvent) => {
      event.preventDefault();
      sendEvent('ContextMenuAttempt');
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'PrintScreen') sendEvent('ScreenshotKeyPressed');
    };
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onCopy);
    document.addEventListener('contextmenu', onContext);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onCopy);
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, sendEvent]);

  // ---- Navigation ----

  const goTo = (next: number) => {
    if (!data) return;
    const clamped = Math.min(Math.max(1, next), Math.max(1, questions.length));
    setPosition(clamped);
    saveProgress(data.id, clamped)
      .then((time) => setRemaining(time.remainingSeconds))
      .catch(() => {
        // Progress is only for resuming; a failure changes nothing the student sees.
      });
  };

  if (attempt.loading && !data) return <PageLoader label={t('common.loading')} />;
  if (!data) {
    return (
      <div className="page">
        <Alert tone="error">{describeError(attempt.error, i18n)}</Alert>
        <Link to="/student/exams">{t('attempt.backToExams')}</Link>
      </div>
    );
  }

  if (!open) {
    const endedByProctoring = terminated || status === 'Terminated';
    return (
      <div className="page">
        <section className="card">
          <h1>{t('attempt.submittedTitle')}</h1>
          {endedByProctoring ? (
            <Alert tone="error">{t('attempt.terminated')}</Alert>
          ) : (
            <p className="muted">{t('attempt.submittedBody')}</p>
          )}
          {status === 'AutoSubmitted' && <p className="muted">{t('attempt.autoSubmitted')}</p>}
          {resultAvailable && (
            <Link className="button button-block" to={`/student/attempts/${data.id}/result`}>
              {t('student.result')}
            </Link>
          )}
          <Link className="link-button" to="/student/exams">
            {t('attempt.backToExams')}
          </Link>
        </section>
      </div>
    );
  }

  const answer = current ? (answers[current.id] ?? answerOf(current)) : null;
  const state = current ? saveState[current.id] : undefined;
  const locked = !data.allowBackNavigation && current ? current.locked : false;
  const answeredCount = questions.filter((question) => {
    const value = answers[question.id];
    if (!value) return false;
    if (question.type === 'Mcq') return value.selectedOptionIds.length > 0;
    if (question.type === 'Code') return value.code.trim().length > 0;
    return value.text.trim().length > 0;
  }).length;

  const runCode = async () => {
    if (!current || !answer) return;
    setRunning(current.id);
    setError(null);
    try {
      const result = await runAnswerCode(data.id, current.id, answer.code, answer.language ?? 'python');
      setRuns((previous) => ({ ...previous, [current.id]: result }));
    } catch (caught) {
      setError({ cause: caught });
    } finally {
      setRunning(null);
    }
  };

  return (
    <div className="page">
      <section className="card attempt-head">
        <div>
          <h1>
            <bdi>{data.examTitle}</bdi>
          </h1>
          <p className="muted">
            {t('details.ends')}: {formatDateTime(data.deadline)}
          </p>
        </div>
        <div className={`attempt-clock ${remaining <= 60 ? 'is-low' : ''}`} role="timer" aria-live="off">
          <span className="muted">{t('attempt.timeLeft')}</span>
          <strong dir="ltr">{clock(remaining)}</strong>
        </div>
      </section>

      {data.warningLimit > 0 && (
        <p className={warningCount > 0 ? 'attempt-warning' : 'muted'}>
          <Icon name="alertTriangle" size={16} /> {t('attempt.warning', { n: formatNumber(warningCount), limit: formatNumber(data.warningLimit) })}
        </p>
      )}

      {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}

      {current && answer && (
        <section className="card" aria-labelledby="question-heading">
          <div className="section-header">
            <h2 id="question-heading" className="section-title">
              {t('attempt.questionOf', { n: formatNumber(current.position), total: formatNumber(questions.length) })}
            </h2>
            <span className="muted">
              {t('student.marks', { n: formatNumber(current.marks, { maximumFractionDigits: 2 }) })}
              {state === 'saving' && ` · ${t('attempt.saving')}`}
              {state === 'saved' && ` · ${t('attempt.saved')}`}
              {state === 'error' && ` · ${t('attempt.saveFailed')}`}
            </span>
          </div>

          <p dir="auto" className="question-text">
            <bdi>{current.text}</bdi>
          </p>

          {locked && <Alert tone="info">{t('attempt.locked')}</Alert>}

          {current.type === 'Mcq' && (
            <fieldset className="option-list" disabled={locked}>
              <legend className="muted">{current.allowsMultipleAnswers ? t('attempt.chooseAll') : t('attempt.chooseOne')}</legend>
              {current.options.map((option) => {
                const checked = answer.selectedOptionIds.includes(option.id);
                return (
                  <label key={option.id} className="option-row">
                    <input
                      type={current.allowsMultipleAnswers ? 'checkbox' : 'radio'}
                      name={`q-${current.id}`}
                      checked={checked}
                      onChange={(event) => {
                        const selected = current.allowsMultipleAnswers
                          ? event.target.checked
                            ? [...answer.selectedOptionIds, option.id]
                            : answer.selectedOptionIds.filter((id) => id !== option.id)
                          : [option.id];
                        queueSave(current, { selectedOptionIds: selected });
                      }}
                    />
                    <span dir="auto">
                      <bdi>{option.text}</bdi>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}

          {current.type === 'Essay' && (
            <textarea
              className="essay-input"
              dir="auto"
              rows={10}
              value={answer.text}
              disabled={locked}
              placeholder={t('attempt.essayPlaceholder')}
              onChange={(event) => queueSave(current, { text: event.target.value })}
            />
          )}

          {current.type === 'Code' && (
            <>
              <CodeAnswerPanel
                examId={data.examId}
                question={codeQuestionOf(current)}
                value={answer.code}
                idPrefix={`attempt-${current.id}`}
                onChange={(code) => queueSave(current, { code })}
                onLanguageChange={(language) => queueSave(current, { language })}
              />
              <div className="button-row">
                <button type="button" className="button button-secondary" disabled={running !== null || locked} onClick={() => void runCode()}>
                  {running === current.id ? t('attempt.running') : t('attempt.run')}
                </button>
              </div>
              <p className="muted">{t('attempt.runOff')}</p>
              {runs[current.id] && (
                <div className="card">
                  <p>
                    {t('attempt.passedTests', {
                      passed: formatNumber(runs[current.id]!.passed),
                      total: formatNumber(runs[current.id]!.total),
                    })}
                  </p>
                  <ul>
                    {runs[current.id]!.tests.map((test) => (
                      <li key={test.position} className={test.passed ? '' : 'muted'}>
                        <span dir="ltr">
                          #{test.position} {test.passed ? '✓' : '✗'}
                        </span>{' '}
                        <span className="muted">{test.outcome}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {current.exampleTests && current.exampleTests.length > 0 && (
                <>
                  <h3 className="section-title">{t('review.tests')}</h3>
                  <ul>
                    {current.exampleTests.map((test, index) => (
                      <li key={index} dir="ltr" className="muted">
                        {test.input} → {test.expectedOutput}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}

          <div className="button-row attempt-nav">
            <button type="button" className="button button-secondary" disabled={position <= 1} onClick={() => goTo(position - 1)}>
              {t('attempt.previous')}
            </button>
            <span className="muted">
              {t('student.answered', { answered: formatNumber(answeredCount), total: formatNumber(questions.length) })}
            </span>
            <button type="button" className="button button-secondary" disabled={position >= questions.length} onClick={() => goTo(position + 1)}>
              {t('attempt.next')}
            </button>
          </div>
        </section>
      )}

      <div className="button-row">
        <button type="button" className="button button-block" disabled={submitting} onClick={() => setConfirmSubmit(true)}>
          {submitting ? t('attempt.submitting') : t('attempt.submit')}
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            fullscreenWanted.current = true;
            void document.documentElement.requestFullscreen?.().catch(() => undefined);
          }}
        >
          {t('attempt.fullscreen')}
        </button>
      </div>

      <p className="muted">{t('attempt.notice')}</p>

      <ConfirmDialog
        open={confirmSubmit}
        title={t('attempt.submitTitle')}
        confirmLabel={t('attempt.submit')}
        busy={submitting}
        onConfirm={() => void doSubmit(false)}
        onCancel={() => setConfirmSubmit(false)}
      >
        <p>{t('attempt.submitBody')}</p>
      </ConfirmDialog>
    </div>
  );
}
