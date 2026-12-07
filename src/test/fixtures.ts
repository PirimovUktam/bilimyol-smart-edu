import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { LearningPath } from '@/domain/entities/LearningPathNode';

/**
 * Typed test fixtures. Every required domain field gets an explicit neutral
 * default so tests stop passing ad-hoc objects with non-existent fields
 * (previously hidden because tests were excluded from `tsc`).
 */
export function makeLearnerProfile(overrides: Partial<LearnerProfile> = {}): LearnerProfile {
  return {
    id: 'learner_test',
    name: 'Test Learner',
    selectedCourseId: 'course_eng_01',
    goal: 'mastery',
    dailyMinutes: 15,
    initialLevel: 'beginner',
    xp: 0,
    streakDays: 0,
    lastActiveDate: '2026-01-01',
    scoresByCourse: {},
    completedLessonIds: [],
    completedNodeIds: [],
    completedReinforcementIds: [],
    createdAt: 0,
    ...overrides,
  };
}

export function makeLearningPath(
  overrides: Partial<LearningPath> & Pick<LearningPath, 'courseId'>,
): LearningPath {
  return {
    id: `path_${overrides.courseId}`,
    title: 'Test path',
    nodes: [],
    activeNodeId: '',
    updatedAt: 0,
    ...overrides,
  };
}
