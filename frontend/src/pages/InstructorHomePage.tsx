import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { describeError } from '../api/errors';
import { finishedStatusSupported } from '../api/exams';
import { getInstructorDashboard } from '../api/instructor';
import { useAuth } from '../auth/AuthContext';
import { Alert, PageLoader } from '../components/Feedback';
import { Icon, type IconName } from '../components/Icon';
import { PhaseBadge } from '../components/StatusBadge';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { InstructorDashboard } from '../types/api';
import { formatDuration } from '../utils/dates';

type ExamStatusKey = 'draft' | 'published' | 'finished' | 'cancelled';
const EXAM_CARDS: Array<{ key: ExamStatusKey; status: 'Draft' | 'Published' | 'Finished' | 'Cancelled'; icon: IconName }> = [
  { key: 'draft', status: 'Draft', icon: 'edit' },
  { key: 'published', status: 'Published', icon: 'shieldCheck' },
  { key: 'finished', status: 'Finished', icon: 'award' },
  { key: 'cancelled', status: 'Cancelled', icon: 'ban' },
];

type AttentionKey = Exclude<keyof InstructorDashboard, 'exams' | 'nextExams' | 'serverNow'>;
const ATTENTION: Array<{ key: AttentionKey; label: Parameters<ReturnType<typeof useI18n>['t']>[0]; icon: IconName }> = [
  { key: 'examsOpenNow', label: 'home.openNow', icon: 'timer' },
  { key: 'attemptsInProgress', label: 'home.attemptsInProgress', icon: 'examSheet' },
  { key: 'attemptsToGrade', label: 'home.attemptsToGrade', icon: 'edit' },
  { key: 'answersToGrade', label: 'home.answersToGrade', icon: 'edit' },
  { key: 'examsAwaitingRelease', label: 'home.awaitingRelease', icon: 'award' },
  { key: 'examsReadyToRelease', label: 'home.readyToRelease', icon: 'checkCircle' },
  { key: 'pendingIncidents', label: 'home.pendingIncidents', icon: 'flag' },
  { key: 'unreadNotifications', label: 'home.unreadNotifications', icon: 'bell' },
];

// The instructor's home: a welcome card and the numbers of GET /api/instructor/dashboard, which the server counts for
// the instructor's own exams on every call (one request; nothing is estimated here). Until it answers, or when it fails,
// no number is shown: a failure is an error with a retry, never zeros.
export function InstructorHomePage() {
  const i18n = useI18n();
  const { t, formatNumber, formatDateTime } = i18n;
  const { session } = useAuth();
  const dashboard = useLoader((signal) => getInstructorDashboard(signal), []);
  const data = dashboard.data;

  const tile = (key: string, label: string, value: number, icon: IconName, link?: string): ReactNode => {
    const body = (
      <>
        <span className="sr-only">{t('home.countLine', { label, n: formatNumber(value) })}</span>
        <span className="stat-card-head" aria-hidden="true">
          <Icon name={icon} size={20} />
          {label}
        </span>
        <span className="stat-value" aria-hidden="true">
          {formatNumber(value)}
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
          <p>{t('home.heroBody')}</p>
          <div className="hero-actions">
            <Link to="/exams/new/method" className="button">
              <Icon name="add" size={18} />
              {t('list.createExam')}
            </Link>
            <Link to="/import" className="button button-secondary">
              <Icon name="uploadFile" size={18} />
              {t('nav.import')}
            </Link>
          </div>
        </section>
      )}

      {dashboard.loading && !data && <PageLoader label={t('home.loading')} />}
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
          <h2 className="section-title">{t('home.yourExams')}</h2>
          <div className="stat-grid">
            {EXAM_CARDS.map(({ key, status, icon }) =>
              // Finished is listed only when the deployment's exam list can filter by it (docs/Frontend_Pending_Backend.md).
              tile(status, t(`status.${status}`), data.exams[key], icon, status === 'Finished' && !finishedStatusSupported() ? undefined : `/exams?status=${status}`),
            )}
          </div>

          <h2 className="section-title">{t('home.nextExams')}</h2>
          {data.nextExams.length === 0 ? (
            <p className="muted">{t('home.nextExamsEmpty')}</p>
          ) : (
            <div className="card-list">
              {data.nextExams.map((exam) => (
                <Link key={exam.id} to={`/exams/${exam.id}`} className="card item-card">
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
                  </div>
                  <p className="muted">
                    {formatDateTime(exam.startsAt)} · {formatDuration(exam.durationMinutes, t)}
                  </p>
                </Link>
              ))}
            </div>
          )}

          <h2 className="section-title">{t('home.attention')}</h2>
          <div className="stat-grid">{ATTENTION.map(({ key, label, icon }) => tile(key, t(label), data[key], icon))}</div>
          <p className="muted">{t('home.updatedAt', { time: formatDateTime(data.serverNow) })}</p>
        </>
      )}
    </div>
  );
}
