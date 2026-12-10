import { isSupabaseConfigured } from '@/core/config/supabase';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { configureLearningRuntime } from '@/domain/personalization/learningRuntime';

configureLearningRuntime({
  isRemoteConfigured: () => isSupabaseConfigured,
  isDemoActive: isDemoRuntimeActive,
});

export function isRemoteBackendConfigured(): boolean {
  return isSupabaseConfigured;
}
