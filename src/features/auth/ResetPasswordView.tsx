import { LocalizedError, displayError } from '@/core/locales/LocalizedError';
import { useTranslation } from '@/core/locales/useTranslation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import { isMissingPkceRecoveryVerifier, stripAuthParamsFromUrl } from '@/core/utils/oauthRedirect';
import { Button } from '@/presentation/components/Button';
import { PasswordInput } from '@/presentation/components/PasswordInput';
import { SectionState } from '@/presentation/components/SectionState';
import { AuthLayout } from './AuthLayout';

interface ResetPasswordViewProps {
  onNavigateLogin: () => void;
  onNavigateForgotPassword?: () => void;
}

export function ResetPasswordView({ onNavigateLogin, onNavigateForgotPassword }: ResetPasswordViewProps) {
  const { t } = useTranslation();
  const auth = useAuth() as ReturnType<typeof useAuth> & {
    authLinkError?: Error | null;
    clearAuthLinkError?: () => void;
  };
  const { updatePassword, signOut, isLoading, isPasswordRecovery, authLinkError, clearAuthLinkError } = auth;
  const missingPkceVerifier = useMemo(
    () => (typeof window !== 'undefined' ? isMissingPkceRecoveryVerifier(window.location) : false),
    [],
  );
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Strip unused PKCE ?code= from the URL once auth initialization settles without a recovery session.
  useEffect(() => {
    if (!isLoading && !isPasswordRecovery && missingPkceVerifier) {
      stripAuthParamsFromUrl(['code', 'sb_flow_id']);
    }
  }, [isLoading, isPasswordRecovery, missingPkceVerifier]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    clearAuthLinkError?.();
    if (password.trim().length < 8) return setError(new LocalizedError('auth.shortPassword'));
    if (password !== confirmation) return setError(new LocalizedError('auth.mismatch'));
    setSubmitting(true);
    try {
      const result = await updatePassword(password);
      if (result.error) setError(result.error);
      else setDone(true);
    } catch {
      setError(new LocalizedError('errors.auth'));
    } finally {
      setSubmitting(false);
    }
  };

  const returnToLogin = async () => {
    try {
      clearAuthLinkError?.();
      if (isPasswordRecovery || done) await signOut();
      onNavigateLogin();
    } catch {
      setError(new LocalizedError('auth.logoutFailed'));
    }
  };

  const requestNewLink = () => {
    clearAuthLinkError?.();
    if (onNavigateForgotPassword) onNavigateForgotPassword();
    else onNavigateLogin();
  };

  const displayedError = error ?? authLinkError ?? null;

  return (
    <AuthLayout title={t('auth.setPassword')} subtitle={t('auth.setPasswordDescription')}>
      {displayedError && (
        <p role="alert" data-testid="reset-password-error" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-coral dark:bg-rose-950/35">
          {displayError(displayedError, t)}
        </p>
      )}
      {done ? (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-mint/8 p-3 text-sm font-bold text-mint">
          <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />{t('auth.passwordUpdated')}
        </p>
      ) : isPasswordRecovery ? (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="reset-password" className="mb-1.5 block text-sm font-bold">{t('auth.newPassword')}</label>
            <PasswordInput id="reset-password" value={password} minLength={8} required autoComplete="new-password"
              onChange={(event) => setPassword(event.target.value)} />
          </div>
          <div>
            <label htmlFor="reset-confirm" className="mb-1.5 block text-sm font-bold">{t('auth.confirmPassword')}</label>
            <PasswordInput id="reset-confirm" value={confirmation} required autoComplete="new-password"
              onChange={(event) => setConfirmation(event.target.value)} />
          </div>
          <Button type="submit" isLoading={submitting} className="w-full">{t('auth.savePassword')}</Button>
        </form>
      ) : isLoading ? (
        <SectionState kind="loading" title={t('auth.checkingRecovery')} />
      ) : missingPkceVerifier ? (
        <div data-testid="recovery-cross-device-notice" className="space-y-4">
          <SectionState
            title={t('auth.recoveryCrossDeviceTitle')}
            description={t('auth.recoveryCrossDeviceDescription')}
          />
          {onNavigateForgotPassword && (
            <Button
              type="button"
              className="w-full"
              leftIcon={<RefreshCw aria-hidden="true" className="size-4" />}
              onClick={requestNewLink}
            >
              {t('auth.requestNewRecoveryLink')}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <SectionState title={t('auth.noRecovery')} description={t('auth.requestNewRecovery')} />
          {onNavigateForgotPassword && (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              leftIcon={<RefreshCw aria-hidden="true" className="size-4" />}
              onClick={requestNewLink}
            >
              {t('auth.requestNewRecoveryLink')}
            </Button>
          )}
        </div>
      )}
      <Button type="button" variant="ghost" className="mt-4 w-full" disabled={submitting}
        onClick={() => void returnToLogin()} leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}>
        {t('auth.backLogin')}
      </Button>
    </AuthLayout>
  );
}
