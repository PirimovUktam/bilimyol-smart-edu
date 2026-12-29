import type { Lesson } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';

export const DEMO_STARTER_LESSON_BY_COURSE: Readonly<Record<string, string>> = {
  course_math_01: 'lesson_math_starter',
  course_eng_01: 'lesson_eng_starter',
  course_logic: 'lesson_logic_starter',
  course_computer_literacy_01: 'lesson_computer_00_01',
  course_physics_01: 'lesson_phys_01_01',
  course_turkish_01: 'lesson_tr_a1_01',
};

export const DEMO_STARTER_LESSON_IDS = new Set<string>(
  Object.values(DEMO_STARTER_LESSON_BY_COURSE),
);

const starterCache = new Map<string, Promise<Lesson | null>>();

function loadStarterJson(lessonId: string): Promise<Lesson | null> {
  switch (lessonId) {
    case 'lesson_math_starter':
      return import('../../../content/demo/starter-math.json').then((m) =>
        normalizeUzbekData((m.default ?? m) as unknown as Lesson, 'course_math_01'),
      );
    case 'lesson_eng_starter':
      return import('../../../content/demo/starter-english.json').then((m) =>
        normalizeUzbekData((m.default ?? m) as unknown as Lesson, 'course_eng_01'),
      );
    case 'lesson_logic_starter':
      return import('../../../content/demo/starter-logic.json').then((m) =>
        normalizeUzbekData((m.default ?? m) as unknown as Lesson, 'course_logic'),
      );
    case 'lesson_computer_00_01':
      return import('../../../content/demo/starter-computer.json').then((m) =>
        normalizeUzbekData((m.default ?? m) as unknown as Lesson, 'course_computer_literacy_01'),
      );
    case 'lesson_phys_01_01':
      return import('../../../content/demo/starter-physics.json').then((m) =>
        normalizeUzbekData((m.default ?? m) as unknown as Lesson, 'course_physics_01'),
      );
    case 'lesson_tr_a1_01':
      return import('../../../content/demo/starter-turkish.json').then((m) =>
        normalizeUzbekData((m.default ?? m) as unknown as Lesson, 'course_turkish_01'),
      );
    default:
      return Promise.resolve(null);
  }
}

export async function loadDemoStarterLessonById(lessonId: string): Promise<Lesson | null> {
  if (!DEMO_STARTER_LESSON_IDS.has(lessonId)) return null;
  if (!starterCache.has(lessonId)) {
    starterCache.set(lessonId, loadStarterJson(lessonId));
  }
  return starterCache.get(lessonId)!;
}

export async function loadDemoStarterLessonByCourse(courseId: string): Promise<Lesson | null> {
  const starterId = DEMO_STARTER_LESSON_BY_COURSE[courseId];
  return starterId ? loadDemoStarterLessonById(starterId) : null;
}

export function findQuestionInLesson(lesson: Lesson | null | undefined, questionId: string): Question | undefined {
  if (!lesson) return undefined;
  if (lesson.reinforcementExercise?.id === questionId) return lesson.reinforcementExercise;
  if (lesson.alternateExercise?.id === questionId) return lesson.alternateExercise;
  return lesson.steps.find((step) => step.interactiveQuestion?.id === questionId)?.interactiveQuestion;
}
