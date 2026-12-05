import { Link, useSearchParams } from 'react-router-dom';
import { listAccounts } from '../api/admin';
import { describeError } from '../api/errors';
import { Chip } from '../components/Chip';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { Pagination } from '../components/Pagination';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { AccountStatus } from '../types/api';
import { AccountStatusBadge } from './AdminAccountsPage';

const STATUSES: AccountStatus[] = ['Active', 'Deactivated'];
const PAGE_SIZE = 20; // the backend default

// The students of GET /api/admin/accounts?role=Student, paged. The backend has no search parameter, no national or college
// ID in the list, no course enrollment and no Excel import yet (docs/Frontend_Pending_Backend.md), so none of those is
// shown or offered as if it worked. The status filter and the page live in the URL so the back button works.
export function AdminStudentsPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const [params, setParams] = useSearchParams();
  const status = STATUSES.find((value) => value === params.get('status'));
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);

  const students = useLoader((signal) => listAccounts({ role: 'Student', status, page, pageSize: PAGE_SIZE }, signal), [status, page]);

  const setQuery = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next);
  };

  return (
    <div className="page">
      <div className="action-grid">
        <div className="card notice-card">
          <h2>{t('admin.students.addTitle')}</h2>
          <p className="muted">{t('admin.students.addBody')}</p>
          <Link to="/admin/students/new" className="button button-block">
            <Icon name="personAdd" size={18} />
            {t('admin.list.newStudent')}
          </Link>
        </div>
        <div className="card notice-card" data-testid="excel-import">
          <h2>{t('admin.students.importTitle')}</h2>
          <p className="muted">{t('admin.students.importBody')}</p>
          <button type="button" className="button button-secondary button-block" disabled>
            <Icon name="upload" size={18} />
            {t('admin.students.importButton')}
          </button>
          <p className="field-hint">{t('admin.students.importUnavailable')}</p>
        </div>
      </div>

      <div className="chips" role="group" aria-label={t('admin.list.status')}>
        <span className="chips-label">{t('admin.list.status')}</span>
        <Chip selected={!status} onClick={() => setQuery({ status: undefined, page: undefined })}>
          {t('admin.list.all')}
        </Chip>
        {STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setQuery({ status: value, page: undefined })}>
            {t(`account.status.${value}`)}
          </Chip>
        ))}
      </div>

      {students.error != null && (
        <Alert tone="error">
          {describeError(students.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={students.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      )}

      {students.loading && !students.data && <PageLoader label={t('admin.students.loading')} />}

      {students.data && students.data.items.length === 0 && (
        <EmptyState icon="people" title={status ? t('admin.students.emptyFiltered') : t('admin.students.emptyNone')}>
          {students.data.totalCount > 0 && (
            <p>
              <button type="button" className="link-button" onClick={() => setQuery({ page: undefined })}>
                {t('admin.list.pastEnd')}
              </button>
            </p>
          )}
        </EmptyState>
      )}

      {students.data && students.data.items.length > 0 && (
        <>
          <p className="muted" data-testid="students-total">
            {t('admin.students.total', { n: i18n.formatNumber(students.data.totalCount) })}
          </p>
          <div className="card-list">
            {students.data.items.map((student) => (
              <Link key={student.id} to={`/admin/accounts/${student.id}`} className="card item-card">
                <h2>
                  <bdi>{student.fullName}</bdi>
                </h2>
                <p dir="ltr" className="item-email">
                  {student.email}
                </p>
                <div className="badge-row">
                  <AccountStatusBadge status={student.accountStatus} />
                  {student.isLockedOut && <span className="badge badge-phase-open">{t('admin.detail.lockedOut')}</span>}
                  {student.mustChangePassword && <span className="badge badge-phase-open">{t('admin.detail.mustChange')}</span>}
                </div>
                <p className="muted">
                  {t('admin.detail.lastLogin')}: {student.lastLoginAt ? i18n.formatDateTime(student.lastLoginAt) : t('admin.list.never')}
                </p>
              </Link>
            ))}
          </div>
          <Pagination
            page={students.data.page}
            pageSize={students.data.pageSize}
            totalCount={students.data.totalCount}
            label={t('admin.pagination.label')}
            noneText={t('admin.pagination.none')}
            onPageChange={(next) => setQuery({ page: String(next) })}
          />
        </>
      )}
    </div>
  );
}
