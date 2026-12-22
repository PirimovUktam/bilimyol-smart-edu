import type { Lesson } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { CefrLevelId, Question } from '@/domain/entities/Question';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';
import type { TurkishFlashcardEntry } from './turkishFlashcards';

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

const flashcardChunkLoaders = import.meta.glob<{ default: TurkishFlashcardEntry[] }>(
  '../../../content/turkish/chunks/flashcards_*.json',
);

let roadmapIndexPromise: Promise<TurkishRoadmapIndexPayload> | null = null;
let questionIndexPromise: Promise<Record<string, string>> | null = null;
const loadedChunkLessons = new Map<string, Promise<Record<string, Lesson>>>();
const loadedFlashcardsByLevel = new Map<string, Promise<TurkishFlashcardEntry[]>>();

export async function loadTurkishRoadmapIndex(): Promise<TurkishRoadmapIndexPayload> {
  if (!roadmapIndexPromise) {
    roadmapIndexPromise = import('../../../content/turkish/roadmap-index.json').then(
      (mod) => mod.default as unknown as TurkishRoadmapIndexPayload,
    );
  }
  return roadmapIndexPromise;
}

export async function loadTurkishRoadmap(): Promise<LearningPathNode[]> {
  const index = await loadTurkishRoadmapIndex();
  return normalizeUzbekData(index.roadmap, 'course_turkish_01');
}

async function loadTurkishQuestionIndex(): Promise<Record<string, string>> {
  if (!questionIndexPromise) {
    questionIndexPromise = import('../../../content/turkish/question-index.json').then(
      (mod) => mod.default as unknown as Record<string, string>,
    );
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
    loadedChunkLessons.set(
      chunkId,
      loader().then((mod) => {
        const payload = (mod.default ?? mod) as unknown as TurkishModuleChunkPayload;
        return Object.fromEntries(
          (payload.lessons ?? []).map((lesson) => [
            lesson.id,
            normalizeUzbekData(lesson, 'course_turkish_01'),
          ]),
        );
      }),
    );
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

export function inferTurkishCefrLevelFromLessonId(lessonId?: string | null): CefrLevelId {
  if (!lessonId) return 'A1';
  if (lessonId.includes('_c2_')) return 'C2';
  if (lessonId.includes('_c1_') || lessonId.includes('_tys_')) return 'C1';
  if (lessonId.includes('_b2_')) return 'B2';
  if (lessonId.includes('_b1_')) return 'B1';
  if (lessonId.includes('_a2_')) return 'A2';
  return 'A1';
}

export async function loadTurkishFlashcardsForLevels(
  levels: readonly CefrLevelId[],
): Promise<TurkishFlashcardEntry[]> {
  const uniqueLevels = Array.from(
    new Set(
      levels.map((lvl) => (lvl === 'Pre-A1' ? 'A1' : lvl)),
    ),
  );
  if (uniqueLevels.length === 0) return [];

  const parts = await Promise.all(
    uniqueLevels.map((lvl) => {
      if (!loadedFlashcardsByLevel.has(lvl)) {
        const key = `../../../content/turkish/chunks/flashcards_${lvl}.json`;
        const loader = flashcardChunkLoaders[key];
        if (!loader) {
          return Promise.resolve([] as TurkishFlashcardEntry[]);
        }
        loadedFlashcardsByLevel.set(
          lvl,
          loader().then((mod) =>
            normalizeUzbekData(
              ((mod.default ?? mod) as unknown as TurkishFlashcardEntry[]) ?? [],
              'course_turkish_01',
            ),
          ),
        );
      }
      return loadedFlashcardsByLevel.get(lvl)!;
    }),
  );

  return parts.flat();
}
