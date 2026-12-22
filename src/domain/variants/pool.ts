import type { Question, QuestionType } from '@/domain/entities/Question';
import { computeQuestionContentHash, sha256Hex } from './contentHash';
import { computeTextJaccard } from './jaccard';

export type AnswerModeFamily = 'choice' | 'text' | 'word_match' | 'sentence_order' | 'self_assessed';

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

    // Strict equivalence rules
    if (q.courseId !== ctx.base.courseId) continue;
    if (cand.gradedSkillId !== ctx.gradedSkillId) continue;
    const candQuestionSkill = q.skillId?.trim() || '';
    if (baseQuestionSkill && candQuestionSkill && baseQuestionSkill !== candQuestionSkill) continue;
    if (q.difficulty !== ctx.base.difficulty) continue;
    if (getAnswerModeFamily(q.questionType) !== baseFamily) continue;
    if (baseCefr && (q.cefrLevel?.trim() || '') !== baseCefr) continue;

    // Content hash anti-duplication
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

    // Rank: 1 current lesson reinf/alt, 2 same module, 3 same topic, 4 rest
    let rank = 4;
    if (
      cand.lessonId === ctx.lessonId &&
      (cand.source === 'lesson_reinforcement' || cand.source === 'lesson_alternate')
    ) {
      rank = 1;
    } else if (ctx.moduleId && cand.moduleId && cand.moduleId === ctx.moduleId) {
      rank = 2;
    } else if (
      (ctx.topic && cand.topic && cand.topic === ctx.topic) ||
      (ctx.base.topic && q.topic && q.topic === ctx.base.topic)
    ) {
      rank = 3;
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
