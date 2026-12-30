import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { MessageKey } from '@/core/locales/messages';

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

export interface AuthContextType {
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

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
