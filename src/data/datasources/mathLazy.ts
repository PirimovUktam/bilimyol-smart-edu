import type { Lesson, LessonStep } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { Question } from '@/domain/entities/Question';
import { permuteQuestionOptions } from '@/core/utils/questionOptionOrder';
import { registerQuestionAnswerKey } from '@/core/runtime/questionAnswerKeys';
import { updatedCourseText } from '@/core/locales/uzbekAlphabet';
import { MATH_LESSON_TO_MODULE, MATH_SKILL_TO_FIRST_LESSON } from './mathCatalog';
import { loadMathRoadmapIndex } from './roadmapIndexes';

interface RawMathModulePayload {
  lessons: Array<Record<string, unknown>>;
  roadmap: Array<Record<string, unknown>>;
}

const mathModuleLoaders = import.meta.glob<{ default: RawMathModulePayload }>(
  '../../../content/math/published*.json',
);

const moduleKeyForNumber = (moduleNum: number): string =>
  moduleNum === 1
    ? '../../../content/math/published.json'
    : `../../../content/math/published-module-${String(moduleNum).padStart(2, '0')}.json`;

const loadedModules = new Map<number, Promise<{ lessons: Record<string, Lesson>; roadmap: LearningPathNode[] }>>();

function normalizeMathQuestion(raw: Record<string, unknown>, courseId: string, skillId: string): Question {
  const options = Array.isArray(raw.options)
    ? raw.options.map((opt) => updatedCourseText(String(opt), courseId))
    : [];
  const optionsRu = Array.isArray(raw.optionsRu)
    ? raw.optionsRu.map((opt) => String(opt))
    : undefined;
  const baseQuestion: Question = {
    id: String(raw.id ?? ''),
    courseId,
    skillId,
    text: updatedCourseText(String(raw.text ?? ''), courseId),
    ...(typeof raw.textRu === 'string' ? { textRu: raw.textRu } : {}),
    options,
    ...(optionsRu && optionsRu.length === options.length ? { optionsRu } : {}),
    correctIndex: typeof raw.correctIndex === 'number' ? raw.correctIndex : 0,
    difficulty: (raw.difficulty === 'easy' || raw.difficulty === 'medium' || raw.difficulty === 'hard')
      ? raw.difficulty
      : 'easy',
    explanation: updatedCourseText(String(raw.explanation ?? ''), courseId),
    ...(typeof raw.explanationRu === 'string' ? { explanationRu: raw.explanationRu } : {}),
  };
  const permuted = permuteQuestionOptions(baseQuestion);
  registerQuestionAnswerKey(permuted);
  return permuted;
}

function normalizeMathLesson(raw: Record<string, unknown>): Lesson {
  const courseId = String(raw.courseId ?? 'course_math_01');
  const skillId = String(raw.skillId ?? 'skill_math_algebra');
  const rawSteps = Array.isArray(raw.steps) ? (raw.steps as Array<Record<string, unknown>>) : [];
  const steps: LessonStep[] = rawSteps.map((step, idx) => {
    const rawQ = step.interactiveQuestion as Record<string, unknown> | undefined;
    return {
      id: String(step.id ?? `${raw.id}_step_${idx + 1}`),
      stepNumber: typeof step.stepNumber === 'number' ? step.stepNumber : idx + 1,
      type: (step.type as LessonStep['type']) ?? 'concept',
      title: updatedCourseText(String(step.title ?? ''), courseId),
      ...(typeof step.titleRu === 'string' ? { titleRu: step.titleRu } : {}),
      ...(typeof step.subtitle === 'string' ? { subtitle: updatedCourseText(step.subtitle, courseId) } : {}),
      ...(typeof step.subtitleRu === 'string' ? { subtitleRu: step.subtitleRu } : {}),
      content: updatedCourseText(String(step.content ?? ''), courseId),
      ...(typeof step.contentRu === 'string' ? { contentRu: step.contentRu } : {}),
      ...(step.masteryCheckpoint === 'application' || step.masteryCheckpoint === 'retrieval'
        ? { masteryCheckpoint: step.masteryCheckpoint }
        : {}),
      ...(rawQ ? { interactiveQuestion: normalizeMathQuestion(rawQ, courseId, skillId) } : {}),
    };
  });

  const interactiveQuestions = steps
    .map((step) => step.interactiveQuestion)
    .filter((q): q is Question => Boolean(q));
  const rawReinf = raw.reinforcementExercise as Record<string, unknown> | undefined;
  const reinforcementExercise = rawReinf
    ? normalizeMathQuestion(rawReinf, courseId, skillId)
    : interactiveQuestions[interactiveQuestions.length - 1] ?? {
        id: `q_reinf_${String(raw.id)}`,
        courseId,
        skillId,
        text: updatedCourseText(String(raw.title ?? 'Matematika'), courseId),
        options: ['Ha', 'Yöq'],
        correctIndex: 0,
        difficulty: 'easy',
        explanation: 'Asosiy qoidani qayta tekşiring.',
      };

  const translationSource =
    raw.translationSource === 'ai' || raw.translationSource === 'human'
      ? raw.translationSource
      : undefined;

  return {
    id: String(raw.id),
    courseId,
    skillId,
    title: updatedCourseText(String(raw.title ?? ''), courseId),
    ...(typeof raw.titleRu === 'string' ? { titleRu: raw.titleRu } : {}),
    estimatedMinutes: typeof raw.estimatedMinutes === 'number' ? raw.estimatedMinutes : 9,
    summary: updatedCourseText(String(raw.summary ?? ''), courseId),
    ...(typeof raw.summaryRu === 'string' ? { summaryRu: raw.summaryRu } : {}),
    ...(translationSource ? { translationSource } : {}),
    steps,
    reinforcementExercise,
  };
}

function normalizeMathNode(raw: Record<string, unknown>): LearningPathNode {
  const courseId = String(raw.courseId ?? 'course_math_01');
  return {
    id: String(raw.id),
    courseId,
    skillId: String(raw.skillId ?? 'skill_math_algebra'),
    title: updatedCourseText(String(raw.title ?? ''), courseId),
    ...(typeof raw.titleRu === 'string' ? { titleRu: raw.titleRu } : {}),
    description: updatedCourseText(String(raw.description ?? ''), courseId),
    ...(typeof raw.descriptionRu === 'string' ? { descriptionRu: raw.descriptionRu } : {}),
    prerequisites: Array.isArray(raw.prerequisites)
      ? raw.prerequisites.filter((item): item is string => typeof item === 'string')
      : [],
    requiredScore: typeof raw.requiredScore === 'number' ? raw.requiredScore : 80,
    status: 'available',
    isReinforcement: false,
    targetLessonId: typeof raw.targetLessonId === 'string' ? raw.targetLessonId : undefined,
    estimatedMinutes: typeof raw.estimatedMinutes === 'number' ? raw.estimatedMinutes : 9,
    order: typeof raw.order === 'number' ? raw.order : 100,
  };
}

export async function loadMathModule(
  moduleNum: number,
): Promise<{ lessons: Record<string, Lesson>; roadmap: LearningPathNode[] }> {
  if (!loadedModules.has(moduleNum)) {
    const key = moduleKeyForNumber(moduleNum);
    const loader = mathModuleLoaders[key];
    if (!loader) {
      return { lessons: {}, roadmap: [] };
    }
    const pending = loader()
      .then((mod) => {
        const payload = (mod.default ?? mod) as unknown as RawMathModulePayload;
        const lessons = Object.fromEntries(
          (payload.lessons ?? []).map((item) => {
            const normalized = normalizeMathLesson(item);
            return [normalized.id, normalized];
          }),
        );
        const roadmap = (payload.roadmap ?? []).map(normalizeMathNode);
        return { lessons, roadmap };
      })
      .catch((error) => {
        if (loadedModules.get(moduleNum) === pending) {
          loadedModules.delete(moduleNum);
        }
        throw error;
      });
    loadedModules.set(moduleNum, pending);
  }
  return loadedModules.get(moduleNum)!;
}

export async function loadMathLessonById(lessonId: string): Promise<Lesson | null> {
  const moduleNum = MATH_LESSON_TO_MODULE[lessonId];
  if (!moduleNum) return null;
  const mod = await loadMathModule(moduleNum);
  return mod.lessons[lessonId] ?? null;
}

export async function loadMathLessonBySkill(skillId: string): Promise<Lesson | null> {
  const firstLessonId = MATH_SKILL_TO_FIRST_LESSON[skillId];
  if (!firstLessonId) return null;
  return loadMathLessonById(firstLessonId);
}

export async function loadMathRoadmap(): Promise<LearningPathNode[]> {
  return loadMathRoadmapIndex();
}
