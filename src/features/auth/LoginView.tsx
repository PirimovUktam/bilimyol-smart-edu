import { LocalizedError, displayError } from '@/core/locales/LocalizedError';
import { useTranslation } from '@/core/locales/useTranslation';
import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, Play } from 'lucide-react';
import { useAuth } from '@/core/context/useAuth';
import { isRemoteBackendConfigured } from '@/app/config/runtimeStatus';
import { isWebDemoModeAllowed } from '@/core/runtime/demoRuntime';
import { AppLogger } from '@/core/runtime/appLogger';
import { Button } from '@/presentation/components/Button';
import { PasswordInput } from '@/presentation/components/PasswordInput';
import { AuthLayout } from './AuthLayout';
import { ConfirmationResend } from './ConfirmationResend';

interface LoginViewProps {
  onNavigateRegister: () => void;
  onNavigateForgotPassword: () => void;
}

export function LoginView({ onNavigateRegister, onNavigateForgotPassword }: LoginViewProps) {
  const { t } = useTranslation();
  const { signIn, setDemoUser } = useAuth();
  const demoModeAllowed = isWebDemoModeAllowed();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await signIn(email.trim(), password);
      if (result.error) setError(result.error);
    } catch (err) {
      AppLogger.warn('LoginView', 'Unexpected sign-in error', err);
      setError(new LocalizedError('errors.auth'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout title={t('auth.welcome')} subtitle={t('auth.loginDescription')}>
      <form onSubmit={submit} className="space-y-4">
        {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-sm font-medium text-[var(--status-rose-fg)]">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{displayError(error, t)}
        </p>}
        {!isRemoteBackendConfigured() && (
          <p className="rounded-xl bg-sand p-3 text-sm text-slatefine">
            {t(demoModeAllowed ? 'auth.unavailable' : 'auth.unavailableProduction')}
          </p>
        )}
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-bold">{t('auth.email')}</label>
          <input id="login-email" className="form-input px-3.5" type="email" required autoComplete="email"
            placeholder={t('auth.emailPlaceholder')} value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="login-password" className="text-sm font-bold">{t('auth.password')}</label>
            <button type="button" className="inline-flex min-h-11 items-center cursor-pointer px-1 text-xs font-bold text-brand-dark hover:underline"
              onClick={onNavigateForgotPassword}>{t('auth.forgot')}</button>
          </div>
          <PasswordInput id="login-password" required autoComplete="current-password" placeholder={t('auth.passwordPlaceholder')}
            value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}
          rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>{t('auth.login')}</Button>
      </form>
      {error instanceof LocalizedError && error.code === 'email_not_confirmed' && <ConfirmationResend key={email.trim()} email={email} />}
      {demoModeAllowed && (
        <>
          <div className="my-5 flex items-center gap-3 text-xs text-slatefine" aria-hidden="true">
            <span className="h-px flex-1 bg-hairline" /> {t('auth.or')} <span className="h-px flex-1 bg-hairline" />
          </div>
          <Button type="button" variant="outline" className="w-full" disabled={isSubmitting}
            onClick={setDemoUser}
            leftIcon={<Play aria-hidden="true" className="size-4 text-brand" />}>{t('auth.demo')}</Button>
          <p className="mt-2 text-center text-xs leading-relaxed text-slatefine">{t('auth.demoStorage')}</p>
        </>
      )}
      <p className="mt-5 text-center text-sm text-slatefine">
        {t('auth.noAccount')} <button type="button" className="inline-flex min-h-11 items-center cursor-pointer px-1 font-bold text-brand-dark hover:underline"
          onClick={onNavigateRegister}>{t('auth.register')}</button>
      </p>
    </AuthLayout>
  );
}
