import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { AuthProvider } from '@/core/context/AuthContext';
import { useAuth } from '@/core/context/useAuth';
import { LocalizedError } from '@/core/locales/LocalizedError';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';

const backend = vi.hoisted(() => ({
  configured: true,
  invoke: vi.fn(),
  getSession: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    functions: {
      invoke: backend.invoke,
    },
    auth: {
      getSession: backend.getSession,
      signOut: backend.signOut,
    },
  },
}));

function captureAuth() {
  let result!: ReturnType<typeof useAuth>;
  function Capture() {
    result = useAuth();
    return null;
  }
  renderToString(
    <AuthProvider>
      <Capture />
    </AuthProvider>,
  );
  return result;
}

describe('Wave 3 — Real AuthProvider.deleteAccount() action', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    vi.resetAllMocks();
    storage.clear();
    setDemoRuntimeActive(false);
    backend.configured = true;
    const localStorageMock = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    };
    vi.stubGlobal('localStorage', localStorageMock);
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    });
    vi.stubGlobal('window', { localStorage: localStorageMock });

    backend.getSession.mockResolvedValue({
      data: { session: { user: { id: 'real-delete-user-1' } } },
      error: null,
    });
    backend.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    setDemoRuntimeActive(false);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('invokes delete-account with { confirm: true }, clears per-user local caches, and signs out locally on success', async () => {
    storage.set('bilimyol_srs:real-delete-user-1', '{"course_eng_01":{}}');
    storage.set('bilimyol_placement:real-delete-user-1', '{"placementScoreByCourse":{}}');
    backend.invoke.mockResolvedValueOnce({
      data: { ok: true, deleted: true },
      error: null,
    });

    const { error } = await captureAuth().deleteAccount();
    expect(error).toBeNull();
    expect(backend.invoke).toHaveBeenCalledWith('delete-account', {
      body: { confirm: true },
    });
    expect(storage.has('bilimyol_srs:real-delete-user-1')).toBe(false);
    expect(storage.has('bilimyol_placement:real-delete-user-1')).toBe(false);
    expect(backend.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('maps HTTP 409 FunctionsHttpError last_super_admin_protected without signing out or clearing caches', async () => {
    storage.set('bilimyol_srs:real-delete-user-1', '{"course_eng_01":{}}');
    const httpError = new FunctionsHttpError(
      new Response(JSON.stringify({ error: 'last_super_admin_protected' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    backend.invoke.mockResolvedValueOnce({ data: null, error: httpError });

    const { error } = await captureAuth().deleteAccount();
    expect(error).toBeInstanceOf(LocalizedError);
    expect((error as LocalizedError).messageKey).toBe('profile.deleteAccountLastSuperAdmin');
    expect(storage.has('bilimyol_srs:real-delete-user-1')).toBe(true);
    expect(backend.signOut).not.toHaveBeenCalled();
  });

  it('maps HTTP 500 or network failure to profile.deleteAccountFailed without signing out', async () => {
    const httpError = new FunctionsHttpError(
      new Response(JSON.stringify({ error: 'deletion_failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    backend.invoke.mockResolvedValueOnce({ data: null, error: httpError });

    const { error } = await captureAuth().deleteAccount();
    expect(error).toBeInstanceOf(LocalizedError);
    expect((error as LocalizedError).messageKey).toBe('profile.deleteAccountFailed');
    expect(backend.signOut).not.toHaveBeenCalled();
  });

  it('rejects deleteAccount when Supabase is unconfigured without invoking any Edge Function', async () => {
    backend.configured = false;
    const { error } = await captureAuth().deleteAccount();
    expect(error).toBeInstanceOf(LocalizedError);
    expect((error as LocalizedError).messageKey).toBe('errors.unavailable');
    expect(backend.invoke).not.toHaveBeenCalled();
  });
});
