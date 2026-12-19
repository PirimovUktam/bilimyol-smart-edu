export type TysSectionKey = 'reading' | 'listening' | 'writing' | 'speaking';

export type TysBand = 'C1' | 'B2' | 'below_b2' | 'below_minimum';

export const TYS_OFFICIAL_RULES = {
  sections: {
    reading: { questions: 40, minutes: 60, maxPoints: 25, minPoints: 8 },
    listening: { questions: 30, minutes: 45, maxPoints: 25, minPoints: 6 },
    writing: { tasks: 2, minWords: [125, 200] as const, minutes: 60, maxPoints: 25, minPoints: 16 },
    speaking: { independent: 1, interactive: 7, minutes: 15, maxPoints: 25, minPoints: 16 },
  },
  totalMinutes: 180,
  bands: {
    B2: [46, 69] as const,
    C1: [70, 100] as const,
  },
  sourceNote: 'YEE TYS Uygulama Yönergesi (2026-11-23)',
} as const;

/**
 * Internal BilimYo‘l task point weights inside the 25-point Writing and Speaking sections.
 * Documented as an internal educational assumption (YEE does not publish a fixed linear
 * rubric split and scales official results via Modern Test Theory).
 */
export const TYS_INTERNAL_TASK_POINTS = {
  writingTask1: 10,
  writingTask2: 15,
  speakingIndependent: 10,
  speakingInteractiveTotal: 15,
  speakingInteractiveEach: 15 / 7,
} as const;

export interface TysSectionScores {
  reading: number;
  listening: number;
  writing: number;
  speaking: number;
}

export interface TysSelfAssessedTaskInput {
  words: number;
  minWords?: number;
  checked: number;
  totalCriteria: number;
  points: number;
}

export interface TysResult {
  sectionScores: TysSectionScores;
  total: number;
  failedMinimums: TysSectionKey[];
  band: TysBand;
  isEstimate: true;
  selfAssessedSections: readonly ['writing', 'speaking'];
}

const WORD_CONTENT_REGEX = /[\p{L}\p{N}]/u;

/** Counts whitespace-delimited words, ignoring punctuation-only tokens. */
export function countWords(text: string): number {
  if (!text) return 0;
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && WORD_CONTENT_REGEX.test(token)).length;
}

/**
 * Linear approximate objective section score (not calibrated via official MTT/Rasch).
 * No rounding is performed before threshold checks.
 */
export function scoreObjectiveSection(
  correct: number,
  total: number,
  maxPoints = 25,
): number {
  if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0 || maxPoints <= 0) {
    return 0;
  }
  const safeCorrect = Math.max(0, Math.min(total, correct));
  return (safeCorrect / total) * maxPoints;
}

/**
 * Self-assessed Writing/Speaking task score.
 * If `minWords` is specified and `words < minWords`, the task scores 0.
 */
export function scoreSelfAssessedTask(input: TysSelfAssessedTaskInput): number {
  const { words, minWords, checked, totalCriteria, points } = input;
  if (!Number.isFinite(points) || points <= 0) return 0;
  if (minWords !== undefined && minWords > 0 && (!Number.isFinite(words) || words < minWords)) {
    return 0;
  }
  if (!Number.isFinite(totalCriteria) || totalCriteria <= 0 || !Number.isFinite(checked)) {
    return 0;
  }
  const safeChecked = Math.max(0, Math.min(totalCriteria, checked));
  return points * (safeChecked / totalCriteria);
}

function clampSection(value: number, maxPoints: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(maxPoints, value));
}

/**
 * Computes approximate TYS B2/C1 readiness enforcing all 4 YEE section minimums
 * (Reading >= 8, Listening >= 6, Writing >= 16, Speaking >= 16) before band assignment.
 * Uses unrounded section totals for threshold comparison; round only when formatting UI.
 */
export function computeTysResult(scores: TysSectionScores): TysResult {
  const sectionScores: TysSectionScores = {
    reading: clampSection(scores.reading, TYS_OFFICIAL_RULES.sections.reading.maxPoints),
    listening: clampSection(scores.listening, TYS_OFFICIAL_RULES.sections.listening.maxPoints),
    writing: clampSection(scores.writing, TYS_OFFICIAL_RULES.sections.writing.maxPoints),
    speaking: clampSection(scores.speaking, TYS_OFFICIAL_RULES.sections.speaking.maxPoints),
  };

  const failedMinimums: TysSectionKey[] = [];
  if (sectionScores.reading < TYS_OFFICIAL_RULES.sections.reading.minPoints) {
    failedMinimums.push('reading');
  }
  if (sectionScores.listening < TYS_OFFICIAL_RULES.sections.listening.minPoints) {
    failedMinimums.push('listening');
  }
  if (sectionScores.writing < TYS_OFFICIAL_RULES.sections.writing.minPoints) {
    failedMinimums.push('writing');
  }
  if (sectionScores.speaking < TYS_OFFICIAL_RULES.sections.speaking.minPoints) {
    failedMinimums.push('speaking');
  }

  const total =
    sectionScores.reading +
    sectionScores.listening +
    sectionScores.writing +
    sectionScores.speaking;

  let band: TysBand;
  if (failedMinimums.length > 0) {
    band = 'below_minimum';
  } else if (total >= TYS_OFFICIAL_RULES.bands.C1[0]) {
    band = 'C1';
  } else if (total >= TYS_OFFICIAL_RULES.bands.B2[0]) {
    band = 'B2';
  } else {
    band = 'below_b2';
  }

  return {
    sectionScores,
    total,
    failedMinimums,
    band,
    isEstimate: true,
    selfAssessedSections: ['writing', 'speaking'] as const,
  };
}

export function formatTysScore(value: number): string {
  if (!Number.isFinite(value)) return '0.0';
  return (Math.round(value * 10) / 10).toFixed(1);
}
