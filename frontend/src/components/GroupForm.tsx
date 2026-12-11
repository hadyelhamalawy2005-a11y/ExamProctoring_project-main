import { useState, type FormEvent } from 'react';
import { ApiError, describeError } from '../api/errors';
import { useI18n } from '../i18n/LanguageContext';
import { msg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import type { GroupRequest, SubjectSummary } from '../types/api';
import { focusFirstInvalid } from '../utils/focus';
import { Alert } from './Feedback';
import { FormField, describedBy } from './FormField';

export const GROUP_NAME_MAX = 150; // Domain/Academics/Subject.cs, StudyGroup.NameMaxLength

interface GroupFormProps {
  idPrefix: string;
  subjects: SubjectSummary[];
  initial?: { name: string; subjectId: string | null };
  submitLabel: 'groups.create' | 'courses.saveChanges';
  onSubmit(request: GroupRequest): Promise<void>;
  onCancel(): void;
}

export function GroupForm({ idPrefix, subjects, initial, submitLabel, onSubmit, onCancel }: GroupFormProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const [name, setName] = useState(initial?.name ?? '');
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? '');
  const [errors, setErrors] = useState<Record<string, Msg>>({});
  const [failure, setFailure] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setFailure(null);
    const found: Record<string, Msg> = {};
    if (!name.trim()) found.name = msg('groups.val.nameRequired');
    else if (name.trim().length > GROUP_NAME_MAX) found.name = msg('courses.val.tooLong', { max: GROUP_NAME_MAX });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(form);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), subjectId: subjectId || null });
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setErrors(serverFieldMsgs(error.fieldErrors));
        focusFirstInvalid(form);
      }
      setFailure(error);
    } finally {
      setSubmitting(false);
    }
  };

  const nameId = `${idPrefix}-name`;
  const subjectField = `${idPrefix}-subject`;

  return (
    <form className="question-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}
      <FormField id={nameId} label={t('groups.name')} error={errors.name}>
        <input
          id={nameId}
          dir="auto"
          value={name}
          disabled={submitting}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={describedBy(nameId, errors.name)}
        />
      </FormField>
      <FormField id={subjectField} label={t('groups.subject')} error={errors.subjectId}>
        <select id={subjectField} value={subjectId} disabled={submitting} onChange={(event) => setSubjectId(event.target.value)}>
          <option value="">{t('groups.noSubject')}</option>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
              {subject.status === 'Archived' ? ` (${t('courses.status.Archived')})` : ''}
            </option>
          ))}
        </select>
      </FormField>
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={onCancel} disabled={submitting}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="button" disabled={submitting}>
          {submitting ? t('common.saving') : t(submitLabel)}
        </button>
      </div>
    </form>
  );
}
