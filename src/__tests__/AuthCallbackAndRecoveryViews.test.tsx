import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const ReactMod = await import('react');
  return {
    ...actual,
    create: ((createState: Parameters<typeof actual.create>[0]) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          ReactMod.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
    }) as typeof actual.create,
  };
});

const authState = vi.hoisted(() => ({
  value: {
    user: null,
    session: null,
    profile: null,
    isLoading: false,
    isDemoMode: false,
    isPasswordRecovery: false,
    suspendedMessage: null as string | null,
    clearSuspendedMessage: vi.fn(),
    authLinkError: null as Error | null,
    clearAuthLinkError: vi.fn(),
    authLinkStatus: null as 'auth.emailLinkVerified' | null,
    clearAuthLinkStatus: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
    updatePassword: vi.fn(),
  },
}));

vi.mock('@/core/context/AuthContext', () => ({
  useAuth: () => authState.value,
}));

import { LocalizedError } from '@/core/locales/LocalizedError';
import { usePreferences } from '@/core/preferences/preferences';
import { AuthCallbackView } from '@/features/auth/AuthCallbackView';
import { ResetPasswordView } from '@/features/auth/ResetPasswordView';

beforeEach(() => {
  vi.resetAllMocks();
  usePreferences.setState({ language: 'uz', theme: 'light' });
  authState.value = {
    user: null,
    session: null,
    profile: null,
    isLoading: false,
    isDemoMode: false,
    isPasswordRecovery: false,
    suspendedMessage: null,
    clearSuspendedMessage: vi.fn(),
    authLinkError: null,
    clearAuthLinkError: vi.fn(),
    authLinkStatus: null,
    clearAuthLinkStatus: vi.fn(),
    signInWithGoogle: vi.fn().mockResolvedValue({ error: null }),
    signOut: vi.fn().mockResolvedValue(undefined),
    updatePassword: vi.fn().mockResolvedValue({ error: null }),
  };

  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    get length() { return storage.size; },
    key: (index: number) => Array.from(storage.keys())[index] ?? null,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ResetPasswordView cross-device missing PKCE verifier rendering', () => {
  it('renders localized cross-device recovery notice in uz, ru and en when settled without verifier', async () => {
    vi.stubGlobal('window', {
      location: {
        origin: 'https://bilimyol.uz',
        pathname: '/reset-password',
        search: '?code=cross_device_code',
        hash: '',
      },
      history: { replaceState: vi.fn() },
    });

    const expectedByLang = {
      uz: 'sörov yuborilgan brauzerda oçing',
      ru: 'в котором вы её запрашивали',
      en: 'browser where you requested it',
    } as const;

    for (const lang of ['uz', 'ru', 'en'] as const) {
      await usePreferences.getState().setLanguage(lang, false);
      const html = renderToString(
        <ResetPasswordView onNavigateLogin={() => {}} onNavigateForgotPassword={() => {}} />,
      );
      expect(html).toContain('data-testid="recovery-cross-device-notice"');
      expect(html).toContain(expectedByLang[lang]);
    }
  });

  it('does not show cross-device notice when a PKCE verifier exists in localStorage', () => {
    localStorage.setItem('sb-invalid-not-configured-auth-token-code-verifier', 'valid-verifier');
    vi.stubGlobal('window', {
      location: {
        origin: 'https://bilimyol.uz',
        pathname: '/reset-password',
        search: '?code=same_device_code',
        hash: '',
      },
      history: { replaceState: vi.fn() },
    });

    const html = renderToString(
      <ResetPasswordView onNavigateLogin={() => {}} onNavigateForgotPassword={() => {}} />,
    );
    expect(html).not.toContain('data-testid="recovery-cross-device-notice"');
    expect(html).toContain('Faol tiklaş havolasi topilmadi');
  });
});

describe('AuthCallbackView email link status and error isolation', () => {
  it('renders verified email-link status in uz, ru and en without Google OAuth error or retry button', async () => {
    authState.value.authLinkStatus = 'auth.emailLinkVerified';
    vi.stubGlobal('window', {
      location: {
        origin: 'https://bilimyol.uz',
        pathname: '/auth/callback',
        search: '?token_hash=verified_hash&type=email_change',
        hash: '',
      },
      history: { replaceState: vi.fn() },
    });

    const expectedByLang = {
      uz: 'Email havolasi tasdiqlandi',
      ru: 'Ссылка из письма подтверждена',
      en: 'Your email link has been verified',
    } as const;

    for (const lang of ['uz', 'ru', 'en'] as const) {
      await usePreferences.getState().setLanguage(lang, false);
      const html = renderToString(<AuthCallbackView onNavigateLogin={() => {}} />);
      expect(html).toContain('data-testid="auth-link-verified-status"');
      expect(html).toContain(expectedByLang[lang]);
      expect(html).not.toContain('data-testid="oauth-callback-error"');
      expect(html).not.toContain('Qayta uriniş');
      expect(html).not.toContain('Повторить попытку');
      expect(html).not.toContain('Try again');
    }
  });

  it('hides Google OAuth retry button when displaying an email token_hash link error', () => {
    authState.value.authLinkError = new LocalizedError('errors.emailLinkInvalid', 'email_link_invalid');
    vi.stubGlobal('window', {
      location: {
        origin: 'https://bilimyol.uz',
        pathname: '/auth/callback',
        search: '?token_hash=expired_hash&type=signup',
        hash: '',
      },
      history: { replaceState: vi.fn() },
    });

    const html = renderToString(<AuthCallbackView onNavigateLogin={() => {}} />);
    expect(html).toContain('data-testid="oauth-callback-error"');
    expect(html).toContain('Email tasdiqlaş havolasi');
    expect(html).not.toContain('Qayta uriniş');
  });
});
