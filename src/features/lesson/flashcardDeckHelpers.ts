import type { LessonFlashcard } from '@/domain/entities/Lesson';

export function requeueDeckCard(queue: LessonFlashcard[]): LessonFlashcard[] {
  if (queue.length <= 1) return [...queue];
  return [...queue.slice(1), queue[0]];
}

export function markDeckCardRemembered(
  queue: LessonFlashcard[],
  rememberedIds: string[],
): { nextQueue: LessonFlashcard[]; nextRememberedIds: string[] } {
  if (queue.length === 0) {
    return { nextQueue: [], nextRememberedIds: rememberedIds };
  }
  const [current, ...rest] = queue;
  const nextRememberedIds = rememberedIds.includes(current.id)
    ? rememberedIds
    : [...rememberedIds, current.id];
  return { nextQueue: rest, nextRememberedIds };
}
