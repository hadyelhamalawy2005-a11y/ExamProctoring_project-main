import { Link, useParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { getAttemptResult } from '../api/student';
import { Alert, PageLoader } from '../components/Feedback';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';

// GET /api/attempts/{id}/result — released results only (404 result_not_available before the instructor's release).
// The response never carries correct options or model answers.
export function ResultPage() {
  const i18n = useI18n();
  const { t, formatNumber, formatDateTime } = i18n;
  const { attemptId = '' } = useParams();
  const result = useLoader((signal) => getAttemptResult(attemptId, signal), [attemptId]);

  if (result.loading && !result.data) return <PageLoader label={t('common.loading')} />;
  if (!result.data) {
    return (
      <div className="page">
        <Alert tone="error">{describeError(result.error, i18n)}</Alert>
        <Link to="/student/results">{t('results.title')}</Link>
      </div>
    );
  }

  const { summary, questions } = result.data;

  return (
    <div className="page">
      <Link to="/student/results" className="link-button">
        {t('results.title')}
      </Link>

      <section className="card">
        <h1>
          <bdi>{summary.examTitle}</bdi>
        </h1>
        {summary.subjectName && (
          <p className="muted">
            <bdi>{summary.subjectName}</bdi>
          </p>
        )}
        <dl className="details-grid">
          <div>
            <dt>{t('grading.score')}</dt>
            <dd dir="ltr">
              {formatNumber(summary.score, { maximumFractionDigits: 2 })} / {formatNumber(summary.maxScore, { maximumFractionDigits: 2 })}
            </dd>
          </div>
          <div>
            <dt>{t('results.percent')}</dt>
            <dd dir="ltr">{formatNumber(summary.percent, { maximumFractionDigits: 1 })}%</dd>
          </div>
          <div>
            <dt>{t('results.releasedLabel')}</dt>
            <dd>{formatDateTime(summary.releasedAt)}</dd>
          </div>
          <div>
            <dt>{t('grading.status')}</dt>
            <dd>{summary.passed === null ? t('results.noPassMark') : summary.passed ? t('results.passed') : t('results.failed')}</dd>
          </div>
        </dl>
      </section>

      <h2 className="section-title">{t('result.summary')}</h2>
      <div className="card-list">
        {questions.map((question) => (
          <section key={question.questionId} className="card">
            <div className="section-header">
              <h3>
                {t('attempt.questionOf', { n: formatNumber(question.position), total: formatNumber(questions.length) })}
              </h3>
              <span className="muted" dir="ltr">
                {t('review.marks')}: {formatNumber(question.awardedMarks, { maximumFractionDigits: 2 })} /{' '}
                {formatNumber(question.marks, { maximumFractionDigits: 2 })}
              </span>
            </div>
            <p dir="auto">
              <bdi>{question.text}</bdi>
            </p>
            <h4 className="section-title">{t('result.yourAnswer')}</h4>
            {question.type === 'Mcq' && (
              <p className="muted" dir="ltr">
                {question.selectedOptionIds.length === 0 ? t('result.noAnswer') : `${question.selectedOptionIds.length}`}
              </p>
            )}
            {question.type === 'Essay' && (
              <p dir="auto">{question.textAnswer ? <bdi>{question.textAnswer}</bdi> : <span className="muted">{t('result.noAnswer')}</span>}</p>
            )}
            {question.type === 'Code' && (
              <pre dir="ltr" className="code-answer">
                {question.code ?? t('result.noAnswer')}
              </pre>
            )}
            {question.feedback && (
              <>
                <h4 className="section-title">{t('result.feedback')}</h4>
                <p dir="auto">
                  <bdi>{question.feedback}</bdi>
                </p>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
