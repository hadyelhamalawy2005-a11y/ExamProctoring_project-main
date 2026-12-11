import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  addGroupInstructors,
  addGroupStudents,
  deleteGroup,
  getGroup,
  listSubjects,
  removeGroupInstructor,
  removeGroupStudent,
  updateGroup,
} from '../api/academics';
import { describeError } from '../api/errors';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Alert, PageLoader } from '../components/Feedback';
import { GroupForm } from '../components/GroupForm';
import { Icon } from '../components/Icon';
import { MembersManager } from '../components/MembersManager';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { Person } from '../types/api';

type Dialog = { kind: 'delete' } | { kind: 'remove'; role: 'Instructor' | 'Student'; person: Person };

// One group: its name, the course it belongs to (optional), and its instructors and students.
// GET/PUT/DELETE /api/admin/groups/{id} and the members endpoints under it.
export function AdminGroupDetailPage() {
  const i18n = useI18n();
  const { t, formatDateTime } = i18n;
  const { groupId = '' } = useParams();
  const navigate = useNavigate();
  const group = useLoader((signal) => getGroup(groupId, signal), [groupId]);
  const subjects = useLoader((signal) => listSubjects({ pageSize: 100 }, signal), []);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);

  const data = group.data;
  const refresh = async () => group.setData(await getGroup(groupId));

  const confirmDialog = async () => {
    if (!dialog || !data) return;
    setBusy(true);
    setFailure(null);
    setNotice(null);
    try {
      if (dialog.kind === 'delete') {
        await deleteGroup(data.id);
        navigate('/admin/courses?tab=groups', { replace: true });
        return;
      }
      await (dialog.role === 'Instructor' ? removeGroupInstructor(data.id, dialog.person.id) : removeGroupStudent(data.id, dialog.person.id));
      await refresh();
      setNotice(t('members.removed'));
    } catch (error) {
      setFailure(error);
      group.reload();
    } finally {
      setBusy(false);
      setDialog(null);
    }
  };

  if (group.loading && !data) return <PageLoader label={t('groups.loading')} />;

  if (!data) {
    return (
      <div className="page">
        <Alert tone="error">{describeError(group.error, i18n)}</Alert>
        <Link to="/admin/courses?tab=groups">{t('groups.back')}</Link>
      </div>
    );
  }

  return (
    <div className="page">
      <Link to="/admin/courses?tab=groups" className="back-link">
        <Icon name="arrowBack" size={18} className="icon-flip" />
        {t('groups.back')}
      </Link>

      {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}
      {notice && <Alert tone="success" onDismiss={() => setNotice(null)}>{notice}</Alert>}

      <section className="card" aria-labelledby="group-heading">
        <h1 id="group-heading" dir="auto">
          {data.name}
        </h1>
        {editing && subjects.data ? (
          <GroupForm
            idPrefix="edit-group"
            subjects={subjects.data.items}
            initial={{ name: data.name, subjectId: data.subjectId }}
            submitLabel="courses.saveChanges"
            onCancel={() => setEditing(false)}
            onSubmit={async (request) => {
              group.setData(await updateGroup(data.id, request));
              setEditing(false);
              setFailure(null);
              setNotice(t('groups.updated'));
            }}
          />
        ) : (
          <>
            <dl className="details-grid">
              <div>
                <dt>{t('groups.subject')}</dt>
                <dd dir="auto">
                  {data.subjectId ? (
                    <Link to={`/admin/courses/${data.subjectId}`}>
                      <bdi>{data.subjectName}</bdi>
                    </Link>
                  ) : (
                    t('groups.noSubject')
                  )}
                </dd>
              </div>
              <div>
                <dt>{t('courses.createdAt')}</dt>
                <dd>{formatDateTime(data.createdAt)}</dd>
              </div>
            </dl>
            <div className="button-row">
              <button type="button" className="button button-secondary" disabled={busy || !subjects.data} onClick={() => setEditing(true)}>
                <Icon name="edit" size={18} />
                {t('courses.edit')}
              </button>
              <button type="button" className="button button-danger-outline" disabled={busy} onClick={() => setDialog({ kind: 'delete' })}>
                {t('courses.delete')}
              </button>
            </div>
          </>
        )}
      </section>

      <MembersManager
        idPrefix="group-instructors"
        role="Instructor"
        heading={t('courses.instructors')}
        members={data.instructors}
        canAdd
        busy={busy}
        onAdd={async (ids) => {
          const result = await addGroupInstructors(data.id, ids);
          await refresh();
          return result;
        }}
        onRemove={(person) => setDialog({ kind: 'remove', role: 'Instructor', person })}
      />
      <MembersManager
        idPrefix="group-students"
        role="Student"
        heading={t('courses.students')}
        members={data.students}
        canAdd
        busy={busy}
        onAdd={async (ids) => {
          const result = await addGroupStudents(data.id, ids);
          await refresh();
          return result;
        }}
        onRemove={(person) => setDialog({ kind: 'remove', role: 'Student', person })}
      />

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        title={t('groups.deleteTitle')}
        confirmLabel={t('courses.delete')}
        tone="danger"
        busy={busy}
        onConfirm={() => void confirmDialog()}
        onCancel={() => setDialog(null)}
      >
        <p>{t('groups.deleteBody')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'remove'}
        title={dialog?.kind === 'remove' ? t('members.removeTitle', { name: dialog.person.fullName }) : ''}
        confirmLabel={t('members.remove')}
        tone="danger"
        busy={busy}
        onConfirm={() => void confirmDialog()}
        onCancel={() => setDialog(null)}
      >
        <p>{t('members.removeBody')}</p>
      </ConfirmDialog>
    </div>
  );
}
