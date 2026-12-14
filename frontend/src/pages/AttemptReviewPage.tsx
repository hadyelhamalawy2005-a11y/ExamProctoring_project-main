import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { getAttemptReview, markAnswer } from '../api/grading';
import { Alert, PageLoader } from '../components/Feedback';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';

// GET /api/attempts/{id}/review and PUT /api/attempts/{id}/answers/{questionId}/marks. The review carries the correct
// options, the model answer and every test; marking overrides the automatic score.
export function AttemptReviewPage() {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const { examId = '', attemptId = '' } = useParams();
  const review = useLoader((signal) => getAttemptReview(attemptId, signal), [attemptId]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (review.loading && !review.data) return <PageLoader label={t('common.loading')} />;
  if (!review.data) {
    return (
      <div className="page">
        <Alert tone="error">{describeError(review.error, i18n)}</Alert>
        <Link to={`/exams/${examId}/attempts`}>{t('grading.title')}</Link>
      </div>
    );
  }

  const data = review.data;

  const save = async (questionId: string, max: number) => {
    const raw = marks[questionId];
    const value = Number(raw);
    if (raw === undefined || raw.trim() === '' || Number.isNaN(value) || value < 0 || value > max) {
      setError({ cause: new Error('marks') });
      return;
    }
    setBusy(questionId);
    setError(null);
    setNotice(null);
    try {
      await markAnswer(attemptId, questionId, value, feedback[questionId]?.trim() ? feedback[questionId].trim() : null);
      setNotice(t('review.saved'));
      review.reload();
    } catch (caught) {
      setError({ cause: caught });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page">
      <Link to={`/exams/${examId}/attempts`} className="link-button">
        {t('grading.title')}
      </Link>
      <section className="card">
        <h1>
          <bdi>{data.examTitle}</bdi>
        </h1>
        <p className="muted">
          {t('review.student')}: <bdi>{data.attempt.studentName}</bdi> · {data.attempt.studentEmail}
        </p>
        <p className="muted" dir="ltr">
          {t('review.total')}: {data.attempt.totalScore === null ? '—' : formatNumber(data.attempt.totalScore, { maximumFractionDigits: 2 })} /{' '}
          {formatNumber(data.attempt.maxScore, { maximumFractionDigits: 2 })}
        </p>
      </section>

      {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <div className="card-list">
        {data.answers.map((answer) => (
          <section key={answer.questionId} className="card">
            <div className="section-header">
              <h3>
                {answer.position}. {answer.type}
              </h3>
              <span className="muted" dir="ltr">
                {t('review.marks')}: {answer.awardedMarks === null ? '—' : formatNumber(answer.awardedMarks, { maximumFractionDigits: 2 })} /{' '}
                {formatNumber(answer.marks, { maximumFractionDigits: 2 })}
              </span>
            </div>
            <p dir="auto">
              <bdi>{answer.text}</bdi>
            </p>

            {answer.type === 'Mcq' && (
              <ul>
                {answer.options.map((option) => (
                  <li key={option.id} className={option.isCorrect ? '' : 'muted'}>
                    {option.selected ? '◉' : '○'} <bdi>{option.text}</bdi>{' '}
                    {option.isCorrect && <strong>({t('review.correct')})</strong>}
                  </li>
                ))}
              </ul>
            )}
            {answer.type === 'Essay' && (
              <>
                <h4 className="section-title">{t('review.answer')}</h4>
                <p dir="auto">{answer.textAnswer ? <bdi>{answer.textAnswer}</bdi> : <span className="muted">{t('result.noAnswer')}</span>}</p>
                {answer.modelAnswer && (
                  <>
                    <h4 className="section-title">{t('review.modelAnswer')}</h4>
                    <p dir="auto">
                      <bdi>{answer.modelAnswer}</bdi>
                    </p>
                  </>
                )}
              </>
            )}
            {answer.type === 'Code' && (
              <>
                <pre dir="ltr" className="code-answer">
                  {answer.code ?? t('result.noAnswer')}
                </pre>
                {answer.codeGradingStatus && (
                  <p className="muted" dir="ltr">
                    {answer.codeGradingStatus} · {answer.codeTestsPassed ?? 0}/{answer.codeTestsTotal ?? 0}
                  </p>
                )}
                {answer.tests.length > 0 && (
                  <>
                    <h4 className="section-title">{t('review.tests')}</h4>
                    <ul>
                      {answer.tests.map((test, index) => (
                        <li key={index} className="muted" dir="ltr">
                          {test.isHidden ? 'hidden' : 'visible'} · {test.input} → {test.expectedOutput}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}

            <div className="button-row">
              <label className="field">
                <span>{t('review.marks')}</span>
                <input
                  type="number"
                  min={0}
                  max={answer.marks}
                  step="0.01"
                  dir="ltr"
                  value={marks[answer.questionId] ?? (answer.awardedMarks === null ? '' : String(answer.awardedMarks))}
                  onChange={(event) => setMarks((previous) => ({ ...previous, [answer.questionId]: event.target.value }))}
                />
              </label>
              <label className="field">
                <span>{t('review.feedback')}</span>
                <input
                  type="text"
                  value={feedback[answer.questionId] ?? answer.feedback ?? ''}
                  onChange={(event) => setFeedback((previous) => ({ ...previous, [answer.questionId]: event.target.value }))}
                />
              </label>
              <button type="button" className="button" disabled={busy !== null} onClick={() => void save(answer.questionId, answer.marks)}>
                {busy === answer.questionId ? t('common.saving') : t('review.save')}
              </button>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
