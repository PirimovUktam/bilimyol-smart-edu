import { LocalizedError } from '@/core/locales/LocalizedError';
import type { MessageKey } from '@/core/locales/messages';
import { translate } from '@/core/locales/useTranslation';
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../config/supabase';
import { isPhoneAuthEnabled } from '../config/authFeatures';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useCourseStore, ACTIVE_COURSE_STORAGE_KEY } from '@/app/store/useCourseStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { usePlacementStore } from '@/app/store/usePlacementStore';
import { isDemoRuntimeActive, setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { consumeEarlyPasswordRecoveryUserId } from '@/core/runtime/earlyAuthEvents';
import { clearTutorHistory } from '@/core/runtime/tutorHistory';
import { authError, extractRetryAfterSeconds } from '@/core/utils/authErrors';
import { extractSafeProfileMetadata } from '@/core/utils/accountLinking';
import { processEmailTokenHashCallback } from '@/core/utils/emailTokenHash';
import {
  getSafeOAuthCallbackUrl,
  isSafeProviderRedirectUrl,
  type SupportedEmailTokenHashType,
} from '@/core/utils/oauthRedirect';
import { canonicalizeAuthPhone, normalizeOtpCode, normalizeUzPhoneToE164, OTP_DIGIT_COUNT } from '@/core/utils/uzPhone';
import { getJwtSessionId, touchDeviceSession } from '@/core/services/deviceSessions';
import { disableWebPush } from '@/core/services/webPush';
import { clearLocalLearnerCaches } from '@/data/repositories/SupabaseLearnerRepository';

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
  phone?: string | null;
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
  authLinkError: Error | null;
  clearAuthLinkError: () => void;
  authLinkStatus: MessageKey | null;
  clearAuthLinkStatus: () => void;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; profile?: UserProfile | null }>;
  signUp: (email: string, password: string, firstName: string, lastName: string) => Promise<{ error: Error | null; requiresEmailConfirmation?: boolean }>;
  sendPhoneOtp: (phone: string) => Promise<{ error: Error | null; phone?: string; retryAfterSeconds?: number }>;
  verifyPhoneOtp: (phone: string, code: string) => Promise<{ error: Error | null; profile?: UserProfile | null }>;
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  signOut: (scope?: 'local' | 'global') => Promise<void>;
  deleteAccount: () => Promise<{ error: Error | null }>;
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
const profileColumns = 'id, first_name, last_name, display_name, username, email, avatar_url, role, account_status';
const usernamePattern = /^[a-z0-9_]{3,24}$/;

class AccountSuspendedError extends LocalizedError {
  constructor() {
    super('errors.accountSuspended', 'account_suspended');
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
  phone?: string | null;
  userMetadata?: Pick<User, 'user_metadata'> | null;
  provisionIfMissing?: {
    firstName: string;
    lastName: string;
  };
  throwOnError?: boolean;
  throwOnSuspended?: boolean;
}

const DEFAULT_PLACEHOLDER_NAMES = new Set(['foydalanuvchi', 'foydalanuvçi', '']);

function getEventIdentifiers(sessionUser: User | null | undefined): string[] {
  if (!sessionUser) return [];
  const identifiers: string[] = [];
  const email = sessionUser.email?.toLowerCase().trim();
  if (email) identifiers.push(email);
  const phone = canonicalizeAuthPhone(sessionUser.phone);
  if (phone) identifiers.push(phone);
  return identifiers;
}

function isOAuthOrPhoneUser(sessionUser: User | null | undefined): boolean {
  if (!sessionUser) return false;
  if (sessionUser.phone) return true;
  const provider = typeof sessionUser.app_metadata?.provider === 'string'
    ? sessionUser.app_metadata.provider.toLowerCase()
    : '';
  if (provider === 'google' || provider === 'phone') return true;
  return Array.isArray(sessionUser.identities) && sessionUser.identities.some(
    (identity) => identity?.provider === 'google' || identity?.provider === 'phone',
  );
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
  const [authLinkError, setAuthLinkError] = useState<Error | null>(null);
  const [authLinkStatus, setAuthLinkStatus] = useState<MessageKey | null>(null);
  const profileRequest = useRef(0);
  const authRevision = useRef(0);
  const authAction = useRef(0);
  const activeUserId = useRef<string | null>(null);
  const pendingAuth = useRef<{ request: number; identifier: string; userId?: string } | null>(null);
  // Entries live only until their action settles, including canceled SDK calls.
  const authOperations = useRef(new Map<number, string>());
  const signingOut = useRef<number | null>(null);
  const recoveryUserId = useRef<string | null>(null);
  const otpRequestInFlight = useRef(false);
  const verifyingTokenHash = useRef<SupportedEmailTokenHashType | null>(null);

  const clearSuspendedMessage = useCallback(() => {
    setSuspendedMessage(null);
  }, []);

  const clearAuthLinkError = useCallback(() => {
    setAuthLinkError(null);
  }, []);

  const clearAuthLinkStatus = useCallback(() => {
    setAuthLinkStatus(null);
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
    setAuthLinkError(null);
    setAuthLinkStatus(null);
    setIsLoading(false);
  }, [clearSessionStores, invalidatePendingAuth, setRecoveryUser]);

  const beginAuthAction = (identifier: string) => {
    const request = ++authAction.current;
    authRevision.current++;
    profileRequest.current++;
    setDemoRuntimeActive(false);
    storeDemoProfile(null);
    const normalizedId = identifier.startsWith('+')
      ? (canonicalizeAuthPhone(identifier) ?? identifier.trim())
      : identifier.toLowerCase().trim();
    pendingAuth.current = { request, identifier: normalizedId };
    authOperations.current.set(request, pendingAuth.current.identifier);
    // A previous account's data must not render while another login is pending.
    if (activeUserId.current || profile) clearSessionStores();
    activeUserId.current = null;
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsDemoMode(false);
    setRecoveryUser(null);
    setSuspendedMessage(null);
    setAuthLinkError(null);
    setAuthLinkStatus(null);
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
        const safeMeta = extractSafeProfileMetadata(options.userMetadata);
        const firstName = options.provisionIfMissing.firstName.trim()
          || safeMeta.firstName
          || (email ? email.split('@')[0] : 'Foydalanuvçi');
        const lastName = options.provisionIfMissing.lastName.trim() || safeMeta.lastName;
        const displayName = lastName ? `${firstName} ${lastName}` : firstName;

        // The trigger is authoritative for role. This fallback deliberately
        // inserts only self-owned, non-privileged profile columns.
        const insertPayload: Record<string, string> = {
          id: userId,
          first_name: firstName,
          last_name: lastName,
          display_name: displayName,
          email: email || '',
        };
        if (safeMeta.avatarUrl) {
          insertPayload.avatar_url = safeMeta.avatarUrl;
        }

        const { error: provisionError } = await supabase
          .from('profiles')
          .insert(insertPayload);

        // Idempotent recovery: if the DB trigger inserted concurrently (23505), re-read the row.
        if (provisionError && provisionError.code !== '23505') {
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
        setSuspendedMessage(translate('errors.accountSuspended'));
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
        let resolvedFirst = data.first_name || (email ? email.split('@')[0] : 'Foydalanuvçi');
        let resolvedLast = data.last_name || '';
        let resolvedAvatar = data.avatar_url || '';

        // Best-effort first-login hydration for OAuth users whose DB trigger wrote a placeholder name.
        // Never sends privileged columns (role, account_status, email).
        if (options.userMetadata) {
          const safeMeta = extractSafeProfileMetadata(options.userMetadata);
          const hasPlaceholderName = DEFAULT_PLACEHOLDER_NAMES.has((data.first_name ?? '').trim().toLowerCase());
          const patch: Record<string, string> = {};
          if (hasPlaceholderName && safeMeta.firstName) {
            patch.first_name = safeMeta.firstName;
            if (!resolvedLast && safeMeta.lastName) patch.last_name = safeMeta.lastName;
            patch.display_name = [safeMeta.firstName, patch.last_name ?? resolvedLast].filter(Boolean).join(' ');
          }
          if (!resolvedAvatar && safeMeta.avatarUrl) {
            patch.avatar_url = safeMeta.avatarUrl;
          }
          if (Object.keys(patch).length > 0) {
            try {
              const table = supabase.from('profiles') as unknown as {
                update?: (values: Record<string, string>) => { eq: (col: string, val: string) => PromiseLike<{ error: unknown }> };
              };
              if (typeof table.update === 'function') {
                const { error: hydrateError } = await table.update({ ...patch, updated_at: new Date().toISOString() }).eq('id', userId);
                if (!hydrateError && isCurrent()) {
                  if (patch.first_name) resolvedFirst = patch.first_name;
                  if (patch.last_name) resolvedLast = patch.last_name;
                  if (patch.avatar_url) resolvedAvatar = patch.avatar_url;
                }
              }
            } catch {
              // Authoritative DB profile remains valid even if metadata hydration is skipped.
            }
          }
        }

        const resolvedPhone = canonicalizeAuthPhone(options.phone);
        const userProfile: UserProfile = {
          id: data.id,
          firstName: resolvedFirst,
          lastName: resolvedLast,
          username: data.username ?? null,
          email: data.email || email,
          ...(resolvedPhone ? { phone: resolvedPhone } : {}),
          avatarUrl: resolvedAvatar,
          role: userRole,
          ...(data.account_status === 'active' ? { accountStatus: 'active' as const } : {}),
        };

        setSuspendedMessage(null);
        setProfile(userProfile);
        return userProfile;
      }

      // Missing/unavailable DB role is not permission to trust signup metadata.
      throw new LocalizedError(
        options.provisionIfMissing ? 'errors.profileCreatedRead' : 'errors.profileLoad',
      );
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
      return await fetchProfile(userData.user.id, userData.user.email ?? '', {
        phone: userData.user.phone,
      });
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

        if (typeof window !== 'undefined' && typeof supabase.auth.verifyOtp === 'function') {
          const tokenHashOutcome = await processEmailTokenHashCallback({
            search: window.location?.search ?? '',
            hash: window.location?.hash ?? '',
            verifyOtp: (params) => supabase.auth.verifyOtp(params),
            onStart: (type) => {
              verifyingTokenHash.current = type;
            },
            onFinish: () => {
              verifyingTokenHash.current = null;
            },
          });

          if (tokenHashOutcome.handled) {
            if (!isCurrentStartup()) return;
            if (!tokenHashOutcome.ok) {
              setAuthLinkError(tokenHashOutcome.error);
              setAuthLinkStatus(null);
              setDemoRuntimeActive(false);
              setIsDemoMode(false);
              setIsLoading(false);
              return;
            }
            if (tokenHashOutcome.session?.user) {
              const verifiedSession = tokenHashOutcome.session;
              const verifiedUser = verifiedSession.user;
              startupHandledUserId = verifiedUser.id;
              if (isDemoRuntimeActive()) clearSessionStores();
              activeUserId.current = verifiedUser.id;
              storeDemoProfile(null);
              setDemoRuntimeActive(false);
              setIsDemoMode(false);
              setAuthLinkError(null);
              setAuthLinkStatus(null);
              setSession(verifiedSession);
              setUser(verifiedUser);
              if (tokenHashOutcome.isRecovery) {
                setRecoveryUser(verifiedUser.id);
              }
              const safeMeta = extractSafeProfileMetadata(verifiedUser);
              await fetchProfile(verifiedUser.id, verifiedUser.email ?? '', {
                phone: verifiedUser.phone,
                userMetadata: verifiedUser,
                provisionIfMissing: { firstName: safeMeta.firstName, lastName: safeMeta.lastName },
              });
              return;
            }
            // Sessionless email_change confirmation (e.g., cross-device link or double_confirm_changes).
            const { data: postVerifySessionData } = await supabase.auth.getSession();
            if (!isCurrentStartup()) return;
            if (!postVerifySessionData.session?.user) {
              setAuthLinkError(null);
              setAuthLinkStatus('auth.emailLinkVerified');
              setDemoRuntimeActive(false);
              setIsDemoMode(false);
              setIsLoading(false);
              return;
            }
            const existingUser = postVerifySessionData.session.user;
            startupHandledUserId = existingUser.id;
            activeUserId.current = existingUser.id;
            storeDemoProfile(null);
            setDemoRuntimeActive(false);
            setIsDemoMode(false);
            setAuthLinkError(null);
            setAuthLinkStatus(null);
            setSession(postVerifySessionData.session);
            setUser(existingUser);
            const safeMeta = extractSafeProfileMetadata(existingUser);
            await fetchProfile(existingUser.id, existingUser.email ?? '', {
              phone: existingUser.phone,
              userMetadata: existingUser,
              ...(isOAuthOrPhoneUser(existingUser)
                ? { provisionIfMissing: { firstName: safeMeta.firstName, lastName: safeMeta.lastName } }
                : {}),
            });
            return;
          }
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
            const sessionUser = data.session.user;
            if (consumeEarlyPasswordRecoveryUserId(sessionUser.id)) {
              setRecoveryUser(sessionUser.id);
            }
            const safeMeta = extractSafeProfileMetadata(sessionUser);
            await fetchProfile(sessionUser.id, sessionUser.email ?? '', {
              phone: sessionUser.phone,
              userMetadata: sessionUser,
              ...(isOAuthOrPhoneUser(sessionUser)
                ? { provisionIfMissing: { firstName: safeMeta.firstName, lastName: safeMeta.lastName } }
                : {}),
            });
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
        if (
          verifyingTokenHash.current !== null &&
          (event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY')
        ) {
          return; // initAuth owns the authoritative recovery/profile setup for token_hash verification.
        }
        const eventIdentifiers = getEventIdentifiers(newSession?.user);
        const pending = pendingAuth.current;
        const isOwnAuthEvent = Boolean(pending && eventIdentifiers.includes(pending.identifier));
        if (eventIdentifiers.length > 0 && !isOwnAuthEvent && [...authOperations.current].some(
          ([request, identifier]) => request !== authAction.current && eventIdentifiers.includes(identifier)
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
          consumeEarlyPasswordRecoveryUserId(newSession.user.id);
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
            const sessionUser = newSession.user;
            const safeMeta = extractSafeProfileMetadata(sessionUser);
            void fetchProfile(sessionUser.id, sessionUser.email ?? '', {
              phone: sessionUser.phone,
              userMetadata: sessionUser,
              ...(isOAuthOrPhoneUser(sessionUser)
                ? { provisionIfMissing: { firstName: safeMeta.firstName, lastName: safeMeta.lastName } }
                : {}),
            });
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
    if (password.trim().length < 8) return { error: new LocalizedError('auth.shortPassword') };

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

  const sendPhoneOtp = async (
    phoneInput: string,
  ): Promise<{ error: Error | null; phone?: string; retryAfterSeconds?: number }> => {
    if (!isPhoneAuthEnabled()) {
      return { error: new LocalizedError('errors.phoneAuthUnavailable', 'phone_auth_disabled') };
    }
    if (signingOut.current !== null) return { error: staleActionError() };
    const normalizedPhone = normalizeUzPhoneToE164(phoneInput);
    if (!normalizedPhone) return { error: new LocalizedError('errors.invalidPhone', 'invalid_phone') };
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };
    if (otpRequestInFlight.current) {
      return { error: new LocalizedError('errors.rateLimit', 'duplicate_request') };
    }

    otpRequestInFlight.current = true;
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: normalizedPhone,
        options: {
          shouldCreateUser: true,
        },
      });
      if (error) {
        return {
          error: authError(error, 'errors.smsSendFailed'),
          retryAfterSeconds: extractRetryAfterSeconds(error),
        };
      }
      return { error: null, phone: normalizedPhone };
    } catch (err) {
      return { error: authError(err, 'errors.smsSendFailed') };
    } finally {
      otpRequestInFlight.current = false;
    }
  };

  const verifyPhoneOtp = async (
    phoneInput: string,
    codeInput: string,
  ): Promise<{ error: Error | null; profile?: UserProfile | null }> => {
    if (!isPhoneAuthEnabled()) {
      return { error: new LocalizedError('errors.phoneAuthUnavailable', 'phone_auth_disabled') };
    }
    if (signingOut.current !== null) return { error: staleActionError() };
    const normalizedPhone = normalizeUzPhoneToE164(phoneInput);
    if (!normalizedPhone) return { error: new LocalizedError('errors.invalidPhone', 'invalid_phone') };
    const token = normalizeOtpCode(codeInput);
    if (token.length !== OTP_DIGIT_COUNT) {
      return { error: new LocalizedError('errors.otpInvalid', 'otp_invalid') };
    }
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };

    const request = beginAuthAction(normalizedPhone);
    try {
      const { data: authData, error } = await supabase.auth.verifyOtp({
        phone: normalizedPhone,
        token,
        type: 'sms',
      });
      if (request !== authAction.current) return { error: staleActionError() };
      if (error || !authData.user || !authData.session) {
        return { error: authError(error, 'errors.otpInvalid') };
      }
      if (pendingAuth.current?.userId && pendingAuth.current.userId !== authData.user.id) {
        return { error: staleActionError() };
      }
      activeUserId.current = authData.user.id;
      setUser(authData.user);
      setSession(authData.session);
      const safeMeta = extractSafeProfileMetadata(authData.user);
      const resolved = await fetchProfile(
        authData.user.id,
        authData.user.email ?? '',
        {
          phone: canonicalizeAuthPhone(authData.user.phone) ?? normalizedPhone,
          userMetadata: authData.user,
          provisionIfMissing: { firstName: safeMeta.firstName, lastName: safeMeta.lastName },
          throwOnSuspended: true,
          throwOnError: true,
        },
      );
      if (request !== authAction.current) return { error: staleActionError() };
      return resolved
        ? { error: null, profile: resolved }
        : { error: new LocalizedError('errors.profileLoad') };
    } catch (err) {
      if (err instanceof AccountSuspendedError) {
        return { error: err };
      }
      return { error: request !== authAction.current ? staleActionError() : authError(err, 'errors.otpInvalid') };
    } finally {
      authOperations.current.delete(request);
      if (request === authAction.current) {
        pendingAuth.current = null;
        setIsLoading(false);
      }
    }
  };

  const signInWithGoogle = async (): Promise<{ error: Error | null }> => {
    if (signingOut.current !== null) return { error: staleActionError() };
    if (!isSupabaseConfigured) return { error: new LocalizedError('errors.unavailable') };

    const redirectTo = getSafeOAuthCallbackUrl();
    if (!redirectTo) {
      return { error: new LocalizedError('errors.oauthInvalidRedirect', 'invalid_redirect') };
    }

    // Clear any local demo session so cancelling Google OAuth returns cleanly to the callback error instead of demo workspace.
    if (isDemoMode || isDemoRuntimeActive()) {
      clearSessionStores();
    }
    setDemoRuntimeActive(false);
    storeDemoProfile(null);
    setIsDemoMode(false);
    setSuspendedMessage(null);
    setAuthLinkError(null);
    setAuthLinkStatus(null);

    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          scopes: 'openid email profile',
          queryParams: {
            prompt: 'select_account',
          },
          skipBrowserRedirect: true,
        },
      });
      if (error) return { error: authError(error, 'errors.oauthFailed') };
      if (!data?.url || !isSafeProviderRedirectUrl(data.url)) {
        return { error: new LocalizedError('errors.oauthInvalidRedirect', 'invalid_redirect') };
      }
      if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
        window.location.assign(data.url);
      }
      return { error: null };
    } catch (err) {
      return { error: authError(err, 'errors.oauthFailed') };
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

  const deleteAccount = async (): Promise<{ error: Error | null }> => {
    if (!isSupabaseConfigured || isDemoMode) {
      return { error: new LocalizedError('errors.unavailable') };
    }
    const targetUserId =
      session?.user.id ??
      user?.id ??
      profile?.id ??
      (await supabase.auth.getSession().then((r) => r.data.session?.user?.id ?? null).catch(() => null));
    if (!targetUserId) {
      return { error: new LocalizedError('profile.deleteAccountFailed') };
    }
    const request = authAction.current;
    signingOut.current = request;
    try {
      const { data, error } = await supabase.functions.invoke('delete-account', {
        body: { confirm: true },
      });

      if (error || !data || typeof data !== 'object' || (data as { ok?: unknown }).ok !== true) {
        let errorCode: string | null = null;
        if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
          errorCode = (data as { error: string }).error;
        } else if (error && typeof error === 'object' && 'context' in error) {
          const ctx = (error as {
            context?: {
              clone?: () => { json?: () => Promise<unknown>; text?: () => Promise<string> };
              json?: () => Promise<unknown>;
              text?: () => Promise<string>;
            };
          }).context;
          if (ctx) {
            const readable = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
            let body: unknown = null;
            if (typeof readable.json === 'function') {
              body = await readable.json().catch(() => null);
            }
            if (body === null && typeof ctx.text === 'function') {
              const rawText = await ctx.text().catch(() => '');
              try {
                body = rawText ? JSON.parse(rawText) : null;
              } catch {
                body = null;
              }
            }
            if (body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string') {
              errorCode = (body as { error: string }).error;
            }
          }
        }
        if (errorCode === 'last_super_admin_protected') {
          return { error: new LocalizedError('profile.deleteAccountLastSuperAdmin') };
        }
        return { error: new LocalizedError('profile.deleteAccountFailed') };
      }

      await disableWebPush(targetUserId).catch(() => {});
      clearLocalLearnerCaches(targetUserId);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      if (authAction.current === request) clearAuthState();
      return { error: null };
    } catch {
      return { error: new LocalizedError('profile.deleteAccountFailed') };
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
    if (newPassword.trim().length < 8) {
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
        authLinkError,
        clearAuthLinkError,
        authLinkStatus,
        clearAuthLinkStatus,
        signIn,
        signUp,
        sendPhoneOtp,
        verifyPhoneOtp,
        signInWithGoogle,
        signOut,
        deleteAccount,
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
