// Client mirror of the username contract in
// supabase/migrations/20261215000100_admin_platform.sql
// (profiles_username_guard, is_reserved_username, check_username_available).
// The database stays authoritative; this only gives instant feedback.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;
export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

/** Keep in sync with `bilimyol_private.is_reserved_username`. */
export const RESERVED_USERNAMES: readonly string[] = [
  'admin', 'administrator', 'root', 'system', 'support', 'help', 'moderator',
  'superadmin', 'super_admin', 'owner', 'staff', 'security', 'official', 'api',
  'null', 'undefined', 'yolchi', 'yolchi_ai', 'user', 'users', 'teacher', 'ustoz',
];

/** `LIKE 'bilimyol%'` and `LIKE 'admin%'` in SQL. */
export const RESERVED_PREFIXES: readonly string[] = ['bilimyol', 'admin'];

export type UsernameProblem = 'empty' | 'invalid' | 'reserved';

/** Same normalisation as `check_username_available`: trim, drop one leading `@`, lowercase. */
export function normalizeUsername(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/^@/, '').trim().toLowerCase();
}

export function isUsernameFormatValid(value: string): boolean {
  return USERNAME_PATTERN.test(value);
}

export function isReservedUsername(value: string): boolean {
  const v = value.toLowerCase();
  return RESERVED_USERNAMES.includes(v) || RESERVED_PREFIXES.some((prefix) => v.startsWith(prefix));
}

/**
 * Validates an already-normalised username. Admin renames may use reserved
 * names (the server allows it inside `admin_set_username`), so pass
 * `allowReserved` there.
 */
export function validateUsername(value: string, opts: { allowReserved?: boolean } = {}): UsernameProblem | null {
  if (!value) return 'empty';
  if (!isUsernameFormatValid(value)) return 'invalid';
  if (!opts.allowReserved && isReservedUsername(value)) return 'reserved';
  return null;
}
