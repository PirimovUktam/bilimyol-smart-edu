import flashcardsJson from '../../../content/physics/flashcards.json';
import type { LessonFlashcard } from '@/domain/entities/Lesson';

export interface PhysicsFlashcardEntry {
  lessonId: string;
  moduleId: string;
  card: LessonFlashcard;
}

export const PHYSICS_ALL_FLASHCARD_ENTRIES: PhysicsFlashcardEntry[] =
  flashcardsJson as unknown as PhysicsFlashcardEntry[];
