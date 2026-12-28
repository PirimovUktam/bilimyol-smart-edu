import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import { LocalizedError, displayError } from '@/core/locales/LocalizedError';
import type { MessageKey } from '@/core/locales/messages';
import { useTranslation } from '@/core/locales/useTranslation';
import { mapOAuthErrorToMessageKey, parseOAuthCallbackParams } from '@/core/utils/oauthRedirect';
import { Button } from '@/presentation/components/Button';
import { SectionState } from '@/presentation/components/SectionState';
import { AuthLayout } from './AuthLayout';

interface AuthCallbackViewProps {
  onNavigateLogin: () => void;
}

const CALLBACK_TIMEOUT_MS = 10000;
const CALLBACK_SETTLE_MS = 800;

export function AuthCallbackView({ onNavigateLogin }: AuthCallbackViewProps) {
  const { t } = useTranslation();
  const auth = useAuth() as ReturnType<typeof useAuth> & {
    suspendedMessage?: string | null;
    clearSuspendedMessage?: () => void;
    authLinkError?: Error | null;
    clearAuthLinkError?: () => void;
    authLinkStatus?: MessageKey | null;
    clearAuthLinkStatus?: () => void;
  };
  const {
    session,
    profile,
    isLoading,
    signInWithGoogle,
    suspendedMessage,
    clearSuspendedMessage,
    authLinkError,
    clearAuthLinkError,
    authLinkStatus,
    clearAuthLinkStatus,
  } = auth;
  const callbackParams = useMemo(
    () => parseOAuthCallbackParams(window.location.search, window.location.hash),
    [],
  );

  const initialError = useMemo(() => {
    if (callbackParams.error || callbackParams.errorCode) {
      return new LocalizedError(
        mapOAuthErrorToMessageKey(
          callbackParams.error,
          callbackParams.errorCode,
          callbackParams.errorDescription,
        ),
        callbackParams.errorCode ?? callbackParams.error ?? 'oauth_error',
      );
    }
    return null;
  }, [callbackParams]);

  const [error, setError] = useState<Error | null>(initialError);
  const [retrying, setRetrying] = useState(false);

  // Reset OAuth retry spinner if user navigates back from Google via bfcache.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setRetrying(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  // Strip sensitive OAuth params from the address bar once captured or settled.
  useEffect(() => {
    if (window.location.search || window.location.hash) {
      if (error || authLinkError || authLinkStatus || suspendedMessage || session) {
        window.history.replaceState(null, '', '/auth/callback');
      }
    }
  }, [error, authLinkError, authLinkStatus, suspendedMessage, session]);

  // Fail safely if OAuth callback has no tokens/code, auth init settled without a usable profile, or timed out.
  useEffect(() => {
    if (retrying || error || authLinkError || authLinkStatus || suspendedMessage || (session && profile)) return;

    const hasCallbackPayload = Boolean(
      callbackParams.code || callbackParams.hasAccessToken || callbackParams.tokenHash,
    );
    if (!hasCallbackPayload && !isLoading && !session) {
      setError(new LocalizedError('errors.oauthFailed', 'missing_callback_code'));
      return;
    }

    // When AuthContext finishes initialization (!isLoading) without a complete session+profile,
    // fail promptly after a brief settle grace window instead of spinning for 10 seconds.
    const delayMs = !isLoading ? CALLBACK_SETTLE_MS : CALLBACK_TIMEOUT_MS;
    const timer = window.setTimeout(() => {
      if (!session) {
        setError(
          callbackParams.tokenHash
            ? new LocalizedError('errors.emailLinkInvalid', 'email_link_invalid')
            : new LocalizedError('errors.oauthFailed', 'oauth_timeout'),
        );
      } else if (!profile) {
        setError(new LocalizedError('errors.profileLoad', 'profile_load_failed'));
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    authLinkError,
    authLinkStatus,
    callbackParams.code,
    callbackParams.hasAccessToken,
    callbackParams.tokenHash,
    error,
    isLoading,
    profile,
    retrying,
    session,
    suspendedMessage,
  ]);

  const handleRetryGoogle = async () => {
    setRetrying(true);
    setError(null);
    clearSuspendedMessage?.();
    clearAuthLinkError?.();
    clearAuthLinkStatus?.();
    try {
      const result = await signInWithGoogle();
      if (result.error) {
        setError(result.error);
        setRetrying(false);
      }
    } catch {
      setError(new LocalizedError('errors.oauthFailed'));
      setRetrying(false);
    }
  };

  const handleBackToLogin = () => {
    clearSuspendedMessage?.();
    clearAuthLinkError?.();
    clearAuthLinkStatus?.();
    onNavigateLogin();
  };

  const effectiveError = error ?? authLinkError ?? null;
  const alertMessage = suspendedMessage
    ? t('errors.accountSuspended')
    : effectiveError
      ? displayError(effectiveError, t)
      : null;

  const showGoogleRetry = !suspendedMessage && !authLinkError && !callbackParams.tokenHash;

  const statusTitle = session && !profile
    ? t('auth.preparingProfile')
    : t('auth.restoringSession');

  return (
    <AuthLayout title={t('auth.callbackTitle')} subtitle={t('auth.signInOrCreate')}>
      {authLinkStatus ? (
        <div className="space-y-4">
          <p
            role="status"
            data-testid="auth-link-verified-status"
            className="flex items-start gap-2.5 rounded-xl border border-mint/25 bg-mint/10 p-3.5 text-sm font-semibold leading-relaxed text-mint"
          >
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t(authLinkStatus)}</span>
          </p>
          <Button
            type="button"
            size="lg"
            className="w-full"
            leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
            onClick={handleBackToLogin}
          >
            {t('auth.backLogin')}
          </Button>
        </div>
      ) : alertMessage ? (
        <div className="space-y-4">
          <p
            role="alert"
            data-testid={suspendedMessage ? 'suspended-account-alert' : 'oauth-callback-error'}
            className="flex items-start gap-2.5 rounded-xl border border-coral/25 bg-rose-50 p-3.5 text-sm leading-relaxed text-coral dark:bg-rose-950/35"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{alertMessage}</span>
          </p>
          <div className="space-y-2.5">
            {showGoogleRetry && (
              <Button
                type="button"
                size="lg"
                className="w-full"
                isLoading={retrying}
                leftIcon={<RefreshCw aria-hidden="true" className="size-4" />}
                onClick={() => void handleRetryGoogle()}
              >
                {t('auth.callbackRetry')}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={retrying}
              leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
              onClick={handleBackToLogin}
            >
              {t('auth.backLogin')}
            </Button>
          </div>
        </div>
      ) : (
        <div data-testid="oauth-callback-loading">
          <SectionState kind="loading" title={statusTitle} />
        </div>
      )}
    </AuthLayout>
  );
}
