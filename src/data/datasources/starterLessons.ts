import type { Lesson } from '@/domain/entities/Lesson';
import mathCurriculumJson from '../../../content/math/curriculum.json';
import logicPublishedJson from '../../../content/logic/published.json';
import { ENGLISH_A1_LESSONS } from './english/a1';

const mathById = Object.fromEntries(
  (mathCurriculumJson.lessons as unknown as Lesson[]).map((l) => [l.id, l]),
);
const logicById = Object.fromEntries(
  (logicPublishedJson.lessons as unknown as Lesson[]).map((l) => [l.id, l]),
);

export const STARTER_LESSONS: Record<string, Lesson> = {
  lesson_math_starter: mathById['lesson_math_starter'],
  lesson_eng_starter: ENGLISH_A1_LESSONS['lesson_eng_starter'],
  lesson_logic_starter: logicById['lesson_logic_starter'],
  lesson_math_foundation_02: mathById['lesson_math_foundation_02'],
  lesson_eng_foundation_02: ENGLISH_A1_LESSONS['lesson_eng_foundation_02'],
  lesson_logic_foundation_02: logicById['lesson_logic_foundation_02'],
};
