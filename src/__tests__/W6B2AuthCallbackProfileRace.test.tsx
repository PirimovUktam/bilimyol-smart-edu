// @vitest-environment jsdom
// W6-B2 Round 3 — integration hardening for the supabase-journey flake seen in
// GitHub Actions run 48094345106 ("Hisobni tasdiqlab bo‘lmadi" with zero
// backend errors). On /callback, supabase-js detectSessionInUrl emits
// INITIAL_SESSION / SIGNED_IN and initAuth resolves getSession concurrently.
// Each of those used to start a newer same-account profile read that
// superseded completeAuthCallback's own read; fetchProfile returns null for a
// superseded read without an error, which surfaced as a false "account
// confirmation failed" screen. completeAuthCallback now owns the read for its
// account, while an account switch still fails closed.
import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const backend = vi.hoisted(() => ({
  user: {
    id: 'user-w6b2-r3',
    email: 'race@bilimyol.uz',
    user_metadata: { first_name: 'Race', last_name: 'Case' },
  },
  profileReads: [] as string[],
  profileError: false,
  gate: null as null | Promise<void>,
  authListener: null as null | ((event: string, session: unknown) => void),
  getSession: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}));

function makeBuilder(table: string) {
  let eqId: string | null = null;
  const resolveSingle = async () => {
    if (table !== 'profiles') return { data: null, error: null };
    const userId = eqId ?? 'missing-eq-id';
    backend.profileReads.push(userId);
    const gate = backend.gate;
    backend.gate = null;
    if (gate) await gate;
    if (backend.profileError) {
      return { data: null, error: { message: 'profiles read failed', code: 'XX000' } };
    }
    return {
      data: {
        id: userId,
        first_name: 'Race',
        last_name: 'Case',
        display_name: 'Race Case',
        email: `${userId}@bilimyol.uz`,
        avatar_url: '',
        role: 'student',
      },
      error: null,
    };
  };
  const resolveList = async () => ({ data: [], error: null });
  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      if (column === 'id' && typeof value === 'string') eqId = value;
      return builder;
    },
    in: () => builder,
    order: () => builder,
    range: () => resolveList(),
    limit: () => resolveList(),
    maybeSingle: () => resolveSingle(),
    single: () => resolveSingle(),
    then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      resolveList().then(onFulfilled, onRejected),
    insert: async () => ({ error: null }),
    upsert: async () => ({ error: null }),
    update: () => ({ eq: async () => ({ error: null }) }),
  };
  return builder;
}

vi.mock('../core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: (table: string) => makeBuilder(table),
    rpc: async () => ({ data: null, error: null }),
    auth: {
      getSession: (...args: unknown[]) => backend.getSession(...args),
      getUser: async () => ({ data: { user: backend.user }, error: null }),
      exchangeCodeForSession: (...args: unknown[]) => backend.exchangeCodeForSession(...args),
      signOut: async () => ({ error: null }),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        backend.authListener = cb;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  },
}));

import { AuthProvider } from '../core/context/AuthContext';
import { useAuth } from '../core/context/useAuth';
import { setDemoRuntimeActive } from '../core/runtime/demoRuntime';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function until(predicate: () => boolean) {
  for (let i = 0; i < 200 && !predicate(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(predicate()).toBe(true);
}

async function settle() {
  for (let i = 0; i < 20; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

type AuthApi = ReturnType<typeof useAuth>;
type CallbackResult = Awaited<ReturnType<AuthApi['completeAuthCallback']>>;

function mountAuth(): () => AuthApi {
  let latest!: AuthApi;
  function Harness() {
    latest = useAuth();
    return null;
  }
  render(
    <AuthProvider>
      <Harness />
    </AuthProvider>,
  );
  return () => latest;
}

async function renderAuth(): Promise<() => AuthApi> {
  const auth = mountAuth();
  await waitFor(() => expect(auth().isLoading).toBe(false));
  await until(() => backend.authListener !== null);
  return auth;
}

const CALLBACK_USER = 'user-w6b2-r3';

describe('W6-B2 R3: /callback owns its same-account profile read', () => {
  const session = (id = CALLBACK_USER) => ({
    user: { ...backend.user, id, email: `${id}@bilimyol.uz` },
    access_token: `tok-${id}`,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    setDemoRuntimeActive(false);
    backend.profileReads = [];
    backend.profileError = false;
    backend.gate = null;
    backend.authListener = null;
    backend.getSession.mockResolvedValue({ data: { session: session() }, error: null });
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
  });

  it('stays authenticated with one profile read when SIGNED_IN, INITIAL_SESSION and TOKEN_REFRESHED fire mid-read', async () => {
    const auth = await renderAuth();
    const readsBefore = backend.profileReads.length;
    const release = deferred<void>();
    backend.gate = release.promise;

    let result!: CallbackResult;
    await act(async () => {
      const pending = auth().completeAuthCallback({
        pathname: '/callback',
        search: '?code=pkce_race_r3',
        hash: '',
      });
      await until(() => backend.profileReads.length === readsBefore + 1);
      // detectSessionInUrl / refresh events for the same account mid-read.
      backend.authListener!('INITIAL_SESSION', session());
      backend.authListener!('SIGNED_IN', session());
      backend.authListener!('TOKEN_REFRESHED', session());
      await settle();
      release.resolve();
      result = await pending;
    });

    expect(result).toMatchObject({ status: 'authenticated', isPasswordRecovery: false });
    // getSession already holds the exchanged session: no duplicate PKCE exchange.
    expect(backend.exchangeCodeForSession).not.toHaveBeenCalled();
    // Same-account listener events do not start competing profile reads.
    expect(backend.profileReads.slice(readsBefore)).toEqual([CALLBACK_USER]);
    expect(auth().profile?.id).toBe(CALLBACK_USER);
  });

  it('does not let a concurrent mount-time initAuth read supersede the callback read', async () => {
    const initSession = deferred<{ data: { session: unknown }; error: null }>();
    backend.getSession.mockImplementationOnce(() => initSession.promise);
    const auth = mountAuth();
    await until(() => backend.authListener !== null);
    const release = deferred<void>();
    backend.gate = release.promise;

    let result!: CallbackResult;
    await act(async () => {
      const pending = auth().completeAuthCallback({
        pathname: '/callback',
        search: '?code=pkce_mount_r3',
        hash: '',
      });
      await until(() => backend.profileReads.length === 1);
      // initAuth's getSession resolves while the callback read is in flight.
      initSession.resolve({ data: { session: session() }, error: null });
      await settle();
      backend.authListener!('SIGNED_IN', session());
      await settle();
      release.resolve();
      result = await pending;
    });

    expect(result).toMatchObject({ status: 'authenticated' });
    expect(backend.profileReads).toEqual([CALLBACK_USER]);
    expect(auth().profile?.id).toBe(CALLBACK_USER);
    await waitFor(() => expect(auth().isLoading).toBe(false));
  });

  it('still fails closed and attaches no callback profile when a different account signs in mid-callback', async () => {
    const auth = await renderAuth();
    const readsBefore = backend.profileReads.length;
    const release = deferred<void>();
    backend.gate = release.promise;

    let result!: CallbackResult;
    await act(async () => {
      const pending = auth().completeAuthCallback({
        pathname: '/callback',
        search: '?code=pkce_switch_r3',
        hash: '',
      });
      await until(() => backend.profileReads.length === readsBefore + 1);
      backend.authListener!('SIGNED_IN', session('other-account-r3'));
      await settle();
      release.resolve();
      result = await pending;
      await settle();
    });

    expect(result).toMatchObject({ status: 'error', reason: 'failed' });
    // Callback read (superseded) + the new account's own read; no callback retry.
    expect(backend.profileReads.slice(readsBefore)).toEqual([CALLBACK_USER, 'other-account-r3']);
    expect(auth().profile?.id).not.toBe(CALLBACK_USER);
    expect(auth().user?.id).toBe('other-account-r3');
  });

  it('does not retry a real profile read error and keeps the localized profile-read message', async () => {
    const auth = await renderAuth();
    const readsBefore = backend.profileReads.length;
    backend.profileError = true;

    let result!: CallbackResult;
    await act(async () => {
      result = await auth().completeAuthCallback({
        pathname: '/callback',
        search: '?code=pkce_error_r3',
        hash: '',
      });
    });

    expect(result).toMatchObject({ status: 'error', reason: 'failed' });
    expect(result.status === 'error' ? result.message : '').toContain('Profilni serverdan o‘qib bo‘lmadi');
    expect(backend.profileReads.slice(readsBefore)).toEqual([CALLBACK_USER]);
  });

  it('releases ownership on an A-B-A account switch so the returning account still loads its profile', async () => {
    const auth = await renderAuth();
    const readsBefore = backend.profileReads.length;
    const release = deferred<void>();
    backend.gate = release.promise;

    let result!: CallbackResult;
    await act(async () => {
      const pending = auth().completeAuthCallback({
        pathname: '/callback',
        search: '?code=pkce_aba_r3',
        hash: '',
      });
      await until(() => backend.profileReads.length === readsBefore + 1);
      backend.authListener!('SIGNED_IN', session('other-account-r3'));
      await settle();
      backend.authListener!('SIGNED_IN', session());
      await settle();
      release.resolve();
      result = await pending;
      await settle();
    });

    // The superseded callback read fails closed, but A is not left without a profile.
    expect(result).toMatchObject({ status: 'error', reason: 'failed' });
    expect(backend.profileReads.slice(readsBefore)).toEqual([CALLBACK_USER, 'other-account-r3', CALLBACK_USER]);
    expect(auth().user?.id).toBe(CALLBACK_USER);
    expect(auth().profile?.id).toBe(CALLBACK_USER);
  });

  it('releases ownership after the callback so later same-account events refresh the profile normally', async () => {
    const auth = await renderAuth();
    await act(async () => {
      await auth().completeAuthCallback({ pathname: '/callback', search: '?code=pkce_release_r3', hash: '' });
    });
    const readsBefore = backend.profileReads.length;

    await act(async () => {
      backend.authListener!('SIGNED_IN', session());
      await settle();
    });

    expect(backend.profileReads.slice(readsBefore)).toEqual([CALLBACK_USER]);
  });
});
