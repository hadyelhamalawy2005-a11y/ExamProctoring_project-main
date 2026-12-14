import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { getExam } from '../api/exams';
import { getAttemptsCsv, getExamReport, listExamAttempts, releaseResults } from '../api/grading';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';

// GET /api/exams/{id}/attempts, POST /results/release, GET /report and the CSV export. Every route is scoped by the
// server to exams the instructor manages (404 otherwise).
export function ExamAttemptsPage() {
  const i18n = useI18n();
  const { t, formatNumber, formatDateTime } = i18n;
  const { examId = '' } = useParams();
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const data = useLoader(
    (signal) => Promise.all([getExam(examId, signal), listExamAttempts(examId, signal), getExamReport(examId, signal)]),
    [examId],
  );
  const [exam, attempts, report] = data.data ?? [null, null, null];

  const release = async () => {
    setBusy(true);
    setError(null);
    try {
      const released = await releaseResults(examId);
      setNotice(t('grading.released', { date: formatDateTime(released.resultsReleasedAt) }));
      data.reload();
    } catch (caught) {
      setError({ cause: caught });
    } finally {
      setBusy(false);
      setConfirmRelease(false);
    }
  };

  const downloadCsv = async () => {
    setError(null);
    try {
      const csv = await getAttemptsCsv(examId);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${exam?.title ?? 'exam'}-attempts.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError({ cause: caught });
    }
  };

  if (data.loading && !data.data) return <PageLoader label={t('grading.loading')} />;

  return (
    <div className="page">
      {exam && (
        <p className="muted">
          <Link to={`/exams/${examId}`}>
            <bdi>{exam.title}</bdi>
          </Link>
        </p>
      )}
      {data.error != null && <Alert tone="error">{describeError(data.error, i18n)}</Alert>}
      {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {report && (
        <>
          <h2 className="section-title">{t('grading.report')}</h2>
          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-card-head">{t('grading.eligible')}</span>
              <span className="stat-value">{formatNumber(report.eligibleStudents)}</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">{t('grading.attempts')}</span>
              <span className="stat-value">{formatNumber(report.attempts)}</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">{t('grading.average')}</span>
              <span className="stat-value">
                {report.averageScore === null ? '—' : formatNumber(report.averageScore, { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">{t('grading.highest')}</span>
              <span className="stat-value">
                {report.highestScore === null ? '—' : formatNumber(report.highestScore, { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">{t('grading.lowest')}</span>
              <span className="stat-value">
                {report.lowestScore === null ? '—' : formatNumber(report.lowestScore, { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">{t('grading.passed')}</span>
              <span className="stat-value">{report.passed === null ? '—' : formatNumber(report.passed)}</span>
            </div>
          </div>
          <div className="button-row">
            <button type="button" className="button button-secondary" onClick={() => void downloadCsv()}>
              {t('grading.csv')}
            </button>
          </div>

          {report.questions.length > 0 && (
            <>
              <h2 className="section-title">{t('grading.perQuestion')}</h2>
              <div className="card-list">
                {report.questions.map((question) => (
                  <div key={question.questionId} className="card">
                    <p dir="auto">
                      <bdi>
                        {question.position}. {question.text}
                      </bdi>
                    </p>
                    <p className="muted" dir="ltr">
                      {t('grading.answered')}: {formatNumber(question.answered)} · {t('grading.average')}:{' '}
                      {question.averageMarks === null ? '—' : formatNumber(question.averageMarks, { maximumFractionDigits: 2 })} /{' '}
                      {formatNumber(question.marks, { maximumFractionDigits: 2 })}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <h2 className="section-title">{t('grading.title')}</h2>
      {attempts && attempts.resultsReleasedAt && (
        <Alert tone="success">{t('grading.released', { date: formatDateTime(attempts.resultsReleasedAt) })}</Alert>
      )}
      {attempts && attempts.items.length === 0 && <EmptyState title={t('grading.empty')} icon="assignment" />}
      {attempts && attempts.items.length > 0 && (
        <>
          <div className="card-list">
            {attempts.items.map((item) => (
              <Link key={item.id} to={`/exams/${examId}/attempts/${item.id}`} className="card item-card">
                <h3>
                  <bdi>{item.studentName}</bdi>
                </h3>
                <p className="muted" dir="ltr">
                  {item.studentEmail}
                </p>
                <div className="badge-row">
                  <span className="muted">{item.status}</span>
                  <span className="muted">{item.gradingStatus}</span>
                  {item.answersToGrade > 0 && <span className="muted">{t('grading.toGrade', { n: formatNumber(item.answersToGrade) })}</span>}
                </div>
                <p className="muted" dir="ltr">
                  {item.totalScore === null ? '—' : formatNumber(item.totalScore, { maximumFractionDigits: 2 })} /{' '}
                  {formatNumber(item.maxScore, { maximumFractionDigits: 2 })}
                </p>
                <span className="link-button">{t('grading.review')}</span>
              </Link>
            ))}
          </div>
          <div className="button-row">
            <button type="button" className="button" disabled={busy} onClick={() => setConfirmRelease(true)}>
              {t('grading.release')}
            </button>
          </div>
          <p className="muted">{t('grading.notReady')}</p>
        </>
      )}

      <ConfirmDialog
        open={confirmRelease}
        title={t('grading.releaseTitle')}
        confirmLabel={t('grading.release')}
        busy={busy}
        onConfirm={() => void release()}
        onCancel={() => setConfirmRelease(false)}
      >
        <p>{t('grading.releaseBody')}</p>
      </ConfirmDialog>
    </div>
  );
}
