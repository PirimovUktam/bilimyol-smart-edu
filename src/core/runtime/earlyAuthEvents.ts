// Captures PASSWORD_RECOVERY events emitted during Supabase's initial URL exchange
// before React mounts <AuthProvider> (e.g., while main.tsx awaits async RU/EN locales).
let earlyPasswordRecoveryUserId: string | null = null;

export function recordEarlyPasswordRecoveryUserId(userId: string | null): void {
  earlyPasswordRecoveryUserId = userId;
}

export function consumeEarlyPasswordRecoveryUserId(userId: string | null | undefined): boolean {
  if (!userId || earlyPasswordRecoveryUserId !== userId) return false;
  earlyPasswordRecoveryUserId = null;
  return true;
}
