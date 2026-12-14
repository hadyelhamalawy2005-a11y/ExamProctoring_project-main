import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { acceptProctoringConsent, getStudentExam, startAttempt } from '../api/student';
import { Alert, PageLoader } from '../components/Feedback';
import { PhaseBadge, StatusBadge } from '../components/StatusBadge';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import { formatDuration } from '../utils/dates';

// GET /api/student/exams/{id}, POST /api/exams/{id}/consent and POST /api/exams/{id}/attempts.
// The three calls are web-only on the server for the attempt part: the session must come from an allowed origin.
export function StudentExamDetailPage() {
  const i18n = useI18n();
  const { t, formatDateTime, formatNumber } = i18n;
  const { examId = '' } = useParams();
  const navigate = useNavigate();
  const exam = useLoader((signal) => getStudentExam(examId, signal), [examId]);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState<'consent' | 'start' | null>(null);
  const [error, setError] = useState<{ cause: unknown } | null>(null);

  if (exam.loading && !exam.data) return <PageLoader label={t('details.loading')} />;
  if (!exam.data) {
    return (
      <div className="page">
        <Alert tone="error">{describeError(exam.error, i18n)}</Alert>
        <Link to="/student/exams">{t('attempt.backToExams')}</Link>
      </div>
    );
  }

  const data = exam.data;
  const consentGiven = data.proctoringConsentGiven === true;
  const attempt = data.attempt;

  const giveConsent = async () => {
    setBusy('consent');
    setError(null);
    try {
      await acceptProctoringConsent(data.id);
      exam.reload();
    } catch (caught) {
      setError({ cause: caught });
    } finally {
      setBusy(null);
    }
  };

  const start = async () => {
    setBusy('start');
    setError(null);
    try {
      const started = await startAttempt(data.id);
      navigate(`/student/attempts/${started.id}`, { replace: true });
    } catch (caught) {
      setError({ cause: caught });
      exam.reload();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page">
      <Link to="/student/exams" className="link-button">
        {t('attempt.backToExams')}
      </Link>

      <section className="card" aria-labelledby="exam-heading">
        <div className="section-header">
          <div>
            <h1 id="exam-heading">
              <bdi>{data.title}</bdi>
            </h1>
            <div className="badge-row">
              <StatusBadge status={data.status} />
              <PhaseBadge phase={data.phase} />
            </div>
          </div>
        </div>

        {data.subjectName && (
          <p className="muted">
            {t('student.subject')}: <bdi>{data.subjectName}</bdi>
          </p>
        )}
        {data.description && (
          <p dir="auto">
            <bdi>{data.description}</bdi>
          </p>
        )}

        <dl className="details-grid">
          <div>
            <dt>{t('details.starts')}</dt>
            <dd>{formatDateTime(data.startsAt)}</dd>
          </div>
          <div>
            <dt>{t('details.ends')}</dt>
            <dd>{formatDateTime(data.endsAt)}</dd>
          </div>
          <div>
            <dt>{t('details.duration')}</dt>
            <dd>{formatDuration(data.durationMinutes, t)}</dd>
          </div>
          <div>
            <dt>{t('questions.title')}</dt>
            <dd>{formatNumber(data.questionCount)}</dd>
          </div>
          <div>
            <dt>{t('student.totalMarks')}</dt>
            <dd>{formatNumber(data.totalMarks, { maximumFractionDigits: 2 })}</dd>
          </div>
        </dl>

        <h2 className="section-title">{t('student.instructions')}</h2>
        <p dir="auto">{data.instructions ? <bdi>{data.instructions}</bdi> : <span className="muted">{t('student.noInstructions')}</span>}</p>
      </section>

      {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}

      {data.requiresIdentityVerification && (
        <Alert tone="warning">
          <strong>{t('student.identityTitle')}</strong> {t('student.identityOff')}
        </Alert>
      )}

      {data.canStart && !consentGiven && (
        <section className="card" aria-labelledby="consent-heading">
          <h2 id="consent-heading" className="section-title">
            {t('student.consentTitle')}
          </h2>
          <p>{t('student.consentBody')}</p>
          <label className="checkbox-row">
            <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
            <span>{t('student.consentAccept')}</span>
          </label>
          <button type="button" className="button" disabled={!accepted || busy !== null} onClick={() => void giveConsent()}>
            {busy === 'consent' ? t('common.saving') : t('student.consentAccept')}
          </button>
        </section>
      )}

      <section className="card">
        {data.canStart ? (
          <>
            {consentGiven && <p className="muted">{t('student.consentGiven')}</p>}
            <p className="muted">{t('attempt.notice')}</p>
            <button type="button" className="button button-block" disabled={!consentGiven || busy !== null} onClick={() => void start()}>
              {busy === 'start' ? t('common.working') : attempt ? t('student.resume') : t('student.start')}
            </button>
          </>
        ) : (
          <>
            {data.phase === 'Upcoming' && <p className="muted">{t('student.notStarted')}</p>}
            {data.phase === 'Closed' && !attempt && <p className="muted">{t('student.closed')}</p>}
            {attempt && (
              <p className="muted">
                {t('grading.status')}: {attempt.status}
              </p>
            )}
            {data.resultAvailable && attempt && (
              <Link className="button button-block" to={`/student/attempts/${attempt.id}/result`}>
                {t('student.result')}
              </Link>
            )}
            {attempt && attempt.status === 'InProgress' && (
              <Link className="button button-block" to={`/student/attempts/${attempt.id}`}>
                {t('student.resume')}
              </Link>
            )}
          </>
        )}
      </section>
    </div>
  );
}
