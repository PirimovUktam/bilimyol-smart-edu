import type { CefrLevelId } from '@/domain/entities/Question';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';
import type { TurkishFlashcardEntry } from './turkishFlashcards';

const flashcardChunkLoaders = import.meta.glob<{ default: TurkishFlashcardEntry[] }>(
  '../../../content/turkish/chunks/flashcards_*.json',
);

const loadedFlashcardsByLevel = new Map<string, Promise<TurkishFlashcardEntry[]>>();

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
        const pending = loader()
          .then((mod) =>
            normalizeUzbekData(
              ((mod.default ?? mod) as unknown as TurkishFlashcardEntry[]) ?? [],
              'course_turkish_01',
            ),
          )
          .catch((error) => {
            if (loadedFlashcardsByLevel.get(lvl) === pending) {
              loadedFlashcardsByLevel.delete(lvl);
            }
            throw error;
          });
        loadedFlashcardsByLevel.set(lvl, pending);
      }
      return loadedFlashcardsByLevel.get(lvl)!;
    }),
  );

  return parts.flat();
}
