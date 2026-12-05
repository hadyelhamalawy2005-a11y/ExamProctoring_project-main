import { Link } from 'react-router-dom';
import { listAccounts } from '../api/admin';
import { describeError } from '../api/errors';
import { Alert, PageLoader } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { AccountListParams } from '../types/api';

interface Counts {
  instructors: number;
  students: number;
  deactivated: number;
}

// Every number is the totalCount of a real GET /api/admin/accounts query (one row per page is enough to read it).
// The backend has no courses, enrollments, activations, imports or admin activity log yet, so there is nothing to
// count for those and they are not shown as zero: the card at the bottom says they are waiting for the backend.
const count = async (params: AccountListParams, signal: AbortSignal) => (await listAccounts({ ...params, pageSize: 1 }, signal)).totalCount;

export function AdminDashboardPage() {
  const { t, formatNumber } = useI18n();
  const i18n = useI18n();
  const counts = useLoader<Counts>(async (signal) => {
    const [instructors, students, deactivated] = await Promise.all([
      count({ role: 'Instructor' }, signal),
      count({ role: 'Student' }, signal),
      count({ status: 'Deactivated' }, signal),
    ]);
    return { instructors, students, deactivated };
  }, []);

  const cards = counts.data
    ? [
        { key: 'instructors', label: t('admin.dash.instructors'), value: counts.data.instructors, to: '/admin/accounts?role=Instructor' },
        { key: 'students', label: t('admin.dash.students'), value: counts.data.students, to: '/admin/accounts?role=Student' },
        { key: 'deactivated', label: t('admin.dash.deactivated'), value: counts.data.deactivated, to: '/admin/accounts?status=Deactivated' },
      ]
    : [];

  return (
    <div className="page">
      {counts.loading && !counts.data && <PageLoader label={t('admin.dash.loading')} />}
      {counts.error != null && (
        <Alert tone="error">
          {describeError(counts.error, i18n)}{' '}
          <button type="button" className="button button-secondary button-small" onClick={counts.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      )}

      {counts.data && (
        <div className="stat-grid">
          {cards.map((card) => (
            <Link key={card.key} to={card.to} className="stat-card" data-testid={`dash-${card.key}`}>
              <span className="sr-only">{`${card.label}: ${formatNumber(card.value)}`}</span>
              <span className="stat-card-head" aria-hidden="true">
                <Icon name="users" size={20} />
                {card.label}
              </span>
              <span className="stat-value" aria-hidden="true">
                {formatNumber(card.value)}
              </span>
            </Link>
          ))}
        </div>
      )}

      <div className="card notice-card">
        <h2>{t('admin.dash.pendingTitle')}</h2>
        <p className="muted">{t('admin.dash.pendingBody')}</p>
      </div>
    </div>
  );
}
