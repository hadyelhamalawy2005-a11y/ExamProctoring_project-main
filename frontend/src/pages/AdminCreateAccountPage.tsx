import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { createInstructor, createStudent } from '../api/admin';
import { listSubjects } from '../api/academics';
import { ApiError, describeError } from '../api/errors';
import { Alert } from '../components/Feedback';
import { FormField, describedBy } from '../components/FormField';
import { IdentityDocumentField } from '../components/IdentityDocumentField';
import { useI18n } from '../i18n/LanguageContext';
import { msg, resolveMsg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import type { CreateInstructorResponse, CreateStudentResponse, SubjectSummary } from '../types/api';
import type { TranslationKey } from '../i18n/en';
import { focusFirstInvalid } from '../utils/focus';
import { emptyIdentity, studentFormData, validateNewStudent, type IdentityValues } from '../utils/identity';
import { LIMITS, validateInstructorForm } from '../utils/validation';

type NewAccountRole = 'Instructor' | 'Student';

const TEXT: Record<NewAccountRole, { title: TranslationKey; intro: TranslationKey; submit: TranslationKey; created: TranslationKey }> = {
  Instructor: { title: 'admin.create.title', intro: 'admin.create.intro', submit: 'admin.create.submit', created: 'admin.create.createdTitle' },
  Student: { title: 'admin.createStudent.title', intro: 'admin.createStudent.intro', submit: 'admin.createStudent.submit', created: 'admin.createStudent.createdTitle' },
};

// Creates an Instructor (POST /api/admin/instructors) or a Student (POST /api/admin/students, multipart). The server
// picks the role from the endpoint. Neither response carries a password any more: an instructor activates the account
// through an emailed link, and a student signs in with the National ID or activates the account, as initialPassword
// says. Email is off on staging, so no link is delivered there; the screen says so.
export function AdminCreateAccountPage({ role }: { role: NewAccountRole }) {
  const i18n = useI18n();
  const { t, formatDateTime } = i18n;
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [academicId, setAcademicId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<SubjectSummary[]>([]);
  const [errors, setErrors] = useState<Record<string, Msg>>({});
  const [failure, setFailure] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdInstructor, setCreatedInstructor] = useState<CreateInstructorResponse | null>(null);
  const [createdStudent, setCreatedStudent] = useState<CreateStudentResponse | null>(null);
  // Identity documents (students only). In memory only: never written to any storage, never logged.
  const [identity, setIdentity] = useState<IdentityValues>(emptyIdentity);
  const text = TEXT[role];
  const idBase = role.toLowerCase();

  useEffect(() => {
    let active = true;
    void listSubjects({ pageSize: 100, status: 'Active' })
      .then((page) => {
        if (active) setSubjects(page.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setFailure(null);
    const clientErrors =
      role === 'Student'
        ? {
            ...validateInstructorForm({ fullName, email: 'placeholder@example.com' }),
            ...validateNewStudent({ fullName, academicId, nationalIdNumber: identity.nationalIdNumber, identity }),
          }
        : validateInstructorForm({ fullName, email });
    if (role === 'Student') delete clientErrors.email;
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) {
      focusFirstInvalid(form);
      return;
    }

    setSubmitting(true);
    try {
      if (role === 'Student') {
        const account = await createStudent(
          studentFormData({
            fullName,
            academicId,
            nationalIdNumber: identity.nationalIdNumber,
            subjectId: subjectId || null,
            identity,
          }),
        );
        setCreatedStudent(account);
      } else {
        const account = await createInstructor({ fullName: fullName.trim(), email: email.trim(), courseIds });
        if (account.role !== role) {
          // Never present an account as created with the wrong role.
          setFailure(new Error(`Expected a ${role} account but the server returned ${account.role}.`));
          return;
        }
        setCreatedInstructor(account);
      }
      setFullName('');
      setEmail('');
      setAcademicId('');
      setSubjectId('');
      setCourseIds([]);
      setIdentity(emptyIdentity());
    } catch (error) {
      if (error instanceof ApiError && error.status === 400 && Object.keys(error.fieldErrors).length > 0) {
        setErrors(serverFieldMsgs(error.fieldErrors, { all: true }));
        focusFirstInvalid(form);
      } else if (error instanceof ApiError && error.status === 409 && error.code === 'duplicate_account') {
        setErrors(role === 'Student' ? { academicId: msg('val.duplicateAccount') } : { email: msg('val.duplicateAccount') });
        focusFirstInvalid(form);
      } else {
        setFailure(error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (createdInstructor) {
    return (
      <div className="page page-narrow">
        <h1>{t(text.created)}</h1>
        <p dir="auto">
          <strong>{createdInstructor.fullName}</strong> <span dir="ltr">({createdInstructor.email})</span>
        </p>
        <Alert tone="info">
          <strong>{t('admin.activationTitle')}</strong> {t('admin.activationBody')}
        </Alert>
        <p className="muted">{t('admin.resetEmailSent', { date: formatDateTime(createdInstructor.activationLinkExpiresAt) })}</p>
        <p className="button-row">
          <Link className="button button-secondary" to={`/admin/accounts/${createdInstructor.id}`}>
            {t('admin.create.open')}
          </Link>
          <Link className="button button-secondary" to="/admin/accounts">
            {t('admin.detail.back')}
          </Link>
        </p>
      </div>
    );
  }

  if (createdStudent) {
    return (
      <div className="page page-narrow">
        <h1>{t(text.created)}</h1>
        <p dir="auto">
          <strong>{createdStudent.fullName}</strong> <span dir="ltr">({createdStudent.email})</span>
        </p>
        <Alert tone="info">
          {createdStudent.initialPassword === 'national_id' ? t('admin.initialPassword.national_id') : t('admin.initialPassword.activation_link')}
        </Alert>
        <p className="button-row">
          <Link className="button button-secondary" to={`/admin/accounts/${createdStudent.id}`}>
            {t('admin.create.open')}
          </Link>
          <Link className="button button-secondary" to="/admin/accounts">
            {t('admin.detail.back')}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="page page-narrow">
      <h1>{t(text.title)}</h1>
      <p className="muted">{t(text.intro)}</p>
      <form className="card form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}
        <FormField id={`${idBase}-name`} label={t('reg.fullName')} error={errors.fullName}>
          <input
            id={`${idBase}-name`}
            dir="auto"
            autoComplete="off"
            maxLength={LIMITS.fullNameMax + 20}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={describedBy(`${idBase}-name`, errors.fullName)}
          />
        </FormField>

        {role === 'Instructor' ? (
          <>
            <FormField id="instructor-email" label={t('reg.email')} error={errors.email}>
              <input
                id="instructor-email"
                type="email"
                dir="ltr"
                autoComplete="off"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={describedBy('instructor-email', errors.email)}
              />
            </FormField>
            <FormField id="instructor-courses" label={t('admin.courses')} hint={t('admin.coursesHint')} error={errors.courseIds}>
              <select
                id="instructor-courses"
                multiple
                size={Math.min(6, Math.max(3, subjects.length))}
                value={courseIds}
                onChange={(event) => setCourseIds(Array.from(event.target.selectedOptions, (option) => option.value))}
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </FormField>
          </>
        ) : (
          <>
            <FormField id="student-academic" label={t('admin.academicId')} error={errors.academicId}>
              <input
                id="student-academic"
                dir="ltr"
                autoComplete="off"
                value={academicId}
                onChange={(event) => setAcademicId(event.target.value)}
                aria-invalid={Boolean(errors.academicId)}
                aria-describedby={describedBy('student-academic', errors.academicId)}
              />
            </FormField>
            <FormField id="student-subject" label={t('settings.subject')}>
              <select id="student-subject" value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
                <option value="">{t('settings.noSubject')}</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </FormField>
            <section className="id-section" aria-labelledby="identity-heading">
              <h2 id="identity-heading">{t('identity.title')}</h2>
              <p className="muted">{t('identity.intro')}</p>
              {errors.identity && (
                <p className="field-error" role="alert">
                  {resolveMsg(errors.identity, i18n)}
                </p>
              )}
              <IdentityDocumentField
                id="national-id"
                title="identity.national"
                numberLabel="identity.nationalNumber"
                file={identity.nationalIdImage}
                number={identity.nationalIdNumber}
                imageError={errors.nationalIdImage}
                numberError={errors.nationalIdNumber}
                disabled={submitting}
                onFile={(nationalIdImage) => setIdentity((previous) => ({ ...previous, nationalIdImage }))}
                onNumber={(nationalIdNumber) => setIdentity((previous) => ({ ...previous, nationalIdNumber }))}
              />
              <IdentityDocumentField
                id="college-id"
                title="identity.college"
                numberLabel="identity.collegeNumber"
                file={identity.collegeIdImage}
                number={identity.collegeStudentId}
                imageError={errors.collegeIdImage}
                numberError={errors.collegeStudentId}
                disabled={submitting}
                onFile={(collegeIdImage) => setIdentity((previous) => ({ ...previous, collegeIdImage }))}
                onNumber={(collegeStudentId) => setIdentity((previous) => ({ ...previous, collegeStudentId }))}
              />
            </section>
          </>
        )}

        <div className="form-actions">
          <Link className="button button-secondary" to="/admin/accounts">
            {t('common.cancel')}
          </Link>
          <button type="submit" className="button" disabled={submitting}>
            {submitting ? t('common.saving') : t(text.submit)}
          </button>
        </div>
      </form>
    </div>
  );
}
