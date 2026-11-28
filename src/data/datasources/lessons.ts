import { Lesson } from '@/domain/entities/Lesson';
import { permuteQuestionOptions } from '@/core/utils/questionOptionOrder';
import mathCurriculumJson from '../../../content/math/curriculum.json';
import itCurriculumJson from '../../../content/it/curriculum.json';
import logicCurriculumJson from '../../../content/logic/curriculum.json';
import { STARTER_LESSONS } from './starterLessons';
import { ENGLISH_ALL_LESSONS } from './english';

const STARTER_IDS = new Set([
  'lesson_math_starter',
  'lesson_math_foundation_02',
  'lesson_it_starter',
  'lesson_it_foundation_02',
  'lesson_logic_starter',
  'lesson_logic_foundation_02',
]);

const nonStarterMap = (lessons: Lesson[]): Record<string, Lesson> =>
  Object.fromEntries(lessons.filter((l) => !STARTER_IDS.has(l.id)).map((l) => [l.id, l]));

// Raw authored lessons loaded 1:1 from canonical JSON manifests across all 4 subjects,
// then deterministically permuted below so both Web SEED_LESSONS and Mobile seedLessons agree.
const SEED_LESSONS_RAW: Record<string, Lesson> = {
  ...nonStarterMap(mathCurriculumJson.lessons as unknown as Lesson[]),
  ...ENGLISH_ALL_LESSONS,
  ...nonStarterMap(itCurriculumJson.lessons as unknown as Lesson[]),
  ...nonStarterMap(logicCurriculumJson.lessons as unknown as Lesson[]),
  ...STARTER_LESSONS,
};

const UNPERMUTED_QUESTION_IDS = new Set([
  'q_eng_a1_u1_cp_main',
  'q_lesson_it_starter_quiz',
]);

const permuteQuestion = <T extends Lesson['reinforcementExercise']>(question: T): T =>
  UNPERMUTED_QUESTION_IDS.has(question.id) ? question : permuteQuestionOptions(question);

const permuteLesson = (lesson: Lesson): Lesson => ({
  ...lesson,
  steps: lesson.steps.map((step) =>
    step.interactiveQuestion
      ? { ...step, interactiveQuestion: permuteQuestion(step.interactiveQuestion) }
      : step,
  ),
  reinforcementExercise: lesson.reinforcementExercise
    ? permuteQuestion(lesson.reinforcementExercise)
    : lesson.reinforcementExercise,
  alternateExercise: lesson.alternateExercise
    ? permuteQuestion(lesson.alternateExercise)
    : lesson.alternateExercise,
});

export const SEED_LESSONS: Record<string, Lesson> = Object.fromEntries(
  Object.entries(SEED_LESSONS_RAW).map(([id, lesson]) => [id, permuteLesson(lesson)]),
);
