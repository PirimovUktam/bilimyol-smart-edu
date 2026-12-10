import logic from '../../../content/logic/published.json';
import { Lesson } from '@/domain/entities/Lesson';
import { ENGLISH_ALL_LESSONS } from './english';
import { STEM_LESSONS, permuteLessonMap } from './stemLessons';

const ACTIVE_MATH_LESSONS: Record<string, Lesson> = Object.fromEntries(
  Object.entries(STEM_LESSONS).filter(([, lesson]) => lesson.courseId === 'course_math_01'),
);

const LOGIC_LESSONS: Record<string, Lesson> = Object.fromEntries(
  (logic.lessons as unknown as Lesson[]).map((lesson) => [lesson.id, lesson]),
);

export const SEED_LESSONS: Record<string, Lesson> = {
  ...ACTIVE_MATH_LESSONS,
  ...permuteLessonMap(ENGLISH_ALL_LESSONS),
  ...permuteLessonMap(LOGIC_LESSONS),
};
