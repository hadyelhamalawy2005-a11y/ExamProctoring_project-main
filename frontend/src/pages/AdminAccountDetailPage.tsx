import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { deactivateAccount, getAccount, reactivateAccount, sendActivationEmail, sendPasswordResetEmail, sendStudentActivationEmail } from '../api/admin';
import { ApiError, describeError } from '../api/errors';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Icon } from '../components/Icon';
import { Alert, Spinner } from '../components/Feedback';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import { resolveMsg, type Msg } from '../i18n/serverMessages';
import { validateReason } from '../utils/validation';
import { AccountStatusBadge } from './AdminAccountsPage';

type Action = 'reset' | 'activate' | 'deactivate' | 'reactivate';

// GET /api/admin/accounts/{id} with the actions the backend offers: email a password reset link (Phase 8 replaced the
// temporary-password endpoint, which no longer exists), email a new activation link while the account is pending,
// deactivate (reason required) and reactivate (reason optional). No password is ever shown to an admin.
export function AdminAccountDetailPage() {
  const i18n = useI18n();
  const { t, formatDateTime } = i18n;
  const { accountId = '' } = useParams();
  const account = useLoader((signal) => getAccount(accountId, signal), [accountId]);

  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (account.loading && !account.data) return <Spinner label={t('admin.detail.loading')} />;

  if (!account.data) {
    return (
      <div className="page">
        <Alert tone="error">{describeError(account.error, i18n)}</Alert>
        <Link to="/admin/accounts">{t('admin.detail.back')}</Link>
      </div>
    );
  }

  const data = account.data;
  const none = t('admin.detail.none');

  const open = (next: Action) => {
    setAction(next);
    setReason('');
    setReasonError(null);
    setFailure(null);
    setNotice(null);
  };
  const close = () => {
    if (!busy) setAction(null);
  };

  const confirm = async () => {
    if (!action || busy) return;
    if (action === 'deactivate' || action === 'reactivate') {
      const problem = validateReason(reason, action === 'deactivate');
      setReasonError(problem);
      if (problem) return;
    }
    setBusy(true);
    setFailure(null);
    try {
      if (action === 'reset') {
        const sent = await sendPasswordResetEmail(data.id);
        setNotice(t('admin.resetEmailSent', { date: formatDateTime(sent.linkExpiresAt) }));
      } else if (action === 'activate') {
        const sent = data.role === 'Student' ? await sendStudentActivationEmail(data.id) : await sendActivationEmail(data.id);
        setNotice(t('admin.resetEmailSent', { date: formatDateTime(sent.linkExpiresAt) }));
      } else if (action === 'deactivate') {
        await deactivateAccount(data.id, reason.trim());
        setNotice(t('admin.deactivate.done'));
      } else {
        await reactivateAccount(data.id, reason.trim() || undefined);
        setNotice(t('admin.reactivate.done'));
      }
      setAction(null);
      account.reload(); // show the server's state, whatever the action
    } catch (error) {
      setFailure(error);
      setAction(null);
      // 404 / 409 mean the account changed under us: show what the server has now.
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) account.reload();
    } finally {
      setBusy(false);
    }
  };

  const rows: Array<[string, string]> = [
    [t('admin.detail.email'), data.email],
    [t('admin.detail.role'), t(`role.${data.role}`)],
    [t('admin.detail.created'), formatDateTime(data.createdAt)],
    [t('admin.detail.lastLogin'), data.lastLoginAt ? formatDateTime(data.lastLoginAt) : t('admin.list.never')],
    [t('admin.detail.statusChanged'), data.statusChangedAt ? formatDateTime(data.statusChangedAt) : none],
    [t('admin.detail.reason'), data.statusReason ?? none],
    [t('admin.detail.mustChange'), data.mustChangePassword ? t('common.yes') : t('common.no')],
    [t('admin.detail.tempExpires'), data.temporaryPasswordExpiresAt ? formatDateTime(data.temporaryPasswordExpiresAt) : none],
    [t('admin.detail.lockedOut'), data.isLockedOut ? t('common.yes') : t('common.no')],
  ];

  return (
    <div className="page">
      {notice && (
        <Alert tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}
      {account.error != null && <Alert tone="error">{describeError(account.error, i18n)}</Alert>}

      <section className="card" aria-labelledby="account-heading">
        <div className="section-header">
          <div>
            <h1 id="account-heading">
              <bdi>{data.fullName}</bdi>
            </h1>
            <div className="badge-row">
              <span className="badge badge-phase-upcoming">{t(`role.${data.role}`)}</span>
              <AccountStatusBadge status={data.accountStatus} />
              {data.isLockedOut && <span className="badge badge-phase-open">{t('admin.detail.lockedOut')}</span>}
              {data.mustChangePassword && <span className="badge badge-phase-open">{t('admin.detail.mustChange')}</span>}
              {account.loading && <Spinner label={t('common.loading')} />}
            </div>
          </div>
        </div>

        <dl className="details-grid">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd dir="auto">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="profile-actions">
        {data.accountStatus === 'PendingActivation' ? (
          <button type="button" className="button button-secondary button-block" onClick={() => open('activate')}>
            <Icon name="mail" size={18} />
            {t('admin.activationTitle')}
          </button>
        ) : (
          <button type="button" className="button button-secondary button-block" onClick={() => open('reset')}>
            <Icon name="key" size={18} />
            {t('admin.resetEmail')}
          </button>
        )}
        {data.accountStatus === 'Active' ? (
          <button type="button" className="button button-danger button-block" onClick={() => open('deactivate')}>
            <Icon name="block" size={18} />
            {t('admin.deactivate.button')}
          </button>
        ) : (
          <button type="button" className="button button-block" onClick={() => open('reactivate')}>
            {t('admin.reactivate.button')}
          </button>
        )}
      </div>

      <ConfirmDialog
        open={action === 'reset' || action === 'activate'}
        title={action === 'activate' ? t('admin.activationTitle') : t('admin.resetEmailTitle')}
        confirmLabel={action === 'activate' ? t('admin.activationTitle') : t('admin.resetEmail')}
        busy={busy}
        onConfirm={() => void confirm()}
        onCancel={close}
      >
        <p>{action === 'activate' ? t('admin.activationBody') : t('admin.resetEmailBody')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={action === 'deactivate' || action === 'reactivate'}
        title={action === 'deactivate' ? t('admin.deactivate.title') : t('admin.reactivate.title')}
        confirmLabel={action === 'deactivate' ? t('admin.deactivate.confirm') : t('admin.reactivate.confirm')}
        tone={action === 'deactivate' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={() => void confirm()}
        onCancel={close}
      >
        <p>{action === 'deactivate' ? t('admin.deactivate.body') : t('admin.reactivate.body')}</p>
        <div className={`field ${reasonError ? 'field-invalid' : ''}`}>
          <label htmlFor="status-reason">{action === 'deactivate' ? t('admin.deactivate.reason') : t('admin.reactivate.reason')}</label>
          <textarea
            id="status-reason"
            dir="auto"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={reasonError ? 'status-reason-error' : undefined}
          />
          {reasonError && (
            <p className="field-error" id="status-reason-error">
              {resolveMsg(reasonError, i18n)}
            </p>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}
