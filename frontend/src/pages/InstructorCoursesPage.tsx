import { Link, useSearchParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { listMyGroups, listMyStudents, listMySubjects } from '../api/instructor';
import { Chip } from '../components/Chip';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { Pagination } from '../components/Pagination';
import { SearchBox } from '../components/SearchBox';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import { SubjectStatusBadge } from './AdminCoursesPage';

const PAGE_SIZE = 20;
type Tab = 'courses' | 'groups' | 'students';

// What the signed-in instructor teaches, read-only: their courses (GET /api/subjects, not paged and without search), their
// groups (GET /api/groups, paged, search by name) and the students of both (GET /api/instructor/students, paged, search by
// name or email). The backend returns only what the instructor is assigned to; nothing here is filtered on the client.
// Creating, changing or assigning courses and groups is the administrator's, so none of it is offered.
export function InstructorCoursesPage() {
  const [params, setParams] = useSearchParams();
  const { t } = useI18n();
  const tab: Tab = params.get('tab') === 'groups' ? 'groups' : params.get('tab') === 'students' ? 'students' : 'courses';

  const setQuery = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next);
  };

  return (
    <div className="page">
      <div className="chips" role="group" aria-label={t('mycourses.tabs')}>
        <Chip selected={tab === 'courses'} onClick={() => setParams(new URLSearchParams())}>
          {t('courses.tabCourses')}
        </Chip>
        <Chip selected={tab === 'groups'} onClick={() => setParams(new URLSearchParams({ tab: 'groups' }))}>
          {t('courses.tabGroups')}
        </Chip>
        <Chip selected={tab === 'students'} onClick={() => setParams(new URLSearchParams({ tab: 'students' }))}>
          {t('mycourses.tabStudents')}
        </Chip>
      </div>
      <p className="muted">{t('mycourses.readOnly')}</p>
      {tab === 'courses' && <CoursesTab />}
      {tab === 'groups' && <GroupsTab params={params} setQuery={setQuery} />}
      {tab === 'students' && <StudentsTab params={params} setQuery={setQuery} />}
    </div>
  );
}

interface TabProps {
  params: URLSearchParams;
  setQuery(changes: Record<string, string | undefined>): void;
}

function ErrorAlert({ error, onRetry }: { error: unknown; onRetry(): void }) {
  const i18n = useI18n();
  return (
    <Alert tone="error">
      {describeError(error, i18n)}{' '}
      <button type="button" className="link-button" onClick={onRetry}>
        {i18n.t('common.tryAgain')}
      </button>
    </Alert>
  );
}

function CoursesTab() {
  const { t } = useI18n();
  const subjects = useLoader((signal) => listMySubjects(signal), []);
  const items = subjects.data?.items ?? [];
  return (
    <>
      {subjects.error != null && <ErrorAlert error={subjects.error} onRetry={subjects.reload} />}
      {subjects.loading && !subjects.data && <PageLoader label={t('mycourses.loadingCourses')} />}
      {subjects.data && items.length === 0 && (
        <EmptyState icon="people" title={t('mycourses.emptyCourses')}>
          <p>{t('mycourses.emptyCoursesBody')}</p>
        </EmptyState>
      )}
      {items.length > 0 && (
        <div className="card-list">
          {items.map((subject) => (
            <Link key={subject.id} to={`/courses/${subject.id}`} className="card item-card">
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
                {subject.isResponsible !== null && (
                  <span className="badge badge-neutral">{subject.isResponsible ? t('mycourses.responsible') : t('mycourses.coInstructor')}</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function GroupsTab({ params, setQuery }: TabProps) {
  const { t, formatNumber } = useI18n();
  const search = params.get('q') ?? '';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const groups = useLoader((signal) => listMyGroups({ search: search || undefined, page, pageSize: PAGE_SIZE }, signal), [search, page]);
  return (
    <>
      <SearchBox key={search} value={search} placeholder={t('courses.groupSearchPlaceholder')} onSearch={(term) => setQuery({ q: term || undefined, page: undefined })} />
      {groups.error != null && <ErrorAlert error={groups.error} onRetry={groups.reload} />}
      {groups.loading && !groups.data && <PageLoader label={t('mycourses.loadingGroups')} />}
      {groups.data && groups.data.items.length === 0 && (
        <EmptyState icon="people" title={search ? t('mycourses.emptyGroupsFiltered') : t('mycourses.emptyGroups')}>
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
              <Link key={group.id} to={`/groups/${group.id}`} className="card item-card">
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

function StudentsTab({ params, setQuery }: TabProps) {
  const { t, formatNumber } = useI18n();
  const search = params.get('q') ?? '';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const students = useLoader((signal) => listMyStudents({ search: search || undefined, page, pageSize: PAGE_SIZE }, signal), [search, page]);
  return (
    <>
      <p className="muted">{t('mycourses.studentsIntro')}</p>
      <SearchBox key={search} value={search} placeholder={t('mycourses.studentSearch')} onSearch={(term) => setQuery({ q: term || undefined, page: undefined })} />
      {students.error != null && <ErrorAlert error={students.error} onRetry={students.reload} />}
      {students.loading && !students.data && <PageLoader label={t('mycourses.loadingStudents')} />}
      {students.data && students.data.items.length === 0 && (
        <EmptyState icon="people" title={search ? t('mycourses.emptyStudentsFiltered') : t('mycourses.emptyStudents')}>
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
            {t('mycourses.studentsTotal', { n: formatNumber(students.data.totalCount) })}
          </p>
          <ul className="member-list">
            {students.data.items.map((student) => (
              <li key={student.id} className="member-row">
                <span className="member-info">
                  <bdi>{student.fullName}</bdi>
                  <span dir="ltr" className="item-email">
                    {student.email}
                  </span>
                </span>
              </li>
            ))}
          </ul>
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
    </>
  );
}
