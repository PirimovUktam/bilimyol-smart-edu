import { LocalizedError } from '@/core/locales/LocalizedError';
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../config/supabase';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useCourseStore, ACTIVE_COURSE_STORAGE_KEY } from '@/app/store/useCourseStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { usePlacementStore } from '@/app/store/usePlacementStore';
import { isDemoRuntimeActive, setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { clearTutorHistory } from '@/core/runtime/tutorHistory';
import { authError } from '@/core/utils/authErrors';
import { getJwtSessionId, touchDeviceSession } from '@/core/services/deviceSessions';
import { disableWebPush } from '@/core/services/webPush';

/** Roles stored in public.profiles.role (see admin_platform migration). */
export const APP_ROLES = ['student', 'teacher', 'moderator', 'admin', 'super_admin'] as const;
export type AppRole = typeof APP_ROLES[number];
/** Platform staff open the admin workspace as their home view. */
export const STAFF_ROLES: readonly AppRole[] = ['super_admin', 'admin', 'moderator'];
export const isStaffRole = (role: AppRole | null | undefined): boolean =>
  Boolean(role && STAFF_ROLES.includes(role));

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  username: string | null;
  email: string;
  avatarUrl?: string;
  role?: AppRole;
  accountStatus?: 'active' | 'suspended';
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isDemoMode: boolean;
  isPasswordRecovery: boolean;
  suspendedMessage: string | null;
  clearSuspendedMessage: () => void;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; profile?: UserProfile | null }>;
  signUp: (email: string, password: string, firstName: string, lastName: string) => Promise<{ error: Error | null; requiresEmailConfirmation?: boolean }>;
  signOut: (scope?: 'local' | 'global') => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  resendConfirmation: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  updateProfile: (data: Partial<Pick<UserProfile, 'firstName' | 'lastName' | 'username' | 'avatarUrl'>>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<UserProfile | null>;
  setDemoUser: () => void;
}

const defaultDemoProfile: UserProfile = {
  id: 'guest_user_01',
  firstName: 'Foydalanuvçi',
  lastName: '',
  username: null,
  email: 'guest@bilimyol.uz',
  avatarUrl: '',
  role: 'student',
};

const DEMO_SESSION_KEY = 'bilimyol_demo_session';
const ACCOUNT_SUSPENDED_MESSAGE = 'Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.';
const profileColumns = 'id, first_name, last_name, display_name, username, email, avatar_url, role, account_status';
const usernamePattern = /^[a-z0-9_]{3,24}$/;

class AccountSuspendedError extends Error {
  constructor() {
    super(ACCOUNT_SUSPENDED_MESSAGE);
    this.name = 'AccountSuspendedError';
  }
}

function readDemoProfile(): UserProfile | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(DEMO_SESSION_KEY) ?? 'null');
    const profile = stored?.profile;
    if (stored?.isDemoMode === true && profile?.id === defaultDemoProfile.id && profile.role === 'student') {
      return {
        ...defaultDemoProfile,
        firstName: typeof profile.firstName === 'string' ? profile.firstName : defaultDemoProfile.firstName,
        lastName: typeof profile.lastName === 'string' ? profile.lastName : '',
        username: typeof profile.username === 'string' && usernamePattern.test(profile.username) ? profile.username : null,
      };
    }
  } catch { /* The demo is still available if browser storage cannot be read. */ }
  return null;
}

function storeDemoProfile(profile: UserProfile | null) {
  try {
    if (profile) sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ profile, isDemoMode: true }));
    else sessionStorage.removeItem(DEMO_SESSION_KEY);
  } catch { /* A demo can still run in the current page. */ }
}

interface ProfileFetchOptions {
  provisionIfMissing?: {
    firstName: string;
    lastName: string;
  };
  throwOnError?: boolean;
  throwOnSuspended?: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [suspendedMessage, setSuspendedMessage] = useState<string | null>(null);
  const profileRequest = useRef(0);
  const authRevision = useRef(0);
  const authAction = useRef(0);
  const activeUserId = useRef<string | null>(null);
  const pendingAuth = useRef<{ request: number; email: string; userId?: string } | null>(null);
  // Entries live only until their action settles, including canceled SDK calls.
  const authOperations = useRef(new Map<number, string>());
  const signingOut = useRef<number | null>(null);
  const recoveryUserId = useRef<string | null>(null);

  const clearSuspendedMessage = useCallback(() => {
    setSuspendedMessage(null);
  }, []);

  const setRecoveryUser = useCallback((userId: string | null) => {
    recoveryUserId.current = userId;
    setIsPasswordRecovery(userId !== null);
  }, []);

  const clearSessionStores = useCallback(() => {
    useLearnerStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useLessonStore.getState().clearSession();
    usePlacementStore.getState().resetPlacement();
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
  }, []);

  const clearAuthState = useCallback(() => {
    invalidatePendingAuth();
    activeUserId.current = null;
    setDemoRuntimeActive(false);
    storeDemoProfile(null);
    clearSessionStores();
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsDemoMode(false);
    setRecoveryUser(null);
    setIsLoading(false);
  }, [clearSessionStores, invalidatePendingAuth, setRecoveryUser]);

  const beginAuthAction = (email: string) => {
    const request = ++authAction.current;
    authRevision.current++;
    profileRequest.current++;
    setDemoRuntimeActive(false);
    storeDemoProfile(null);
    pendingAuth.current = { request, email: email.toLowerCase().trim() };
    authOperations.current.set(request, pendingAuth.current.email);
    // A previous account's data must not render while another login is pending.
    if (activeUserId.current || profile) clearSessionStores();
    activeUserId.current = null;
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsDemoMode(false);
    setRecoveryUser(null);
    setSuspendedMessage(null);
    setIsLoading(true);
    return request;
  };

  const staleActionError = () => new LocalizedError('errors.sessionChanged');

  const fetchProfile = useCallback(async (
    userId: string,
    email: string,
    options: ProfileFetchOptions = {},
  ) => {
    const request = ++profileRequest.current;
    const isCurrent = () => request === profileRequest.current;
    if (!isSupabaseConfigured) return null;

    try {
      // Query authoritative public.profiles. Signup may recover from a missing
      // trigger-created row, but the role is always read from the database.
      let { data, error } = await supabase
        .from('profiles')
        .select(profileColumns)
        .eq('id', userId)
        .maybeSingle();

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
        const { error: provisionError } = await supabase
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

        const { data: provisioned, error: readError } = await supabase
          .from('profiles')
          .select(profileColumns)
          .eq('id', userId)
          .maybeSingle();

        if (readError) {
          throw new LocalizedError('errors.profileCreatedRead');
        }
        if (!isCurrent()) return null;
        data = provisioned;
      }

      if (data && data.id === userId && data.account_status !== undefined && data.account_status !== 'active') {
        setSuspendedMessage(ACCOUNT_SUSPENDED_MESSAGE);
        activeUserId.current = null;
        setDemoRuntimeActive(false);
        storeDemoProfile(null);
        clearSessionStores();
        setUser(null);
        setSession(null);
        setProfile(null);
        setIsDemoMode(false);
        setRecoveryUser(null);
        try {
          await supabase.auth.signOut({ scope: 'local' });
        } catch {
          // Local session state is already cleared even if remote revocation fails.
        }
        throw new AccountSuspendedError();
      }

      if (data && data.id === userId && (APP_ROLES as readonly string[]).includes(data.role)) {
        // Authoritative role from public.profiles
        const userRole = data.role as NonNullable<UserProfile['role']>;
        const resolvedFirst = data.first_name || (email ? email.split('@')[0] : 'Foydalanuvçi');
        const userProfile: UserProfile = {
          id: data.id,
          firstName: resolvedFirst,
          lastName: data.last_name || '',
          username: data.username ?? null,
          email: data.email || email,
          avatarUrl: data.avatar_url || '',
          role: userRole,
          ...(data.account_status === 'active' ? { accountStatus: 'active' as const } : {}),
        };

        setSuspendedMessage(null);
        setProfile(userProfile);
        return userProfile;
      }

      // Missing/unavailable DB role is not permission to trust signup metadata.
      throw new Error(options.provisionIfMissing
        ? 'Profil serverda yaratildi, ammo authoritative roli öqilmadi. Qayta urinib köring.'
        : 'Profil serverda topilmadi. Qayta urinib köring.');
    } catch (err) {
      if (err instanceof AccountSuspendedError) {
        if (options.throwOnError || options.throwOnSuspended) {
          throw err;
        }
        return null;
      }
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
  }, [clearSessionStores, setRecoveryUser]);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    if (isDemoMode) return profile;
    if (!isSupabaseConfigured) return null;

    const revision = authRevision.current;
    const userId = activeUserId.current;
    if (!userId) return null;
    const { data: userData } = await supabase.auth.getUser();
    if (revision !== authRevision.current || userId !== activeUserId.current) return null;
    if (userData.user?.id === userId) {
      return await fetchProfile(userData.user.id, userData.user.email ?? '');
    }
    return null;
  }, [fetchProfile, isDemoMode, profile]);

  useEffect(() => {
    let mounted = true;
    const startupRevision = authRevision.current;
    let startupHandledUserId: string | null = null;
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

    async function initAuth() {
      try {
        if (!isSupabaseConfigured) {
          if (isCurrentStartup()) restoreDemo();
          return;
        }

        const { data } = await supabase.auth.getSession();
        if (isCurrentStartup()) {
          activeUserId.current = data.session?.user.id ?? null;
          setSession(data.session);
          setUser(data.session?.user ?? null);
          if (data.session?.user) {
            startupHandledUserId = data.session.user.id;
            storeDemoProfile(null);
            setDemoRuntimeActive(false);
            await fetchProfile(data.session.user.id, data.session.user.email ?? '');
          } else {
            clearSessionStores();
            restoreDemo();
          }
        }
      } catch (err) {
        console.warn('Auth initialization error:', err);
        if (isCurrentStartup()) restoreDemo();
      }
    }

    initAuth();

    if (isSupabaseConfigured) {
      const { data: authListener } = supabase.auth.onAuthStateChange((event, newSession) => {
        if (!mounted) return;
        if (event === 'INITIAL_SESSION' && startupRevision !== authRevision.current) return;
        if (event === 'INITIAL_SESSION' && newSession?.user && startupHandledUserId === newSession.user.id) {
          return; // initAuth already started the authoritative profile read for this startup session.
        }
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
          clearAuthState();
          return;
        }

        if (pending && !isOwnAuthEvent) {
          authAction.current++;
          pendingAuth.current = null;
        }
        const changedAccount = activeUserId.current !== newSession.user.id;
        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryUser(newSession.user.id);
        } else if (changedAccount) {
          setRecoveryUser(null);
        }
        if (changedAccount) {
          profileRequest.current++;
          if (activeUserId.current || isDemoRuntimeActive()) clearSessionStores();
          setProfile(null);
        }
        activeUserId.current = newSession.user.id;
        storeDemoProfile(null);
        setDemoRuntimeActive(false);
        setSession(newSession);
        setUser(newSession.user);
        setIsDemoMode(false);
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

      return () => {
        mounted = false;
        invalidatePendingAuth();
        authListener.subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
      invalidatePendingAuth();
    };
  }, [clearAuthState, clearSessionStores, fetchProfile, invalidatePendingAuth, setRecoveryUser]);

  const sessionUserId = session?.user.id ?? null;
  const sessionAccessToken = session?.access_token ?? null;
  useEffect(() => {
    if (isDemoMode || !sessionUserId || !sessionAccessToken) return;
    const sessionId = getJwtSessionId(sessionAccessToken);
    if (!sessionId) return;

    const ping = () => {
      void touchDeviceSession(sessionId);
    };
    ping();

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        ping();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('focus', ping);
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', ping);
      }
    };
  }, [isDemoMode, sessionUserId, sessionAccessToken]);

  const signIn = async (email: string, password: string) => {
    if (signingOut.current !== null) return { error: staleActionError() };
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };

    const request = beginAuthAction(email);
    try {
      const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password });
      if (request !== authAction.current) return { error: staleActionError() };
      if (error || !authData.user || !authData.session) {
        return { error: authError(error, 'errors.login') };
      }
      if (pendingAuth.current?.userId && pendingAuth.current.userId !== authData.user.id) {
        return { error: staleActionError() };
      }
      activeUserId.current = authData.user.id;
      setUser(authData.user);
      setSession(authData.session);
      const resolved = await fetchProfile(authData.user.id, authData.user.email ?? email, { throwOnSuspended: true });
      if (request !== authAction.current) return { error: staleActionError() };
      return resolved
        ? { error: null, profile: resolved }
        : { error: new LocalizedError('errors.profileLoad') };
    } catch (err) {
      if (err instanceof AccountSuspendedError) {
        return { error: err };
      }
      return { error: request !== authAction.current ? staleActionError() : err instanceof Error ? err : new LocalizedError('errors.loginFailed') };
    } finally {
      authOperations.current.delete(request);
      if (request === authAction.current) {
        pendingAuth.current = null;
        setIsLoading(false);
      }
    }
  };

  const signUp = async (
    email: string,
    password: string,
    firstName: string,
    lastName: string
  ): Promise<{ error: Error | null; requiresEmailConfirmation?: boolean }> => {
    if (signingOut.current !== null) return { error: staleActionError() };
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };

    const request = beginAuthAction(email);
    try {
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
        signUpOptions.emailRedirectTo = window.location.origin;
      }

      const { data: signUpData, error } = await supabase.auth.signUp({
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
      if (err instanceof AccountSuspendedError) {
        return { error: err };
      }
      return { error: request !== authAction.current ? staleActionError() : err instanceof Error ? err : new LocalizedError('errors.register') };
    } finally {
      authOperations.current.delete(request);
      if (request === authAction.current) {
        pendingAuth.current = null;
        setIsLoading(false);
      }
    }
  };

  const signOut = async (scope: 'local' | 'global' = 'local') => {
    if (!isSupabaseConfigured || isDemoMode) {
      clearAuthState();
      return;
    }
    const request = authAction.current;
    signingOut.current = request;
    try {
      if (session) await disableWebPush(session.user.id).catch(() => {});
      const result = await supabase.auth.signOut({ scope });
      if (result?.error) throw new LocalizedError('auth.logoutFailed');
      if (authAction.current === request) clearAuthState();
    } finally {
      if (signingOut.current === request) signingOut.current = null;
    }
  };

  const resetPassword = async (email: string) => {
    if (!isSupabaseConfigured) {
      return { error: new LocalizedError('errors.demoRecovery') };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      return { error: error ? authError(error, 'errors.recoveryRequest') : null };
    } catch {
      return { error: new LocalizedError('errors.recovery') };
    }
  };

  const resendConfirmation = async (email: string) => {
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup', email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      return { error: error ? authError(error, 'errors.auth') : null };
    } catch {
      return { error: new LocalizedError('auth.resendFailed') };
    }
  };

  // Sets the new password on the recovery session Supabase establishes after
  // the emailed link is opened. Without this, the reset email is a dead end.
  const updatePassword = async (newPassword: string) => {
    const recoveryId = recoveryUserId.current;
    if (!isSupabaseConfigured || !recoveryId || recoveryId !== activeUserId.current) {
      return { error: new LocalizedError('errors.recoveryRequired') };
    }
    if (newPassword.trim().length < 6) {
      return { error: new LocalizedError('auth.shortPassword') };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: new LocalizedError('errors.passwordUpdate') };
      }
      setRecoveryUser(null);
      return { error: null };
    } catch {
      return { error: new LocalizedError('errors.passwordConnection') };
    }
  };

  const updateProfile: AuthContextType['updateProfile'] = async (data) => {
    if (!profile) return { error: new LocalizedError('errors.profileMissing') };
    if (isSupabaseConfigured && !isDemoMode && (profile.id !== activeUserId.current || signingOut.current !== null)) {
      return { error: staleActionError() };
    }

    const username = data.username?.trim().toLowerCase() || null;
    // Usernames are mandatory (server-generated at signup); clearing is not allowed.
    if (data.username !== undefined && !username && profile.username) return { error: new LocalizedError('profile.usernameRequired') };
    if (username && !usernamePattern.test(username)) return { error: new LocalizedError('profile.usernameInvalid') };

    const updated = {
      ...profile,
      firstName: data.firstName ?? profile.firstName,
      lastName: data.lastName ?? profile.lastName,
      username: data.username === undefined ? profile.username : username,
      avatarUrl: data.avatarUrl ?? profile.avatarUrl,
    };

    if (isDemoMode) {
      setProfile(updated);
      storeDemoProfile(updated);
      return { error: null };
    }
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };

    const request = profileRequest.current;
    const action = authAction.current;
    const isCurrent = () => request === profileRequest.current && action === authAction.current
      && profile.id === activeUserId.current && signingOut.current === null;
    try {
      const { data: saved, error } = await supabase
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
        })
        .eq('id', profile.id)
        .select('id, first_name, last_name, username, avatar_url')
        .maybeSingle();

      if (!isCurrent()) return { error: staleActionError() };
      if (error?.code === '23505' && data.username !== undefined) return { error: new LocalizedError('profile.usernameTaken') };
      if (error?.message?.includes('username_reserved')) return { error: new LocalizedError('profile.usernameReserved') };
      if (error?.message?.includes('username_invalid')) return { error: new LocalizedError('profile.usernameInvalid') };
      if (error || saved?.id !== profile.id) return { error: new LocalizedError('errors.profileSave') };
      setProfile((current) => current?.id === profile.id ? {
        ...current,
        firstName: saved.first_name || updated.firstName,
        lastName: saved.last_name ?? '',
        username: saved.username ?? null,
        avatarUrl: saved.avatar_url ?? '',
      } : current);
      return { error: null };
    } catch {
      return { error: isCurrent() ? new LocalizedError('errors.profileSave') : staleActionError() };
    }
  };

  const setDemoUser = () => {
    clearAuthState();
    setSuspendedMessage(null);
    setDemoRuntimeActive(true);
    setProfile(defaultDemoProfile);
    setIsDemoMode(true);
    storeDemoProfile(defaultDemoProfile);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        isLoading,
        isDemoMode,
        isPasswordRecovery,
        suspendedMessage,
        clearSuspendedMessage,
        signIn,
        signUp,
        signOut,
        resetPassword,
        resendConfirmation,
        updatePassword,
        updateProfile,
        refreshProfile,
        setDemoUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
