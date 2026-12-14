import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, describeError } from '../api/errors';
import { useI18n } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/en';
import { msg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import { focusFirstInvalid } from '../utils/focus';
import { AuthShell } from './AuthShell';
import { Alert } from './Feedback';
import { FormField, describedBy } from './FormField';

interface TokenPasswordFormProps {
  token: string | null;
  title: TranslationKey;
  subtitle: TranslationKey;
  submitLabel: TranslationKey;
  successTitle: TranslationKey;
  successBody: TranslationKey;
  // The two token routes differ only in the call they make.
  submit(token: string, newPassword: string, confirmPassword: string): Promise<void>;
}

// Shared by /reset-password and /activate-account: both take a single-use token from an emailed link and a new
// password (with its confirmation), and both answer 204 on success.
export function TokenPasswordForm({ token, title, subtitle, submitLabel, successTitle, successBody, submit }: TokenPasswordFormProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, Msg>>({});
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!token) return;
    setError(null);
    const found: Record<string, Msg> = {};
    if (!newPassword) found.newPassword = msg('val.newRequired');
    if (newPassword !== confirmPassword) found.confirmPassword = msg('val.passwordsMismatch');
    setFieldErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(form);
      return;
    }
    setSubmitting(true);
    try {
      await submit(token, newPassword, confirmPassword);
      setDone(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) {
        setFieldErrors(serverFieldMsgs(caught.fieldErrors, { all: true }));
        focusFirstInvalid(form);
      }
      setError({ cause: caught });
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthShell>
        <div className="auth-card form">
          <h1>{t(title)}</h1>
          <Alert tone="error">{t('reset.missingToken')}</Alert>
          <Link className="button button-block" to="/forgot-password">
            {t('forgot.submit')}
          </Link>
        </div>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell>
        <div className="auth-card form">
          <h1>{t(successTitle)}</h1>
          <p className="muted">{t(successBody)}</p>
          <Link className="button button-block" to="/login">
            {t('register.toSignIn')}
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <form className="auth-card form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <h1>{t(title)}</h1>
        <p className="muted">{t(subtitle)}</p>
        <p className="muted">{t('cp.policy')}</p>
        {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}
        <FormField id="token-new" label={t('reset.new')} error={fieldErrors.newPassword}>
          <input
            id="token-new"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            aria-invalid={Boolean(fieldErrors.newPassword)}
            aria-describedby={describedBy('token-new', fieldErrors.newPassword)}
          />
        </FormField>
        <FormField id="token-confirm" label={t('reset.confirm')} error={fieldErrors.confirmPassword}>
          <input
            id="token-confirm"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={describedBy('token-confirm', fieldErrors.confirmPassword)}
          />
        </FormField>
        <button type="submit" className="button button-block" disabled={submitting}>
          {submitting ? t('common.saving') : t(submitLabel)}
        </button>
      </form>
    </AuthShell>
  );
}
