// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { AuthProvider } from '@/core/context/AuthContext';
import { useAuth } from '@/core/context/useAuth';
import { AppRouter } from '@/app/router/AppRouter';
import { RegisterView } from '@/features/auth/RegisterView';
import { LoginView } from '@/features/auth/LoginView';
import { WelcomeView } from '@/features/auth/WelcomeView';
import { isProtectedAuthReady } from '@/core/utils/authGuards';
import { resetAllSessionStores } from '@/core/runtime/sessionReset';
import { Button } from '@/presentation/components/Button';
import { getDemoLearnerRepository, inMemoryLessonRepository } from '@/data/repositories/InMemoryDemoFacade';
import * as demoRuntime from '@/core/runtime/demoRuntime';

const DEMO_SESSION_KEY = 'bilimyol_demo_session';
const DEMO_BUTTON_RE = /Namuna hisobi|Демо|Demo/i;

const forgedDemoProfile = {
  id: 'guest_user_01',
  firstName: 'Foydalanuvchi',
  lastName: '',
  email: 'guest@bilimyol.uz',
  role: 'student' as const,
};

function applyEnvOverrides(overrides: Record<string, string | boolean>) {
  for (const [k, v] of Object.entries(overrides)) {
    if (typeof v === 'boolean' && (k === 'PROD' || k === 'DEV' || k === 'SSR')) {
      vi.stubEnv(k, v);
    } else if (typeof v === 'string') {
      vi.stubEnv(k, v);
    }
  }
}

function stubProductionEnv(overrides: Record<string, string | boolean> = {}) {
  vi.stubEnv('PROD', true);
  vi.stubEnv('DEV', false);
  vi.stubEnv('MODE', 'production');
  vi.stubEnv('VITE_APP_ENV', '');
  vi.stubEnv('VITE_VERCEL_ENV', '');
  applyEnvOverrides(overrides);
}

function stubPreviewEnv(overrides: Record<string, string | boolean> = {}) {
  vi.stubEnv('PROD', true);
  vi.stubEnv('DEV', false);
  vi.stubEnv('MODE', 'production');
  vi.stubEnv('VITE_APP_ENV', 'preview');
  vi.stubEnv('VITE_VERCEL_ENV', '');
  applyEnvOverrides(overrides);
}

function stubDevelopmentEnv(overrides: Record<string, string | boolean> = {}) {
  vi.stubEnv('PROD', false);
  vi.stubEnv('DEV', true);
  vi.stubEnv('MODE', 'development');
  vi.stubEnv('VITE_APP_ENV', '');
  vi.stubEnv('VITE_VERCEL_ENV', '');
  applyEnvOverrides(overrides);
}

describe('W5-B3 Web Demo Production Isolation (development, Preview & production)', () => {
  beforeEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
    demoRuntime.setDemoRuntimeActive(false);
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    demoRuntime.setDemoRuntimeActive(false);
    sessionStorage.clear();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('evaluates resolveWebDemoModeAllowed fail-closed across development, Preview, and production matrices', () => {
    const resolveFn = (
      demoRuntime as unknown as {
        resolveWebDemoModeAllowed?: (env: {
          prod?: boolean | string;
          dev?: boolean | string;
          mode?: string;
          appEnv?: string;
          vercelEnv?: string;
          buildVercelEnv?: string;
        }) => boolean;
      }
    ).resolveWebDemoModeAllowed;

    expect(typeof resolveFn).toBe('function');

    // Development & test: allowed
    expect(resolveFn!({ prod: false, dev: true, mode: 'development' })).toBe(true);
    expect(resolveFn!({ prod: false, dev: true, mode: 'test' })).toBe(true);

    // Preview & isolated E2E builds: allowed
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', vercelEnv: 'preview' })).toBe(true);
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', buildVercelEnv: 'preview' })).toBe(true);
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', appEnv: 'preview' })).toBe(true);
    expect(resolveFn!({ prod: true, dev: false, mode: 'preview' })).toBe(true);
    expect(resolveFn!({ prod: true, dev: false, mode: 'e2e-offline' })).toBe(true);
    expect(resolveFn!({ prod: true, dev: false, mode: 'e2e-english-starter' })).toBe(true);

    // Production: strictly fail-closed (even when non-production overrides conflict)
    expect(resolveFn!({ prod: true, dev: false, mode: 'production' })).toBe(false);
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', vercelEnv: 'production' })).toBe(false);
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', appEnv: 'production' })).toBe(false);
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', appEnv: 'prod' })).toBe(false);
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', vercelEnv: 'prod' })).toBe(false);
    expect(resolveFn!({ prod: true, dev: false, mode: 'test' })).toBe(false);
    expect(resolveFn!({ prod: false, dev: true, mode: 'development', appEnv: 'production' })).toBe(false);
    expect(resolveFn!({ prod: true, dev: false, mode: 'preview', vercelEnv: 'production' })).toBe(false);
    expect(resolveFn!({ prod: true, dev: false, mode: 'production', appEnv: 'preview', vercelEnv: 'production' })).toBe(false);
    expect(
      resolveFn!({
        prod: true,
        dev: false,
        mode: 'production',
        buildVercelEnv: 'production',
        vercelEnv: 'preview',
        appEnv: 'development',
      }),
    ).toBe(false);
  });

  it('exposes and activates Web Demo in development and Preview configurations across RegisterView, LoginView, and WelcomeView', () => {
    for (const setup of [
      () => stubDevelopmentEnv(),
      () => stubPreviewEnv(),
      () => stubProductionEnv({ VITE_VERCEL_ENV: 'preview' }),
      () => stubProductionEnv({ MODE: 'preview' }),
    ]) {
      cleanup();
      sessionStorage.clear();
      demoRuntime.setDemoRuntimeActive(false);
      setup();

      const reg = render(
        <AuthProvider>
          <RegisterView onNavigateLogin={() => {}} />
        </AuthProvider>,
      );
      const regDemoBtn = Array.from(reg.container.querySelectorAll('button')).find((b) =>
        DEMO_BUTTON_RE.test(b.textContent || ''),
      );
      expect(regDemoBtn).toBeTruthy();

      act(() => {
        fireEvent.click(regDemoBtn!);
      });
      expect(demoRuntime.isDemoRuntimeActive()).toBe(true);
      expect(JSON.parse(sessionStorage.getItem(DEMO_SESSION_KEY) ?? 'null')).toMatchObject({
        isDemoMode: true,
        profile: { id: 'guest_user_01' },
      });
      reg.unmount();

      sessionStorage.clear();
      demoRuntime.setDemoRuntimeActive(false);
      const login = render(
        <AuthProvider>
          <LoginView onNavigateRegister={() => {}} onNavigateForgotPassword={() => {}} />
        </AuthProvider>,
      );
      expect(
        Array.from(login.container.querySelectorAll('button')).some((b) =>
          DEMO_BUTTON_RE.test(b.textContent || ''),
        ),
      ).toBe(true);
      login.unmount();

      const welcome = render(
        <AuthProvider>
          <WelcomeView onRegister={() => {}} onLogin={() => {}} />
        </AuthProvider>,
      );
      expect(
        Array.from(welcome.container.querySelectorAll('button')).some((b) =>
          DEMO_BUTTON_RE.test(b.textContent || ''),
        ),
      ).toBe(true);
      welcome.unmount();

      expect(isProtectedAuthReady(null, forgedDemoProfile, true)).toBe(true);
    }
  });

  it('hides all Web Demo CTAs and blocks setDemoUser, sessionStorage tampering, demoRuntime, and router guards in production', async () => {
    stubProductionEnv();

    // 1. Pre-seed tampered bilimyol_demo_session in sessionStorage before mount
    sessionStorage.setItem(
      DEMO_SESSION_KEY,
      JSON.stringify({ isDemoMode: true, profile: forgedDemoProfile }),
    );

    // 2. RegisterView, LoginView, WelcomeView must render 0 Demo buttons
    let capturedAuth!: ReturnType<typeof useAuth>;
    function AuthProbe() {
      capturedAuth = useAuth();
      return <div data-testid="demo-flag">{String(capturedAuth.isDemoMode)}</div>;
    }

    const reg = render(
      <AuthProvider>
        <AuthProbe />
        <RegisterView onNavigateLogin={() => {}} />
      </AuthProvider>,
    );
    expect(
      Array.from(reg.container.querySelectorAll('button')).filter((b) =>
        DEMO_BUTTON_RE.test(b.textContent || ''),
      ),
    ).toEqual([]);
    expect(capturedAuth.isDemoMode).toBe(false);
    expect(capturedAuth.profile).toBeNull();
    expect(demoRuntime.isDemoRuntimeActive()).toBe(false);
    expect(sessionStorage.getItem(DEMO_SESSION_KEY)).toBeNull();

    // 3. Programmatic setDemoUser() must fail closed in production
    act(() => {
      capturedAuth.setDemoUser();
    });
    expect(capturedAuth.isDemoMode).toBe(false);
    expect(capturedAuth.profile).toBeNull();
    expect(demoRuntime.isDemoRuntimeActive()).toBe(false);
    expect(sessionStorage.getItem(DEMO_SESSION_KEY)).toBeNull();
    reg.unmount();

    // 4. Direct setDemoRuntimeActive(true) must fail closed in production
    demoRuntime.setDemoRuntimeActive(true);
    expect(demoRuntime.isDemoRuntimeActive()).toBe(false);

    // 5. LoginView & WelcomeView must render 0 Demo buttons (and no "try demo" notice) in production
    const login = render(
      <AuthProvider>
        <LoginView onNavigateRegister={() => {}} onNavigateForgotPassword={() => {}} />
      </AuthProvider>,
    );
    expect(
      Array.from(login.container.querySelectorAll('button')).filter((b) =>
        DEMO_BUTTON_RE.test(b.textContent || ''),
      ),
    ).toEqual([]);
    expect(login.container.textContent || '').not.toMatch(/namuna rejimida|деморежим/i);
    login.unmount();

    const welcome = render(
      <AuthProvider>
        <WelcomeView onRegister={() => {}} onLogin={() => {}} />
      </AuthProvider>,
    );
    expect(
      Array.from(welcome.container.querySelectorAll('button')).filter((b) =>
        DEMO_BUTTON_RE.test(b.textContent || ''),
      ),
    ).toEqual([]);
    welcome.unmount();

    // 6. Router auth guard rejects demoMode in production while preserving real Supabase sessions
    expect(isProtectedAuthReady(null, forgedDemoProfile, true)).toBe(false);
    expect(
      isProtectedAuthReady(
        { user: { id: 'real-user-1' } } as never,
        { id: 'real-user-1' },
        false,
      ),
    ).toBe(true);

    // 7. Direct navigation to protected routes with forged demo session redirects to /login in production
    sessionStorage.setItem(
      DEMO_SESSION_KEY,
      JSON.stringify({ isDemoMode: true, profile: forgedDemoProfile }),
    );
    localStorage.setItem('bilimyol.product_tour_completed', 'true');
    window.history.replaceState(null, '', '/?view=dashboard');

    const routerRender = render(
      <AuthProvider>
        <AppRouter />
      </AuthProvider>,
    );
    await waitFor(() => {
      expect(window.location.pathname).toBe('/login');
    });
    expect(sessionStorage.getItem(DEMO_SESSION_KEY)).toBeNull();
    routerRender.unmount();
  });

  it('purges InMemoryDemoFacade learner & runtime lesson caches on session reset and preserves Button color classes with alignment/style modifiers', async () => {
    stubPreviewEnv();
    const repoBefore = getDemoLearnerRepository();
    await inMemoryLessonRepository.saveLesson({
      id: 'lesson_ai_ephemeral_test',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      title: 'Temp AI Lesson',
      summary: 'Temp',
      estimatedMinutes: 5,
      steps: [],
      reinforcementExercise: {
        id: 'q_ai_ephemeral_test',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        text: '2 + 2 = ?',
        options: ['3', '4'],
        correctIndex: 1,
        difficulty: 'easy',
        explanation: '4',
      },
    });
    expect(inMemoryLessonRepository.getLessonByIdSync('lesson_ai_ephemeral_test')).not.toBeNull();

    resetAllSessionStores();

    expect(inMemoryLessonRepository.getLessonByIdSync('lesson_ai_ephemeral_test')).toBeNull();
    expect(getDemoLearnerRepository()).not.toBe(repoBefore);

    const btnRender = render(
      <Button variant="primary" className="text-left border-dashed">
        Action
      </Button>,
    );
    const btnClass = btnRender.container.querySelector('button')?.className ?? '';
    expect(btnClass).toContain('text-white');
    expect(btnClass).toContain('text-left');
    expect(btnClass).toContain('border-dashed');
    btnRender.unmount();

    const gradRender = render(
      <Button variant="primary" className="bg-linear-to-r from-emerald-600 to-teal-600">
        Gradient
      </Button>,
    );
    const gradClass = gradRender.container.querySelector('button')?.className ?? '';
    expect(gradClass).toContain('bg-linear-to-r');
    expect(gradClass).toContain('from-emerald-600');
    expect(gradClass).toContain('to-teal-600');
    expect(gradClass).not.toContain('bg-gradient-to-r');
    expect(gradClass).not.toContain('from-[#4338CA]');
    expect(gradClass).not.toContain('via-[#4F46E5]');
    expect(gradClass).not.toContain('to-[#6D28D9]');
    gradRender.unmount();

    const solidOverLinearRender = render(
      <Button variant="primary" className="bg-linear-to-r from-emerald-600 to-teal-600 bg-white text-ink">
        Solid
      </Button>,
    );
    const solidClass = solidOverLinearRender.container.querySelector('button')?.className ?? '';
    expect(solidClass).toContain('bg-white');
    expect(solidClass).toContain('text-ink');
    expect(solidClass).not.toContain('bg-linear-to-r');
    expect(solidClass).not.toContain('bg-gradient-to-r');
    expect(solidClass).not.toContain('from-emerald-600');
    solidOverLinearRender.unmount();
  });
});
