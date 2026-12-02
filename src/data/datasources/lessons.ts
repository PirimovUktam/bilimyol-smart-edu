import { Lesson } from '@/domain/entities/Lesson';
import { ENGLISH_ALL_LESSONS } from './english';
import { STEM_LESSONS, permuteLessonMap } from './stemLessons';

export const SEED_LESSONS: Record<string, Lesson> = {
  ...STEM_LESSONS,
  ...permuteLessonMap(ENGLISH_ALL_LESSONS),
};
