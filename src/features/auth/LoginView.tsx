import { LocalizedError, displayError } from '@/core/locales/LocalizedError';
import { useTranslation } from '@/core/locales/useTranslation';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Mail,
  Phone,
  Play,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/core/context/useAuth';
import { isPhoneAuthEnabled } from '@/core/config/authFeatures';
import { isSupabaseConfigured } from '@/core/config/supabase';
import {
  maskUzPhone,
  normalizeOtpCode,
  normalizeUzPhoneToE164,
  OTP_DIGIT_COUNT,
} from '@/core/utils/uzPhone';
import { Button } from '@/presentation/components/Button';
import { PasswordInput } from '@/presentation/components/PasswordInput';
import { AuthLayout } from './AuthLayout';
import { AuthLegalNotice } from './AuthLegalNotice';
import { ConfirmationResend } from './ConfirmationResend';
import { GoogleAuthButton } from './GoogleAuthButton';
import { OtpCodeInput } from './OtpCodeInput';
import { UzPhoneInput } from './UzPhoneInput';

interface LoginViewProps {
  onNavigateRegister: () => void;
  onNavigateForgotPassword: () => void;
}

type AuthMode = 'primary' | 'otp' | 'email';

const DEFAULT_RESEND_COOLDOWN_SECONDS = 60;

function readInitialAuthMode(): AuthMode {
  if (typeof window === 'undefined') return 'primary';
  const method = new URLSearchParams(window.location.search).get('method')?.toLowerCase();
  return method === 'email' ? 'email' : 'primary';
}

export function LoginView({ onNavigateRegister, onNavigateForgotPassword }: LoginViewProps) {
  const { t } = useTranslation();
  const auth = useAuth() as ReturnType<typeof useAuth> & {
    suspendedMessage?: string | null;
    clearSuspendedMessage?: () => void;
    authLinkError?: Error | null;
    clearAuthLinkError?: () => void;
  };
  const {
    signIn,
    sendPhoneOtp,
    verifyPhoneOtp,
    signInWithGoogle,
    setDemoUser,
    suspendedMessage,
    clearSuspendedMessage,
    authLinkError,
    clearAuthLinkError,
  } = auth;

  const phoneAuthEnabled = isPhoneAuthEnabled();
  const [mode, setMode] = useState<AuthMode>(readInitialAuthMode);

  // Phone OTP state
  const [phoneDigits, setPhoneDigits] = useState('');
  const [pendingPhoneE164, setPendingPhoneE164] = useState('');
  const [rateLimitedPhone, setRateLimitedPhone] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [smsSentNotice, setSmsSentNotice] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResendingSms, setIsResendingSms] = useState(false);

  // Google OAuth state
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  // Email/password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);

  // Shared error state
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) {
      setRateLimitedPhone(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setResendCooldown((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  // Reset OAuth redirect loading if user returns via browser back/bfcache.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsGoogleLoading(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const isBusy = isSendingSms || isVerifyingOtp || isResendingSms || isGoogleLoading || isEmailSubmitting;
  const isOfflineError = error instanceof LocalizedError && error.messageKey === 'errors.networkOffline';
  const isExpiredOtpError = error instanceof LocalizedError && error.messageKey === 'errors.otpExpired';
  const currentPhoneE164 = normalizeUzPhoneToE164(phoneDigits);
  const isPhoneSendCoolingDown = Boolean(
    resendCooldown > 0 && rateLimitedPhone && currentPhoneE164 === rateLimitedPhone,
  );

  const switchMode = (nextMode: AuthMode) => {
    if (isBusy) return;
    if (nextMode === 'otp' && !phoneAuthEnabled) return;
    setError(null);
    clearSuspendedMessage?.();
    clearAuthLinkError?.();
    setSmsSentNotice(false);
    setMode(nextMode);
  };

  const handleSendOtp = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy || !phoneAuthEnabled) return;
    setError(null);
    clearSuspendedMessage?.();
    clearAuthLinkError?.();

    const e164 = normalizeUzPhoneToE164(phoneDigits);
    if (!e164) {
      setError(new LocalizedError('errors.invalidPhone', 'invalid_phone'));
      return;
    }

    setIsSendingSms(true);
    try {
      const result = await sendPhoneOtp(e164);
      if (result.error) {
        setError(result.error);
        const isRateLimit = result.error instanceof LocalizedError
          && (result.error.messageKey === 'errors.smsRateLimit' || result.error.messageKey === 'errors.rateLimit');
        if (result.retryAfterSeconds || isRateLimit) {
          setRateLimitedPhone(e164);
          setResendCooldown(result.retryAfterSeconds ?? DEFAULT_RESEND_COOLDOWN_SECONDS);
        }
        return;
      }
      setRateLimitedPhone(null);
      setPendingPhoneE164(result.phone ?? e164);
      setOtpCode('');
      setSmsSentNotice(true);
      setResendCooldown(result.retryAfterSeconds ?? DEFAULT_RESEND_COOLDOWN_SECONDS);
      setMode('otp');
    } catch {
      setError(new LocalizedError('errors.smsSendFailed'));
    } finally {
      setIsSendingSms(false);
    }
  };

  const handleVerifyOtp = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy || !phoneAuthEnabled) return;
    setError(null);
    clearSuspendedMessage?.();

    const cleanCode = normalizeOtpCode(otpCode);
    if (cleanCode.length !== OTP_DIGIT_COUNT) {
      setError(new LocalizedError('errors.otpInvalid', 'otp_invalid'));
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const result = await verifyPhoneOtp(pendingPhoneE164, cleanCode);
      if (result.error) {
        setError(result.error);
      }
    } catch {
      setError(new LocalizedError('errors.otpInvalid'));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (isBusy || !phoneAuthEnabled || resendCooldown > 0 || !pendingPhoneE164) return;
    setError(null);
    clearSuspendedMessage?.();
    setSmsSentNotice(false);
    setIsResendingSms(true);
    try {
      const result = await sendPhoneOtp(pendingPhoneE164);
      if (result.error) {
        setError(result.error);
        const isRateLimit = result.error instanceof LocalizedError
          && (result.error.messageKey === 'errors.smsRateLimit' || result.error.messageKey === 'errors.rateLimit');
        if (result.retryAfterSeconds || isRateLimit) {
          setRateLimitedPhone(pendingPhoneE164);
          setResendCooldown(result.retryAfterSeconds ?? DEFAULT_RESEND_COOLDOWN_SECONDS);
        }
      } else {
        setRateLimitedPhone(null);
        setOtpCode('');
        setSmsSentNotice(true);
        setResendCooldown(result.retryAfterSeconds ?? DEFAULT_RESEND_COOLDOWN_SECONDS);
      }
    } catch {
      setError(new LocalizedError('errors.smsSendFailed'));
    } finally {
      setIsResendingSms(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isBusy) return;
    setError(null);
    clearSuspendedMessage?.();
    clearAuthLinkError?.();
    setIsGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (result.error) {
        setError(result.error);
        setIsGoogleLoading(false);
      }
    } catch {
      setError(new LocalizedError('errors.oauthFailed'));
      setIsGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    setError(null);
    clearSuspendedMessage?.();
    clearAuthLinkError?.();
    setIsEmailSubmitting(true);
    try {
      const result = await signIn(email.trim(), password);
      if (result.error) setError(result.error);
    } catch {
      setError(new LocalizedError('errors.auth'));
    } finally {
      setIsEmailSubmitting(false);
    }
  };

  const effectiveError = error ?? authLinkError ?? null;
  const alertMessage = suspendedMessage
    ? t('errors.accountSuspended')
    : effectiveError
      ? displayError(effectiveError, t)
      : null;

  const isOtpMode = phoneAuthEnabled && mode === 'otp';

  const layoutTitle = isOtpMode
    ? t('auth.verifyPhoneTitle')
    : mode === 'email'
      ? t('auth.welcome')
      : t('auth.startLearning');

  const layoutSubtitle = isOtpMode
    ? (
      <>
        {t('auth.verifyPhoneDescription')}{' '}
        <span className="whitespace-nowrap font-mono font-bold text-ink">{maskUzPhone(pendingPhoneE164)}</span>
      </>
    )
    : mode === 'email'
      ? t('auth.emailLoginSubtitle')
      : t('auth.signInOrCreate');

  return (
    <AuthLayout title={layoutTitle} subtitle={layoutSubtitle}>
      {alertMessage && (
        <p
          role="alert"
          data-testid={
            suspendedMessage
              ? 'suspended-account-alert'
              : isOtpMode
                ? 'otp-error-alert'
                : 'login-error-alert'
          }
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-coral/25 bg-rose-50 p-3 text-sm leading-relaxed text-coral dark:bg-rose-950/35"
        >
          {isOfflineError
            ? <WifiOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            : <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
          <span>{alertMessage}</span>
        </p>
      )}

      {!isSupabaseConfigured && (
        <p className="mb-4 rounded-xl bg-sand p-3 text-sm text-slatefine">
          {t('auth.unavailable')}
        </p>
      )}

      {mode === 'primary' && (
        <>
          {phoneAuthEnabled ? (
            <>
              <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="login-phone" className="mb-1.5 block text-sm font-bold text-ink">
                    {t('auth.phoneLabel')}
                  </label>
                  <UzPhoneInput
                    id="login-phone"
                    value={phoneDigits}
                    onChange={(digits) => {
                      setPhoneDigits(digits);
                      if (error) setError(null);
                      clearSuspendedMessage?.();
                    }}
                    placeholder={t('auth.phonePlaceholder')}
                    disabled={isBusy}
                    hasError={error instanceof LocalizedError && error.messageKey === 'errors.invalidPhone'}
                    describedBy="login-phone-hint"
                  />
                  <p id="login-phone-hint" className="mt-1.5 text-xs leading-relaxed text-slatefine">
                    {t('auth.phoneHint')}
                  </p>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  data-testid="send-sms-btn"
                  className="w-full"
                  isLoading={isSendingSms}
                  disabled={isBusy || isPhoneSendCoolingDown}
                  rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
                >
                  {isSendingSms
                    ? t('auth.sendingSms')
                    : isPhoneSendCoolingDown
                      ? t('dynamic.otpResendCountdown', { seconds: resendCooldown })
                      : t('auth.sendSmsCode')}
                </Button>
              </form>

              <div className="my-5 flex items-center gap-3 text-xs font-semibold text-slatefine" aria-hidden="true">
                <span className="h-px flex-1 bg-hairline" />
                <span>{t('auth.or')}</span>
                <span className="h-px flex-1 bg-hairline" />
              </div>

              <GoogleAuthButton
                onClick={() => void handleGoogleSignIn()}
                isLoading={isGoogleLoading}
                disabled={isBusy}
              />
            </>
          ) : (
            <>
              <GoogleAuthButton
                variant="primary"
                onClick={() => void handleGoogleSignIn()}
                isLoading={isGoogleLoading}
                disabled={isBusy}
              />

              <div className="my-5 flex items-center gap-3 text-xs font-semibold text-slatefine" aria-hidden="true">
                <span className="h-px flex-1 bg-hairline" />
                <span>{t('auth.or')}</span>
                <span className="h-px flex-1 bg-hairline" />
              </div>
            </>
          )}

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              data-testid="switch-email-login-btn"
              disabled={isBusy}
              onClick={() => switchMode('email')}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 py-2 text-sm font-bold text-brand-dark transition-colors hover:bg-sand/70 hover:underline disabled:opacity-50"
            >
              <Mail aria-hidden="true" className="size-4" />
              <span>{t('auth.useEmailLogin')}</span>
            </button>
          </div>

          <div className="mt-4 border-t border-hairline pt-4">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isBusy}
              onClick={setDemoUser}
              leftIcon={<Play aria-hidden="true" className="size-4 text-brand" />}
            >
              {t('auth.demo')}
            </Button>
            <p className="mt-2 text-center text-xs leading-relaxed text-slatefine">
              {t('auth.demoStorage')}
            </p>
          </div>

          <AuthLegalNotice />
        </>
      )}

      {isOtpMode && (
        <div className="space-y-4">
          {smsSentNotice && !alertMessage && (
            <p
              role="status"
              data-testid="otp-sent-status"
              className="flex items-center gap-2 rounded-xl border border-mint/25 bg-mint/10 px-3.5 py-2.5 text-sm font-semibold text-mint"
            >
              <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
              <span>{t('auth.smsSentStatus')}</span>
            </p>
          )}

          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <p id="otp-input-label" className="mb-2 text-sm font-bold text-ink">
                {t('auth.otpCodeLabel')}
              </p>
              <OtpCodeInput
                value={otpCode}
                onChange={(code) => {
                  setOtpCode(code);
                  if (error) setError(null);
                  clearSuspendedMessage?.();
                }}
                disabled={isVerifyingOtp || isResendingSms}
                hasError={Boolean(error)}
                describedBy="otp-input-label"
              />
            </div>

            <Button
              type="submit"
              size="lg"
              data-testid="verify-otp-btn"
              className="w-full"
              isLoading={isVerifyingOtp}
              disabled={isVerifyingOtp || isResendingSms || otpCode.length < OTP_DIGIT_COUNT}
              rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
            >
              {isVerifyingOtp ? t('auth.otpVerifying') : t('auth.otpVerifyAction')}
            </Button>
          </form>

          <div className="space-y-2 pt-1">
            <Button
              type="button"
              variant={isExpiredOtpError ? 'secondary' : 'outline'}
              data-testid="resend-otp-btn"
              className="w-full"
              isLoading={isResendingSms}
              disabled={isBusy || resendCooldown > 0}
              leftIcon={<RefreshCw aria-hidden="true" className="size-4" />}
              onClick={() => void handleResendOtp()}
            >
              {resendCooldown > 0
                ? t('dynamic.otpResendCountdown', { seconds: resendCooldown })
                : t('auth.otpResend')}
            </Button>

            <Button
              type="button"
              variant="ghost"
              data-testid="change-phone-btn"
              className="w-full"
              disabled={isBusy}
              leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
              onClick={() => {
                setOtpCode('');
                switchMode('primary');
              }}
            >
              {t('auth.changePhone')}
            </Button>
          </div>
        </div>
      )}

      {mode === 'email' && (
        <>
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-sm font-bold">{t('auth.email')}</label>
              <input
                id="login-email"
                name="email"
                className="form-input px-3.5"
                type="email"
                required
                autoComplete="email"
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  clearSuspendedMessage?.();
                }}
              />
            </div>
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="login-password" className="text-sm font-bold">{t('auth.password')}</label>
                <button
                  type="button"
                  className="inline-flex min-h-11 cursor-pointer items-center text-xs font-bold text-brand-dark hover:underline"
                  onClick={onNavigateForgotPassword}
                >
                  {t('auth.forgot')}
                </button>
              </div>
              <PasswordInput
                id="login-password"
                required
                autoComplete="current-password"
                placeholder={t('auth.passwordPlaceholder')}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  clearSuspendedMessage?.();
                }}
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              isLoading={isEmailSubmitting}
              disabled={isBusy}
              rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
            >
              {t('auth.login')}
            </Button>
          </form>

          {error instanceof LocalizedError && error.code === 'email_not_confirmed' && (
            <ConfirmationResend key={email.trim()} email={email} />
          )}

          <div className="my-5 flex items-center gap-3 text-xs font-semibold text-slatefine" aria-hidden="true">
            <span className="h-px flex-1 bg-hairline" />
            <span>{t('auth.or')}</span>
            <span className="h-px flex-1 bg-hairline" />
          </div>

          <div className="space-y-2.5">
            {phoneAuthEnabled ? (
              <Button
                type="button"
                variant="secondary"
                data-testid="switch-phone-login-btn"
                className="w-full"
                disabled={isBusy}
                leftIcon={<Phone aria-hidden="true" className="size-4" />}
                onClick={() => switchMode('primary')}
              >
                {t('auth.usePhoneLogin')}
              </Button>
            ) : (
              <GoogleAuthButton
                onClick={() => void handleGoogleSignIn()}
                isLoading={isGoogleLoading}
                disabled={isBusy}
              />
            )}

            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isBusy}
              onClick={setDemoUser}
              leftIcon={<Play aria-hidden="true" className="size-4 text-brand" />}
            >
              {t('auth.demo')}
            </Button>
          </div>
          <p className="mt-2 text-center text-xs leading-relaxed text-slatefine">{t('auth.demoStorage')}</p>
          <p className="mt-5 text-center text-sm text-slatefine">
            {t('auth.noAccount')}{' '}
            <button
              type="button"
              className="inline-flex min-h-11 cursor-pointer items-center font-bold text-brand-dark hover:underline"
              onClick={onNavigateRegister}
            >
              {t('auth.register')}
            </button>
          </p>
          <AuthLegalNotice />
        </>
      )}
    </AuthLayout>
  );
}
