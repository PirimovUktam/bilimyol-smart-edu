import type { Lesson } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { CefrLevelId, Question } from '@/domain/entities/Question';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';
export {
  inferTurkishCefrLevelFromLessonId,
  loadTurkishFlashcardsForLevels,
} from './turkishFlashcardsLazy';

interface TurkishRoadmapIndexPayload {
  roadmap: LearningPathNode[];
  lessonToChunk: Record<string, string>;
  skillFirstLesson: Record<string, string>;
}

interface TurkishModuleChunkPayload {
  chunkId: string;
  moduleId: string;
  cefrLevel: CefrLevelId;
  lessons: Lesson[];
}

const moduleChunkLoaders = import.meta.glob<{ default: TurkishModuleChunkPayload }>(
  '../../../content/turkish/chunks/module_*.json',
);

let roadmapIndexPromise: Promise<TurkishRoadmapIndexPayload> | null = null;
let questionIndexPromise: Promise<Record<string, string>> | null = null;
const loadedChunkLessons = new Map<string, Promise<Record<string, Lesson>>>();

export async function loadTurkishRoadmapIndex(): Promise<TurkishRoadmapIndexPayload> {
  if (!roadmapIndexPromise) {
    const pending = import('../../../content/turkish/roadmap-index.json')
      .then((mod) => mod.default as unknown as TurkishRoadmapIndexPayload)
      .catch((error) => {
        if (roadmapIndexPromise === pending) {
          roadmapIndexPromise = null;
        }
        throw error;
      });
    roadmapIndexPromise = pending;
  }
  return roadmapIndexPromise;
}

export async function loadTurkishRoadmap(): Promise<LearningPathNode[]> {
  const index = await loadTurkishRoadmapIndex();
  return normalizeUzbekData(index.roadmap, 'course_turkish_01');
}

async function loadTurkishQuestionIndex(): Promise<Record<string, string>> {
  if (!questionIndexPromise) {
    const pending = import('../../../content/turkish/question-index.json')
      .then((mod) => mod.default as unknown as Record<string, string>)
      .catch((error) => {
        if (questionIndexPromise === pending) {
          questionIndexPromise = null;
        }
        throw error;
      });
    questionIndexPromise = pending;
  }
  return questionIndexPromise;
}

export async function loadTurkishModuleChunk(chunkId: string): Promise<Record<string, Lesson>> {
  if (!loadedChunkLessons.has(chunkId)) {
    const key = `../../../content/turkish/chunks/module_${chunkId}.json`;
    const loader = moduleChunkLoaders[key];
    if (!loader) {
      return {};
    }
    const pending = loader()
      .then((mod) => {
        const payload = (mod.default ?? mod) as unknown as TurkishModuleChunkPayload;
        return Object.fromEntries(
          (payload.lessons ?? []).map((lesson) => [
            lesson.id,
            normalizeUzbekData(lesson, 'course_turkish_01'),
          ]),
        );
      })
      .catch((error) => {
        if (loadedChunkLessons.get(chunkId) === pending) {
          loadedChunkLessons.delete(chunkId);
        }
        throw error;
      });
    loadedChunkLessons.set(chunkId, pending);
  }
  return loadedChunkLessons.get(chunkId)!;
}

export async function loadTurkishLessonById(lessonId: string): Promise<Lesson | null> {
  const index = await loadTurkishRoadmapIndex();
  const chunkId = index.lessonToChunk[lessonId];
  if (!chunkId) return null;
  const chunkLessons = await loadTurkishModuleChunk(chunkId);
  return chunkLessons[lessonId] ?? null;
}

export async function loadTurkishLessonBySkill(skillId: string): Promise<Lesson | null> {
  const index = await loadTurkishRoadmapIndex();
  const firstLessonId = index.skillFirstLesson[skillId];
  if (!firstLessonId) return null;
  return loadTurkishLessonById(firstLessonId);
}

export async function loadTurkishQuestionById(questionId: string): Promise<Question | undefined> {
  const qIndex = await loadTurkishQuestionIndex();
  const chunkId = qIndex[questionId];
  if (!chunkId) return undefined;
  const chunkLessons = await loadTurkishModuleChunk(chunkId);
  for (const lesson of Object.values(chunkLessons)) {
    if (lesson.reinforcementExercise?.id === questionId) {
      return lesson.reinforcementExercise;
    }
    const found = lesson.steps.find((step) => step.interactiveQuestion?.id === questionId)?.interactiveQuestion;
    if (found) return found;
  }
  return undefined;
}
