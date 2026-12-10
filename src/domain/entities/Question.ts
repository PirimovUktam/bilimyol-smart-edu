import { DifficultyLevel } from '@/core/types/common';
import { legacyUzbekSpelling } from '@/core/locales/uzbekAlphabet';
import type { LessonMedia } from './LessonMedia';

export type CefrLevelId = 'Pre-A1' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type QuestionType =
  | 'multiple_choice'
  | 'text_input'
  | 'fill_blank'
  | 'word_match'
  | 'sentence_order'
  | 'error_correction'
  | 'conversation_completion'
  | 'speaking_prompt'
  | 'writing_prompt';

export type QuestionEvaluationMode = 'deterministic' | 'numeric' | 'code_exact' | 'self_assessed';

export interface WordMatchPair {
  id: string;
  left: string;
  right: string;
  rightRu?: string;
}

export interface RubricCriterion {
  id: string;
  labelUz: string;
  labelRu: string;
}

export interface LocalizedFeedback {
  uz: string;
  ru: string;
  en?: string;
}

export interface Question {
  id: string;
  practiceItemId?: string;
  courseId: string;
  skillId: string;
  skillDomain?: string;
  cefrLevel?: CefrLevelId;
  topic?: string;
  isPlacement?: boolean;
  text: string;
  textRu?: string;
  contextSnippet?: string;
  contextSnippetRu?: string;
  questionType?: QuestionType;
  evaluationMode?: QuestionEvaluationMode;
  options: string[];
  optionsRu?: string[];
  correctIndex?: number;
  acceptedAnswers?: string[];
  blankTemplate?: string;
  sentenceWithError?: string;
  dialogueContext?: string[];
  dialogueContextRu?: string[];
  matchPairs?: WordMatchPair[];
  orderedTokens?: string[];
  sampleResponse?: string;
  rubricCriteria?: RubricCriterion[];
  selfAssessmentNoticeUz?: string;
  selfAssessmentNoticeRu?: string;
  mistakeFeedbackByOption?: Record<string, LocalizedFeedback>;
  difficulty: DifficultyLevel;
  explanation: string;
  explanationRu?: string;
  wrongFeedback?: string;
  wrongFeedbackRu?: string;
  formulaLatex?: string;
  audioSimText?: string;
  audioSimSpeaker?: string;
  media?: LessonMedia;
}

export interface QuestionAnswerSubmission {
  questionId: string;
  selectedIndex: number;
  isCorrect: boolean;
  timeSpentSeconds: number;
}

export function normalizeFreeTextAnswer(input: string, language?: 'uz' | 'ru'): string {
  return (language === 'uz' ? legacyUzbekSpelling(input) : input)
    .trim()
    .replace(/,/g, ' ')
    .replace(/[.!?;]+(?=\s|$)/g, ' ')
    .replace(/[’‘`´\u02BB\u02BC]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[\s.,!?;]+$/g, '')
    .trim();
}

export function normalizeCodeExactAnswer(input: string): string {
  return input
    .trim()
    .replace(/[’‘`´\u02BB\u02BC]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeNumericAnswer(input: string): string {
  const cleaned = input
    .trim()
    .replace(/[−–—\u2212]/g, '-')
    .replace(/^[a-zA-Z]\s*=\s*/, '')
    .replace(/\s+/g, '')
    .replace(/^([+-]?\d+),(\d+)$/, '$1.$2');
  if (!cleaned) return '';
  if (/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = Number(cleaned);
    if (Number.isFinite(val)) {
      return String(Object.is(val, -0) ? 0 : val);
    }
  }
  const fracMatch = /^([+-]?\d+)\/([+-]?[1-9]\d*)$/.exec(cleaned);
  if (fracMatch) {
    const val = Number(fracMatch[1]) / Number(fracMatch[2]);
    if (Number.isFinite(val)) {
      return String(Object.is(val, -0) ? 0 : Math.round(val * 1e9) / 1e9);
    }
  }
  return cleaned.toLowerCase();
}

export function normalizeAnswerByMode(
  input: string,
  evaluationMode?: QuestionEvaluationMode,
  language?: 'uz' | 'ru',
): string {
  if (evaluationMode === 'code_exact') {
    return normalizeCodeExactAnswer(input);
  }
  if (evaluationMode === 'numeric') {
    return normalizeNumericAnswer(input);
  }
  return normalizeFreeTextAnswer(input, language);
}

export function matchesAcceptedAnswer(
  input: string,
  acceptedAnswers: string[] = [],
  evaluationModeOrLanguage?: QuestionEvaluationMode | 'uz' | 'ru',
  language?: 'uz' | 'ru',
): boolean {
  const isLangArg = evaluationModeOrLanguage === 'uz' || evaluationModeOrLanguage === 'ru';
  const evaluationMode: QuestionEvaluationMode | undefined = isLangArg ? undefined : evaluationModeOrLanguage;
  const resolvedLanguage: 'uz' | 'ru' | undefined = isLangArg ? evaluationModeOrLanguage : language;

  if (evaluationMode === 'code_exact') {
    const normalized = normalizeCodeExactAnswer(input);
    if (!normalized) return false;
    return acceptedAnswers.some((candidate) => {
      const normalizedCandidate = normalizeCodeExactAnswer(candidate);
      return normalizedCandidate.length > 0 && normalizedCandidate === normalized;
    });
  }

  if (evaluationMode === 'numeric') {
    const normalized = normalizeNumericAnswer(input);
    if (!normalized) return false;
    const numericVal = Number(normalized);
    return acceptedAnswers.some((candidate) => {
      const normalizedCandidate = normalizeNumericAnswer(candidate);
      if (!normalizedCandidate) return false;
      if (normalizedCandidate === normalized) return true;
      const candVal = Number(normalizedCandidate);
      return (
        Number.isFinite(numericVal) &&
        Number.isFinite(candVal) &&
        Math.abs(numericVal - candVal) < 1e-9
      );
    });
  }

  const normalized = normalizeFreeTextAnswer(input, resolvedLanguage);
  if (!normalized) return false;
  return acceptedAnswers.some((candidate) => {
    const normalizedCandidate = normalizeFreeTextAnswer(candidate, resolvedLanguage);
    return normalizedCandidate.length > 0 && normalizedCandidate === normalized;
  });
}

export function evaluateWordMatch(
  submittedPairs: Record<string, string>,
  matchPairs: WordMatchPair[] = [],
): boolean {
  if (!matchPairs.length) return false;
  return matchPairs.every((pair) => {
    const chosen = submittedPairs[pair.id];
    if (typeof chosen !== 'string') return false;
    const trimmed = chosen.trim();
    return trimmed === pair.id || normalizeFreeTextAnswer(trimmed) === normalizeFreeTextAnswer(pair.right);
  });
}

export function evaluateSentenceOrder(
  submittedTokens: string[],
  orderedTokens: string[] = [],
  acceptedAnswers: string[] = [],
): boolean {
  if (!submittedTokens.length || !orderedTokens.length) return false;
  if (submittedTokens.length === orderedTokens.length &&
      orderedTokens.every((token, index) => token === submittedTokens[index])) {
    return true;
  }
  const joined = submittedTokens.join(' ');
  const targetCandidates = [orderedTokens.join(' '), ...acceptedAnswers];
  return matchesAcceptedAnswer(joined, targetCandidates);
}

export function getLocalizedQuestionOptions(
  question: Pick<Question, 'options' | 'optionsRu'>,
  language: 'uz' | 'ru' = 'uz',
): string[] {
  if (
    language === 'ru' &&
    Array.isArray(question.optionsRu) &&
    question.optionsRu.length === question.options.length &&
    question.optionsRu.every((opt) => typeof opt === 'string' && opt.trim().length > 0)
  ) {
    return question.optionsRu;
  }
  return question.options;
}

export function getLocalizedDialogueContext(
  question: Pick<Question, 'dialogueContext' | 'dialogueContextRu'>,
  language: 'uz' | 'ru' = 'uz',
): string[] {
  if (
    language === 'ru' &&
    Array.isArray(question.dialogueContextRu) &&
    question.dialogueContextRu.length > 0
  ) {
    return question.dialogueContextRu;
  }
  return question.dialogueContext ?? [];
}

export function getLocalizedQuestionExplanation(
  question: Question,
  language: 'uz' | 'ru' = 'uz',
): string {
  return (language === 'ru' ? question.explanationRu : undefined) || question.explanation || '';
}

export function getLocalizedMistakeFeedback(
  question: Question,
  selectedOption: string,
  language: 'uz' | 'ru' = 'uz',
): string {
  let canonicalKey = selectedOption;
  if (
    canonicalKey &&
    !question.mistakeFeedbackByOption?.[canonicalKey] &&
    Array.isArray(question.optionsRu) &&
    question.optionsRu.length === question.options.length
  ) {
    const ruIndex = question.optionsRu.indexOf(canonicalKey);
    if (ruIndex >= 0 && question.options[ruIndex]) {
      canonicalKey = question.options[ruIndex];
    }
  }
  const perOption = canonicalKey ? question.mistakeFeedbackByOption?.[canonicalKey] : undefined;
  const perOptionText = perOption ? (language === 'ru' ? perOption.ru : perOption.uz) : undefined;
  return (
    perOptionText ||
    (language === 'ru' ? question.wrongFeedbackRu : undefined) ||
    question.wrongFeedback ||
    getLocalizedQuestionExplanation(question, language)
  );
}
