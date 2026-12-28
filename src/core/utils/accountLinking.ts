import type { User } from '@supabase/supabase-js';

export type ConnectedAuthProvider = 'phone' | 'google' | 'email';

/**
 * Extracts verified sign-in methods attached to the authenticated Supabase user.
 * Never merges separate accounts on client-side heuristics (name/phone similarity).
 * Account linking is governed strictly by Supabase server-side identity rules:
 * - Same verified email (Email/Password <-> Google OAuth): automatic linking in Supabase Auth.
 * - Unverified email: never auto-linked (prevents account pre-hijacking).
 * - Phone-only <-> Google: remains distinct unless user explicitly authenticates and uses
 *   server-enabled manual identity linking.
 */
export function getConnectedAuthProviders(user: User | null | undefined): ConnectedAuthProvider[] {
  if (!user) return [];

  const found = new Set<ConnectedAuthProvider>();
  const identities = Array.isArray(user.identities) ? user.identities : [];

  for (const identity of identities) {
    const provider = identity?.provider?.toLowerCase();
    if (provider === 'phone') found.add('phone');
    else if (provider === 'google') found.add('google');
    else if (provider === 'email') found.add('email');
  }

  // Fallback when minimal session objects omit identities array
  if (found.size === 0) {
    const appProvider = typeof user.app_metadata?.provider === 'string'
      ? user.app_metadata.provider.toLowerCase()
      : '';
    if (appProvider === 'phone' || user.phone) found.add('phone');
    if (appProvider === 'google') found.add('google');
    if (appProvider === 'email' || (user.email && !found.has('google'))) found.add('email');
  }

  const order: ConnectedAuthProvider[] = ['phone', 'google', 'email'];
  return order.filter((provider) => found.has(provider));
}

export interface SafeOAuthProfileMetadata {
  firstName: string;
  lastName: string;
  avatarUrl: string;
}

/**
 * Extracts ONLY non-privileged display metadata from OAuth/signup user_metadata.
 * Deliberately ignores any role, permissions, or admin flags in metadata.
 */
export function extractSafeProfileMetadata(user: Pick<User, 'user_metadata'> | null | undefined): SafeOAuthProfileMetadata {
  const meta = (user?.user_metadata && typeof user.user_metadata === 'object')
    ? user.user_metadata as Record<string, unknown>
    : {};

  const str = (key: string): string => (typeof meta[key] === 'string' ? meta[key].trim() : '');

  let firstName = str('first_name') || str('given_name');
  let lastName = str('last_name') || str('family_name');

  if (!firstName) {
    const fullName = str('full_name') || str('name');
    if (fullName) {
      const parts = fullName.split(/\s+/).filter(Boolean);
      firstName = parts[0] ?? '';
      if (!lastName && parts.length > 1) {
        lastName = parts.slice(1).join(' ');
      }
    }
  }

  const rawAvatar = str('avatar_url') || str('picture');
  let avatarUrl = '';
  if (rawAvatar) {
    try {
      const parsed = new URL(rawAvatar);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
        avatarUrl = parsed.href;
      }
    } catch {
      avatarUrl = '';
    }
  }

  return {
    firstName: firstName.slice(0, 80),
    lastName: lastName.slice(0, 80),
    avatarUrl,
  };
}
