import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { requestPasswordReset } from '../api/auth';
import { ApiError, describeError } from '../api/errors';
import { AuthShell } from '../components/AuthShell';
import { Alert } from '../components/Feedback';
import { FloatingField } from '../components/FloatingField';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n/LanguageContext';
import { msg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import { focusFirstInvalid } from '../utils/focus';
import { isValidEmail } from '../utils/validation';

// POST /api/auth/forgot-password (anonymous, 5/min per IP). The answer is always the same message, whether or not the
// address exists. Email is off on staging, so the link is not delivered there; the screen says so.
export function ForgotPasswordPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const [email, setEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, Msg>>({});
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    if (!email.trim() || !isValidEmail(email.trim())) {
      setFieldErrors({ email: email.trim() ? msg('val.emailInvalid') : msg('val.emailRequired') });
      focusFirstInvalid(form);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) setFieldErrors(serverFieldMsgs(caught.fieldErrors, { all: true }));
      setError({ cause: caught });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <form className="auth-card form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <span className="feature-tile" aria-hidden="true">
          <Icon name="key" size={22} />
        </span>
        <h1 className="auth-title">{t('forgot.title')}</h1>
        <p className="auth-subtitle">{t('forgot.body')}</p>
        {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}
        {sent ? (
          <>
            <Alert tone="success">{t('forgot.sent')}</Alert>
            <Alert tone="info">{t('forgot.emailOff')}</Alert>
          </>
        ) : (
          <>
            <FloatingField id="forgot-email" label={t('login.email')} type="email" value={email} onChange={setEmail} error={fieldErrors.email} autoComplete="email" ltr />
            <button type="submit" className="button button-block" disabled={submitting}>
              {submitting ? t('common.working') : t('forgot.submit')}
            </button>
          </>
        )}
        <Link className="link-button" to="/login">
          {t('forgot.back')}
        </Link>
      </form>
    </AuthShell>
  );
}
