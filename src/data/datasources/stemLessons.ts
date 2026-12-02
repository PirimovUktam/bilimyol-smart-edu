import { Lesson } from '@/domain/entities/Lesson';
import { permuteQuestionOptions } from '@/core/utils/questionOptionOrder';
import mathCurriculumJson from '../../../content/math/curriculum.json';
import itCurriculumJson from '../../../content/it/curriculum.json';
import logicCurriculumJson from '../../../content/logic/curriculum.json';

const toLessonMap = (lessons: Lesson[]): Record<string, Lesson> =>
  Object.fromEntries(lessons.map((l) => [l.id, l]));

const UNPERMUTED_QUESTION_IDS = new Set([
  'q_eng_a1_u1_cp_main',
  'q_lesson_it_starter_quiz',
]);

export const permuteQuestion = <T extends Lesson['reinforcementExercise']>(question: T): T =>
  UNPERMUTED_QUESTION_IDS.has(question.id) ? question : permuteQuestionOptions(question);

export const permuteLesson = (lesson: Lesson): Lesson => ({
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

export const permuteLessonMap = (raw: Record<string, Lesson>): Record<string, Lesson> =>
  Object.fromEntries(Object.entries(raw).map(([id, lesson]) => [id, permuteLesson(lesson)]));

const STEM_LESSONS_RAW: Record<string, Lesson> = {
  ...toLessonMap(mathCurriculumJson.lessons as unknown as Lesson[]),
  ...toLessonMap(itCurriculumJson.lessons as unknown as Lesson[]),
  ...toLessonMap(logicCurriculumJson.lessons as unknown as Lesson[]),
};

export const STEM_LESSONS: Record<string, Lesson> = permuteLessonMap(STEM_LESSONS_RAW);
