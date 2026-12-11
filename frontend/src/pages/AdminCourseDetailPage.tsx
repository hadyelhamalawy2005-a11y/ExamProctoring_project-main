import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  addSubjectInstructors,
  addSubjectStudents,
  archiveSubject,
  deleteSubject,
  getSubject,
  removeSubjectInstructor,
  removeSubjectStudent,
  restoreSubject,
  setResponsibleInstructor,
  updateSubject,
} from '../api/academics';
import { describeError } from '../api/errors';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Alert, PageLoader } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { MembersManager } from '../components/MembersManager';
import { SubjectForm } from '../components/SubjectForm';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { Person, SubjectDetail } from '../types/api';
import { SubjectStatusBadge } from './AdminCoursesPage';

type Dialog =
  | { kind: 'archive' }
  | { kind: 'delete' }
  | { kind: 'remove'; role: 'Instructor' | 'Student'; person: Person }
  | { kind: 'responsible'; person: Person };

// One course (subject): its details, archive/restore, delete, and its instructors and students. Everything comes from
// GET /api/admin/subjects/{id}; every change is a backend call and the page then shows what the backend answered.
export function AdminCourseDetailPage() {
  const i18n = useI18n();
  const { t, formatDateTime } = i18n;
  const { subjectId = '' } = useParams();
  const navigate = useNavigate();
  const subject = useLoader((signal) => getSubject(subjectId, signal), [subjectId]);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [keepFormer, setKeepFormer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);

  const data = subject.data;
  const archived = data?.status === 'Archived';

  // Runs one backend change; shows its error, or the notice and the new detail.
  const act = async (task: () => Promise<SubjectDetail | void>, done: string) => {
    setBusy(true);
    setFailure(null);
    setNotice(null);
    try {
      const result = await task();
      if (result) subject.setData(result);
      else subject.reload();
      setNotice(done);
      return true;
    } catch (error) {
      setFailure(error);
      subject.reload(); // the server may have changed under us (409, 404): show its current state
      return false;
    } finally {
      setBusy(false);
      setDialog(null);
    }
  };

  const refresh = async () => subject.setData(await getSubject(subjectId));

  const confirmDialog = () => {
    if (!dialog || !data) return;
    if (dialog.kind === 'archive') void act(() => archiveSubject(data.id), t('courses.archived'));
    else if (dialog.kind === 'delete') {
      void (async () => {
        setBusy(true);
        setFailure(null);
        try {
          await deleteSubject(data.id);
          navigate('/admin/courses', { replace: true });
        } catch (error) {
          setFailure(error);
          setDialog(null);
        } finally {
          setBusy(false);
        }
      })();
    } else if (dialog.kind === 'remove') {
      const { role, person } = dialog;
      void act(async () => {
        await (role === 'Instructor' ? removeSubjectInstructor(data.id, person.id) : removeSubjectStudent(data.id, person.id));
      }, t('members.removed'));
    } else if (dialog.kind === 'responsible') {
      const { person } = dialog;
      void act(() => setResponsibleInstructor(data.id, person.id, keepFormer), t('courses.responsibleSet'));
    }
  };

  if (subject.loading && !data) return <PageLoader label={t('courses.loading')} />;

  if (!data) {
    return (
      <div className="page">
        <Alert tone="error">{describeError(subject.error, i18n)}</Alert>
        <Link to="/admin/courses">{t('courses.back')}</Link>
      </div>
    );
  }

  const former = data.responsibleInstructor;
  const rows: Array<[string, string]> = [
    [t('courses.code'), data.code ?? t('courses.noValue')],
    [t('courses.year'), data.academicYear ?? t('courses.noValue')],
    [t('courses.semester'), data.semester ?? t('courses.noValue')],
    [t('courses.responsible'), former ? former.fullName : t('courses.responsibleNone')],
    [t('courses.createdAt'), formatDateTime(data.createdAt)],
  ];

  return (
    <div className="page">
      <Link to="/admin/courses" className="back-link">
        <Icon name="arrowBack" size={18} className="icon-flip" />
        {t('courses.back')}
      </Link>

      {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}
      {notice && <Alert tone="success" onDismiss={() => setNotice(null)}>{notice}</Alert>}
      {archived && <Alert tone="info">{t('courses.archivedNote')}</Alert>}

      <section className="card" aria-labelledby="course-heading">
        <div className="section-header">
          <h1 id="course-heading" dir="auto">
            {data.name}
          </h1>
          <SubjectStatusBadge status={data.status} />
        </div>

        {editing ? (
          <SubjectForm
            idPrefix="edit-course"
            initial={{ name: data.name, code: data.code ?? '', description: data.description ?? '', academicYear: data.academicYear ?? '', semester: data.semester ?? '' }}
            submitLabel="courses.saveChanges"
            onCancel={() => setEditing(false)}
            onSubmit={async (request) => {
              subject.setData(await updateSubject(data.id, request));
              setEditing(false);
              setFailure(null);
              setNotice(t('courses.updated'));
            }}
          />
        ) : (
          <>
            {data.description && (
              <p className="question-text" dir="auto">
                {data.description}
              </p>
            )}
            <dl className="details-grid">
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd dir="auto">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="button-row">
              <button type="button" className="button button-secondary" onClick={() => setEditing(true)} disabled={busy}>
                <Icon name="edit" size={18} />
                {t('courses.edit')}
              </button>
              {archived ? (
                <button type="button" className="button button-secondary" disabled={busy} onClick={() => void act(() => restoreSubject(data.id), t('courses.restored'))}>
                  {t('courses.restore')}
                </button>
              ) : (
                <button type="button" className="button button-secondary" disabled={busy} onClick={() => setDialog({ kind: 'archive' })}>
                  {t('courses.archive')}
                </button>
              )}
              <button type="button" className="button button-danger-outline" disabled={busy} onClick={() => setDialog({ kind: 'delete' })}>
                {t('courses.delete')}
              </button>
            </div>
          </>
        )}
      </section>

      <MembersManager
        idPrefix="course-instructors"
        role="Instructor"
        heading={t('courses.instructors')}
        members={data.instructors}
        canAdd={!archived}
        busy={busy}
        badge={(person) => (person.id === former?.id ? <span className="badge badge-published">{t('courses.responsible')}</span> : null)}
        extraAction={(person) =>
          person.id === former?.id ? null : (
            <button
              type="button"
              className="button button-secondary button-small"
              disabled={busy}
              aria-label={`${t('courses.makeResponsible')} ${person.fullName}`}
              onClick={() => {
                setKeepFormer(false);
                setDialog({ kind: 'responsible', person });
              }}
            >
              {t('courses.makeResponsible')}
            </button>
          )
        }
        onAdd={async (ids) => {
          const result = await addSubjectInstructors(data.id, ids);
          await refresh();
          return result;
        }}
        onRemove={(person) => setDialog({ kind: 'remove', role: 'Instructor', person })}
      />

      <MembersManager
        idPrefix="course-students"
        role="Student"
        heading={t('courses.students')}
        members={data.students}
        canAdd={!archived}
        busy={busy}
        onAdd={async (ids) => {
          const result = await addSubjectStudents(data.id, ids);
          await refresh();
          return result;
        }}
        onRemove={(person) => setDialog({ kind: 'remove', role: 'Student', person })}
      />

      <ConfirmDialog
        open={dialog?.kind === 'archive'}
        title={t('courses.archiveTitle')}
        confirmLabel={t('courses.archive')}
        busy={busy}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      >
        <p>{t('courses.archiveBody')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        title={t('courses.deleteTitle')}
        confirmLabel={t('courses.delete')}
        tone="danger"
        busy={busy}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      >
        <p>{t('courses.deleteBody')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'remove'}
        title={dialog?.kind === 'remove' ? t('members.removeTitle', { name: dialog.person.fullName }) : ''}
        confirmLabel={t('members.remove')}
        tone="danger"
        busy={busy}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      >
        <p>{t('members.removeBody')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'responsible'}
        title={dialog?.kind === 'responsible' ? t('courses.makeResponsibleTitle', { name: dialog.person.fullName }) : ''}
        confirmLabel={t('courses.makeResponsible')}
        busy={busy}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      >
        {former ? (
          <>
            <label className="checkbox-row">
              <input type="checkbox" checked={keepFormer} onChange={(event) => setKeepFormer(event.target.checked)} />
              <span>{t('courses.keepFormer', { name: former.fullName })}</span>
            </label>
            <p className="field-hint">{t('courses.keepFormerHint')}</p>
          </>
        ) : (
          <p>{t('courses.responsibleNone')}</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
