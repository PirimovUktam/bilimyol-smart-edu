import type { Lesson } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';
import { normalizeUzbekData, updatedCourseText } from '@/core/locales/uzbekAlphabet';
import type { PlanLesson } from '@/domain/personalization/studyPlan';

export interface DemoFoundationPlanMeta extends PlanLesson {
  courseId: string;
}

/**
 * Lightweight, zero-answer-key metadata for foundation lessons that sit before
 * the roadmap index (used by Onboarding/Roadmap study-plan previews in Demo
 * mode where non-starter full lesson bodies are intentionally stripped).
 */
export const DEMO_FOUNDATION_PLAN_META: Readonly<Record<string, DemoFoundationPlanMeta>> = {
  lesson_math_starter: {
    id: 'lesson_math_starter',
    courseId: 'course_math_01',
    skillId: 'skill_math_addition',
    title: updatedCourseText('Qöşiş va ayirişdan boşlaymiz', 'course_math_01'),
    titleRu: 'Начинаем со сложения и вычитания',
    estimatedMinutes: 5,
  },
  lesson_math_foundation_02: {
    id: 'lesson_math_foundation_02',
    courseId: 'course_math_01',
    skillId: 'skill_math_multiplication',
    title: updatedCourseText('Teng guruhlar va köpaytiriş', 'course_math_01'),
    titleRu: 'Равные группы и умножение',
    estimatedMinutes: 5,
  },
  lesson_eng_starter: {
    id: 'lesson_eng_starter',
    courseId: 'course_eng_01',
    skillId: 'skill_eng_vocab',
    title: updatedCourseText('Birinçi inglizça sözlar', 'course_eng_01'),
    titleRu: 'Первые английские слова',
    estimatedMinutes: 5,
  },
  lesson_eng_foundation_02: {
    id: 'lesson_eng_foundation_02',
    courseId: 'course_eng_01',
    skillId: 'skill_eng_grammar',
    title: updatedCourseText('Men, siz va oddiy gaplar', 'course_eng_01'),
    titleRu: 'Личные местоимения и глагол «to be»',
    estimatedMinutes: 5,
  },
  lesson_logic_starter: {
    id: 'lesson_logic_starter',
    courseId: 'course_logic',
    skillId: 'skill_logic_puzzles',
    title: updatedCourseText('Rost va yolğon gaplar', 'course_logic'),
    titleRu: 'Истинные и ложные высказывания',
    estimatedMinutes: 5,
  },
  lesson_logic_foundation_02: {
    id: 'lesson_logic_foundation_02',
    courseId: 'course_logic',
    skillId: 'skill_logic_puzzles',
    title: updatedCourseText('Mulohazani inkor qiliş', 'course_logic'),
    titleRu: 'Отрицание высказывания',
    estimatedMinutes: 5,
  },
};

export function getDemoFoundationPlanLesson(
  courseId: string,
  lessonId: string,
): PlanLesson | null {
  const entry = DEMO_FOUNDATION_PLAN_META[lessonId];
  if (!entry || entry.courseId !== courseId || entry.estimatedMinutes <= 0) {
    return null;
  }
  return entry;
}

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
      return import('../../../content/demo/starter-turkish.json').then((m) => {
        const lesson = normalizeUzbekData((m.default ?? m) as unknown as Lesson, 'course_turkish_01');
        const fixSardorSpeaker = (text: string) =>
          text
            .replace(/Ahmet: Merhaba Emel! Hoş bulduk\. Ben Sardor\./g, 'Sardor: Merhaba Emel! Hoş bulduk. Ben Sardor.')
            .replace(/Ahmet: Ben de iyiyim, sağ olun\./g, 'Sardor: Ben de iyiyim, sağ olun.');
        return {
          ...lesson,
          steps: lesson.steps.map((step) => ({
            ...step,
            content: fixSardorSpeaker(step.content),
            ...(typeof step.contentRu === 'string' ? { contentRu: fixSardorSpeaker(step.contentRu) } : {}),
            ...(step.media && 'transcript' in step.media && typeof step.media.transcript === 'string'
              ? { media: { ...step.media, transcript: fixSardorSpeaker(step.media.transcript) } }
              : {}),
          })),
        };
      });
    default:
      return Promise.resolve(null);
  }
}

export async function loadDemoStarterLessonById(lessonId: string): Promise<Lesson | null> {
  if (!DEMO_STARTER_LESSON_IDS.has(lessonId)) return null;
  if (!starterCache.has(lessonId)) {
    const pending = loadStarterJson(lessonId).catch((error) => {
      if (starterCache.get(lessonId) === pending) {
        starterCache.delete(lessonId);
      }
      throw error;
    });
    starterCache.set(lessonId, pending);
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
