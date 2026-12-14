import { Link, useSearchParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { listStudentExams } from '../api/student';
import { Chip } from '../components/Chip';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { Pagination } from '../components/Pagination';
import { StatusBadge } from '../components/StatusBadge';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { StudentExamFilter } from '../types/api';
import { formatDuration } from '../utils/dates';

const FILTERS: StudentExamFilter[] = ['all', 'upcoming', 'available', 'completed', 'missed', 'terminated'];
const PAGE_SIZE = 10;

const asFilter = (value: string | null): StudentExamFilter =>
  FILTERS.includes(value as StudentExamFilter) ? (value as StudentExamFilter) : 'all';

// GET /api/student/exams?filter=&page=&pageSize= — only the exams the student's audience includes (course enrollment
// for every new exam). The filter and the page live in the URL so a list can be linked and reloaded.
export function StudentExamsPage() {
  const i18n = useI18n();
  const { t, formatNumber, formatDateTime } = i18n;
  const [params, setParams] = useSearchParams();
  const filter = asFilter(params.get('filter'));
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const exams = useLoader((signal) => listStudentExams({ filter, page, pageSize: PAGE_SIZE }, signal), [filter, page]);

  const setFilter = (next: StudentExamFilter) => {
    const updated = new URLSearchParams(params);
    if (next === 'all') updated.delete('filter');
    else updated.set('filter', next);
    updated.delete('page');
    setParams(updated, { replace: true });
  };

  const setPage = (next: number) => {
    const updated = new URLSearchParams(params);
    if (next <= 1) updated.delete('page');
    else updated.set('page', String(next));
    setParams(updated, { replace: true });
  };

  return (
    <div className="page">
      <div className="chips" role="group" aria-label={t('list.status')}>
        {FILTERS.map((value) => (
          <Chip key={value} selected={filter === value} onClick={() => setFilter(value)}>
            {t(`student.filter.${value}`)}
          </Chip>
        ))}
      </div>

      {exams.loading && !exams.data && <PageLoader label={t('student.loading')} />}
      {exams.error != null && (
        <Alert tone="error">
          {describeError(exams.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={exams.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      )}

      {exams.data && exams.data.items.length === 0 && <EmptyState title={t('student.empty')} icon="examSheet" />}

      {exams.data && exams.data.items.length > 0 && (
        <>
          <div className="card-list">
            {exams.data.items.map((exam) => {
              const action = exam.canStart ? (exam.attempt ? t('student.resume') : t('student.start')) : t('student.open');
              return (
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
                    <StatusBadge status={exam.status} />
                    {exam.resultAvailable && <span className="muted">{t('student.result')}</span>}
                  </div>
                  <p className="muted">
                    {formatDateTime(exam.startsAt)} · {formatDuration(exam.durationMinutes, t)} ·{' '}
                    {t('student.questions', { n: formatNumber(exam.questionCount) })} ·{' '}
                    {t('student.marks', { n: formatNumber(exam.totalMarks, { maximumFractionDigits: 2 }) })}
                  </p>
                  <span className="link-button">{action}</span>
                </Link>
              );
            })}
          </div>
          <Pagination page={exams.data.page} pageSize={exams.data.pageSize} totalCount={exams.data.totalCount} onPageChange={setPage} label={t('student.examsTitle')} noneText={t('student.empty')} />
        </>
      )}
    </div>
  );
}
