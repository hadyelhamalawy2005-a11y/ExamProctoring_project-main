import { useSearchParams } from 'react-router-dom';
import { activateAccount } from '../api/auth';
import { TokenPasswordForm } from '../components/TokenPasswordForm';

// /activate-account?token=… — the instructor activation link (POST /api/auth/activate). 204; the account becomes Active
// and its email confirmed, then the instructor signs in normally. Email is off on staging, so no link is delivered there.
export function ActivateAccountPage() {
  const [params] = useSearchParams();
  return (
    <TokenPasswordForm
      token={params.get('token')}
      title="activate.title"
      subtitle="activate.subtitle"
      submitLabel="activate.submit"
      successTitle="activate.successTitle"
      successBody="activate.successBody"
      submit={activateAccount}
    />
  );
}
