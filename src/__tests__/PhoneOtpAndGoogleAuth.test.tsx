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

import { AuthProvider, useAuth } from '@/core/context/AuthContext';
import { LocalizedError } from '@/core/locales/LocalizedError';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { LoginView } from '@/features/auth/LoginView';

const backend = vi.hoisted(() => ({
  configured: true,
  query: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  updateEq: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  assign: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() { return backend.configured; },
  supabase: {
    from: backend.from,
    auth: {
      signInWithOtp: backend.signInWithOtp,
      verifyOtp: backend.verifyOtp,
      signInWithOAuth: backend.signInWithOAuth,
      signOut: backend.signOut,
      getUser: backend.getUser,
      getSession: backend.getSession,
      onAuthStateChange: backend.onAuthStateChange,
    },
  },
}));

function captureAuth() {
  let result!: ReturnType<typeof useAuth>;
  function Capture() {
    result = useAuth();
    return null;
  }
  renderToString(<AuthProvider><Capture /></AuthProvider>);
  return result;
}

const phoneUser = {
  id: 'phone-student-1',
  email: '',
  phone: '998901234567',
  user_metadata: { role: 'admin' }, // Forged role must NEVER be trusted
  identities: [{ provider: 'phone' }],
};

const studentRow = {
  id: phoneUser.id,
  email: '',
  first_name: 'Foydalanuvchi',
  last_name: '',
  username: 'user_9012',
  avatar_url: '',
  role: 'student',
  account_status: 'active',
};

beforeEach(() => {
  vi.resetAllMocks();
  setDemoRuntimeActive(false);
  backend.configured = true;
  usePreferences.setState({ language: 'uz', theme: 'light' });

  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  const tabStorage = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => tabStorage.get(key) ?? null,
    setItem: (key: string, value: string) => tabStorage.set(key, value),
    removeItem: (key: string) => tabStorage.delete(key),
  });
  vi.stubGlobal('window', {
    location: {
      origin: 'https://bilimyol.uz',
      search: '',
      hash: '',
      pathname: '/login',
      assign: backend.assign,
    },
  });

  backend.from.mockReturnValue({
    select: () => ({ eq: () => ({ maybeSingle: backend.query }) }),
    insert: backend.insert,
    update: () => ({ eq: backend.updateEq }),
  });
  backend.query.mockResolvedValue({ data: studentRow, error: null });
  backend.insert.mockResolvedValue({ error: null });
  backend.updateEq.mockResolvedValue({ error: null });
  backend.signInWithOtp.mockResolvedValue({ data: { user: null, session: null }, error: null });
  backend.verifyOtp.mockResolvedValue({ data: { user: phoneUser, session: { user: phoneUser } }, error: null });
  backend.signInWithOAuth.mockResolvedValue({
    data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2/v2/auth' },
    error: null,
  });
  backend.signOut.mockResolvedValue({ error: null });
  backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
  backend.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  setDemoRuntimeActive(false);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Phone OTP authentication flows', () => {
  it('sends OTP with canonical E.164 phone and unified shouldCreateUser behavior', async () => {
    const auth = captureAuth();
    const res = await auth.sendPhoneOtp('90 123 45 67');

    expect(res.error).toBeNull();
    expect(res.phone).toBe('+998901234567');
    expect(backend.signInWithOtp).toHaveBeenCalledWith({
      phone: '+998901234567',
      options: { shouldCreateUser: true },
    });
  });

  it('rejects invalid phone before calling Supabase', async () => {
    const auth = captureAuth();
    const res = await auth.sendPhoneOtp('90123456'); // 8 digits

    expect(res.error).toBeInstanceOf(LocalizedError);
    expect((res.error as LocalizedError).messageKey).toBe('errors.invalidPhone');
    expect(backend.signInWithOtp).not.toHaveBeenCalled();
  });

  it('propagates SMS provider failure, server cooldown rate limit, and network offline errors safely', async () => {
    const auth = captureAuth();

    backend.signInWithOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { code: 'over_sms_send_rate_limit', message: 'For security purposes, you can only request this after 52 seconds.' },
    });
    const rateLimited = await auth.sendPhoneOtp('+998901234567');
    expect((rateLimited.error as LocalizedError).messageKey).toBe('errors.smsRateLimit');
    expect(rateLimited.retryAfterSeconds).toBe(52);

    backend.signInWithOtp.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const offline = await auth.sendPhoneOtp('+998901234567');
    expect((offline.error as LocalizedError).messageKey).toBe('errors.networkOffline');
  });

  it('blocks duplicate concurrent OTP requests while one is already in flight', async () => {
    let resolveOtp!: (val: unknown) => void;
    backend.signInWithOtp.mockReturnValueOnce(new Promise((done) => { resolveOtp = done; }));

    const auth = captureAuth();
    const firstPromise = auth.sendPhoneOtp('+998901234567');
    const secondResult = await auth.sendPhoneOtp('+998901234567');

    expect(secondResult.error).toBeInstanceOf(LocalizedError);
    expect((secondResult.error as LocalizedError).code).toBe('duplicate_request');
    expect(backend.signInWithOtp).toHaveBeenCalledTimes(1);

    resolveOtp({ data: { user: null, session: null }, error: null });
    expect((await firstPromise).error).toBeNull();
  });

  it('verifies 6-digit SMS OTP, enforces authoritative student role, and attaches canonical phone', async () => {
    const auth = captureAuth();
    const res = await auth.verifyPhoneOtp('+998 90 123 45 67', '123456');

    expect(backend.verifyOtp).toHaveBeenCalledWith({
      phone: '+998901234567',
      token: '123456',
      type: 'sms',
    });
    expect(res.error).toBeNull();
    expect(res.profile).toMatchObject({
      id: phoneUser.id,
      phone: '+998901234567',
      role: 'student',
    });
  });

  it('distinguishes invalid OTP, expired OTP, and short OTP input', async () => {
    const auth = captureAuth();

    const short = await auth.verifyPhoneOtp('+998901234567', '123');
    expect((short.error as LocalizedError).messageKey).toBe('errors.otpInvalid');
    expect(backend.verifyOtp).not.toHaveBeenCalled();

    backend.verifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { code: 'otp_expired', message: 'Token has expired' },
    });
    const expired = await auth.verifyPhoneOtp('+998901234567', '123456');
    expect((expired.error as LocalizedError).messageKey).toBe('errors.otpExpired');

    backend.verifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid token' },
    });
    const wrong = await auth.verifyPhoneOtp('+998901234567', '000000');
    expect((wrong.error as LocalizedError).messageKey).toBe('errors.otpInvalid');
  });

  it('self-provisions a new phone student profile idempotently (including 23505 race) without sending role', async () => {
    backend.query
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: studentRow, error: null });
    backend.insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });

    const auth = captureAuth();
    const res = await auth.verifyPhoneOtp('+998901234567', '654321');

    expect(res.error).toBeNull();
    expect(res.profile?.role).toBe('student');
    expect(backend.insert).toHaveBeenCalledTimes(1);
    expect(backend.insert.mock.calls[0][0]).not.toHaveProperty('role');
  });

  it('preserves existing returning student identity without overwriting name or username', async () => {
    const returningRow = {
      ...studentRow,
      first_name: 'Sardor',
      last_name: 'Tursunov',
      username: 'sardor_t',
    };
    backend.query.mockResolvedValueOnce({ data: returningRow, error: null });

    const auth = captureAuth();
    const res = await auth.verifyPhoneOtp('+998901234567', '654321');

    expect(res.error).toBeNull();
    expect(res.profile).toMatchObject({
      firstName: 'Sardor',
      lastName: 'Tursunov',
      username: 'sardor_t',
      role: 'student',
    });
    expect(backend.insert).not.toHaveBeenCalled();
    expect(backend.updateEq).not.toHaveBeenCalled();
  });

  it('blocks suspended phone accounts and revokes local session', async () => {
    backend.query.mockResolvedValueOnce({
      data: { ...studentRow, account_status: 'suspended' },
      error: null,
    });

    const auth = captureAuth();
    const res = await auth.verifyPhoneOtp('+998901234567', '654321');

    expect(res.error).toBeInstanceOf(LocalizedError);
    expect(res.error?.name).toBe('AccountSuspendedError');
    expect((res.error as LocalizedError).messageKey).toBe('errors.accountSuspended');
    expect(backend.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('reports profile read failure (not wrong OTP) when OTP succeeds but DB profile lacks an authoritative role', async () => {
    backend.query.mockResolvedValueOnce({ data: { ...studentRow, role: 'unknown_role' }, error: null });

    const auth = captureAuth();
    const res = await auth.verifyPhoneOtp('+998901234567', '654321');

    expect(res.error).toBeInstanceOf(LocalizedError);
    expect((res.error as LocalizedError).messageKey).toBe('errors.profileCreatedRead');
  });
});

describe('Google OAuth initiation and security guards', () => {
  it('starts Google OAuth with minimal scopes, skipBrowserRedirect validation, and clears demo state', async () => {
    const auth = captureAuth();
    auth.setDemoUser();
    expect(sessionStorage.getItem('bilimyol_demo_session')).not.toBeNull();

    const res = await auth.signInWithGoogle();

    expect(res.error).toBeNull();
    expect(sessionStorage.getItem('bilimyol_demo_session')).toBeNull();
    expect(backend.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'https://bilimyol.uz/auth/callback',
        scopes: 'openid email profile',
        queryParams: { prompt: 'select_account' },
        skipBrowserRedirect: true,
      },
    });
    expect(backend.assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth');
  });

  it('handles disabled Google provider, unsafe redirect URL (without navigating), and unconfigured environment safely', async () => {
    const auth = captureAuth();

    backend.signInWithOAuth.mockResolvedValueOnce({
      data: { provider: 'google', url: null },
      error: { code: 'provider_disabled', message: 'Unsupported provider' },
    });
    const unavailable = await auth.signInWithGoogle();
    expect((unavailable.error as LocalizedError).messageKey).toBe('errors.oauthProviderUnavailable');
    expect(backend.assign).not.toHaveBeenCalled();

    backend.signInWithOAuth.mockResolvedValueOnce({
      data: { provider: 'google', url: 'javascript:alert(1)' },
      error: null,
    });
    const badProviderUrl = await auth.signInWithGoogle();
    expect((badProviderUrl.error as LocalizedError).messageKey).toBe('errors.oauthInvalidRedirect');
    expect(backend.assign).not.toHaveBeenCalled();

    vi.stubGlobal('window', {
      location: { origin: 'http://evil.example', search: '', hash: '', pathname: '/login', assign: backend.assign },
    });
    const badOrigin = await auth.signInWithGoogle();
    expect((badOrigin.error as LocalizedError).messageKey).toBe('errors.oauthInvalidRedirect');
    expect(backend.assign).not.toHaveBeenCalled();

    backend.configured = false;
    const unconfigured = await auth.signInWithGoogle();
    expect((unconfigured.error as LocalizedError).messageKey).toBe('errors.unavailable');
  });
});

describe('Unified LoginView SSR rendering across languages', () => {
  it('renders phone primary form, +998 prefix, Google button, email switch and legal links in uz, ru and en', async () => {
    const uzHtml = renderToString(
      <AuthProvider>
        <LoginView onNavigateRegister={() => {}} onNavigateForgotPassword={() => {}} />
      </AuthProvider>,
    );
    expect(uzHtml).toContain('Bilim olişni boşlang!');
    expect(uzHtml).toContain('Hisobingizga kiring yoki yangi hisob yarating');
    expect(uzHtml).toContain('+998');
    expect(uzHtml).toContain('SMS kod yuboriş');
    expect(uzHtml).toContain('Google orqali davom etiş');
    expect(uzHtml).toContain('Email va parol orqali kiriş');
    expect(uzHtml).toContain('Foydalaniş şartlari');
    expect(uzHtml).toContain('Maxfiylik siyosati');

    await usePreferences.getState().setLanguage('ru', false);
    const ruHtml = renderToString(
      <AuthProvider>
        <LoginView onNavigateRegister={() => {}} onNavigateForgotPassword={() => {}} />
      </AuthProvider>,
    );
    expect(ruHtml).toContain('Начните учиться!');
    expect(ruHtml).toContain('Отправить SMS-код');
    expect(ruHtml).toContain('Продолжить через Google');

    await usePreferences.getState().setLanguage('en', false);
    const enHtml = renderToString(
      <AuthProvider>
        <LoginView onNavigateRegister={() => {}} onNavigateForgotPassword={() => {}} />
      </AuthProvider>,
    );
    expect(enHtml).toContain('Start learning!');
    expect(enHtml).toContain('Send SMS code');
    expect(enHtml).toContain('Continue with Google');
  });
});
