import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { confirmEmail } from '../api/auth';
import { AuthShell } from '../components/AuthShell';
import { Alert, Spinner } from '../components/Feedback';
import { useI18n } from '../i18n/LanguageContext';

// /confirm-email?token=… — POST /api/auth/confirm-email. Single use, the newest link only; it does not sign the student
// in. A React app cannot use a StrictMode double render to call this twice, so the call is guarded by a ref.
export function ConfirmEmailPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState<'working' | 'done' | 'failed'>(token ? 'working' : 'failed');
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    confirmEmail(token)
      .then(() => setState('done'))
      .catch(() => setState('failed'));
  }, [token]);

  return (
    <AuthShell>
      <div className="auth-card form">
        <h1>{state === 'done' ? t('confirm.successTitle') : t('confirm.title')}</h1>
        {state === 'working' && <Spinner label={t('common.working')} />}
        {state === 'done' && <Alert tone="success">{t('confirm.successBody')}</Alert>}
        {state === 'failed' && <Alert tone="error">{t('confirm.failed')}</Alert>}
        <Link className="button button-block" to={state === 'done' ? '/login' : '/'}>
          {state === 'done' ? t('register.toSignIn') : t('forgot.back')}
        </Link>
      </div>
    </AuthShell>
  );
}
