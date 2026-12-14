import type { User } from '@supabase/supabase-js';
import { supabase } from '@/core/config/supabase';

/**
 * Resolves the active authenticated user without paying a redundant
 * `/auth/v1/user` network round-trip before every PostgREST query.
 *
 * `supabase.auth.getSession()` reads the active session locally (<1 ms) and
 * refreshes expired tokens automatically. Every subsequent PostgREST query and
 * RPC still verifies the JWT signature and `auth.uid()` cryptographically on
 * the server via RLS.
 *
 * Falls back to `supabase.auth.getUser()` when `getSession` is unavailable
 * (e.g. minimal unit-test mocks that only stub `auth.getUser`).
 */
export async function requireAuthenticatedUser(): Promise<User> {
  if (typeof supabase.auth.getSession === 'function') {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session?.user) return data.session.user;
  }

  if (typeof supabase.auth.getUser === 'function') {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (data.user) return data.user;
  }

  throw new Error('Autentifikatsiyadan ötilmagan.');
}
