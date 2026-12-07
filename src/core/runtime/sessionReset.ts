import type { LearningPath } from '@/domain/entities/LearningPathNode';

export const ACTIVE_COURSE_STORAGE_KEY = 'bilimyol_active_course_id';

export interface LearnerIdentityUpdate {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl?: string;
}

export interface TrackedLessonSnapshot {
  id: string;
  courseId: string;
  isDeterministicFallback?: boolean;
}

const sessionResetHandlers = new Set<() => void>();
const courseInvalidationHandlers = new Set<() => void>();
const learnerIdentitySyncHandlers = new Set<(identity: LearnerIdentityUpdate) => void>();
const sessionHeartbeatHandlers = new Set<(heartbeatPayload?: unknown) => void>();
const trackedLessonListeners = new Set<() => void>();

let trackedLessonSnapshot: TrackedLessonSnapshot | null = null;
let cachedRoadmapSnapshot: LearningPath | null = null;

export function registerSessionResetHandler(handler: () => void): () => void {
  sessionResetHandlers.add(handler);
  return () => {
    sessionResetHandlers.delete(handler);
  };
}

export function resetAllSessionStores(): void {
  cachedRoadmapSnapshot = null;
  setActiveTrackedLessonSnapshot(null);
  for (const handler of sessionResetHandlers) {
    try {
      handler();
    } catch (error) {
      console.warn('Session reset handler failed:', error);
    }
  }
}

export function registerCourseInvalidationHandler(handler: () => void): () => void {
  courseInvalidationHandlers.add(handler);
  return () => {
    courseInvalidationHandlers.delete(handler);
  };
}

export function invalidateCourseScopedStores(): void {
  cachedRoadmapSnapshot = null;
  setActiveTrackedLessonSnapshot(null);
  for (const handler of courseInvalidationHandlers) {
    try {
      handler();
    } catch (error) {
      console.warn('Course invalidation handler failed:', error);
    }
  }
}

export function registerLearnerIdentitySyncHandler(
  handler: (identity: LearnerIdentityUpdate) => void,
): () => void {
  learnerIdentitySyncHandlers.add(handler);
  return () => {
    learnerIdentitySyncHandlers.delete(handler);
  };
}

export function notifyLearnerIdentityUpdated(identity: LearnerIdentityUpdate): void {
  for (const handler of learnerIdentitySyncHandlers) {
    try {
      handler(identity);
    } catch (error) {
      console.warn('Learner identity sync handler failed:', error);
    }
  }
}

export function registerSessionHeartbeatHandler(
  handler: (heartbeatPayload?: unknown) => void,
): () => void {
  sessionHeartbeatHandlers.add(handler);
  return () => {
    sessionHeartbeatHandlers.delete(handler);
  };
}

export function notifySessionHeartbeatCompleted(heartbeatPayload?: unknown): void {
  for (const handler of sessionHeartbeatHandlers) {
    try {
      handler(heartbeatPayload);
    } catch (error) {
      console.warn('Session heartbeat handler failed:', error);
    }
  }
}

export function setActiveTrackedLessonSnapshot(next: TrackedLessonSnapshot | null): void {
  if (
    trackedLessonSnapshot?.id === next?.id &&
    trackedLessonSnapshot?.courseId === next?.courseId &&
    trackedLessonSnapshot?.isDeterministicFallback === next?.isDeterministicFallback
  ) {
    return;
  }
  trackedLessonSnapshot = next;
  for (const listener of trackedLessonListeners) {
    listener();
  }
}

export function getActiveTrackedLessonSnapshot(): TrackedLessonSnapshot | null {
  return trackedLessonSnapshot;
}

export function subscribeActiveTrackedLesson(listener: () => void): () => void {
  trackedLessonListeners.add(listener);
  return () => {
    trackedLessonListeners.delete(listener);
  };
}

export function setCachedRoadmapSnapshot(roadmap: LearningPath | null): void {
  cachedRoadmapSnapshot = roadmap;
}

export function getCachedRoadmapSnapshot(): LearningPath | null {
  return cachedRoadmapSnapshot;
}
