import { createContext } from 'react';
import type { User, Session } from '@supabase/supabase-js';

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  username?: string | null;
  email: string;
  avatarUrl?: string;
  role?: 'student' | 'admin';
}

export type AuthCallbackResult =
  | { status: 'authenticated'; isPasswordRecovery: boolean; duplicate?: boolean }
  | { status: 'error'; reason: 'expired' | 'malformed' | 'missing' | 'unavailable' | 'failed'; message?: string };

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isDemoMode: boolean;
  isPasswordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; profile?: UserProfile | null }>;
  signUp: (email: string, password: string, firstName: string, lastName: string) => Promise<{ error: Error | null; requiresEmailConfirmation?: boolean }>;
  signOut: (scope?: 'local' | 'global') => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  resendConfirmation: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  updateProfile: (data: Partial<UserProfile>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<UserProfile | null>;
  completeAuthCallback: (location?: Pick<Location, 'pathname' | 'search' | 'hash'>) => Promise<AuthCallbackResult>;
  setDemoUser: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
