import type { Course } from '@/domain/entities/Course';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { InitialLevel } from '@/core/types/common';
import { isRemoteMathMasteryRuntimeEnabled } from './learningRuntime';

export const MATH_MASTERY_COURSE = 'course_math_01';

export interface LearningStartOptions {
  isRemoteMathMastery?: boolean;
}

export function usesMathMastery(
  courseId: string | undefined,
  options?: LearningStartOptions,
): boolean {
  const remoteEnabled = options?.isRemoteMathMastery ?? isRemoteMathMasteryRuntimeEnabled();
  return courseId === MATH_MASTERY_COURSE && remoteEnabled;
}

export function hasStartedCourse(course: Course, profile: LearnerProfile | null): boolean {
  if (!profile) return false;
  return Boolean(profile.courseLevels?.[course.id]) ||
    profile.placementScoreByCourse?.[course.id] !== undefined ||
    Boolean(profile.placementCefrByCourse?.[course.id]) ||
    Object.keys(profile.scoresByCourse[course.id] ?? {}).length > 0 ||
    course.lessons.some((id) => profile.completedLessonIds.includes(id));
}

export function foundationLessons(course: Course): string[] {
  if (course.foundationLessonIds?.length) return course.foundationLessonIds;
  return course.starterLessonId ? [course.starterLessonId] : [];
}

export function pendingFoundationLesson(
  course: Course | null,
  profile: LearnerProfile | null,
  options?: LearningStartOptions,
): string | null {
  return (
    pendingFoundationLessons(
      course,
      profile,
      course ? profile?.courseLevels?.[course.id] : undefined,
      options,
    )[0] ?? null
  );
}

export function pendingFoundationLessons(
  course: Course | null,
  profile: LearnerProfile | null,
  level?: InitialLevel | null,
  options?: LearningStartOptions,
): string[] {
  if (!course || usesMathMastery(course.id, options) || level !== 'beginner') {
    return [];
  }
  const placedCefr = profile?.placementCefrByCourse?.[course.id];
  if (placedCefr && placedCefr !== 'Pre-A1') return [];
  return foundationLessons(course).filter((id) => !profile?.completedLessonIds.includes(id));
}
