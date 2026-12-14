import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { registerStudent } from '../api/auth';
import { ApiError, describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { AuthShell } from '../components/AuthShell';
import { Alert } from '../components/Feedback';
import { FloatingField } from '../components/FloatingField';
import { useI18n } from '../i18n/LanguageContext';
import { msg, serverFieldMsgs, type Msg } from '../i18n/serverMessages';
import { focusFirstInvalid } from '../utils/focus';
import { isValidEmail } from '../utils/validation';

// POST /api/auth/register (anonymous, 5/min per IP): the only public sign-up, for students, with exactly these four
// fields. No tokens come back: the student signs in afterwards. The server also emails a confirmation link, and email
// is off on staging.
export function RegisterPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const { session } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, Msg>>({});
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  if (session) return <Navigate to="/" replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    const found: Record<string, Msg> = {};
    if (!fullName.trim()) found.fullName = msg('val.fullNameRequired');
    if (!email.trim()) found.email = msg('val.emailRequired');
    else if (!isValidEmail(email.trim())) found.email = msg('val.emailInvalid');
    if (!password) found.password = msg('val.passwordRequired');
    if (password !== confirmPassword) found.confirmPassword = msg('val.passwordsMismatch');
    setFieldErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(form);
      return;
    }

    setSubmitting(true);
    try {
      await registerStudent({ fullName: fullName.trim(), email: email.trim(), password, confirmPassword });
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

  if (done) {
    return (
      <AuthShell>
        <div className="auth-card form">
          <h1>{t('register.successTitle')}</h1>
          <p className="muted">{t('register.successBody')}</p>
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
        <h1>{t('register.title')}</h1>
        <p className="muted">{t('register.subtitle')}</p>
        {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}
        <FloatingField id="reg-name" label={t('register.fullName')} type="text" value={fullName} onChange={setFullName} error={fieldErrors.fullName} autoComplete="name" />
        <FloatingField id="reg-email" label={t('login.email')} type="email" value={email} onChange={setEmail} error={fieldErrors.email} autoComplete="email" ltr />
        <FloatingField id="reg-password" label={t('login.password')} type="password" value={password} onChange={setPassword} error={fieldErrors.password} autoComplete="new-password" ltr />
        <FloatingField id="reg-confirm" label={t('reset.confirm')} type="password" value={confirmPassword} onChange={setConfirmPassword} error={fieldErrors.confirmPassword} autoComplete="new-password" ltr />
        <button type="submit" className="button button-block" disabled={submitting}>
          {submitting ? t('register.submitting') : t('register.submit')}
        </button>
        <Link className="link-button" to="/login">
          {t('forgot.back')}
        </Link>
      </form>
    </AuthShell>
  );
}
