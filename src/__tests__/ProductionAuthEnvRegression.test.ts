// @vitest-environment jsdom
// W6-B1 FIX-P1-43: every case below exercises real application code (config
// resolver, AuthProvider actions, AppRouter guards) instead of re-implementing
// the rule inline in the test.
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthContextType, UserProfile } from '../core/context/useAuth';

const backend = vi.hoisted(() => ({
  configured: true,
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

vi.mock('../core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    from: backend.from,
    auth: {
      signInWithPassword: backend.signIn,
      signOut: backend.signOut,
      getUser: backend.getUser,
      getSession: backend.getSession,
      onAuthStateChange: backend.onAuthStateChange,
    },
  },
}));

const user = {
  id: 'auth-user-1',
  email: 'admin@bilimyol.uz',
  // Forged client-side metadata must never grant a role.
  user_metadata: { role: 'admin', first_name: 'Forged' },
};
const profileRow = (role: string) => ({
  id: user.id,
  email: user.email,
  first_name: 'Ali',
  last_name: 'Vali',
  avatar_url: '',
  role,
});

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

interface MountedAuthHandle {
  readonly current: AuthContextType;
  unmount: () => void;
}

async function renderAuthActions(): Promise<MountedAuthHandle> {
  const { AuthProvider } = await import('../core/context/AuthContext');
  const { useAuth } = await import('../core/context/useAuth');
  const currentAuth: { value: AuthContextType | null } = { value: null };
  function Capture() {
    currentAuth.value = useAuth();
    return null;
  }
  const view = render(createElement(AuthProvider, null, createElement(Capture)));
  await act(async () => {
    await Promise.resolve();
  });
  return {
    get current() {
      if (!currentAuth.value) throw new Error('AuthProvider context was not captured.');
      return currentAuth.value;
    },
    unmount: () => view.unmount(),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  backend.configured = true;
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('sessionStorage', memoryStorage());
  backend.from.mockReturnValue({ select: backend.select, insert: vi.fn() });
  backend.select.mockReturnValue({ eq: backend.eq });
  backend.eq.mockReturnValue({ maybeSingle: backend.maybeSingle });
  backend.signIn.mockResolvedValue({ data: { user, session: { user, access_token: 'jwt' } }, error: null });
  backend.getUser.mockResolvedValue({ data: { user }, error: null });
  backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
  backend.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  backend.signOut.mockResolvedValue({ error: null });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  const { setDemoRuntimeActive } = await import('../core/runtime/demoRuntime');
  setDemoRuntimeActive(false);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock('@/presentation/components/Navbar');
  vi.doUnmock('@/features/dashboard/DashboardView');
  vi.doUnmock('@/features/admin/AdminDashboardView');
  vi.doUnmock('@/features/pitch/PitchShowcaseView');
  vi.doUnmock('@/features/pitch/DemoShowcaseView');
  vi.restoreAllMocks();
});

describe('Production Auth & Supabase Env Regression Tests', () => {
  it('A: Missing env in production fails closed (inert client) and never falls back to mock auth', async () => {
    vi.resetModules();
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    const config = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(config.isProduction).toBe(true);
    expect(config.isSupabaseConfigured).toBe(false);
    expect(config.supabaseProjectRef).toBe('invalid-not-configured');
    expect(config.buildFingerprint.isConfigured).toBe(false);

    backend.configured = false;
    const auth = await renderAuthActions();
    let result!: Awaited<ReturnType<AuthContextType['signIn']>>;
    await act(async () => {
      result = await auth.current.signIn('student@example.uz', 'not-a-real-password');
    });
    expect(result.error).toBeInstanceOf(Error);
    expect(result.profile).toBeUndefined();
    expect(backend.signIn).not.toHaveBeenCalled();
    expect(auth.current.profile).toBeNull();
    expect(auth.current.isDemoMode).toBe(false);
    expect(localStorage.getItem('bilimyol_auth_session')).toBeNull();
    auth.unmount();
  });

  it('B: A valid hosted env configures the client and derives the project ref; privileged, blank, and smuggled configs are refused', async () => {
    const sampleAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.signature';
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcdefgh.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', sampleAnonKey);
    const config = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(config.isSupabaseConfigured).toBe(true);
    expect(config.supabaseProjectRef).toBe('abcdefgh');

    // Whitespace-only anon key must fail closed rather than calling createClient(url, '').
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcdefgh.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '   \t\n  ');
    const blankKey = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(blankKey.isSupabaseConfigured).toBe(false);

    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_secret_should_never_ship');
    const privileged = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(privileged.isSupabaseConfigured).toBe(false);
    expect(privileged.isServiceRoleKey('sb_service_role_key')).toBe(true);
    const base64UrlServiceRole = Buffer.from(
      JSON.stringify({ role: 'service_role', pad: '>>>???~~~>>>???' }),
      'utf8',
    ).toString('base64url');
    expect(base64UrlServiceRole).toContain('-');
    expect(base64UrlServiceRole).toContain('_');
    expect(privileged.isServiceRoleKey(`eyJhbGciOiJIUzI1NiJ9.${base64UrlServiceRole}.sig`)).toBe(true);
    expect(privileged.isValidSupabaseUrl('https://evil.example.com')).toBe(false);

    // Loopback http:// is rejected in production builds and allowed only in DEV or dedicated e2e-supabase mode (with demo disabled).
    vi.resetModules();
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', sampleAnonKey);
    const prodLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(prodLoopback.isSupabaseConfigured).toBe(false);

    vi.resetModules();
    vi.stubEnv('MODE', 'e2e-supabase');
    vi.stubEnv('VITE_SUPABASE_URL', '  http://127.0.0.1:54321  ');
    const e2eLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    const { resolveWebDemoModeAllowed } = await import('../core/runtime/demoRuntime');
    expect(e2eLoopback.isSupabaseConfigured).toBe(true);
    expect(resolveWebDemoModeAllowed({ prod: true, dev: false, mode: 'e2e-supabase' })).toBe(false);

    // Boundary ports: 1 and 65535 are accepted; 0, 65536, portless, and smuggled URLs are rejected.
    for (const validUrl of ['http://127.0.0.1:1', 'http://localhost:65535/']) {
      vi.resetModules();
      vi.stubEnv('VITE_SUPABASE_URL', validUrl);
      const validLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
      expect(validLoopback.isSupabaseConfigured, `expected ${validUrl} to be allowed`).toBe(true);
    }
    for (const invalidUrl of [
      'http://127.0.0.1:0',
      'http://127.0.0.1:65536',
      'http://localhost:99999',
      'http://127.0.0.1',
      'http://127.0.0.1.evil.com:54321',
      'http://localhost.evil.com:54321',
      'http://user:pass@127.0.0.1:54321',
      'http://127.0.0.1:54321/path',
      'http://[::1]:54321',
    ]) {
      vi.resetModules();
      vi.stubEnv('VITE_SUPABASE_URL', invalidUrl);
      const rejected = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
      expect(rejected.isSupabaseConfigured, `expected ${invalidUrl} to fail closed`).toBe(false);
    }

    // Explicit production tokens ('production' / 'prod') across VERCEL_ENV, VITE_VERCEL_ENV,
    // APP_ENV, and VITE_APP_ENV must override e2e-supabase loopback mode.
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321');
    for (const prodToken of ['production', 'prod', '  PRODUCTION  ']) {
      vi.resetModules();
      vi.stubGlobal('__BILIMYOL_VERCEL_ENV__', prodToken);
      const byVercel = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
      expect(byVercel.isSupabaseConfigured, `VERCEL_ENV=${prodToken}`).toBe(false);
      vi.stubGlobal('__BILIMYOL_VERCEL_ENV__', '');

      vi.resetModules();
      vi.stubGlobal('__BILIMYOL_APP_ENV__', prodToken);
      const byAppEnv = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
      expect(byAppEnv.isSupabaseConfigured, `APP_ENV=${prodToken}`).toBe(false);
      vi.stubGlobal('__BILIMYOL_APP_ENV__', '');
    }

    for (const prodToken of ['production', 'prod']) {
      vi.resetModules();
      vi.stubEnv('VITE_APP_ENV', prodToken);
      const byViteAppEnv = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
      expect(byViteAppEnv.isSupabaseConfigured, `VITE_APP_ENV=${prodToken}`).toBe(false);
      vi.stubEnv('VITE_APP_ENV', '');

      vi.resetModules();
      vi.stubEnv('VITE_VERCEL_ENV', prodToken);
      const byViteVercelEnv = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
      expect(byViteVercelEnv.isSupabaseConfigured, `VITE_VERCEL_ENV=${prodToken}`).toBe(false);
      vi.stubEnv('VITE_VERCEL_ENV', '');
    }

    vi.resetModules();
    vi.stubGlobal('__BILIMYOL_VERCEL_ENV__', 'preview');
    const vercelPreviewLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(vercelPreviewLoopback.isSupabaseConfigured).toBe(true);
    expect(vercelPreviewLoopback.supabaseProjectRef).toBe('127');
  });

  it('C: Role comes strictly from public.profiles, never from the email or signup metadata', async () => {
    backend.maybeSingle.mockResolvedValueOnce({ data: profileRow('student'), error: null });
    const studentAuth = await renderAuthActions();
    let asStudent!: Awaited<ReturnType<AuthContextType['signIn']>>;
    await act(async () => {
      asStudent = await studentAuth.current.signIn(user.email, 'not-a-real-password');
    });
    expect(asStudent.error).toBeNull();
    expect(asStudent.profile).toMatchObject({ id: user.id, role: 'student' });
    expect(studentAuth.current.profile).toMatchObject({ id: user.id, role: 'student' });
    studentAuth.unmount();

    backend.maybeSingle.mockResolvedValueOnce({
      data: { ...profileRow('admin'), email: 'plain.teacher@example.uz' },
      error: null,
    });
    backend.signIn.mockResolvedValueOnce({
      data: { user: { ...user, email: 'plain.teacher@example.uz', user_metadata: {} }, session: { user } },
      error: null,
    });
    const adminAuth = await renderAuthActions();
    let asAdmin!: Awaited<ReturnType<AuthContextType['signIn']>>;
    await act(async () => {
      asAdmin = await adminAuth.current.signIn('plain.teacher@example.uz', 'not-a-real-password');
    });
    expect(asAdmin.profile).toMatchObject({ id: user.id, role: 'admin' });
    expect(adminAuth.current.profile).toMatchObject({ id: user.id, role: 'admin' });
    adminAuth.unmount();
  });

  it('F: Config fingerprint is published on window with real metadata', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcdefgh.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.signature');
    const config = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    const published = (window as unknown as { __BILIMYOL_CONFIG__?: typeof config.buildFingerprint }).__BILIMYOL_CONFIG__;
    expect(published).toEqual(config.buildFingerprint);
    expect(published?.projectRef).toBe('abcdefgh');
    expect(published?.isConfigured).toBe(true);
  });

  it('G: Self-profile query uses the direct identity predicate (profiles.id = auth user id)', async () => {
    backend.maybeSingle.mockResolvedValueOnce({ data: profileRow('student'), error: null });
    const auth = await renderAuthActions();
    await act(async () => {
      await auth.current.signIn(user.email, 'not-a-real-password');
    });
    expect(backend.from).toHaveBeenCalledWith('profiles');
    expect(backend.eq).toHaveBeenCalledWith('id', user.id);
    expect(backend.eq).not.toHaveBeenCalledWith('email', expect.anything());
    expect(auth.current.profile).toMatchObject({ id: user.id, role: 'student' });
    auth.unmount();
  });

  it('J: Explicit demo activation sets isDemoMode, persists only the guest profile, and restores it per tab', async () => {
    backend.configured = false;
    const { isDemoRuntimeActive } = await import('../core/runtime/demoRuntime');
    const auth = await renderAuthActions();
    act(() => {
      auth.current.setDemoUser();
    });
    expect(isDemoRuntimeActive()).toBe(true);
    expect(auth.current.isDemoMode).toBe(true);
    expect(auth.current.profile).toMatchObject({ id: 'guest_user_01', role: 'student' });
    const stored = JSON.parse(sessionStorage.getItem('bilimyol_demo_session') ?? 'null') as {
      isDemoMode: boolean;
      profile: UserProfile;
    } | null;
    expect(stored?.isDemoMode).toBe(true);
    expect(stored?.profile).toMatchObject({ id: 'guest_user_01', role: 'student' });
    expect(localStorage.getItem('bilimyol_auth_session')).toBeNull();
    auth.unmount();

    const restored = await renderAuthActions();
    expect(restored.current.isDemoMode).toBe(true);
    expect(restored.current.profile).toMatchObject({ id: 'guest_user_01', role: 'student' });
    expect(restored.current.session).toBeNull();
    restored.unmount();
  });
});

describe('AppRouter auth guards (real router, mocked identity only)', () => {
  const baseAuth: AuthContextType = {
    user: null,
    session: null,
    profile: null,
    isLoading: false,
    isDemoMode: false,
    isPasswordRecovery: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    resetPassword: vi.fn(),
    resendConfirmation: vi.fn(),
    updatePassword: vi.fn(),
    updateProfile: vi.fn(),
    refreshProfile: vi.fn(),
    completeAuthCallback: vi.fn(),
    setDemoUser: vi.fn(),
  };

  async function routeAs(auth: Partial<AuthContextType>, url: string) {
    vi.resetModules();
    // Keep lazy child views instant so background routePrefetch imports never outlive jsdom teardown.
    vi.doMock('@/presentation/components/Navbar', () => ({ Navbar: () => null }));
    vi.doMock('@/features/dashboard/DashboardView', () => ({ DashboardView: () => null }));
    vi.doMock('@/features/admin/AdminDashboardView', () => ({
      AdminDashboardView: () => createElement('h1', null, 'Administrator Konsoli'),
    }));
    vi.doMock('@/features/pitch/PitchShowcaseView', () => ({ PitchShowcaseView: () => null }));
    vi.doMock('@/features/pitch/DemoShowcaseView', () => ({ DemoShowcaseView: () => null }));
    localStorage.setItem('bilimyol_product_tour_completed', 'true');
    window.history.replaceState(null, '', url);
    const { AuthContext } = await import('@/core/context/authContextValue');
    const { AppRouter } = await import('@/app/router/AppRouter');
    const view = render(
      createElement(AuthContext.Provider, { value: { ...baseAuth, ...auth } }, createElement(AppRouter)),
    );
    const location = () => window.location.pathname + window.location.search;
    return { act, fireEvent, waitFor, view, location };
  }

  const sessionFor = (id: string) => ({ access_token: 'jwt', user: { id } }) as unknown as AuthContextType['session'];

  it('H: Unauthenticated users are sent to login instead of course selection', async () => {
    const { waitFor, location, view } = await routeAs({}, '/?view=course-selection');
    await waitFor(() => expect(location()).toBe('/login'));
    view.unmount();
  });

  it('I: Public pitch and demo showcases stay reachable without login; protected views do not', async () => {
    for (const publicPath of ['/pitch', '/demo']) {
      const { location, view, act } = await routeAs({}, publicPath);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(location()).toBe(publicPath);
      view.unmount();
    }
    const { waitFor, location, view } = await routeAs({}, '/?view=dashboard');
    await waitFor(() => expect(location()).toBe('/login'));
    view.unmount();
  });

  it('D: An authenticated admin profile is routed to the admin console', async () => {
    const admin: UserProfile = { id: 'admin-1', firstName: 'A', lastName: 'B', email: 'a@example.uz', role: 'admin' };
    const { waitFor, location, view } = await routeAs({ profile: admin, session: sessionFor('admin-1') }, '/login');
    await waitFor(() => expect(location()).toBe('/?view=admin'));
    view.unmount();
  });

  it('E: An authenticated student is never granted access to or routed to the admin console', async () => {
    const student: UserProfile = { id: 'student-1', firstName: 'S', lastName: 'T', email: 's@example.uz', role: 'student' };
    // 1. Direct URL access to /?view=admin renders the restricted state, never the admin console,
    //    and offers a recovery CTA back to the student dashboard.
    const direct = await routeAs(
      { profile: student, session: sessionFor('student-1') },
      '/?view=admin',
    );
    await direct.waitFor(() => {
      expect(direct.view.getByRole('heading', { name: 'Ruxsat cheklangan' })).toBeInTheDocument();
    });
    expect(direct.view.getByText('Bu sahifa administratorlar uchun.')).toBeInTheDocument();
    expect(direct.view.queryByText(/Administrator Konsoli/i)).not.toBeInTheDocument();
    direct.fireEvent.click(direct.view.getByRole('button', { name: 'Bosh sahifaga qaytish' }));
    await direct.waitFor(() => expect(direct.location()).toBe('/?view=dashboard'));
    direct.view.unmount();

    // 2. Post-login redirect with a poisoned bilimyol_return_to=/?view=admin must ignore /?view=admin
    //    and land on a student route (dashboard or course-selection).
    sessionStorage.setItem('bilimyol_return_to', '/?view=admin');
    const postLogin = await routeAs(
      { profile: student, session: sessionFor('student-1') },
      '/login',
    );
    await postLogin.waitFor(() => {
      expect(['/?view=dashboard', '/?view=course-selection']).toContain(postLogin.location());
    });
    expect(postLogin.location()).not.toBe('/?view=admin');
    postLogin.view.unmount();
  });
});
