import flashcardsJson from '../../../content/turkish/flashcards.json';
import type { LessonFlashcard } from '@/domain/entities/Lesson';
import type { CefrLevelId } from '@/domain/entities/Question';

export interface TurkishFlashcardEntry {
  lessonId: string;
  moduleId: string;
  cefrLevel: CefrLevelId;
  card: LessonFlashcard;
}

export const TURKISH_ALL_FLASHCARD_ENTRIES: TurkishFlashcardEntry[] =
  flashcardsJson as unknown as TurkishFlashcardEntry[];
