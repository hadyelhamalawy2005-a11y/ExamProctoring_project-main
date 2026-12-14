import { useEffect, useState, type FormEvent } from 'react';
import { updateExamSettings } from '../api/exams';
import { ApiError, describeError } from '../api/errors';
import { listSubjects, type Subject } from '../data/subjects';
import { useI18n } from '../i18n/LanguageContext';
import { msg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import type { Exam, ExamSettingsRequest } from '../types/api';
import { focusFirstInvalid } from '../utils/focus';
import { Alert } from './Feedback';
import { FormField, describedBy } from './FormField';
import { Switch } from './Switch';

interface ExamSettingsPanelProps {
  exam: Exam;
  onSaved(exam: Exam): void;
  editable: boolean;
}

// PUT /api/exams/{id}/settings — a full replacement, so every field is sent on every save. The subject is the course the
// exam belongs to: publishing sends the exam to every active student enrolled in it (409 exam_course_required without
// one, 409 exam_audience_required when the course has no active student).
export function ExamSettingsPanel({ exam, onSaved, editable }: ExamSettingsPanelProps) {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const [subjects, setSubjects] = useState<readonly Subject[]>([]);
  const [subjectId, setSubjectId] = useState(exam.subjectId ?? '');
  const [plannedMarks, setPlannedMarks] = useState(exam.plannedTotalMarks === null || exam.plannedTotalMarks === undefined ? '' : String(exam.plannedTotalMarks));
  const [instructions, setInstructions] = useState(exam.instructions ?? '');
  const [passMark, setPassMark] = useState(exam.passMarkPercent === null || exam.passMarkPercent === undefined ? '' : String(exam.passMarkPercent));
  const [randomizeQuestions, setRandomizeQuestions] = useState(exam.randomizeQuestions === true);
  const [randomizeOptions, setRandomizeOptions] = useState(exam.randomizeOptions === true);
  const [allowBackNavigation, setAllowBackNavigation] = useState(exam.allowBackNavigation !== false);
  const [errors, setErrors] = useState<Record<string, Msg>>({});
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void listSubjects().then((list) => {
      if (active) setSubjects(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    setSaved(false);
    const found: Record<string, Msg> = {};
    const marks = plannedMarks.trim() === '' ? null : Number(plannedMarks);
    if (marks !== null && (Number.isNaN(marks) || marks <= 0)) found.plannedTotalMarks = msg('val.marksPositive');
    const pass = passMark.trim() === '' ? null : Number(passMark);
    if (pass !== null && (Number.isNaN(pass) || pass < 0 || pass > 100)) found.passMarkPercent = msg('val.marksNumber');
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(form);
      return;
    }

    const settings: ExamSettingsRequest = {
      subjectId: subjectId || null,
      plannedTotalMarks: marks,
      instructions: instructions.trim() === '' ? null : instructions.trim(),
      passMarkPercent: pass,
      randomizeQuestions,
      randomizeOptions,
      allowBackNavigation,
      // Face verification is off on staging: the server refuses this flag while the service is not configured (400).
      requireIdentityVerification: exam.requireIdentityVerification === true,
    };

    setSubmitting(true);
    try {
      const updated = await updateExamSettings(exam.id, settings);
      setSaved(true);
      onSaved(updated);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) {
        setErrors(serverFieldMsgs(caught.fieldErrors, { all: true }));
        focusFirstInvalid(form);
      }
      setError({ cause: caught });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="card form" onSubmit={(event) => void handleSubmit(event)} noValidate aria-labelledby="settings-heading">
      <h2 id="settings-heading" className="section-title">
        {t('settings.title')}
      </h2>
      {!editable && <p className="muted">{t('settings.locked')}</p>}
      {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}
      {saved && <Alert tone="success">{t('settings.saved')}</Alert>}

      <FormField id="settings-subject" label={t('settings.subject')} error={errors.subjectId} hint={t('settings.subjectHint')}>
        <select
          id="settings-subject"
          value={subjectId}
          disabled={!editable}
          onChange={(event) => setSubjectId(event.target.value)}
          aria-invalid={Boolean(errors.subjectId)}
          aria-describedby={describedBy('settings-subject', errors.subjectId, true)}
        >
          <option value="">{t('settings.noSubject')}</option>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
              {subject.status === 'Archived' ? ` (${t('courses.status.Archived')})` : ''}
            </option>
          ))}
        </select>
      </FormField>

      <FormField id="settings-marks" label={t('settings.plannedMarks')} error={errors.plannedTotalMarks}>
        <input
          id="settings-marks"
          type="number"
          min="0"
          step="0.01"
          dir="ltr"
          value={plannedMarks}
          disabled={!editable}
          onChange={(event) => setPlannedMarks(event.target.value)}
          aria-invalid={Boolean(errors.plannedTotalMarks)}
          aria-describedby={describedBy('settings-marks', errors.plannedTotalMarks)}
        />
      </FormField>

      <FormField id="settings-pass" label={t('settings.passMark')} error={errors.passMarkPercent}>
        <input
          id="settings-pass"
          type="number"
          min="0"
          max="100"
          step="0.01"
          dir="ltr"
          value={passMark}
          disabled={!editable}
          onChange={(event) => setPassMark(event.target.value)}
          aria-invalid={Boolean(errors.passMarkPercent)}
          aria-describedby={describedBy('settings-pass', errors.passMarkPercent)}
        />
      </FormField>

      <FormField id="settings-instructions" label={t('settings.instructions')} error={errors.instructions}>
        <textarea
          id="settings-instructions"
          rows={4}
          dir="auto"
          value={instructions}
          disabled={!editable}
          onChange={(event) => setInstructions(event.target.value)}
        />
      </FormField>

      <Switch id="settings-randomize-questions" label={t('settings.randomizeQuestions')} checked={randomizeQuestions} onChange={setRandomizeQuestions} />
      <Switch id="settings-randomize-options" label={t('settings.randomizeOptions')} checked={randomizeOptions} onChange={setRandomizeOptions} />
      <Switch id="settings-allow-back" label={t('settings.allowBack')} checked={allowBackNavigation} onChange={setAllowBackNavigation} />
      <Switch
        id="settings-require-identity"
        label={t('settings.requireIdentity')}
        hint={t('settings.requireIdentityOff')}
        checked={exam.requireIdentityVerification === true}
        onChange={() => undefined}
      />

      <p className="muted">{t('settings.publishNeedsCourse')}</p>
      <button type="submit" className="button" disabled={!editable || submitting}>
        {submitting ? t('common.saving') : t('settings.save')}
      </button>
      {exam.plannedTotalMarks !== null && exam.plannedTotalMarks !== undefined && (
        <p className="muted">{t('student.totalMarks')}: {formatNumber(exam.plannedTotalMarks, { maximumFractionDigits: 2 })}</p>
      )}
    </form>
  );
}
