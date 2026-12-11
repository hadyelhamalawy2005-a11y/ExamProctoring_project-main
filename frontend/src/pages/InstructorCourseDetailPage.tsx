import { Link, useParams, useSearchParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { listCourseStudents, listMySubjects } from '../api/instructor';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { Pagination } from '../components/Pagination';
import { SearchBox } from '../components/SearchBox';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import { SubjectStatusBadge } from './AdminCoursesPage';

const PAGE_SIZE = 20;

// One of the instructor's courses. The backend gives an instructor no course detail endpoint, so the course itself is what
// GET /api/subjects returns (name, code, status, whether they are the responsible instructor); the students come from
// GET /api/subjects/{id}/students (paged, search by name or email), which the server answers with 404 for any course that
// is not the instructor's.
export function InstructorCourseDetailPage() {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const { subjectId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);

  const subjects = useLoader((signal) => listMySubjects(signal), []);
  const students = useLoader((signal) => listCourseStudents(subjectId, { search: search || undefined, page, pageSize: PAGE_SIZE }, signal), [subjectId, search, page]);

  const setQuery = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next);
  };

  const back = (
    <Link to="/courses" className="back-link">
      <Icon name="arrowBack" size={18} className="icon-flip" />
      {t('courses.back')}
    </Link>
  );

  if (subjects.loading && !subjects.data) return <PageLoader label={t('mycourses.loadingCourses')} />;
  if (!subjects.data) {
    return (
      <div className="page">
        {back}
        <Alert tone="error">
          {describeError(subjects.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={subjects.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      </div>
    );
  }

  const subject = subjects.data.items.find((item) => item.id === subjectId);
  if (!subject) {
    return (
      <div className="page">
        {back}
        <Alert tone="error">{t('mycourses.courseNotFound')}</Alert>
      </div>
    );
  }

  return (
    <div className="page">
      {back}
      <section className="card" aria-labelledby="course-heading">
        <div className="section-header">
          <h1 id="course-heading" dir="auto">
            {subject.name}
          </h1>
          <SubjectStatusBadge status={subject.status} />
        </div>
        <div className="badge-row">
          {subject.code && (
            <span className="badge badge-neutral" dir="ltr">
              {subject.code}
            </span>
          )}
          {subject.isResponsible !== null && (
            <span className="badge badge-neutral">{subject.isResponsible ? t('mycourses.responsible') : t('mycourses.coInstructor')}</span>
          )}
        </div>
      </section>

      <section className="card members" aria-labelledby="course-students-heading">
        <h2 id="course-students-heading">
          {t('courses.students')}
          {students.data && <span className="muted"> ({formatNumber(students.data.totalCount)})</span>}
        </h2>
        <SearchBox key={search} value={search} placeholder={t('mycourses.studentSearch')} onSearch={(term) => setQuery({ q: term || undefined, page: undefined })} />
        {students.error != null && (
          <Alert tone="error">
            {describeError(students.error, i18n)}{' '}
            <button type="button" className="link-button" onClick={students.reload}>
              {t('common.tryAgain')}
            </button>
          </Alert>
        )}
        {students.loading && !students.data && <PageLoader label={t('mycourses.loadingStudents')} />}
        {students.data && students.data.items.length === 0 && (
          <EmptyState icon="people" title={search ? t('mycourses.emptyStudentsFiltered') : t('members.empty')}>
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
      </section>
    </div>
  );
}
