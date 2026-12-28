import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import { LocalizedError, displayError } from '@/core/locales/LocalizedError';
import { useTranslation } from '@/core/locales/useTranslation';
import { mapOAuthErrorToMessageKey, parseOAuthCallbackParams } from '@/core/utils/oauthRedirect';
import { Button } from '@/presentation/components/Button';
import { SectionState } from '@/presentation/components/SectionState';
import { AuthLayout } from './AuthLayout';

interface AuthCallbackViewProps {
  onNavigateLogin: () => void;
}

const CALLBACK_TIMEOUT_MS = 10000;

export function AuthCallbackView({ onNavigateLogin }: AuthCallbackViewProps) {
  const { t } = useTranslation();
  const { session, profile, isLoading, signInWithGoogle } = useAuth();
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

  // Strip sensitive OAuth params from the address bar once captured.
  useEffect(() => {
    if (window.location.search || window.location.hash) {
      if (initialError || session) {
        window.history.replaceState(null, '', '/auth/callback');
      }
    }
  }, [initialError, session]);

  // Fail safely if OAuth callback has no tokens/code or times out.
  useEffect(() => {
    if (error || (session && profile)) return;

    const hasCallbackPayload = Boolean(callbackParams.code || callbackParams.hasAccessToken);
    if (!hasCallbackPayload && !isLoading && !session) {
      setError(new LocalizedError('errors.oauthFailed', 'missing_callback_code'));
      return;
    }

    const timer = window.setTimeout(() => {
      if (!session || !profile) {
        setError(new LocalizedError('errors.oauthFailed', 'oauth_timeout'));
      }
    }, CALLBACK_TIMEOUT_MS);

    return () => window.clearTimeout(timer);
  }, [callbackParams.code, callbackParams.hasAccessToken, error, isLoading, profile, session]);

  const handleRetryGoogle = async () => {
    setRetrying(true);
    setError(null);
    try {
      const result = await signInWithGoogle();
      if (result.error) setError(result.error);
    } catch {
      setError(new LocalizedError('errors.oauthFailed'));
    } finally {
      setRetrying(false);
    }
  };

  const statusTitle = session && !profile
    ? t('auth.preparingProfile')
    : t('auth.restoringSession');

  return (
    <AuthLayout title={t('auth.callbackTitle')} subtitle={t('auth.signInOrCreate')}>
      {error ? (
        <div className="space-y-4">
          <p
            role="alert"
            data-testid="oauth-callback-error"
            className="flex items-start gap-2.5 rounded-xl border border-coral/25 bg-rose-50 p-3.5 text-sm leading-relaxed text-coral dark:bg-rose-950/35"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{displayError(error, t)}</span>
          </p>
          <div className="space-y-2.5">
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
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={retrying}
              leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
              onClick={onNavigateLogin}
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
