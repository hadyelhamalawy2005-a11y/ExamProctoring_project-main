import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { createGroup, createSubject, listGroups, listSubjects } from '../api/academics';
import { describeError } from '../api/errors';
import { Chip } from '../components/Chip';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { GroupForm } from '../components/GroupForm';
import { Icon } from '../components/Icon';
import { Pagination } from '../components/Pagination';
import { SearchBox } from '../components/SearchBox';
import { SubjectForm } from '../components/SubjectForm';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { SubjectStatus } from '../types/api';

const STATUSES: SubjectStatus[] = ['Active', 'Archived'];
const PAGE_SIZE = 20;

export function SubjectStatusBadge({ status }: { status: SubjectStatus }) {
  const { t } = useI18n();
  return <span className={`badge ${status === 'Active' ? 'badge-published' : 'badge-cancelled'}`}>{t(`courses.status.${status}`)}</span>;
}

// GET /api/admin/subjects and /api/admin/groups, paged, with the backend's own search and (for courses) status filter.
// The tab, search, filter and page live in the URL so the back button works.
export function AdminCoursesPage() {
  const [params, setParams] = useSearchParams();
  const { t } = useI18n();
  const tab = params.get('tab') === 'groups' ? 'groups' : 'courses';

  const setQuery = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next);
  };

  return (
    <div className="page">
      <div className="chips" role="group" aria-label={t('courses.tabs')}>
        <Chip selected={tab === 'courses'} onClick={() => setParams(new URLSearchParams())}>
          {t('courses.tabCourses')}
        </Chip>
        <Chip selected={tab === 'groups'} onClick={() => setParams(new URLSearchParams({ tab: 'groups' }))}>
          {t('courses.tabGroups')}
        </Chip>
      </div>
      {tab === 'courses' ? <CoursesTab params={params} setQuery={setQuery} /> : <GroupsTab params={params} setQuery={setQuery} />}
    </div>
  );
}

interface TabProps {
  params: URLSearchParams;
  setQuery(changes: Record<string, string | undefined>): void;
}

function CoursesTab({ params, setQuery }: TabProps) {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const search = params.get('q') ?? '';
  const status = STATUSES.find((value) => value === params.get('status'));
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const subjects = useLoader((signal) => listSubjects({ search: search || undefined, status, page, pageSize: PAGE_SIZE }, signal), [search, status, page]);
  const filtered = Boolean(search || status);

  return (
    <>
      {!creating && (
        <button type="button" className="button button-block" onClick={() => setCreating(true)}>
          <Icon name="add" size={18} />
          {t('courses.new')}
        </button>
      )}
      {notice && <Alert tone="success" onDismiss={() => setNotice(null)}>{notice}</Alert>}
      {creating && (
        <section className="card" aria-labelledby="new-course-heading">
          <h2 id="new-course-heading">{t('courses.createTitle')}</h2>
          <SubjectForm
            idPrefix="new-course"
            submitLabel="courses.create"
            onCancel={() => setCreating(false)}
            onSubmit={async (request) => {
              await createSubject(request);
              setCreating(false);
              setNotice(t('courses.created'));
              subjects.reload();
            }}
          />
        </section>
      )}

      <SearchBox key={search} value={search} placeholder={t('courses.searchPlaceholder')} onSearch={(term) => setQuery({ q: term || undefined, page: undefined })} />
      <div className="chips" role="group" aria-label={t('courses.statusLabel')}>
        <span className="chips-label">{t('courses.statusLabel')}</span>
        <Chip selected={!status} onClick={() => setQuery({ status: undefined, page: undefined })}>
          {t('admin.list.all')}
        </Chip>
        {STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setQuery({ status: value, page: undefined })}>
            {t(`courses.status.${value}`)}
          </Chip>
        ))}
      </div>

      {subjects.error != null && (
        <Alert tone="error">
          {describeError(subjects.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={subjects.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      )}
      {subjects.loading && !subjects.data && <PageLoader label={t('courses.loading')} />}

      {subjects.data && subjects.data.items.length === 0 && (
        <EmptyState icon="people" title={filtered ? t('courses.emptyFiltered') : t('courses.emptyNone')}>
          {subjects.data.totalCount > 0 && (
            <p>
              <button type="button" className="link-button" onClick={() => setQuery({ page: undefined })}>
                {t('admin.list.pastEnd')}
              </button>
            </p>
          )}
        </EmptyState>
      )}

      {subjects.data && subjects.data.items.length > 0 && (
        <>
          <div className="card-list">
            {subjects.data.items.map((subject) => (
              <Link key={subject.id} to={`/admin/courses/${subject.id}`} className="card item-card">
                <h2>
                  <bdi>{subject.name}</bdi>
                </h2>
                {subject.code && (
                  <p dir="ltr" className="item-email">
                    {subject.code}
                  </p>
                )}
                <div className="badge-row">
                  <SubjectStatusBadge status={subject.status} />
                  {subject.academicYear && <span className="badge badge-neutral">{subject.academicYear}</span>}
                  {subject.semester && <span className="badge badge-neutral">{subject.semester}</span>}
                </div>
                <p className="muted">{t('courses.counts', { i: formatNumber(subject.instructorCount), s: formatNumber(subject.studentCount) })}</p>
              </Link>
            ))}
          </div>
          <Pagination
            page={subjects.data.page}
            pageSize={subjects.data.pageSize}
            totalCount={subjects.data.totalCount}
            label={t('admin.pagination.label')}
            noneText={t('admin.pagination.none')}
            onPageChange={(next) => setQuery({ page: String(next) })}
          />
        </>
      )}
    </>
  );
}

function GroupsTab({ params, setQuery }: TabProps) {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const search = params.get('q') ?? '';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const groups = useLoader((signal) => listGroups({ search: search || undefined, page, pageSize: PAGE_SIZE }, signal), [search, page]);
  // The courses a group can belong to. The backend's largest page is 100.
  const subjects = useLoader((signal) => listSubjects({ pageSize: 100 }, signal), []);

  return (
    <>
      {!creating && (
        <button type="button" className="button button-block" onClick={() => setCreating(true)} disabled={!subjects.data}>
          <Icon name="add" size={18} />
          {t('groups.new')}
        </button>
      )}
      {notice && <Alert tone="success" onDismiss={() => setNotice(null)}>{notice}</Alert>}
      {creating && subjects.data && (
        <section className="card" aria-labelledby="new-group-heading">
          <h2 id="new-group-heading">{t('groups.createTitle')}</h2>
          <GroupForm
            idPrefix="new-group"
            subjects={subjects.data.items}
            submitLabel="groups.create"
            onCancel={() => setCreating(false)}
            onSubmit={async (request) => {
              await createGroup(request);
              setCreating(false);
              setNotice(t('groups.created'));
              groups.reload();
            }}
          />
        </section>
      )}

      <SearchBox key={search} value={search} placeholder={t('courses.groupSearchPlaceholder')} onSearch={(term) => setQuery({ q: term || undefined, page: undefined })} />

      {groups.error != null && (
        <Alert tone="error">
          {describeError(groups.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={groups.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      )}
      {groups.loading && !groups.data && <PageLoader label={t('groups.loading')} />}

      {groups.data && groups.data.items.length === 0 && (
        <EmptyState icon="people" title={search ? t('groups.emptyFiltered') : t('groups.emptyNone')}>
          {groups.data.totalCount > 0 && (
            <p>
              <button type="button" className="link-button" onClick={() => setQuery({ page: undefined })}>
                {t('admin.list.pastEnd')}
              </button>
            </p>
          )}
        </EmptyState>
      )}

      {groups.data && groups.data.items.length > 0 && (
        <>
          <div className="card-list">
            {groups.data.items.map((group) => (
              <Link key={group.id} to={`/admin/groups/${group.id}`} className="card item-card">
                <h2>
                  <bdi>{group.name}</bdi>
                </h2>
                {group.subjectName && (
                  <div className="badge-row">
                    <span className="badge badge-neutral">
                      <bdi>{group.subjectName}</bdi>
                    </span>
                  </div>
                )}
                <p className="muted">{t('courses.counts', { i: formatNumber(group.instructorCount), s: formatNumber(group.studentCount) })}</p>
              </Link>
            ))}
          </div>
          <Pagination
            page={groups.data.page}
            pageSize={groups.data.pageSize}
            totalCount={groups.data.totalCount}
            label={t('admin.pagination.label')}
            noneText={t('admin.pagination.none')}
            onPageChange={(next) => setQuery({ page: String(next) })}
          />
        </>
      )}
    </>
  );
}
