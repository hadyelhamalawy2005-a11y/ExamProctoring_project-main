import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getStudentDashboard } from '../api/dashboard';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { Alert, PageLoader } from '../components/Feedback';
import { Icon, type IconName } from '../components/Icon';
import { PhaseBadge } from '../components/StatusBadge';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import { formatDuration } from '../utils/dates';

// GET /api/student/dashboard: the counts, the next exams and the released-results average, all computed by the server
// on every call. Until it answers, or when it fails, no number is shown: a failure is an error with a retry, never zeros.
export function StudentHomePage() {
  const i18n = useI18n();
  const { t, formatNumber, formatDateTime } = i18n;
  const { session } = useAuth();
  const dashboard = useLoader((signal) => getStudentDashboard(signal), []);
  const data = dashboard.data;

  const tile = (key: string, label: string, value: number | string, icon: IconName, link?: string): ReactNode => {
    const body = (
      <>
        <span className="stat-card-head" aria-hidden="true">
          <Icon name={icon} size={20} />
          {label}
        </span>
        <span className="stat-value" aria-hidden="true">
          {typeof value === 'number' ? formatNumber(value) : value}
        </span>
      </>
    );
    return link ? (
      <Link key={key} to={link} className="stat-card" data-testid={`count-${key}`}>
        {body}
      </Link>
    ) : (
      <div key={key} className="stat-card" data-testid={`count-${key}`}>
        {body}
      </div>
    );
  };

  return (
    <div className="page">
      {session && (
        <section className="hero pattern">
          <p className="overline">{t(`role.${session.user.role}`)}</p>
          <h1>{t('home.welcome', { name: session.user.fullName })}</h1>
          <div className="hero-actions">
            <Link to="/student/exams" className="button">
              <Icon name="examSheet" size={18} />
              {t('student.examsTitle')}
            </Link>
            <Link to="/student/results" className="button button-secondary">
              <Icon name="award" size={18} />
              {t('results.title')}
            </Link>
          </div>
        </section>
      )}

      {dashboard.loading && !data && <PageLoader label={t('common.loading')} />}
      {dashboard.error != null && (
        <Alert tone="error">
          {describeError(dashboard.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={dashboard.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      )}

      {data && (
        <>
          <h2 className="section-title">{t('student.examsTitle')}</h2>
          <div className="stat-grid">
            {tile('available', t('student.dash.available'), data.availableExams, 'bolt', '/student/exams?filter=available')}
            {tile('upcoming', t('student.dash.upcoming'), data.upcomingExams, 'calendar', '/student/exams?filter=upcoming')}
            {tile('completed', t('student.dash.completed'), data.completedExams, 'checkCircle', '/student/exams?filter=completed')}
            {tile('missed', t('student.dash.missed'), data.missedExams, 'ban', '/student/exams?filter=missed')}
          </div>

          <h2 className="section-title">{t('results.performance')}</h2>
          <div className="stat-grid">
            {tile('average', t('student.dash.average'), data.averagePercent === null ? '—' : `${formatNumber(data.averagePercent, { maximumFractionDigits: 1 })}%`, 'chart', '/student/results')}
            {tile('released', t('student.dash.results'), data.resultsReleased, 'award', '/student/results')}
            {tile('notifications', t('notif.title'), data.unreadNotifications, 'bell', '/notifications')}
          </div>

          <h2 className="section-title">{t('student.dash.next')}</h2>
          {data.nextExams.length === 0 ? (
            <p className="muted">{t('student.dash.none')}</p>
          ) : (
            <div className="card-list">
              {data.nextExams.map((exam) => (
                <Link key={exam.id} to={`/student/exams/${exam.id}`} className="card item-card">
                  <h3>
                    <bdi>{exam.title}</bdi>
                  </h3>
                  {exam.subjectName && (
                    <p className="muted">
                      <bdi>{exam.subjectName}</bdi>
                    </p>
                  )}
                  <div className="badge-row">
                    <PhaseBadge phase={exam.phase} />
                    {exam.canStart && <span className="muted">{t('student.start')}</span>}
                  </div>
                  <p className="muted">
                    {formatDateTime(exam.startsAt)} · {formatDuration(exam.durationMinutes, t)} ·{' '}
                    {t('student.questions', { n: formatNumber(exam.questionCount) })}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
