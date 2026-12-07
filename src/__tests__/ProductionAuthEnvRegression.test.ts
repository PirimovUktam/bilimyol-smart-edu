// @vitest-environment jsdom
// W6-B1 FIX-P1-43: every case below exercises real application code (config
// resolver, AuthProvider actions, AppRouter guards) instead of re-implementing
// the rule inline in the test.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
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
}));

vi.mock('../core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    from: backend.from,
    auth: { signInWithPassword: backend.signIn, signOut: backend.signOut, getUser: backend.getUser },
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

async function renderAuthActions(): Promise<AuthContextType> {
  const { AuthProvider } = await import('../core/context/AuthContext');
  const { useAuth } = await import('../core/context/useAuth');
  let captured!: AuthContextType;
  function Capture() {
    captured = useAuth();
    return null;
  }
  renderToString(createElement(AuthProvider, null, createElement(Capture)));
  return captured;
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
  backend.signOut.mockResolvedValue({ error: null });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  const { setDemoRuntimeActive } = await import('../core/runtime/demoRuntime');
  setDemoRuntimeActive(false);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock('@/core/context/useAuth');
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
    const result = await auth.signIn('student@example.uz', 'not-a-real-password');
    expect(result.error).toBeInstanceOf(Error);
    expect(result.profile).toBeUndefined();
    expect(backend.signIn).not.toHaveBeenCalled();
    expect(auth.profile).toBeNull();
    expect(auth.isDemoMode).toBe(false);
    expect(localStorage.getItem('bilimyol_auth_session')).toBeNull();
  });

  it('B: A valid hosted env configures the client and derives the project ref; privileged keys are refused', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcdefgh.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.signature');
    const config = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(config.isSupabaseConfigured).toBe(true);
    expect(config.supabaseProjectRef).toBe('abcdefgh');

    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_secret_should_never_ship');
    const privileged = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(privileged.isSupabaseConfigured).toBe(false);
    expect(privileged.isValidSupabaseUrl('https://evil.example.com')).toBe(false);

    // Loopback http:// is rejected in production builds and allowed only in DEV or dedicated e2e-supabase mode (with demo disabled).
    vi.resetModules();
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.signature');
    const prodLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(prodLoopback.isSupabaseConfigured).toBe(false);

    vi.resetModules();
    vi.stubEnv('MODE', 'e2e-supabase');
    vi.stubEnv('VITE_SUPABASE_URL', '  http://127.0.0.1:54321  ');
    const e2eLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    const { resolveWebDemoModeAllowed } = await import('../core/runtime/demoRuntime');
    expect(e2eLoopback.isSupabaseConfigured).toBe(true);
    expect(resolveWebDemoModeAllowed({ prod: true, dev: false, mode: 'e2e-supabase' })).toBe(false);

    // Explicit Vercel production deployment flag must override e2e-supabase loopback mode.
    vi.resetModules();
    vi.stubGlobal('__BILIMYOL_VERCEL_ENV__', 'production');
    const vercelProdLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(vercelProdLoopback.isSupabaseConfigured).toBe(false);

    vi.resetModules();
    vi.stubGlobal('__BILIMYOL_VERCEL_ENV__', 'preview');
    const vercelPreviewLoopback = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
    expect(vercelPreviewLoopback.isSupabaseConfigured).toBe(true);
    expect(vercelPreviewLoopback.supabaseProjectRef).toBe('127');
  });

  it('C: Role comes strictly from public.profiles, never from the email or signup metadata', async () => {
    backend.maybeSingle.mockResolvedValueOnce({ data: profileRow('student'), error: null });
    const asStudent = await (await renderAuthActions()).signIn(user.email, 'not-a-real-password');
    expect(asStudent.error).toBeNull();
    expect(asStudent.profile).toMatchObject({ id: user.id, role: 'student' });

    backend.maybeSingle.mockResolvedValueOnce({
      data: { ...profileRow('admin'), email: 'plain.teacher@example.uz' },
      error: null,
    });
    backend.signIn.mockResolvedValueOnce({
      data: { user: { ...user, email: 'plain.teacher@example.uz', user_metadata: {} }, session: { user } },
      error: null,
    });
    const asAdmin = await (await renderAuthActions()).signIn('plain.teacher@example.uz', 'not-a-real-password');
    expect(asAdmin.profile).toMatchObject({ id: user.id, role: 'admin' });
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
    await (await renderAuthActions()).signIn(user.email, 'not-a-real-password');
    expect(backend.from).toHaveBeenCalledWith('profiles');
    expect(backend.eq).toHaveBeenCalledWith('id', user.id);
    expect(backend.eq).not.toHaveBeenCalledWith('email', expect.anything());
  });

  it('J: Explicit demo activation sets isDemoMode, persists only the guest profile, and restores it per tab', async () => {
    backend.configured = false;
    const { isDemoRuntimeActive } = await import('../core/runtime/demoRuntime');
    const auth = await renderAuthActions();
    auth.setDemoUser();
    expect(isDemoRuntimeActive()).toBe(true);
    const stored = JSON.parse(sessionStorage.getItem('bilimyol_demo_session') ?? 'null') as {
      isDemoMode: boolean;
      profile: UserProfile;
    } | null;
    expect(stored?.isDemoMode).toBe(true);
    expect(stored?.profile).toMatchObject({ id: 'guest_user_01', role: 'student' });
    expect(localStorage.getItem('bilimyol_auth_session')).toBeNull();

    const restored = await renderAuthActions();
    expect(restored.isDemoMode).toBe(true);
    expect(restored.profile).toMatchObject({ id: 'guest_user_01', role: 'student' });
    expect(restored.session).toBeNull();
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
    vi.doMock('@/core/context/useAuth', () => ({ useAuth: () => ({ ...baseAuth, ...auth }) }));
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
    const { AppRouter } = await import('@/app/router/AppRouter');
    const testing = await import('@testing-library/react');
    const view = testing.render(createElement(AppRouter));
    const location = () => window.location.pathname + window.location.search;
    return { ...testing, view, location };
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
