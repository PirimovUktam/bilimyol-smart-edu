import type { Session } from '@supabase/supabase-js';
import { isWebDemoModeAllowed } from '@/core/runtime/demoRuntime';

export const isProtectedAuthReady = (
  session: Session | null,
  profile: { id: string } | null,
  demoMode = false,
  demoModeAllowed = isWebDemoModeAllowed(),
): boolean => {
  const sessionMatchesProfile = Boolean(session?.user?.id && profile?.id === session.user.id);
  return Boolean(profile) && ((demoMode && demoModeAllowed) || sessionMatchesProfile);
};
