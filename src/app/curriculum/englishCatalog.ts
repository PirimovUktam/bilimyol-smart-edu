export { ENGLISH_FLASHCARD_SRS_META } from '@/data/datasources/english/flashcardSrsMeta';
export { ENGLISH_CEFR_LEVELS } from '@/data/datasources/english/curriculum';

export type EnglishFlashcardDeckModule = typeof import('@/data/datasources/english/flashcards');

export function loadEnglishFlashcardDeck(): Promise<EnglishFlashcardDeckModule> {
  return import('@/data/datasources/english/flashcards');
}
