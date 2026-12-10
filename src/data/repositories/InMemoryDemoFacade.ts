import { registerSessionResetHandler } from '@/core/runtime/sessionReset';
import { InMemoryLearnerRepository } from './InMemoryLearnerRepository';
import { inMemoryLessonRepository } from './InMemoryLessonRepository';
export { InMemoryLearnerRepository } from './InMemoryLearnerRepository';
export { inMemoryCourseRepository } from './InMemoryCourseRepository';
export { inMemoryLessonRepository } from './InMemoryLessonRepository';

let sharedDemoLearnerRepo: InMemoryLearnerRepository | null = null;

export function getDemoLearnerRepository(): InMemoryLearnerRepository {
  if (!sharedDemoLearnerRepo) {
    sharedDemoLearnerRepo = new InMemoryLearnerRepository(
      typeof window === 'undefined' ? undefined : () => window.sessionStorage,
    );
  }
  return sharedDemoLearnerRepo;
}

registerSessionResetHandler(() => {
  sharedDemoLearnerRepo = null;
  inMemoryLessonRepository.clearRuntimeCache();
  try {
    globalThis.sessionStorage?.removeItem('bilimyol_demo_progress');
  } catch { /* Ignore storage errors during logout cleanup. */ }
});
