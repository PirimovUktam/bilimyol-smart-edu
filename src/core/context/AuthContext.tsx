import { LocalizedError } from '@/core/locales/LocalizedError';
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import * as supabaseModule from '../config/supabase';
import { isSupabaseConfigured } from '../config/supabase';

type ResolvedSupabaseClient = NonNullable<Awaited<ReturnType<typeof supabaseModule.ensureSupabaseClient>>>;
const authClientListeners = new Set<(client: ResolvedSupabaseClient) => void>();

async function getClient() {
  const client =
    supabaseModule.supabase ??
    (typeof supabaseModule.ensureSupabaseClient === 'function'
      ? await supabaseModule.ensureSupabaseClient()
      : null);
  if (client) {
    for (const listener of authClientListeners) {
      listener(client as ResolvedSupabaseClient);
    }
  }
  return client;
}
import {
  ACTIVE_COURSE_STORAGE_KEY,
  notifyLearnerIdentityUpdated,
  resetAllSessionStores,
} from '@/core/runtime/sessionReset';
import { isDemoRuntimeActive, isWebDemoModeAllowed, setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { clearTutorHistory } from '@/core/runtime/tutorHistory';
import { purgeUserScopedBrowserStorage } from '@/core/runtime/userStoragePurge';
import { AppLogger } from '@/core/runtime/appLogger';
import { authError } from '@/core/utils/authErrors';
import { parseAuthCallbackLocation, type ParsedAuthCallbackParams } from '@/core/utils/authCallback';
import {
  AuthContext,
  type AuthCallbackResult,
  type AuthContextType,
  type UserProfile,
} from './authContextValue';
import {
  decodeJwtPayload,
  doesClearedRecoveryClaimMatchUser,
  extractAmrEntries,
  fingerprintRecoveryToken,
  fingerprintRecoveryUser,
  parseClearedToken,
  resolveInitialOrEventRecoveryState,
  type ClearedRecoveryClaim,
  type ClearedRecoveryToken,
} from './authRecoveryState';

// Type-only re-exports keep existing `import type { ... } from '@/core/context/AuthContext'`
// call sites working; runtime helpers live in non-component modules (useAuth.ts,
// authRecoveryState.ts) so this file only exports the AuthProvider component (Fast Refresh).
export type { AuthCallbackResult, UserProfile } from './authContextValue';
export type {
  ClearedRecoveryClaim,
  ClearedRecoveryToken,
  ResolveRecoveryStateInput,
  ResolveRecoveryStateResult,
} from './authRecoveryState';

const CALLBACK_DONE_STORAGE_KEY = 'bilimyol_auth_callback_done';
const profileColumns = 'id, first_name, last_name, display_name, username, email, avatar_url, role';
const usernamePattern = /^[a-z0-9_]{3,24}$/;

type ProfileWithUsername = UserProfile & { username?: string | null };
type ProfileRowRecord = {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  username?: string | null;
  email?: string | null;
  avatar_url?: string | null;
  role?: string | null;
};

const defaultDemoProfile: ProfileWithUsername = {
  id: 'guest_user_01',
  firstName: 'Foydalanuvçi',
  lastName: '',
  username: null,
  email: 'guest@bilimyol.uz',
  avatarUrl: '',
  role: 'student',
};

export const RECOVERY_USER_STORAGE_KEY = 'bilimyol_recovery_user_id';
const CLEARED_RECOVERY_STORAGE_KEY = 'bilimyol_recovery_cleared_claim';

function readStorageWithFallback(key: string): string | null {
  try {
    const value = globalThis.localStorage?.getItem(key);
    if (value) return value;
  } catch { /* Fall back to sessionStorage when localStorage is unavailable. */ }
  try {
    const value = globalThis.sessionStorage?.getItem(key);
    if (value) return value;
  } catch { /* Storage unavailable; fall back to in-memory state. */ }
  return null;
}

function writeStorageWithFallback(key: string, value: string | null): boolean {
  if (value === null) {
    let ok = true;
    try {
      globalThis.localStorage?.removeItem(key);
    } catch { ok = false; }
    try {
      globalThis.sessionStorage?.removeItem(key);
    } catch { ok = false; }
    return ok;
  }
  try {
    globalThis.localStorage?.setItem(key, value);
    try {
      globalThis.sessionStorage?.removeItem(key);
    } catch { /* Ignore fallback cleanup error. */ }
    return true;
  } catch { /* Fall back to sessionStorage when localStorage is blocked. */ }
  try {
    globalThis.sessionStorage?.setItem(key, value);
    return true;
  } catch { /* In-memory ref still tracks the active tab. */ }
  return false;
}

const DEMO_SESSION_KEY = 'bilimyol_demo_session';

function readDemoProfile(): UserProfile | null {
  if (!isWebDemoModeAllowed()) {
    storeDemoProfile(null);
    return null;
  }
  try {
    const stored = JSON.parse(sessionStorage.getItem(DEMO_SESSION_KEY) ?? 'null');
    const profile = stored?.profile;
    if (stored?.isDemoMode === true && profile?.id === defaultDemoProfile.id && profile.role === 'student') {
      const demoProfile: ProfileWithUsername = {
        ...defaultDemoProfile,
        firstName: typeof profile.firstName === 'string' ? profile.firstName : defaultDemoProfile.firstName,
        lastName: typeof profile.lastName === 'string' ? profile.lastName : '',
        username: typeof profile.username === 'string' && usernamePattern.test(profile.username) ? profile.username : null,
      };
      return demoProfile;
    }
  } catch { /* The demo is still available if browser storage cannot be read. */ }
  return null;
}

function storeDemoProfile(profile: UserProfile | null) {
  try {
    if (profile && isWebDemoModeAllowed()) {
      sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ profile, isDemoMode: true }));
    } else {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    }
  } catch { /* A demo can still run in the current page. */ }
}

function sanitizeAvatarUrl(raw?: string | null): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return '';
  if (trimmed.length <= 2048 && /^https:\/\/[^\s<>"]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

interface ProfileFetchOptions {
  provisionIfMissing?: {
    firstName: string;
    lastName: string;
  };
  throwOnError?: boolean;
}

function hasPersistedOrCallbackSupabaseAuth(): boolean {
  if (!isSupabaseConfigured) return false;
  if (supabaseModule.supabase) return true;
  try {
    if (typeof window !== 'undefined') {
      const parsed = parseAuthCallbackLocation(window.location);
      if (parsed.kind !== 'empty') return true;
    }
  } catch { /* Ignore location read errors in non-browser harnesses. */ }
  try {
    if (readStorageWithFallback(RECOVERY_USER_STORAGE_KEY)) return true;
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && /^sb-.*-auth-token$/i.test(key)) {
          return true;
        }
      }
    }
  } catch {
    return true;
  }
  return false;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [needsBootAuthCheck] = useState<boolean>(() => hasPersistedOrCallbackSupabaseAuth());
  const [initialDemo] = useState<UserProfile | null>(() => {
    if (needsBootAuthCheck) return null;
    const demo = readDemoProfile();
    setDemoRuntimeActive(Boolean(demo));
    return demo;
  });
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(initialDemo);
  const [isLoading, setIsLoading] = useState<boolean>(needsBootAuthCheck);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(Boolean(initialDemo));
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const profileRef = useRef<UserProfile | null>(null);
  profileRef.current = profile;
  const isDemoModeRef = useRef<boolean>(false);
  isDemoModeRef.current = isDemoMode;
  const isPasswordRecoveryRef = useRef<boolean>(false);
  isPasswordRecoveryRef.current = isPasswordRecovery;
  const profileRequest = useRef(0);
  const authRevision = useRef(0);
  const authAction = useRef(0);
  const activeUserId = useRef<string | null>(null);
  const activeSessionRef = useRef<Session | null>(null);
  const pendingAuth = useRef<{ request: number; email: string; userId?: string } | null>(null);
  // Entries live only until their action settles, including canceled SDK calls.
  const authOperations = useRef(new Map<number, string>());
  const signingOut = useRef<number | null>(null);
  const recoveryUserId = useRef<string | null>(null);
  const recoveryStorageAvailable = useRef(true);
  const clearedRecoveryRef = useRef<ClearedRecoveryClaim | null>(null);
  const callbackInFlightRef = useRef<Map<string, Promise<AuthCallbackResult>>>(new Map());
  const processedCallbacksRef = useRef<Set<string>>(new Set());
  // Account whose authoritative profile read is owned by an in-flight
  // completeAuthCallback. Same-account initAuth / auth-listener reads must not
  // supersede it: fetchProfile returns null for superseded reads, which used to
  // surface as a false "account confirmation failed" screen.
  const callbackProfileOwner = useRef<string | null>(null);

  const setRecoveryUser = useCallback((userId: string | null) => {
    recoveryUserId.current = userId;
    recoveryStorageAvailable.current = writeStorageWithFallback(RECOVERY_USER_STORAGE_KEY, userId);
    setIsPasswordRecovery(userId !== null);
  }, []);

  const getStoredRecoveryUserId = useCallback((): string | null => {
    const stored = readStorageWithFallback(RECOVERY_USER_STORAGE_KEY);
    if (stored) return stored;
    return recoveryStorageAvailable.current ? null : recoveryUserId.current;
  }, []);

  const clearClearedRecovery = useCallback(() => {
    clearedRecoveryRef.current = null;
    writeStorageWithFallback(CLEARED_RECOVERY_STORAGE_KEY, null);
  }, []);

  const clearProcessedAuthCallbacks = useCallback(() => {
    processedCallbacksRef.current.clear();
    writeStorageWithFallback(CALLBACK_DONE_STORAGE_KEY, null);
  }, []);

  const recordClearedRecovery = useCallback((userId: string, currentSession: Session | null) => {
    const payload = decodeJwtPayload(currentSession?.access_token);
    const entries = extractAmrEntries(currentSession, payload);
    const recoveryTimestamps = entries
      .filter((entry) => entry.method === 'recovery' && entry.timestamp > 0)
      .map((entry) => entry.timestamp);
    const claim: ClearedRecoveryClaim = {
      userIdDigest: fingerprintRecoveryUser(userId),
      ...(currentSession?.access_token
        ? { accessTokenDigest: fingerprintRecoveryToken(currentSession.access_token) }
        : {}),
      recoveryTimestamp: recoveryTimestamps.length > 0 ? Math.max(...recoveryTimestamps) : undefined,
      clearedAt: Math.floor(Date.now() / 1000),
    };
    clearedRecoveryRef.current = claim;
    writeStorageWithFallback(CLEARED_RECOVERY_STORAGE_KEY, JSON.stringify(claim));
  }, []);

  const getActiveClearedRecovery = useCallback((): ClearedRecoveryToken => {
    const stored = readStorageWithFallback(CLEARED_RECOVERY_STORAGE_KEY);
    if (stored) return stored;
    return recoveryStorageAvailable.current ? null : clearedRecoveryRef.current;
  }, []);

  const clearSessionStores = useCallback(() => {
    resetAllSessionStores();
    clearTutorHistory();
    try {
      localStorage.removeItem(ACTIVE_COURSE_STORAGE_KEY);
    } catch { /* The authenticated profile is still the source of truth. */ }
  }, []);

  const invalidatePendingAuth = useCallback(() => {
    authRevision.current++;
    authAction.current++;
    profileRequest.current++;
    pendingAuth.current = null;
    callbackProfileOwner.current = null;
  }, []);

  const clearAuthState = useCallback((options?: { purgeAllUserTraces?: boolean }) => {
    const departingUserId = activeUserId.current ?? profileRef.current?.id ?? null;
    invalidatePendingAuth();
    activeUserId.current = null;
    activeSessionRef.current = null;
    setDemoRuntimeActive(false);
    storeDemoProfile(null);
    clearSessionStores();
    clearClearedRecovery();
    clearProcessedAuthCallbacks();
    purgeUserScopedBrowserStorage(departingUserId, {
      purgeAllUserTraces: options?.purgeAllUserTraces === true,
    });
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsDemoMode(false);
    setRecoveryUser(null);
    setIsLoading(false);
  }, [clearClearedRecovery, clearProcessedAuthCallbacks, clearSessionStores, invalidatePendingAuth, setRecoveryUser]);

  const beginAuthAction = useCallback((email: string) => {
    const departingUserId = activeUserId.current ?? profileRef.current?.id ?? null;
    const request = ++authAction.current;
    authRevision.current++;
    profileRequest.current++;
    callbackProfileOwner.current = null;
    setDemoRuntimeActive(false);
    storeDemoProfile(null);
    pendingAuth.current = { request, email: email.toLowerCase().trim() };
    authOperations.current.set(request, pendingAuth.current.email);
    // A previous account's data must not render while another login is pending.
    if (departingUserId) {
      clearSessionStores();
      purgeUserScopedBrowserStorage(departingUserId);
    }
    activeUserId.current = null;
    activeSessionRef.current = null;
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsDemoMode(false);
    setRecoveryUser(null);
    clearClearedRecovery();
    clearProcessedAuthCallbacks();
    setIsLoading(true);
    return request;
  }, [clearClearedRecovery, clearProcessedAuthCallbacks, clearSessionStores, setRecoveryUser]);

  const staleActionError = useCallback(() => new LocalizedError('errors.sessionChanged'), []);

  const fetchProfile = useCallback(async (
    userId: string,
    email: string,
    options: ProfileFetchOptions = {},
  ) => {
    const request = ++profileRequest.current;
    const isCurrent = () => request === profileRequest.current;
    if (!isSupabaseConfigured) return null;

    try {
      const client = await getClient();
      if (!isCurrent()) return null;
      // Query authoritative public.profiles. Signup may recover from a missing
      // trigger-created row, but the role is always read from the database.
      let { data, error } = await (client
        .from('profiles')
        .select(profileColumns)
        .eq('id', userId)
        .maybeSingle() as unknown as Promise<{ data: ProfileRowRecord | null; error: unknown }>);

      if (!isCurrent()) return null;
      if (error) {
        throw new LocalizedError('errors.profileRead');
      }

      if (!data && options.provisionIfMissing) {
        const firstName = options.provisionIfMissing.firstName.trim()
          || (email ? email.split('@')[0] : 'Foydalanuvçi');
        const lastName = options.provisionIfMissing.lastName.trim();
        const displayName = lastName ? `${firstName} ${lastName}` : firstName;

        // The trigger is authoritative for role. This fallback deliberately
        // inserts only self-owned, non-privileged profile columns.
        const { error: provisionError } = await client
          .from('profiles')
          .insert({
            id: userId,
            first_name: firstName,
            last_name: lastName,
            display_name: displayName,
            email: email || '',
          });

        if (provisionError) {
          throw new LocalizedError('errors.profileCreate');
        }

        const { data: provisioned, error: readError } = await (client
          .from('profiles')
          .select(profileColumns)
          .eq('id', userId)
          .maybeSingle() as unknown as Promise<{ data: ProfileRowRecord | null; error: unknown }>);

        if (readError) {
          throw new LocalizedError('errors.profileCreatedRead');
        }
        if (!isCurrent()) return null;
        data = provisioned;
      }

      if (data && data.id === userId && (data.role === 'student' || data.role === 'admin')) {
        // Authoritative role from public.profiles
        const userRole: NonNullable<UserProfile['role']> = data.role;
        const resolvedFirst = data.first_name || (email ? email.split('@')[0] : 'Foydalanuvçi');
        const userProfile: ProfileWithUsername = {
          id: data.id,
          firstName: resolvedFirst,
          lastName: data.last_name || '',
          username: data.username ?? null,
          email: data.email || email,
          avatarUrl: sanitizeAvatarUrl(data.avatar_url),
          role: userRole,
        };

        setProfile(userProfile);
        return userProfile;
      }

      // Missing/unavailable DB role is not permission to trust signup metadata.
      throw new Error(options.provisionIfMissing
        ? 'Profil serverda yaratildi, ammo authoritative roli öqilmadi. Qayta urinib köring.'
        : 'Profil serverda topilmadi. Qayta urinib köring.');
    } catch (err) {
      if (!isCurrent()) return null;
      console.warn('Error resolving authenticated profile from Supabase:', err);
      setProfile(null);
      if (options.throwOnError) {
        throw err instanceof Error
          ? err
          : new LocalizedError('errors.profileRead');
      }
      return null;
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    if (isDemoModeRef.current) return profileRef.current;
    if (!isSupabaseConfigured) return null;

    const revision = authRevision.current;
    const userId = activeUserId.current;
    if (!userId) return null;
    const client = await getClient();
    const { data: userData } = await client.auth.getUser();
    if (revision !== authRevision.current || userId !== activeUserId.current) return null;
    if (userData.user?.id === userId) {
      return await fetchProfile(userData.user.id, userData.user.email ?? '');
    }
    return null;
  }, [fetchProfile]);

  useEffect(() => {
    let mounted = true;
    const startupRevision = authRevision.current;
    const isCurrentStartup = () => mounted && startupRevision === authRevision.current;
    try {
      localStorage.removeItem('bilimyol_auth_session');
    } catch { /* Older copies of the profile are never used to sign in. */ }

    function restoreDemo() {
      const demo = readDemoProfile();
      setDemoRuntimeActive(Boolean(demo));
      setProfile(demo);
      setIsDemoMode(Boolean(demo));
      setIsLoading(false);
    }

    let unsubscribeAuth: (() => void) | null = null;
    let listenerAttached = false;

    const attachAuthListener = (client: ResolvedSupabaseClient) => {
      if (!mounted || listenerAttached) return;
      listenerAttached = true;
      const { data: authListener } = client.auth.onAuthStateChange((event, newSession) => {
        if (!mounted) return;
        if (event === 'INITIAL_SESSION' && startupRevision !== authRevision.current) return;
        if (event === 'INITIAL_SESSION' && !newSession?.user) {
          return; // initAuth restores an explicitly started demo in this tab.
        }
        if (!newSession?.user && isDemoRuntimeActive()) return;
        if (signingOut.current !== null && newSession?.user) return;
        const eventEmail = newSession?.user.email?.toLowerCase();
        const pending = pendingAuth.current;
        const isOwnAuthEvent = Boolean(pending && pending.email === eventEmail);
        if (eventEmail && !isOwnAuthEvent && [...authOperations.current].some(
          ([request, email]) => request !== authAction.current && email === eventEmail
        )) return;
        authRevision.current++;
        if (event === 'SIGNED_OUT' || !newSession?.user) {
          clearAuthState({ purgeAllUserTraces: event === 'SIGNED_OUT' });
          return;
        }

        if (pending && !isOwnAuthEvent) {
          authAction.current++;
          pendingAuth.current = null;
        }
        const changedAccount = activeUserId.current !== newSession.user.id;
        const previousUserId = activeUserId.current ?? profileRef.current?.id ?? null;
        const switchedFromExistingIdentity =
          Boolean(previousUserId && previousUserId !== newSession.user.id) || isDemoRuntimeActive();
        if (switchedFromExistingIdentity) {
          clearClearedRecovery();
          clearProcessedAuthCallbacks();
        }
        const recoveryState = resolveInitialOrEventRecoveryState({
          event,
          session: newSession,
          storedRecoveryUserId: switchedFromExistingIdentity ? null : getStoredRecoveryUserId(),
          clearedToken:
            event === 'PASSWORD_RECOVERY' || switchedFromExistingIdentity
              ? null
              : getActiveClearedRecovery(),
        });
        if (recoveryState.clearClearedMarker) {
          clearClearedRecovery();
        }
        if (recoveryState.isPasswordRecovery) {
          setRecoveryUser(recoveryState.recoveryUserId);
        } else {
          setRecoveryUser(null);
        }
        if (changedAccount) {
          profileRequest.current++;
          // Any in-flight /callback read is superseded by this account change.
          callbackProfileOwner.current = null;
          if (previousUserId || isDemoRuntimeActive()) {
            clearSessionStores();
            if (previousUserId && previousUserId !== newSession.user.id) {
              purgeUserScopedBrowserStorage(previousUserId);
            }
          }
          setProfile(null);
        }
        activeUserId.current = newSession.user.id;
        activeSessionRef.current = newSession;
        storeDemoProfile(null);
        setDemoRuntimeActive(false);
        setSession(newSession);
        setUser(newSession.user);
        setIsDemoMode(false);
        if (!changedAccount && callbackProfileOwner.current === newSession.user.id) {
          // /callback owns the authoritative read for this same account.
          return;
        }
        if (isOwnAuthEvent && pending) {
          // The action owns the authoritative read. Do not invalidate its result
          // simply because Supabase emitted SIGNED_IN for that same action.
          pending.userId = newSession.user.id;
          return;
        }
        profileRequest.current++;
        const revision = authRevision.current;
        if (changedAccount || event === 'INITIAL_SESSION') setIsLoading(true);
        // Keep this callback synchronous; DB reads can need the auth session lock.
        queueMicrotask(() => {
          if (mounted && revision === authRevision.current && activeUserId.current === newSession.user.id) {
            void fetchProfile(newSession.user.id, newSession.user.email ?? '');
          }
        });
      });
      unsubscribeAuth = () => authListener.subscription.unsubscribe();
    };

    authClientListeners.add(attachAuthListener);

    async function initAuth() {
      try {
        if (!isSupabaseConfigured) {
          if (isCurrentStartup()) restoreDemo();
          return;
        }

        const client = await getClient();
        const { data } = await client.auth.getSession();
        if (isCurrentStartup()) {
          activeUserId.current = data.session?.user.id ?? null;
          activeSessionRef.current = data.session;
          setSession(data.session);
          setUser(data.session?.user ?? null);
          if (data.session?.user) {
            const recoveryState = resolveInitialOrEventRecoveryState({
              event: 'INITIAL_SESSION',
              session: data.session,
              storedRecoveryUserId: getStoredRecoveryUserId(),
              clearedToken: getActiveClearedRecovery(),
            });
            if (recoveryState.clearClearedMarker) {
              clearClearedRecovery();
            }
            setRecoveryUser(recoveryState.recoveryUserId);
            storeDemoProfile(null);
            setDemoRuntimeActive(false);
            if (callbackProfileOwner.current !== data.session.user.id) {
              await fetchProfile(data.session.user.id, data.session.user.email ?? '');
            }
          } else {
            setRecoveryUser(null);
            clearClearedRecovery();
            clearSessionStores();
            restoreDemo();
          }
        }
      } catch (err) {
        console.warn('Auth initialization error:', err);
        if (isCurrentStartup()) restoreDemo();
      }
    }

    if (hasPersistedOrCallbackSupabaseAuth()) {
      void initAuth();
    } else {
      restoreDemo();
    }

    const syncRecoveryFromStorage = (event: StorageEvent) => {
      if (!mounted) return;
      if (event.key && /^sb-.*-auth-token$/i.test(event.key) && isSupabaseConfigured && !listenerAttached) {
        void initAuth();
        return;
      }
      if (
        event.key !== null &&
        event.key !== RECOVERY_USER_STORAGE_KEY &&
        event.key !== CLEARED_RECOVERY_STORAGE_KEY
      ) {
        return;
      }
      const activeId = activeSessionRef.current?.user?.id ?? null;
      const prevClearedForActiveUser =
        activeId &&
        clearedRecoveryRef.current &&
        doesClearedRecoveryClaimMatchUser(clearedRecoveryRef.current, activeId)
          ? clearedRecoveryRef.current
          : null;
      const storedCleared = parseClearedToken(readStorageWithFallback(CLEARED_RECOVERY_STORAGE_KEY));
      clearedRecoveryRef.current = storedCleared ?? prevClearedForActiveUser;
      if (!activeSessionRef.current?.user) {
        recoveryUserId.current = readStorageWithFallback(RECOVERY_USER_STORAGE_KEY);
        setIsPasswordRecovery(false);
        return;
      }
      const recoveryState = resolveInitialOrEventRecoveryState({
        event: 'STORAGE_SYNC',
        session: activeSessionRef.current,
        storedRecoveryUserId: getStoredRecoveryUserId(),
        clearedToken: getActiveClearedRecovery() ?? clearedRecoveryRef.current,
      });
      if (recoveryState.clearClearedMarker) {
        clearClearedRecovery();
      }
      recoveryUserId.current = recoveryState.recoveryUserId;
      setIsPasswordRecovery(recoveryState.isPasswordRecovery);
    };

    const hasWindowStorage = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    if (hasWindowStorage) {
      window.addEventListener('storage', syncRecoveryFromStorage);
    }

    return () => {
      mounted = false;
      authClientListeners.delete(attachAuthListener);
      if (hasWindowStorage) {
        window.removeEventListener('storage', syncRecoveryFromStorage);
      }
      invalidatePendingAuth();
      unsubscribeAuth?.();
    };
  }, [clearAuthState, clearClearedRecovery, clearProcessedAuthCallbacks, clearSessionStores, fetchProfile, getActiveClearedRecovery, getStoredRecoveryUserId, invalidatePendingAuth, setRecoveryUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (signingOut.current !== null) return { error: staleActionError() };
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };

    const request = beginAuthAction(email);
    try {
      const client = await getClient();
      const { data: authData, error } = await client.auth.signInWithPassword({ email, password });
      if (request !== authAction.current) return { error: staleActionError() };
      if (error || !authData.user || !authData.session) {
        return { error: authError(error, 'errors.login') };
      }
      if (pendingAuth.current?.userId && pendingAuth.current.userId !== authData.user.id) {
        return { error: staleActionError() };
      }
      activeUserId.current = authData.user.id;
      activeSessionRef.current = authData.session;
      setUser(authData.user);
      setSession(authData.session);
      const resolved = await fetchProfile(authData.user.id, authData.user.email ?? email);
      if (request !== authAction.current) return { error: staleActionError() };
      return resolved
        ? { error: null, profile: resolved }
        : { error: new LocalizedError('errors.profileLoad') };
    } catch (err) {
      return { error: request !== authAction.current ? staleActionError() : err instanceof Error ? err : new LocalizedError('errors.loginFailed') };
    } finally {
      authOperations.current.delete(request);
      if (request === authAction.current) {
        pendingAuth.current = null;
        setIsLoading(false);
      }
    }
  }, [beginAuthAction, fetchProfile, staleActionError]);

  const signUp = useCallback(async (
    email: string,
    password: string,
    firstName: string,
    lastName: string
  ): Promise<{ error: Error | null; requiresEmailConfirmation?: boolean }> => {
    if (signingOut.current !== null) return { error: staleActionError() };
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };
    if (password.trim().length < 8) return { error: new LocalizedError('auth.shortPassword') };

    const client = await getClient();
    const normalizedEmail = email.trim().toLowerCase();
    let existingSession: Session | null = null;
    let candidate = activeSessionRef.current;
    if (!candidate?.user && typeof client.auth.getSession === 'function') {
      try {
        const { data: sessionData } = await client.auth.getSession();
        candidate = sessionData?.session ?? null;
      } catch {
        candidate = null;
      }
    }
    if (signingOut.current !== null) return { error: staleActionError() };
    if (candidate?.user?.id) {
      const sameEmail = candidate.user.email?.trim().toLowerCase() === normalizedEmail;
      if (sameEmail && !isPasswordRecoveryRef.current && profileRef.current === null) {
        existingSession = candidate;
      } else if (!sameEmail) {
        // Purge stale or active session for a different email before zeroing
        // activeUserId.current (regardless of whether its profile was loaded or
        // in recovery) so a failed or confirmation-gated signup never leaves the
        // previous account authenticated in GoTrue or its user-scoped storage behind.
        const staleCandidateUserId = candidate.user.id;
        clearSessionStores();
        purgeUserScopedBrowserStorage(staleCandidateUserId);
        clearClearedRecovery();
        clearProcessedAuthCallbacks();
        setRecoveryUser(null);
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
        if (signingOut.current !== null) return { error: staleActionError() };
        activeUserId.current = null;
        activeSessionRef.current = null;
        setUser(null);
        setSession(null);
        setProfile(null);
      }
    }

    const request = beginAuthAction(email);
    try {
      if (existingSession?.user) {
        activeUserId.current = existingSession.user.id;
        activeSessionRef.current = existingSession;
        setUser(existingSession.user);
        setSession(existingSession);
        const recovered = await fetchProfile(
          existingSession.user.id,
          existingSession.user.email ?? email,
          {
            provisionIfMissing: { firstName, lastName },
            throwOnError: true,
          },
        );
        if (request !== authAction.current) return { error: staleActionError() };
        return recovered
          ? { error: null }
          : { error: new LocalizedError('errors.profileLoad') };
      }

      const signUpOptions: {
        data: { first_name: string; last_name: string };
        emailRedirectTo?: string;
      } = {
        data: {
          first_name: firstName,
          last_name: lastName,
        },
      };
      if (typeof window !== 'undefined') {
        signUpOptions.emailRedirectTo = `${window.location.origin}/callback`;
      }

      const { data: signUpData, error } = await client.auth.signUp({
        email,
        password,
        options: signUpOptions,
      });

      if (request !== authAction.current) return { error: staleActionError() };
      if (error) return { error: authError(error, 'errors.register') };
      if (!signUpData.user) return { error: new LocalizedError('errors.register') };
      if (!signUpData.session) {
        authRevision.current++;
        profileRequest.current++;
        activeUserId.current = null;
        setUser(null);
        setSession(null);
        setProfile(null);
        return { error: null, requiresEmailConfirmation: true };
      }
      if (pendingAuth.current?.userId && pendingAuth.current.userId !== signUpData.user.id) {
        return { error: staleActionError() };
      }
      activeUserId.current = signUpData.user.id;
      activeSessionRef.current = signUpData.session;
      setUser(signUpData.user);
      setSession(signUpData.session);
      const resolved = await fetchProfile(
        signUpData.user.id,
        signUpData.user.email ?? email,
        {
          provisionIfMissing: { firstName, lastName },
          throwOnError: true,
        },
      );
      if (request !== authAction.current) return { error: staleActionError() };
      return resolved
        ? { error: null }
        : { error: new LocalizedError('errors.profileLoad') };
    } catch (err) {
      return { error: request !== authAction.current ? staleActionError() : err instanceof Error ? err : new LocalizedError('errors.register') };
    } finally {
      authOperations.current.delete(request);
      if (request === authAction.current) {
        pendingAuth.current = null;
        setIsLoading(false);
      }
    }
  }, [beginAuthAction, clearClearedRecovery, clearProcessedAuthCallbacks, clearSessionStores, fetchProfile, setRecoveryUser, staleActionError]);

  const signOut = useCallback(async (scope: 'local' | 'global' = 'local') => {
    if (!isSupabaseConfigured || isDemoModeRef.current) {
      clearAuthState({ purgeAllUserTraces: true });
      return;
    }
    const request = authAction.current;
    signingOut.current = request;
    try {
      const activeUid = activeUserId.current;
      if (activeUid) {
        await import('@/core/services/webPush')
          .then((m) => m.disableWebPush(activeUid))
          .catch(() => {});
      }
      const client = await getClient();
      const result = await client.auth.signOut({ scope });
      if (result?.error && scope === 'global') {
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
      }
    } catch {
      if (scope === 'global') {
        const client = await getClient().catch(() => null);
        await client?.auth.signOut({ scope: 'local' }).catch(() => {});
      }
    } finally {
      if (authAction.current === request) {
        clearAuthState({ purgeAllUserTraces: true });
      }
      if (signingOut.current === request) {
        signingOut.current = null;
      }
    }
  }, [clearAuthState]);

  const resetPassword = useCallback(async (email: string) => {
    if (!isSupabaseConfigured) {
      return { error: new LocalizedError('errors.demoRecovery') };
    }

    try {
      const client = await getClient();
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      return { error: error ? authError(error, 'errors.recoveryRequest') : null };
    } catch (err) {
      AppLogger.warn('AuthContext', 'Unexpected password reset request error', err);
      return { error: new LocalizedError('errors.recovery') };
    }
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };
    try {
      const client = await getClient();
      const { error } = await client.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? `${window.location.origin}/callback` : undefined,
        },
      });
      return { error: error ? authError(error, 'errors.auth') : null };
    } catch (err) {
      AppLogger.warn('AuthContext', 'Unexpected confirmation resend error', err);
      return { error: new LocalizedError('auth.resendFailed') };
    }
  }, []);

  // Sets the new password on the recovery session Supabase establishes after
  // the emailed link is opened. Without this, the reset email is a dead end.
  const updatePassword = useCallback(async (newPassword: string) => {
    const recoveryId = getStoredRecoveryUserId();
    if (!isSupabaseConfigured || !recoveryId || recoveryId !== activeUserId.current) {
      return { error: new LocalizedError('errors.recoveryRequired') };
    }
    if (newPassword.trim().length < 8) {
      return { error: new LocalizedError('auth.shortPassword') };
    }
    try {
      const client = await getClient();
      if (signingOut.current !== null || recoveryId !== activeUserId.current) {
        return { error: staleActionError() };
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (signingOut.current !== null || recoveryId !== activeUserId.current) {
        return { error: staleActionError() };
      }
      if (error) {
        return { error: new LocalizedError('errors.passwordUpdate') };
      }
      recordClearedRecovery(recoveryId, activeSessionRef.current);
      setRecoveryUser(null);
      return { error: null };
    } catch (err) {
      AppLogger.warn('AuthContext', 'Unexpected password update error', err);
      return {
        error:
          signingOut.current !== null || recoveryId !== activeUserId.current
            ? staleActionError()
            : new LocalizedError('errors.passwordConnection'),
      };
    }
  }, [getStoredRecoveryUserId, recordClearedRecovery, setRecoveryUser, staleActionError]);

  const updateProfile = useCallback(async (data: Partial<Pick<ProfileWithUsername, 'firstName' | 'lastName' | 'username' | 'avatarUrl'>>) => {
    const currentProfile = profileRef.current as ProfileWithUsername | null;
    if (!currentProfile) return { error: new LocalizedError('errors.profileMissing') };
    if (isSupabaseConfigured && !isDemoModeRef.current && (currentProfile.id !== activeUserId.current || signingOut.current !== null)) {
      return { error: staleActionError() };
    }

    const normalizedUsername = data.username?.trim().toLowerCase() || null;
    if (normalizedUsername && !usernamePattern.test(normalizedUsername)) {
      return { error: new LocalizedError('profile.usernameInvalid') };
    }

    const updated: ProfileWithUsername = {
      ...currentProfile,
      firstName: data.firstName ?? currentProfile.firstName,
      lastName: data.lastName ?? currentProfile.lastName,
      username: data.username === undefined ? (currentProfile.username ?? null) : normalizedUsername,
      avatarUrl:
        data.avatarUrl !== undefined
          ? sanitizeAvatarUrl(data.avatarUrl)
          : sanitizeAvatarUrl(currentProfile.avatarUrl),
    };

    const syncLearnerIdentity = (nextProfile: UserProfile) => {
      notifyLearnerIdentityUpdated({
        id: nextProfile.id,
        firstName: nextProfile.firstName,
        lastName: nextProfile.lastName,
        email: nextProfile.email,
        avatarUrl: nextProfile.avatarUrl,
      });
    };

    if (isDemoModeRef.current) {
      setProfile(updated);
      storeDemoProfile(updated);
      syncLearnerIdentity(updated);
      return { error: null };
    }
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };

    const request = profileRequest.current;
    const action = authAction.current;
    const isCurrent = () =>
      request === profileRequest.current &&
      action === authAction.current &&
      currentProfile.id === activeUserId.current &&
      signingOut.current === null;
    try {
      const client = await getClient();
      const { data: saved, error } = await (client
        .from('profiles')
        .update({
          ...(data.firstName !== undefined && { first_name: updated.firstName }),
          ...(data.lastName !== undefined && { last_name: updated.lastName }),
          ...((data.firstName !== undefined || data.lastName !== undefined) && {
            display_name: [updated.firstName, updated.lastName].filter(Boolean).join(' '),
          }),
          ...(data.username !== undefined && { username: updated.username }),
          ...(data.avatarUrl !== undefined && { avatar_url: updated.avatarUrl }),
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', currentProfile.id)
        .select('id, first_name, last_name, username, avatar_url')
        .maybeSingle() as unknown as Promise<{
          data: ProfileRowRecord | null;
          error: { code?: string } | null;
        }>);

      if (!isCurrent()) return { error: staleActionError() };
      if (error?.code === '23505' && data.username !== undefined) {
        return { error: new LocalizedError('profile.usernameTaken') };
      }
      if (error || saved?.id !== currentProfile.id) {
        return { error: new LocalizedError('errors.profileSave') };
      }
      const persisted: ProfileWithUsername = {
        ...updated,
        firstName: saved.first_name || updated.firstName,
        lastName: saved.last_name ?? '',
        username: saved.username ?? null,
        avatarUrl: sanitizeAvatarUrl(saved.avatar_url),
      };
      setProfile((current) => (current?.id === currentProfile.id ? { ...current, ...persisted } : current));
      syncLearnerIdentity(persisted);
      return { error: null };
    } catch {
      return { error: isCurrent() ? new LocalizedError('errors.profileSave') : staleActionError() };
    }
  }, [staleActionError]);

  const completeAuthCallback = useCallback(
    async (
      locationOverride?: Pick<Location, 'pathname' | 'search' | 'hash'>,
    ): Promise<AuthCallbackResult> => {
      const targetLocation =
        locationOverride ??
        (typeof window !== 'undefined'
          ? { pathname: window.location.pathname, search: window.location.search, hash: window.location.hash }
          : { pathname: '/callback', search: '', hash: '' });

      const parsed: ParsedAuthCallbackParams = parseAuthCallbackLocation(targetLocation);
      const scrubBrowserCallbackParams = () => {
        if (locationOverride || parsed.kind === 'empty' || typeof window === 'undefined') return;
        if (typeof window.history?.replaceState === 'function') {
          const cleanPath =
            targetLocation.pathname && targetLocation.pathname !== '/' ? targetLocation.pathname : '/callback';
          window.history.replaceState(null, '', cleanPath);
        }
      };

      if (parsed.kind === 'error') {
        const detail = `${parsed.errorCode ?? ''} ${parsed.error ?? ''} ${parsed.errorDescription ?? ''}`.toLowerCase();
        const reason =
          detail.includes('expired') || detail.includes('otp_expired')
            ? 'expired'
            : detail.includes('invalid') || detail.includes('malformed')
              ? 'malformed'
              : 'failed';
        AppLogger.warn(
          'AuthContext',
          `Auth callback returned OAuth/GoTrue error (${reason})`,
          parsed.errorCode ?? parsed.error ?? 'callback_error',
        );
        scrubBrowserCallbackParams();
        return {
          status: 'error',
          reason,
        };
      }

      if (parsed.kind === 'malformed') {
        AppLogger.warn('AuthContext', 'Auth callback received malformed URL parameters');
        scrubBrowserCallbackParams();
        return { status: 'error', reason: 'malformed' };
      }

      if (!isSupabaseConfigured) {
        return { status: 'error', reason: 'unavailable' };
      }

      const existingInFlight = callbackInFlightRef.current.get(parsed.signature);
      if (existingInFlight) {
        return existingInFlight;
      }

      const run = async (): Promise<AuthCallbackResult> => {
        const hasSessionStorageProcessed = (): boolean => {
          if (processedCallbacksRef.current.has(parsed.signature)) return true;
          try {
            return (
              parsed.kind !== 'empty' &&
              globalThis.sessionStorage?.getItem(CALLBACK_DONE_STORAGE_KEY) === parsed.signature
            );
          } catch {
            return false;
          }
        };

        const markProcessed = () => {
          if (parsed.kind === 'empty') return;
          processedCallbacksRef.current.add(parsed.signature);
          try {
            globalThis.sessionStorage?.setItem(CALLBACK_DONE_STORAGE_KEY, parsed.signature);
          } catch { /* Optional storage guard */ }
        };

        const cleanUrlParams = () => {
          if (parsed.kind === 'empty' || typeof window === 'undefined') return;
          if (typeof window.history?.replaceState === 'function') {
            const cleanPath =
              targetLocation.pathname && targetLocation.pathname !== '/' ? targetLocation.pathname : '/callback';
            window.history.replaceState(null, '', cleanPath);
          }
        };

        const client = await getClient();
        const getCurrentSession = async (): Promise<Session | null> => {
          if (typeof client.auth.getSession === 'function') {
            const { data } = await client.auth.getSession();
            return data?.session ?? null;
          }
          return activeSessionRef.current;
        };

        const alreadyProcessed = hasSessionStorageProcessed();
        let resolvedSession = await getCurrentSession();

        if (parsed.kind === 'empty') {
          if (!resolvedSession?.user) {
            return { status: 'error', reason: 'missing' };
          }
        } else if (alreadyProcessed) {
          if (!resolvedSession?.user) {
            return { status: 'error', reason: 'expired' };
          }
        } else {
          const matchesImplicit =
            parsed.kind === 'implicit_tokens' &&
            Boolean(resolvedSession?.access_token && resolvedSession.access_token === parsed.accessToken);

          if (
            parsed.kind === 'otp_hash' ||
            !resolvedSession?.user ||
            (parsed.kind === 'implicit_tokens' && !matchesImplicit)
          ) {
            if (parsed.kind === 'pkce_code' && parsed.code) {
              const { data, error } = await client.auth.exchangeCodeForSession(parsed.code);
              if (error || !data?.session?.user) {
                const msg = error?.message ?? '';
                const reason = /expired/i.test(msg) ? 'expired' : 'failed';
                AppLogger.warn('AuthContext', 'PKCE code exchange failed', error);
                cleanUrlParams();
                return { status: 'error', reason };
              }
              resolvedSession = data.session;
            } else if (parsed.kind === 'otp_hash' && parsed.tokenHash && parsed.type) {
              const { data, error } = await client.auth.verifyOtp({
                token_hash: parsed.tokenHash,
                type: parsed.type as 'signup' | 'recovery' | 'magiclink' | 'email_change' | 'invite',
              });
              if (error || !data?.session?.user) {
                const msg = error?.message ?? '';
                const reason = /expired/i.test(msg) ? 'expired' : 'failed';
                AppLogger.warn('AuthContext', 'OTP token verification failed', error);
                cleanUrlParams();
                return { status: 'error', reason };
              }
              resolvedSession = data.session;
            } else if (parsed.kind === 'implicit_tokens' && parsed.accessToken && parsed.refreshToken) {
              const { data, error } = await client.auth.setSession({
                access_token: parsed.accessToken,
                refresh_token: parsed.refreshToken,
              });
              if (error || !data?.session?.user) {
                const msg = error?.message ?? '';
                const reason = /expired/i.test(msg) ? 'expired' : 'failed';
                AppLogger.warn('AuthContext', 'Implicit callback session failed', error);
                cleanUrlParams();
                return { status: 'error', reason };
              }
              resolvedSession = data.session;
            }
          }
          markProcessed();
          cleanUrlParams();
        }

        if (!resolvedSession?.user) {
          return { status: 'error', reason: 'failed' };
        }

        const callbackUserId = resolvedSession.user.id;
        const previousCallbackUserId = activeUserId.current ?? profileRef.current?.id ?? null;
        const switchedCallbackAccount =
          Boolean(previousCallbackUserId && previousCallbackUserId !== callbackUserId) ||
          isDemoRuntimeActive();
        if (switchedCallbackAccount) {
          clearSessionStores();
          if (previousCallbackUserId && previousCallbackUserId !== callbackUserId) {
            purgeUserScopedBrowserStorage(previousCallbackUserId);
          }
          clearClearedRecovery();
          clearProcessedAuthCallbacks();
          if (parsed.kind !== 'empty') {
            markProcessed();
          }
          setProfile(null);
        }

        const recoveryState = resolveInitialOrEventRecoveryState({
          event: parsed.type === 'recovery' ? 'PASSWORD_RECOVERY' : 'SIGNED_IN',
          session: resolvedSession,
          storedRecoveryUserId: switchedCallbackAccount ? null : getStoredRecoveryUserId(),
          clearedToken:
            parsed.type === 'recovery' || switchedCallbackAccount
              ? null
              : getActiveClearedRecovery(),
        });
        if (recoveryState.clearClearedMarker) {
          clearClearedRecovery();
        }
        setRecoveryUser(recoveryState.recoveryUserId);
        activeUserId.current = callbackUserId;
        // Claim the profile read synchronously with activeUserId so a later
        // same-account SIGNED_IN / INITIAL_SESSION / initAuth read cannot
        // supersede it. An account switch or sign-out still supersedes it and
        // fails closed below.
        callbackProfileOwner.current = callbackUserId;
        activeSessionRef.current = resolvedSession;
        storeDemoProfile(null);
        setDemoRuntimeActive(false);
        setSession(resolvedSession);
        setUser(resolvedSession.user);
        setIsDemoMode(false);

        const meta = (resolvedSession.user.user_metadata ?? {}) as Record<string, unknown>;
        const metaFirst = typeof meta.first_name === 'string' ? meta.first_name : '';
        const metaLast = typeof meta.last_name === 'string' ? meta.last_name : '';
        try {
          const resolvedProfile = await fetchProfile(
            resolvedSession.user.id,
            resolvedSession.user.email ?? '',
            {
              provisionIfMissing: { firstName: metaFirst, lastName: metaLast },
              throwOnError: true,
            },
          );
          if (!resolvedProfile) {
            return { status: 'error', reason: 'failed' };
          }
        } catch (err) {
          return {
            status: 'error',
            reason: 'failed',
            message: err instanceof Error ? err.message : undefined,
          };
        } finally {
          if (callbackProfileOwner.current === callbackUserId) {
            callbackProfileOwner.current = null;
          }
        }

        return {
          status: 'authenticated',
          isPasswordRecovery: recoveryState.isPasswordRecovery,
          ...(alreadyProcessed ? { duplicate: true } : {}),
        };
      };

      const promise = run().finally(() => {
        callbackInFlightRef.current.delete(parsed.signature);
      });
      callbackInFlightRef.current.set(parsed.signature, promise);
      return promise;
    },
    [clearClearedRecovery, clearProcessedAuthCallbacks, clearSessionStores, fetchProfile, getActiveClearedRecovery, getStoredRecoveryUserId, setRecoveryUser],
  );

  const setDemoUser = useCallback(() => {
    if (!isWebDemoModeAllowed()) {
      storeDemoProfile(null);
      setDemoRuntimeActive(false);
      setIsDemoMode(false);
      return;
    }
    clearAuthState();
    setDemoRuntimeActive(true);
    setProfile(defaultDemoProfile);
    setIsDemoMode(true);
    storeDemoProfile(defaultDemoProfile);
  }, [clearAuthState]);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      session,
      profile,
      isLoading,
      isDemoMode,
      isPasswordRecovery,
      signIn,
      signUp,
      signOut,
      resetPassword,
      resendConfirmation,
      updatePassword,
      updateProfile,
      refreshProfile,
      completeAuthCallback,
      setDemoUser,
    }),
    [
      user,
      session,
      profile,
      isLoading,
      isDemoMode,
      isPasswordRecovery,
      signIn,
      signUp,
      signOut,
      resetPassword,
      resendConfirmation,
      updatePassword,
      updateProfile,
      refreshProfile,
      completeAuthCallback,
      setDemoUser,
    ],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

