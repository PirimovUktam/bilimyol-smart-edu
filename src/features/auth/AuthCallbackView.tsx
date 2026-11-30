import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAuth, type AuthCallbackResult } from '@/core/context/AuthContext';
import { useTranslation } from '@/core/locales/useTranslation';
import { Button } from '@/presentation/components/Button';
import { SectionState } from '@/presentation/components/SectionState';
import { AuthLayout } from './AuthLayout';

export function AuthCallbackView({
  onSettled,
  onNavigateLogin,
}: {
  onSettled?: (result: AuthCallbackResult) => void;
  onNavigateLogin: () => void;
}) {
  const { t } = useTranslation();
  const { completeAuthCallback } = useAuth();
  const [errorResult, setErrorResult] = useState<Extract<AuthCallbackResult, { status: 'error' }> | null>(null);
  const startedSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    const signature =
      typeof window !== 'undefined' ? `${window.location.search}|${window.location.hash}` : '';
    if (startedSignatureRef.current === signature) return;
    startedSignatureRef.current = signature;

    let active = true;
    void completeAuthCallback().then((result) => {
      if (!active) return;
      if (result.status === 'error') {
        setErrorResult(result);
      }
      onSettled?.(result);
    });

    return () => {
      active = false;
    };
  }, [completeAuthCallback, onSettled]);

  const errorMessage = errorResult
    ? errorResult.reason === 'expired'
      ? t('auth.callbackExpired')
      : errorResult.reason === 'malformed'
        ? t('auth.callbackMalformed')
        : errorResult.reason === 'missing'
          ? t('auth.callbackMissingParams')
          : errorResult.reason === 'unavailable'
            ? t('errors.unavailable')
            : t('auth.callbackFailed')
    : null;

  return (
    <AuthLayout
      title={errorResult ? t('auth.callbackFailed') : t('auth.callbackProcessing')}
      subtitle={errorResult ? t('auth.callbackRetryHint') : t('auth.callbackSubtitle')}
    >
      {errorResult ? (
        <div className="space-y-4">
          <SectionState
            kind="error"
            title={errorMessage ?? t('auth.callbackFailed')}
            description={errorResult.message ?? t('auth.callbackRetryHint')}
          />
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={onNavigateLogin}
            leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
          >
            {t('auth.backLogin')}
          </Button>
        </div>
      ) : (
        <SectionState kind="loading" title={t('auth.callbackProcessing')} />
      )}
    </AuthLayout>
  );
}
