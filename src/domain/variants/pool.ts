import type { Question, QuestionType } from '@/domain/entities/Question';
import { computeQuestionContentHash, sha256Hex } from './contentHash';
import { computeTextJaccard } from './jaccard';
import { createPrng } from './prng';

export type AnswerModeFamily = 'choice' | 'text' | 'word_match' | 'sentence_order' | 'self_assessed';

export const POSITIONAL_OPTION_REF_RE =
  /(\b[A-D]\s*(va|yoki|и|или|and|or)\s*[A-D]\b|yuqoridagilar|yuqoridagilardan|barchasi\s+t[oö‘']|hammasi\s+t[oö‘']|hech\s+(qaysi|biri)|все\s+выше|ни\s+один|all\s+of\s+the\s+above|none\s+of\s+the\s+above|both\s+[A-D])/i;

export function hasPositionalOptionRef(
  options: readonly string[],
  optionsRu?: readonly string[],
): boolean {
  for (const opt of options) {
    if (POSITIONAL_OPTION_REF_RE.test(opt)) return true;
  }
  if (optionsRu) {
    for (const opt of optionsRu) {
      if (POSITIONAL_OPTION_REF_RE.test(opt)) return true;
    }
  }
  return false;
}

export function computePoolShufflePermutation(
  n: number,
  correctIndex: number,
  seed: number,
  avoidIndex: number,
): { perm: number[]; newCorrectIndex: number } {
  const perm = Array.from({ length: n }, (_, i) => i);
  if (n < 2) {
    return { perm, newCorrectIndex: correctIndex };
  }
  const rng = createPrng(seed);
  for (let i = n - 1; i >= 1; i -= 1) {
    const j = rng.randInt(0, i);
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  let newCorrectIndex = perm.indexOf(correctIndex);
  if (newCorrectIndex >= 0 && avoidIndex >= 0 && avoidIndex < n && newCorrectIndex === avoidIndex) {
    const offset = 1 + (rng.next() % (n - 1));
    const swapWith = (newCorrectIndex + offset) % n;
    const tmp = perm[newCorrectIndex];
    perm[newCorrectIndex] = perm[swapWith];
    perm[swapWith] = tmp;
    newCorrectIndex = swapWith;
  }
  return { perm, newCorrectIndex };
}

export function applyPoolChoiceShuffle(
  question: Question,
  seed: number,
  avoidIndex: number,
): { question: Question; correctIndex: number; shuffled: boolean; perm: number[] } {
  const options = question.options ?? [];
  const ci = question.correctIndex ?? -1;
  const qType = question.questionType ?? 'multiple_choice';
  const canShuffle =
    qType === 'multiple_choice' &&
    options.length >= 2 &&
    Number.isInteger(ci) &&
    ci >= 0 &&
    ci < options.length &&
    !(question.dialogueContext && question.dialogueContext.length > 0) &&
    !question.sentenceWithError &&
    !hasPositionalOptionRef(options, question.optionsRu);

  if (!canShuffle) {
    return {
      question,
      correctIndex: ci >= 0 ? ci : 0,
      shuffled: false,
      perm: options.map((_, i) => i),
    };
  }

  const { perm, newCorrectIndex } = computePoolShufflePermutation(
    options.length,
    ci,
    seed,
    avoidIndex,
  );
  const shuffledOptions = perm.map((idx) => options[idx]);
  const shuffledOptionsRu =
    Array.isArray(question.optionsRu) && question.optionsRu.length === options.length
      ? perm.map((idx) => question.optionsRu![idx])
      : undefined;
  const variantId = `qv_ps_${sha256Hex(`${question.id}:${perm.join(',')}`).slice(0, 20)}`;

  return {
    question: {
      ...question,
      id: variantId,
      options: shuffledOptions,
      ...(shuffledOptionsRu ? { optionsRu: shuffledOptionsRu } : {}),
      correctIndex: newCorrectIndex,
    },
    correctIndex: newCorrectIndex,
    shuffled: true,
    perm,
  };
}

function difficultyRank(diff?: string): number {
  if (diff === 'easy') return 0;
  if (diff === 'hard') return 2;
  return 1;
}

export function getAnswerModeFamily(qType?: QuestionType): AnswerModeFamily {
  const mode = qType ?? 'multiple_choice';
  if (mode === 'speaking_prompt' || mode === 'writing_prompt') return 'self_assessed';
  if (mode === 'text_input' || mode === 'fill_blank') return 'text';
  if (mode === 'word_match') return 'word_match';
  if (mode === 'sentence_order') return 'sentence_order';
  return 'choice';
}

export type PoolCandidateSource = 'lesson_reinforcement' | 'lesson_alternate' | 'question_bank';

export interface PoolCandidate {
  question: Question;
  gradedSkillId: string;
  source: PoolCandidateSource;
  lessonId?: string;
  moduleId?: string;
  topic?: string;
}

export interface PoolSelectionContext {
  base: Question;
  gradedSkillId: string;
  lessonId: string;
  lessonStepQuestionIds: ReadonlySet<string>;
  moduleId?: string;
  topic?: string;
  userId?: string;
}

export interface PoolHistoryView {
  seenQuestionIds: ReadonlySet<string>;
  seenContentHashes: ReadonlySet<string>;
  priorTexts: readonly string[];
  lastCorrectIndex: number;
  attemptCount: number;
}

export interface SelectedPoolVariant {
  candidate: PoolCandidate;
  contentHash: string;
  rank: number;
}

const ALLOWED_POOL_SOURCES = new Set<string>([
  'lesson_reinforcement',
  'lesson_alternate',
  'question_bank',
]);

export function selectPoolVariant(
  ctx: PoolSelectionContext,
  catalog: readonly PoolCandidate[],
  history: PoolHistoryView,
): SelectedPoolVariant | null {
  const baseFamily = getAnswerModeFamily(ctx.base.questionType);
  if (baseFamily === 'self_assessed') return null;

  const baseQuestionSkill = ctx.base.skillId?.trim() || '';
  const baseCefr = ctx.base.cefrLevel?.trim() || '';
  const baseDiffNum = difficultyRank(ctx.base.difficulty);
  const userKey = ctx.userId ?? 'demo';

  const qualified: Array<{
    candidate: PoolCandidate;
    contentHash: string;
    rank: number;
    tieBreak: string;
  }> = [];

  for (const cand of catalog) {
    // Never use other lessons' step questions or placement/variant rows
    if (!ALLOWED_POOL_SOURCES.has(cand.source)) continue;
    const q = cand.question;
    if (!q?.id || q.isPlacement) continue;

    // Exclusions: base itself, current lesson steps, seen IDs
    if (q.id === ctx.base.id) continue;
    if (ctx.lessonStepQuestionIds.has(q.id)) continue;
    if (history.seenQuestionIds.has(q.id)) continue;

    // Strict course & graded skill equivalence
    if (q.courseId !== ctx.base.courseId) continue;
    if (cand.gradedSkillId !== ctx.gradedSkillId) continue;
    const candQuestionSkill = q.skillId?.trim() || '';
    const exactSubSkill =
      !baseQuestionSkill || !candQuestionSkill || baseQuestionSkill === candQuestionSkill;

    const candFamily = getAnswerModeFamily(q.questionType);
    if (candFamily === 'self_assessed') continue;

    const candCefr = q.cefrLevel?.trim() || '';
    if (baseCefr && candCefr && candCefr !== baseCefr) continue;

    const exactCefr = !baseCefr || candCefr === baseCefr;
    const exactDiff = q.difficulty === ctx.base.difficulty;
    const diffDist = Math.abs(difficultyRank(q.difficulty) - baseDiffNum);
    const sameFamily = candFamily === baseFamily;

    // Content hash anti-duplication (option-order independent)
    const contentHash = computeQuestionContentHash(q.text, q.contextSnippet, q.options ?? []);
    if (history.seenContentHashes.has(contentHash)) continue;

    // Semantic near-duplicate exclusion (Jaccard >= 0.85 against base & prior variants)
    let tooSimilar = computeTextJaccard(q.text, ctx.base.text) >= 0.85;
    if (!tooSimilar) {
      for (const prior of history.priorTexts) {
        if (computeTextJaccard(q.text, prior) >= 0.85) {
          tooSimilar = true;
          break;
        }
      }
    }
    if (tooSimilar) continue;

    // Tiered ranking:
    // Ranks 1-4: exact sub-skill + exact difficulty + exact modeFamily + exact CEFR
    // Rank 5: exact sub-skill + same modeFamily + adjacent difficulty (<=1) or empty-CEFR bank
    // Rank 6: exact sub-skill + same modeFamily + difficulty distance 2
    // Rank 7-9: exact sub-skill + cross-mode curated fallback
    // Rank 10: integrated-lesson same gradedSkillId + same CEFR fallback
    let rank: number;
    const isSameLessonAux =
      cand.lessonId === ctx.lessonId &&
      (cand.source === 'lesson_reinforcement' || cand.source === 'lesson_alternate');

    if (exactSubSkill && sameFamily && exactDiff && exactCefr) {
      if (isSameLessonAux) {
        rank = 1;
      } else if (ctx.moduleId && cand.moduleId && cand.moduleId === ctx.moduleId) {
        rank = 2;
      } else if (
        (ctx.topic && cand.topic && cand.topic === ctx.topic) ||
        (ctx.base.topic && q.topic && q.topic === ctx.base.topic)
      ) {
        rank = 3;
      } else {
        rank = 4;
      }
    } else if (exactSubSkill && sameFamily && diffDist <= 1) {
      rank = 5;
    } else if (exactSubSkill && sameFamily) {
      rank = 6;
    } else if (exactSubSkill && isSameLessonAux) {
      rank = 7;
    } else if (exactSubSkill && candFamily === 'choice') {
      rank = 8;
    } else if (exactSubSkill) {
      rank = 9;
    } else {
      rank = 10;
    }

    const tieBreak = sha256Hex(`${userKey}|${ctx.base.id}|${q.id}`);
    qualified.push({ candidate: cand, contentHash, rank, tieBreak });
  }

  if (qualified.length === 0) return null;

  qualified.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.tieBreak.localeCompare(b.tieBreak);
  });

  const best = qualified[0];
  return {
    candidate: best.candidate,
    contentHash: best.contentHash,
    rank: best.rank,
  };
}
