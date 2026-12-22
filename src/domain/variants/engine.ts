import type { Question } from '@/domain/entities/Question';
import { computeQuestionContentHash, sha256Hex } from './contentHash';
import { computeTextJaccard } from './jaccard';
import {
  generateParametricVariant,
  validateParametricVariant,
  type ParametricKindId,
} from './generators';
import {
  applyPoolChoiceShuffle,
  getAnswerModeFamily,
  selectPoolVariant,
  type PoolCandidate,
} from './pool';

export interface VariantHistory {
  seenQuestionIds: Set<string>;
  seenContentHashes: Set<string>;
  priorTexts: string[];
  lastCorrectIndex: number;
  attemptCount: number;
}

export interface AiGeneratedVariantDraft {
  text: string;
  textRu?: string;
  contextSnippet?: string;
  options: string[];
  optionsRu?: string[];
  correctIndex: number;
  explanation: string;
  explanationRu?: string;
  wrongFeedback?: string;
  wrongFeedbackRu?: string;
}

export interface IssueVariantParams {
  base: Question;
  gradedSkillId: string;
  lessonId: string;
  lessonStepQuestionIds: ReadonlySet<string>;
  moduleId?: string;
  topic?: string;
  userId?: string;
  catalog: readonly PoolCandidate[];
  templates: ReadonlyMap<string, ParametricKindId>;
  history: VariantHistory;
  aiGenerator?: () => Promise<AiGeneratedVariantDraft | null>;
  seedFor: (tryNo: number) => number;
}

export interface IssuedVariantMeta {
  baseQuestionId: string;
  variantQuestionId: string;
  kind: 'parametric' | 'pool' | 'ai';
  templateId?: string;
  generationSeed?: number;
  contentHash: string;
  attemptNo: number;
  correctIndex: number;
  acceptedAnswers?: string[];
  explanation: string;
  explanationRu?: string;
  wrongFeedback?: string;
  wrongFeedbackRu?: string;
  matchPairs?: Question['matchPairs'];
  orderedTokens?: Question['orderedTokens'];
}

export type IssueVariantResult =
  | { status: 'issued'; question: Question; meta: IssuedVariantMeta }
  | { status: 'not_needed' }
  | { status: 'exhausted' };

export function sanitizeVariantForClient(question: Question, gradedSkillId: string): Question {
  const {
    correctIndex: _ci,
    acceptedAnswers: _aa,
    explanation: _exp,
    explanationRu: _expRu,
    mistakeFeedbackByOption: _mf,
    ...rest
  } = question;
  void _ci;
  void _aa;
  void _exp;
  void _expRu;
  void _mf;

  return {
    ...rest,
    skillId: gradedSkillId,
    explanation: '',
  };
}

export async function issueVariant(params: IssueVariantParams): Promise<IssueVariantResult> {
  const {
    base,
    gradedSkillId,
    lessonId,
    lessonStepQuestionIds,
    moduleId,
    topic,
    userId,
    catalog,
    templates,
    history,
    aiGenerator,
    seedFor,
  } = params;

  const family = getAnswerModeFamily(base.questionType);
  if (family === 'self_assessed') {
    return { status: 'not_needed' };
  }

  const nextAttemptNo = history.attemptCount + 1;
  const avoidIndex = history.lastCorrectIndex;

  // Tier 1: Parametric deterministic generator (multiple_choice mapped bases only)
  const templateKind = templates.get(base.id);
  if (templateKind && (base.questionType ?? 'multiple_choice') === 'multiple_choice') {
    for (let tryNo = 1; tryNo <= 25; tryNo++) {
      const seed = seedFor(tryNo);
      const out = generateParametricVariant(templateKind, seed, avoidIndex);
      if (!validateParametricVariant(templateKind, out)) continue;
      if (history.seenContentHashes.has(out.contentHash)) continue;

      const variantId = `qv_${sha256Hex(`${gradedSkillId}|${out.contentHash}`).slice(0, 24)}`;
      if (variantId === base.id || history.seenQuestionIds.has(variantId)) continue;

      const rawQuestion: Question = {
        id: variantId,
        courseId: base.courseId,
        skillId: gradedSkillId,
        ...(base.skillDomain ? { skillDomain: base.skillDomain } : {}),
        ...(base.cefrLevel ? { cefrLevel: base.cefrLevel } : {}),
        ...(base.physicsTier ? { physicsTier: base.physicsTier } : {}),
        ...(base.topic ? { topic: base.topic } : {}),
        questionType: 'multiple_choice',
        text: out.textUz,
        textRu: out.textRu,
        options: out.options,
        optionsRu: out.options,
        difficulty: base.difficulty,
        explanation: '',
        wrongFeedback: out.wrongFeedbackUz,
        wrongFeedbackRu: out.wrongFeedbackRu,
      };

      return {
        status: 'issued',
        question: sanitizeVariantForClient(rawQuestion, gradedSkillId),
        meta: {
          baseQuestionId: base.id,
          variantQuestionId: variantId,
          kind: 'parametric',
          templateId: templateKind,
          generationSeed: seed,
          contentHash: out.contentHash,
          attemptNo: nextAttemptNo,
          correctIndex: out.correctIndex,
          explanation: out.explanationUz,
          explanationRu: out.explanationRu,
          wrongFeedback: out.wrongFeedbackUz,
          wrongFeedbackRu: out.wrongFeedbackRu,
        },
      };
    }
  }

  // Tier 2: Curated equivalent question pool
  const poolHit = selectPoolVariant(
    {
      base,
      gradedSkillId,
      lessonId,
      lessonStepQuestionIds,
      moduleId,
      topic,
      userId,
    },
    catalog,
    history,
  );
  if (poolHit) {
    const picked = poolHit.candidate.question;
    const shuffleSeed = seedFor(1);
    const shuffled = applyPoolChoiceShuffle(picked, shuffleSeed, avoidIndex);
    return {
      status: 'issued',
      question: sanitizeVariantForClient(shuffled.question, gradedSkillId),
      meta: {
        baseQuestionId: base.id,
        variantQuestionId: shuffled.question.id,
        kind: 'pool',
        ...(shuffled.shuffled ? { generationSeed: shuffleSeed } : {}),
        contentHash: poolHit.contentHash,
        attemptNo: nextAttemptNo,
        correctIndex: shuffled.correctIndex,
        acceptedAnswers: picked.acceptedAnswers,
        explanation: picked.explanation,
        explanationRu: picked.explanationRu,
        wrongFeedback: picked.wrongFeedback,
        wrongFeedbackRu: picked.wrongFeedbackRu,
        matchPairs: picked.matchPairs,
        orderedTokens: picked.orderedTokens,
      },
    };
  }

  // Tier 3: AI generation (non-math choice bases only)
  if (aiGenerator && family === 'choice' && base.courseId !== 'course_math_01') {
    try {
      const draft = await aiGenerator();
      if (draft) {
        const text = draft.text?.trim() ?? '';
        const options = Array.isArray(draft.options)
          ? draft.options.map((o) => String(o).trim()).filter(Boolean)
          : [];
        const explanation = draft.explanation?.trim() ?? '';
        const validIndex =
          Number.isInteger(draft.correctIndex) &&
          draft.correctIndex >= 0 &&
          draft.correctIndex < options.length;

        if (text && options.length === 4 && new Set(options).size === 4 && validIndex && explanation) {
          let adjustedOptions = [...options];
          let adjustedOptionsRu =
            Array.isArray(draft.optionsRu) && draft.optionsRu.length === 4
              ? [...draft.optionsRu]
              : undefined;
          let correctIndex = draft.correctIndex;

          if (avoidIndex >= 0 && avoidIndex <= 3 && correctIndex === avoidIndex) {
            const swapWith = (correctIndex + 1) % 4;
            [adjustedOptions[correctIndex], adjustedOptions[swapWith]] = [
              adjustedOptions[swapWith],
              adjustedOptions[correctIndex],
            ];
            if (adjustedOptionsRu) {
              [adjustedOptionsRu[correctIndex], adjustedOptionsRu[swapWith]] = [
                adjustedOptionsRu[swapWith],
                adjustedOptionsRu[correctIndex],
              ];
            }
            correctIndex = swapWith;
          }

          const contentHash = computeQuestionContentHash(text, draft.contextSnippet, adjustedOptions);
          const duplicateHash = history.seenContentHashes.has(contentHash);
          const tooSimilar =
            computeTextJaccard(text, base.text) >= 0.85 ||
            history.priorTexts.some((prior) => computeTextJaccard(text, prior) >= 0.85);

          if (!duplicateHash && !tooSimilar) {
            const variantId = `qv_ai_${contentHash.slice(0, 22)}`;
            if (variantId !== base.id && !history.seenQuestionIds.has(variantId)) {
              const rawQuestion: Question = {
                id: variantId,
                courseId: base.courseId,
                skillId: gradedSkillId,
                ...(base.cefrLevel ? { cefrLevel: base.cefrLevel } : {}),
                ...(base.topic ? { topic: base.topic } : {}),
                questionType: base.questionType ?? 'multiple_choice',
                text,
                ...(draft.textRu ? { textRu: draft.textRu } : {}),
                ...(draft.contextSnippet ? { contextSnippet: draft.contextSnippet } : {}),
                options: adjustedOptions,
                ...(adjustedOptionsRu ? { optionsRu: adjustedOptionsRu } : {}),
                difficulty: base.difficulty,
                explanation: '',
                ...(draft.wrongFeedback ? { wrongFeedback: draft.wrongFeedback } : {}),
                ...(draft.wrongFeedbackRu ? { wrongFeedbackRu: draft.wrongFeedbackRu } : {}),
              };

              return {
                status: 'issued',
                question: sanitizeVariantForClient(rawQuestion, gradedSkillId),
                meta: {
                  baseQuestionId: base.id,
                  variantQuestionId: variantId,
                  kind: 'ai',
                  contentHash,
                  attemptNo: nextAttemptNo,
                  correctIndex,
                  explanation,
                  explanationRu: draft.explanationRu,
                  wrongFeedback: draft.wrongFeedback,
                  wrongFeedbackRu: draft.wrongFeedbackRu,
                },
              };
            }
          }
        }
      }
    } catch {
      // Treat AI failure as unavailable and fall through to exhausted
    }
  }

  // Tier 4: Explicit exhausted — NEVER silently re-serve base
  return { status: 'exhausted' };
}
