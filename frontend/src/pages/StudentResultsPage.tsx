import { Link } from 'react-router-dom';
import { describeError } from '../api/errors';
import { getMyPerformance, listMyResults } from '../api/student';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';

// GET /api/me/results and GET /api/me/performance. Results exist only after the instructor releases them, for every
// exam (MCQ-only exams included), so an empty list is normal and says so.
export function StudentResultsPage() {
  const i18n = useI18n();
  const { t, formatNumber, formatDateTime } = i18n;
  const results = useLoader((signal) => Promise.all([listMyResults(signal), getMyPerformance(signal)]), []);
  const [items, performance] = results.data ?? [[], null];

  if (results.loading && !results.data) return <PageLoader label={t('results.loading')} />;

  return (
    <div className="page">
      {results.error != null && <Alert tone="error">{describeError(results.error, i18n)}</Alert>}

      {performance && (
        <>
          <h2 className="section-title">{t('results.performance')}</h2>
          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-card-head">{t('results.average')}</span>
              <span className="stat-value">
                {performance.official.averagePercent === null ? '—' : `${formatNumber(performance.official.averagePercent, { maximumFractionDigits: 1 })}%`}
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">{t('results.best')}</span>
              <span className="stat-value">
                {performance.official.bestPercent === null ? '—' : `${formatNumber(performance.official.bestPercent, { maximumFractionDigits: 1 })}%`}
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">{t('results.latest')}</span>
              <span className="stat-value">
                {performance.official.latestPercent === null ? '—' : `${formatNumber(performance.official.latestPercent, { maximumFractionDigits: 1 })}%`}
              </span>
            </div>
          </div>

          {performance.bySubject.length > 0 && (
            <>
              <h2 className="section-title">{t('results.bySubject')}</h2>
              <div className="card-list">
                {performance.bySubject.map((subject) => (
                  <div key={subject.subjectName} className="card">
                    <div className="section-header">
                      <h3>
                        <bdi>{subject.subjectName}</bdi>
                      </h3>
                      <span className="muted">
                        {subject.averagePercent === null ? '—' : `${formatNumber(subject.averagePercent, { maximumFractionDigits: 1 })}%`}
                      </span>
                    </div>
                    <p className="muted">{t('results.count', { n: formatNumber(subject.results) })}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <h2 className="section-title">{t('results.title')}</h2>
      {items.length === 0 && <EmptyState title={t('results.empty')} icon="award" />}
      {items.length > 0 && (
        <div className="card-list">
          {items.map((item) => (
            <Link key={item.attemptId} to={`/student/attempts/${item.attemptId}/result`} className="card item-card">
              <h3>
                <bdi>{item.examTitle}</bdi>
              </h3>
              {item.subjectName && (
                <p className="muted">
                  <bdi>{item.subjectName}</bdi>
                </p>
              )}
              <div className="badge-row">
                <span className="muted" dir="ltr">
                  {formatNumber(item.score, { maximumFractionDigits: 2 })} / {formatNumber(item.maxScore, { maximumFractionDigits: 2 })} ·{' '}
                  {formatNumber(item.percent, { maximumFractionDigits: 1 })}%
                </span>
                <span className="muted">
                  {item.passed === null ? t('results.noPassMark') : item.passed ? t('results.passed') : t('results.failed')}
                </span>
              </div>
              <p className="muted">{t('results.released', { date: formatDateTime(item.releasedAt) })}</p>
              <span className="link-button">{t('results.open')}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
