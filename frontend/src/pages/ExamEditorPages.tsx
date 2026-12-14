import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createExam, getExam, updateExam, updateExamSettings } from '../api/exams';
import { ApiError, describeError } from '../api/errors';
import { ExamForm } from '../components/ExamForm';
import { Alert, Spinner } from '../components/Feedback';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import { saveExtras } from '../local/examExtras';
import type { Exam, ExamRequest } from '../types/api';
import { QuestionsPanel } from '../components/QuestionsPanel';
import type { ExamFormExtras } from '../components/ExamForm';

// The subject and the planned total marks are exam settings (PUT /api/exams/{id}/settings), not part of POST /api/exams.
// They are written right after the exam itself, and a failure here never loses the exam: the details page shows the
// settings panel, where the same values can be saved again.
async function saveFormSettings(exam: Exam, extras: ExamFormExtras): Promise<void> {
  if (!extras.subjectId && extras.totalMarks === null) return;
  try {
    await updateExamSettings(exam.id, {
      subjectId: extras.subjectId,
      plannedTotalMarks: extras.totalMarks,
      instructions: exam.instructions ?? null,
      passMarkPercent: exam.passMarkPercent ?? null,
      randomizeQuestions: exam.randomizeQuestions ?? false,
      randomizeOptions: exam.randomizeOptions ?? false,
      allowBackNavigation: exam.allowBackNavigation !== false,
      // Face verification is off on staging and the server refuses this flag while it is (400).
      requireIdentityVerification: false,
    });
  } catch {
    // Not fatal: the exam exists, and the settings panel on its page can save the same values.
  }
}

// POST /api/exams: a new exam always starts as a Draft.
export function CreateExamPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const method = params.get('method') === 'word' ? 'word' : params.get('method') === 'manual' ? 'manual' : null;
  return (
    <div className="page page-narrow">
      <p className="muted">{t('editor.newIntro')}</p>
      <ExamForm
        submitLabel={t('editor.create')}
        onSubmit={async (request, extras) => {
          const exam = await createExam(request);
          await saveFormSettings(exam, extras);
          saveExtras(exam.id, method ? { ...extras, method } : extras);
          if (method === 'word') navigate(`/import?examId=${encodeURIComponent(exam.id)}`, { replace: true });
          else navigate(`/exams/${exam.id}`, { replace: true, state: { notice: 'created' } });
        }}
        onCancel={() => navigate('/exams')}
      />
    </div>
  );
}

// PUT /api/exams/{id}: allowed for Draft and Published exams before they start.
export function EditExamPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const { examId = '' } = useParams();
  const navigate = useNavigate();
  const exam = useLoader((signal) => getExam(examId, signal), [examId]);
  // The 404 / 409 that refused the last save (kept as the error so its text follows the active language).
  const [refusal, setRefusal] = useState<ApiError | null>(null);
  const notFound = exam.error instanceof ApiError && exam.error.status === 404;

  // The server is the authority: after a 404 or 409 the exam is loaded again. The form keeps what the user typed while
  // the exam can still be edited; once it can't be edited (started, cancelled, gone) the form is replaced by the
  // explanation, so nobody stays on a form that can never be saved.
  const save = async (request: ExamRequest, extras: ExamFormExtras) => {
    setRefusal(null);
    try {
      const updated = await updateExam(examId, request);
      await saveFormSettings(updated, extras);
      saveExtras(examId, extras);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
        setRefusal(error);
        exam.reload();
        return;
      }
      throw error; // 400 field errors and other failures are shown by the form itself
    }
    navigate(`/exams/${examId}`, { replace: true, state: { notice: 'saved' } });
  };

  return (
    <div className="page">
      {exam.loading && !exam.data && <Spinner label={t('details.loading')} />}
      {refusal && <Alert tone="error">{describeError(refusal, i18n)}</Alert>}
      {exam.error != null && !(refusal && notFound) && <Alert tone="error">{describeError(exam.error, i18n)}</Alert>}
      {exam.data && (exam.data.phase !== 'Upcoming' || exam.data.status === 'Cancelled') && (
        <Alert tone="info">{exam.data.status === 'Cancelled' ? t('editor.cannotEditCancelled') : t('editor.cannotEditStarted')}</Alert>
      )}
      {exam.data && exam.data.phase === 'Upcoming' && exam.data.status !== 'Cancelled' && !notFound && (
        <ExamForm exam={exam.data} submitLabel={t('editor.save')} onSubmit={save} onCancel={() => navigate(`/exams/${examId}`)} />
      )}
      {exam.data && exam.data.phase === 'Upcoming' && exam.data.status !== 'Cancelled' && !notFound && (
        <QuestionsPanel exam={exam.data} onExamStale={exam.reload} />
      )}
      {notFound && <Link to="/exams">{t('common.backToExams')}</Link>}
    </div>
  );
}
