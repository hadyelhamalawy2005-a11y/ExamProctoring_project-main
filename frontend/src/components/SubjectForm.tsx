import { useState, type FormEvent } from 'react';
import { ApiError, describeError } from '../api/errors';
import { useI18n } from '../i18n/LanguageContext';
import { msg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import type { SubjectRequest } from '../types/api';
import { focusFirstInvalid } from '../utils/focus';
import { Alert } from './Feedback';
import { FormField, describedBy } from './FormField';

// Limits of Domain/Academics/Subject.cs.
export const SUBJECT_LIMITS = { name: 150, code: 30, description: 1000, academicYear: 20, semester: 30 } as const;

interface SubjectFormProps {
  idPrefix: string;
  initial?: Partial<SubjectRequest>;
  submitLabel: 'courses.create' | 'courses.saveChanges';
  onSubmit(request: SubjectRequest): Promise<void>;
  onCancel(): void;
}

// Create and edit share this form. Every field is sent as text; an empty optional field clears it on an update.
export function SubjectForm({ idPrefix, initial, submitLabel, onSubmit, onCancel }: SubjectFormProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const [values, setValues] = useState<SubjectRequest>({
    name: initial?.name ?? '',
    code: initial?.code ?? '',
    description: initial?.description ?? '',
    academicYear: initial?.academicYear ?? '',
    semester: initial?.semester ?? '',
  });
  const [errors, setErrors] = useState<Record<string, Msg>>({});
  const [failure, setFailure] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof SubjectRequest) => (event: { target: { value: string } }) => setValues((previous) => ({ ...previous, [key]: event.target.value }));

  const validate = (): Record<string, Msg> => {
    const found: Record<string, Msg> = {};
    if (!values.name.trim()) found.name = msg('courses.val.nameRequired');
    for (const key of Object.keys(SUBJECT_LIMITS) as Array<keyof typeof SUBJECT_LIMITS>) {
      if (values[key].trim().length > SUBJECT_LIMITS[key] && !found[key]) found[key] = msg('courses.val.tooLong', { max: SUBJECT_LIMITS[key] });
    }
    return found;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setFailure(null);
    const clientErrors = validate();
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) {
      focusFirstInvalid(form);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        name: values.name.trim(),
        code: values.code.trim(),
        description: values.description.trim(),
        academicYear: values.academicYear.trim(),
        semester: values.semester.trim(),
      });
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

  const field = (key: keyof SubjectRequest, label: string, control: 'input' | 'textarea' = 'input', dir?: 'ltr') => {
    const id = `${idPrefix}-${key}`;
    const props = {
      id,
      value: values[key],
      onChange: set(key),
      disabled: submitting,
      dir: dir ?? 'auto',
      'aria-invalid': Boolean(errors[key]),
      'aria-describedby': describedBy(id, errors[key]),
    };
    return (
      <FormField id={id} label={label} error={errors[key]}>
        {control === 'textarea' ? <textarea rows={3} {...props} /> : <input {...props} />}
      </FormField>
    );
  };

  return (
    <form className="question-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}
      {field('name', t('courses.name'))}
      <div className="form-row">
        {field('code', t('courses.code'), 'input', 'ltr')}
        {field('academicYear', t('courses.year'))}
        {field('semester', t('courses.semester'))}
      </div>
      {field('description', t('courses.description'), 'textarea')}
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
