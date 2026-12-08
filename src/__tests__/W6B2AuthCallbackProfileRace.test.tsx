// @vitest-environment jsdom
// W6-B2 Round 3 — integration hardening for the supabase-journey flake seen in
// GitHub Actions run 48094345106 ("Hisobni tasdiqlab bo‘lmadi" with zero
// backend errors). On /callback, supabase-js detectSessionInUrl emits SIGNED_IN
// and the auth listener starts a newer same-account profile read while
// completeAuthCallback's own read is in flight. fetchProfile returns null for
// the superseded read without an error, which used to surface as a false
// "account confirmation failed" screen.
import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const backend = vi.hoisted(() => ({
  user: {
    id: 'user-w6b2-r3',
    email: 'race@bilimyol.uz',
    user_metadata: { first_name: 'Race', last_name: 'Case' },
  },
  profileReads: 0,
  profileError: false,
  gate: null as null | Promise<void>,
  authListener: null as null | ((event: string, session: unknown) => void),
  getSession: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}));

function makeBuilder(table: string) {
  const resolveSingle = async () => {
    if (table !== 'profiles') return { data: null, error: null };
    backend.profileReads++;
    const gate = backend.gate;
    backend.gate = null;
    if (gate) await gate;
    if (backend.profileError) {
      return { data: null, error: { message: 'profiles read failed', code: 'XX000' } };
    }
    return {
      data: {
        id: backend.user.id,
        first_name: 'Race',
        last_name: 'Case',
        display_name: 'Race Case',
        email: backend.user.email,
        avatar_url: '',
        role: 'student',
      },
      error: null,
    };
  };
  const resolveList = async () => ({ data: [], error: null });
  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: () => builder,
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

type AuthApi = ReturnType<typeof useAuth>;
type CallbackResult = Awaited<ReturnType<AuthApi['completeAuthCallback']>>;

async function renderAuth(): Promise<() => AuthApi> {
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
  await waitFor(() => expect(latest.isLoading).toBe(false));
  await until(() => backend.authListener !== null);
  return () => latest;
}

describe('W6-B2 R3: /callback profile read survives a concurrent same-account SIGNED_IN read', () => {
  const session = () => ({ user: backend.user, access_token: 'tok-w6b2-r3' });

  beforeEach(() => {
    vi.clearAllMocks();
    backend.profileReads = 0;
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
  });

  it('returns authenticated (not a false confirmation failure) and re-reads the profile once', async () => {
    const auth = await renderAuth();
    const readsBefore = backend.profileReads;
    const release = deferred<void>();
    backend.gate = release.promise;

    let result!: CallbackResult;
    await act(async () => {
      const pending = auth().completeAuthCallback({
        pathname: '/callback',
        search: '?code=pkce_race_r3',
        hash: '',
      });
      await until(() => backend.profileReads === readsBefore + 1);
      // detectSessionInUrl emits SIGNED_IN for the same account mid-read.
      backend.authListener!('SIGNED_IN', session());
      await until(() => backend.profileReads === readsBefore + 2);
      release.resolve();
      result = await pending;
    });

    expect(result).toMatchObject({ status: 'authenticated', isPasswordRecovery: false });
    // getSession already holds the exchanged session: no duplicate PKCE exchange.
    expect(backend.exchangeCodeForSession).not.toHaveBeenCalled();
    // callback read (superseded) + listener read + one bounded callback re-read.
    expect(backend.profileReads).toBe(readsBefore + 3);
    expect(auth().profile?.id).toBe(backend.user.id);
  });

  it('still fails closed when a different account signs in during the callback', async () => {
    const auth = await renderAuth();
    const readsBefore = backend.profileReads;
    const release = deferred<void>();
    backend.gate = release.promise;

    let result!: CallbackResult;
    await act(async () => {
      const pending = auth().completeAuthCallback({
        pathname: '/callback',
        search: '?code=pkce_switch_r3',
        hash: '',
      });
      await until(() => backend.profileReads === readsBefore + 1);
      backend.authListener!('SIGNED_IN', {
        user: { ...backend.user, id: 'other-account-r3', email: 'other@bilimyol.uz' },
        access_token: 'tok-other',
      });
      release.resolve();
      result = await pending;
    });

    expect(result).toMatchObject({ status: 'error', reason: 'failed' });
    // No re-read for the callback account once the active account changed.
    await until(() => backend.profileReads === readsBefore + 2);
    expect(backend.profileReads).toBe(readsBefore + 2);
  });

  it('does not retry a real profile read error and keeps its localized failure message', async () => {
    const auth = await renderAuth();
    const readsBefore = backend.profileReads;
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
    expect(result.status === 'error' ? result.message : undefined).toEqual(expect.any(String));
    expect(backend.profileReads).toBe(readsBefore + 1);
  });
});
