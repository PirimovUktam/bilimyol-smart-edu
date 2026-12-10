import { supabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';

/**
 * Shared application-scoped lesson repository accessor for feature hooks,
 * keeping src/features decoupled from src/data implementations.
 */
export const lessonClient = supabaseLessonRepository;
