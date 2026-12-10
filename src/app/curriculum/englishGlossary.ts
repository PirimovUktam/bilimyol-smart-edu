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

export const MAX_RAW_DICTIONARY_INPUT_LENGTH = 160;

const EDGE_TRIM_CHARS = new Set([
  ' ',
  '\t',
  '\n',
  '\r',
  '\u00a0',
  '.',
  ',',
  '!',
  '?',
  ';',
  ':',
  '"',
  '\u201c',
  '\u201d',
  '(',
  ')',
]);

/**
 * Normalizes a dictionary word or short English phrase in strict linear `O(n)`
 * time (no regex edge backtracking) while trimming alternating whitespace and
 * boundary punctuation (e.g. `"? What’s your name ?"` -> `"what's your name"`).
 */
export function normalizeDictionaryPhrase(value: string): string {
  if (value.length > MAX_RAW_DICTIONARY_INPUT_LENGTH) return '';
  let start = 0;
  let end = value.length;
  while (start < end && EDGE_TRIM_CHARS.has(value[start]!)) start += 1;
  while (end > start && EDGE_TRIM_CHARS.has(value[end - 1]!)) end -= 1;
  if (start >= end) return '';
  return value
    .slice(start, end)
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Lazy-loads the local English A1–B1 flashcard catalog via the `app/` boundary
 * so `features/dictionary` respects Clean Architecture (`zero features -> data`
 * imports) and keeps the initial Web bundle unaffected (`FIX-P3-01`).
 *
 * Single-word queries require an exact normalized flashcard match so standalone
 * words (e.g. `"go"`, `"left"`) are not hijacked by multi-word phrases and still
 * fall through to the online dictionary API.
 */
export async function lookupLocalEnglishGlossary(
  normalizedQuery: string,
  language: 'uz' | 'ru',
): Promise<LocalGlossaryMatch | null> {
  const { ENGLISH_ALL_FLASHCARD_ENTRIES } = await import('@/data/datasources/english/flashcards');
  const allowPartialPhraseMatch = normalizedQuery.includes(' ');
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
      allowPartialPhraseMatch &&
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
