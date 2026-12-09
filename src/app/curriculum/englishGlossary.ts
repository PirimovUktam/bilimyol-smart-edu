export interface LocalGlossaryDefinition {
  partOfSpeech: string;
  definition: string;
  secondaryDefinition?: string;
  example?: string;
  exampleTranslation?: string;
}

export interface LocalGlossaryMatch {
  word: string;
  phonetic?: string;
  definitions: LocalGlossaryDefinition[];
}

export function normalizeDictionaryPhrase(value: string): string {
  return value
    .replace(/[\u2018\u2019`]/g, "'")
    .trim()
    .replace(/^[.,!?;:]+|[.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Lazy-loads the local English A1–B1 flashcard catalog via the `app/` boundary
 * so `features/dictionary` respects Clean Architecture (`zero features -> data`
 * imports) and keeps the initial Web bundle unaffected (`FIX-P3-01`).
 */
export async function lookupLocalEnglishGlossary(
  normalizedQuery: string,
  language: 'uz' | 'ru',
): Promise<LocalGlossaryMatch | null> {
  const { ENGLISH_ALL_FLASHCARD_ENTRIES } = await import('@/data/datasources/english/flashcards');
  const exact = [];
  const partial = [];
  const seen = new Set<string>();

  for (const item of ENGLISH_ALL_FLASHCARD_ENTRIES) {
    const normalizedFront = normalizeDictionaryPhrase(item.card.front);
    if (!normalizedFront || seen.has(normalizedFront)) continue;
    if (normalizedFront === normalizedQuery) {
      seen.add(normalizedFront);
      exact.push(item);
    } else if (
      normalizedQuery.length >= 2 &&
      (normalizedFront.startsWith(`${normalizedQuery} `) ||
        normalizedFront.endsWith(` ${normalizedQuery}`) ||
        normalizedFront.includes(` ${normalizedQuery} `))
    ) {
      seen.add(normalizedFront);
      partial.push(item);
    }
  }

  const matches = (exact.length > 0 ? exact : partial).slice(0, 3);
  if (matches.length === 0) return null;

  const firstCard = matches[0]!.card;
  const definitions: LocalGlossaryDefinition[] = matches.map(({ card }) => {
    const primary = language === 'ru' ? card.backRu : card.backUz;
    const secondary = language === 'ru' ? card.backUz : card.backRu;
    const exampleTranslation = language === 'ru' ? card.exampleRu : card.exampleUz;
    const prefix = exact.length === 0 ? `${card.front} — ` : '';
    return {
      partOfSpeech: [card.partOfSpeech, card.cefrLevel].filter(Boolean).join(' · '),
      definition: `${prefix}${primary}`,
      secondaryDefinition: secondary && secondary !== primary ? secondary : undefined,
      example: card.example || undefined,
      exampleTranslation: exampleTranslation || undefined,
    };
  });

  return {
    word: exact.length === 1 ? firstCard.front : normalizedQuery,
    phonetic: exact.length === 1 ? firstCard.ipa || firstCard.ipaAmE : undefined,
    definitions,
  };
}
