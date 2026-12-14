import { useSearchParams } from 'react-router-dom';
import { resetPassword } from '../api/auth';
import { TokenPasswordForm } from '../components/TokenPasswordForm';

// /reset-password?token=… — the link the backend emails (PasswordReset:FrontendBaseUrl). 204 on success; every session
// of the account ends.
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  return (
    <TokenPasswordForm
      token={params.get('token')}
      title="reset.title"
      subtitle="reset.subtitle"
      submitLabel="reset.submit"
      successTitle="reset.successTitle"
      successBody="reset.successBody"
      submit={resetPassword}
    />
  );
}
