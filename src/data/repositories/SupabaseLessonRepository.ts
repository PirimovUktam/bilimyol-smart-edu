import { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import { Lesson, LessonFlashcard } from '@/domain/entities/Lesson';
import {
  isSafeLessonAudioSource,
  isSafeLessonImageSource,
  readApprovedLessonMedia,
} from '@/domain/entities/LessonMedia';
import { Question, QuestionType } from '@/domain/entities/Question';
import { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { supabase, isSupabaseConfigured } from '@/core/config/supabase';
import { requireAuthenticatedUser } from '@/core/utils/authenticatedUser';
import { normalizeUzbekData, updatedUzbekSpelling, updatedCourseText } from '@/core/locales/uzbekAlphabet';
import { LocalizedError } from '@/core/locales/LocalizedError';
import { MATH_MASTERY_COURSE } from '@/domain/personalization/learningStart';
import type { InMemoryLessonRepository } from './InMemoryLessonRepository';

interface MathProgressionRow {
  id: string;
  course_id: string;
  skill_id: string;
  title: string;
  description: string;
  prerequisites: string[];
  required_score: number;
  target_lesson_id: string;
  estimated_minutes: number;
  order_index: number;
  status: LearningPathNode['status'];
  mastery_state: NonNullable<LearningPathNode['mastery']>['state'];
  answered: number;
  correct: number;
  required_items: number;
  passed_checkpoints: number;
  required_checkpoints: number;
  review_due: boolean;
  is_optional: boolean;
}

const ALLOWED_QUESTION_TYPES = new Set<QuestionType>([
  'multiple_choice',
  'text_input',
  'fill_blank',
  'word_match',
  'sentence_order',
  'error_correction',
  'conversation_completion',
  'speaking_prompt',
  'writing_prompt',
]);

const normalizeQuestionType = (rawType: unknown): QuestionType | undefined =>
  typeof rawType === 'string' && ALLOWED_QUESTION_TYPES.has(rawType as QuestionType)
    ? (rawType as QuestionType)
    : undefined;

export const sanitizeQuestion = (
  raw: any,
  courseId: string,
  skillId: string,
  shouldNormalizeUzbek = true,
): Question => {
  const formatText = (value: string) =>
    shouldNormalizeUzbek ? updatedCourseText(value, courseId) : value;
  const questionType = normalizeQuestionType(raw.questionType || raw.question_type);
  const evaluationMode =
    (raw.evaluationMode || raw.evaluation_mode) === 'self_assessed' ||
    questionType === 'speaking_prompt' ||
    questionType === 'writing_prompt'
      ? 'self_assessed'
      : (raw.evaluationMode || raw.evaluation_mode) === 'deterministic'
      ? 'deterministic'
      : undefined;
  const media = readApprovedLessonMedia(raw.media);
  const matchPairs = Array.isArray(raw.matchPairs || raw.match_pairs)
    ? (raw.matchPairs || raw.match_pairs).filter(
        (pair: any) => pair && typeof pair.id === 'string' && typeof pair.left === 'string' && typeof pair.right === 'string'
      )
    : undefined;
  const orderedTokens = Array.isArray(raw.orderedTokens || raw.ordered_tokens)
    ? (raw.orderedTokens || raw.ordered_tokens).filter((token: unknown): token is string => typeof token === 'string')
    : undefined;
  const rubricCriteria = Array.isArray(raw.rubricCriteria || raw.rubric_criteria)
    ? (raw.rubricCriteria || raw.rubric_criteria).filter(
        (crit: any) => crit && typeof crit.id === 'string' && typeof crit.labelUz === 'string' && typeof crit.labelRu === 'string'
      )
    : undefined;
  const dialogueContext = Array.isArray(raw.dialogueContext || raw.dialogue_context)
    ? (raw.dialogueContext || raw.dialogue_context).filter((line: unknown): line is string => typeof line === 'string')
    : undefined;

  return {
    id: raw.id,
    courseId,
    skillId,
    ...(typeof (raw.skillDomain || raw.skill_domain) === 'string'
      ? { skillDomain: raw.skillDomain || raw.skill_domain }
      : {}),
    ...(typeof (raw.cefrLevel || raw.cefr_level) === 'string'
      ? { cefrLevel: raw.cefrLevel || raw.cefr_level }
      : {}),
    ...(typeof raw.topic === 'string' ? { topic: raw.topic } : {}),
    text: formatText(raw.text),
    ...(typeof (raw.textRu || raw.text_ru) === 'string' ? { textRu: raw.textRu || raw.text_ru } : {}),
    contextSnippet: raw.contextSnippet || raw.context_snippet || undefined,
    questionType,
    ...(evaluationMode ? { evaluationMode } : {}),
    formulaLatex: raw.formulaLatex || raw.formula_latex || undefined,
    audioSimText: raw.audioSimText || raw.audio_sim_text || undefined,
    audioSimSpeaker: raw.audioSimSpeaker || raw.audio_sim_speaker || undefined,
    options: Array.isArray(raw.options) ? raw.options.map((text: string) => formatText(text)) : [],
    ...(Array.isArray(raw.optionsRu || raw.options_ru)
      ? { optionsRu: (raw.optionsRu || raw.options_ru).filter((item: unknown): item is string => typeof item === 'string') }
      : {}),
    ...(typeof (raw.blankTemplate || raw.blank_template) === 'string'
      ? { blankTemplate: raw.blankTemplate || raw.blank_template }
      : {}),
    ...(typeof (raw.sentenceWithError || raw.sentence_with_error) === 'string'
      ? { sentenceWithError: raw.sentenceWithError || raw.sentence_with_error }
      : {}),
    ...(dialogueContext && dialogueContext.length > 0 ? { dialogueContext } : {}),
    ...(matchPairs && matchPairs.length > 0 ? { matchPairs } : {}),
    ...(orderedTokens && orderedTokens.length > 0 ? { orderedTokens } : {}),
    ...(typeof (raw.sampleResponse || raw.sample_response) === 'string'
      ? { sampleResponse: raw.sampleResponse || raw.sample_response }
      : {}),
    ...(typeof (raw.minWords ?? raw.min_words) === 'number'
      ? { minWords: raw.minWords ?? raw.min_words }
      : {}),
    ...(typeof raw.points === 'number' ? { points: raw.points } : {}),
    ...(rubricCriteria && rubricCriteria.length > 0 ? { rubricCriteria } : {}),
    ...(typeof (raw.selfAssessmentNoticeUz || raw.self_assessment_notice_uz) === 'string'
      ? { selfAssessmentNoticeUz: raw.selfAssessmentNoticeUz || raw.self_assessment_notice_uz }
      : {}),
    ...(typeof (raw.selfAssessmentNoticeRu || raw.self_assessment_notice_ru) === 'string'
      ? { selfAssessmentNoticeRu: raw.selfAssessmentNoticeRu || raw.self_assessment_notice_ru }
      : {}),
    difficulty: raw.difficulty || 'medium',
    ...(typeof (raw.physicsTier || raw.physics_tier) === 'string'
      ? { physicsTier: raw.physicsTier || raw.physics_tier }
      : {}),
    explanation: '',
    wrongFeedback: typeof (raw.wrongFeedback || raw.wrong_feedback) === 'string'
      ? formatText(raw.wrongFeedback || raw.wrong_feedback)
      : undefined,
    wrongFeedbackRu: typeof (raw.wrongFeedbackRu || raw.wrong_feedback_ru) === 'string'
      ? (raw.wrongFeedbackRu || raw.wrong_feedback_ru)
      : undefined,
    ...(media ? { media } : {}),
  };
};

const isValidReinforcementShape = (q: Question | undefined): q is Question => {
  if (!q?.id) return false;
  const qType = q.questionType ?? 'multiple_choice';
  if (qType === 'text_input' || qType === 'fill_blank') return true;
  if (qType === 'word_match') return Array.isArray(q.matchPairs) && q.matchPairs.length >= 2;
  if (qType === 'sentence_order') return Array.isArray(q.orderedTokens) && q.orderedTokens.length >= 2;
  if (qType === 'speaking_prompt' || qType === 'writing_prompt') {
    return typeof q.sampleResponse === 'string' && q.sampleResponse.trim().length > 0;
  }
  return Array.isArray(q.options) && q.options.length >= 2;
};

const sanitizeFlashcards = (
  raw: unknown,
  courseId = 'course_eng_01',
  shouldNormalizeUzbek = true,
): LessonFlashcard[] | undefined => {
  const formatText = (value: string) =>
    shouldNormalizeUzbek ? updatedCourseText(value, courseId) : value;
  if (!Array.isArray(raw)) return undefined;
  const valid: LessonFlashcard[] = [];
  for (const item of raw) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof (item as LessonFlashcard).id !== 'string' ||
      typeof (item as LessonFlashcard).front !== 'string' ||
      typeof (item as LessonFlashcard).backUz !== 'string' ||
      typeof (item as LessonFlashcard).backRu !== 'string' ||
      typeof (item as LessonFlashcard).example !== 'string' ||
      typeof (item as LessonFlashcard).exampleUz !== 'string' ||
      typeof (item as LessonFlashcard).exampleRu !== 'string'
    ) {
      continue;
    }
    const card = item as LessonFlashcard;
    const audioSrc = isSafeLessonAudioSource(card.audioSrc) ? card.audioSrc : undefined;
    const imageSrc = isSafeLessonImageSource(card.imageSrc) ? card.imageSrc : undefined;
    valid.push({
      id: card.id,
      front: card.front,
      backUz: formatText(card.backUz),
      backRu: card.backRu,
      ...(typeof card.ipa === 'string' ? { ipa: card.ipa } : {}),
      ...(typeof card.ipaAmE === 'string' ? { ipaAmE: card.ipaAmE } : {}),
      ...(typeof card.partOfSpeech === 'string' ? { partOfSpeech: card.partOfSpeech } : {}),
      ...(typeof card.cefrLevel === 'string' ? { cefrLevel: card.cefrLevel } : {}),
      example: card.example,
      exampleUz: formatText(card.exampleUz),
      exampleRu: card.exampleRu,
      ...(audioSrc ? { audioSrc } : {}),
      ...(imageSrc ? { imageSrc } : {}),
      ...(imageSrc && typeof card.alt === 'string' && card.alt.trim()
        ? { alt: card.alt.trim() }
        : {}),
      ...(imageSrc && typeof card.altRu === 'string' && card.altRu.trim()
        ? { altRu: card.altRu.trim() }
        : {}),
      ...(card.srsDefaults ? { srsDefaults: card.srsDefaults } : {}),
    });
  }
  return valid.length > 0 ? valid : undefined;
};

const sanitizeSteps = (
  steps: unknown,
  courseId: string,
  skillId: string,
  fallbackQuestion?: Question,
  shouldNormalizeUzbek = true,
): Lesson['steps'] => {
  if (!Array.isArray(steps)) return [];
  const formatText = (value: string) =>
    shouldNormalizeUzbek ? updatedCourseText(value, courseId) : value;
  return steps.map((step: any, index) => {
    const rawQuestion = step.interactiveQuestion || step.interactive_question;
    return {
      id: step.id,
      stepNumber: step.stepNumber ?? step.step_number ?? index + 1,
      type: step.type,
      title: formatText(step.title),
      ...(typeof (step.titleRu || step.title_ru) === 'string' ? { titleRu: step.titleRu || step.title_ru } : {}),
      subtitle: step.subtitle && formatText(step.subtitle),
      ...(typeof (step.subtitleRu || step.subtitle_ru) === 'string' ? { subtitleRu: step.subtitleRu || step.subtitle_ru } : {}),
      content: step.content && formatText(step.content),
      ...(typeof (step.contentRu || step.content_ru) === 'string' ? { contentRu: step.contentRu || step.content_ru } : {}),
      highlightNotes: (step.highlightNotes || step.highlight_notes)?.map((text: string) => formatText(text)),
      ...(Array.isArray(step.highlightNotesRu || step.highlight_notes_ru)
        ? { highlightNotesRu: step.highlightNotesRu || step.highlight_notes_ru }
        : {}),
      formulaData: step.formulaData || step.formula_data,
      visualModelData: step.visualModelData || step.visual_model_data,
      flashcards: sanitizeFlashcards(step.flashcards, courseId, shouldNormalizeUzbek),
      masteryCheckpoint: step.masteryCheckpoint === 'application' || step.masteryCheckpoint === 'retrieval'
        ? step.masteryCheckpoint : undefined,
      computerVisual: step.computerVisual && typeof step.computerVisual === 'object'
        ? step.computerVisual
        : undefined,
      computerActivity: step.computerActivity && typeof step.computerActivity === 'object'
        ? step.computerActivity
        : undefined,
      physicsVisual: (step.physicsVisual || step.physics_visual) && typeof (step.physicsVisual || step.physics_visual) === 'object'
        ? (step.physicsVisual || step.physics_visual)
        : undefined,
      physicsLab: (step.physicsLab || step.physics_lab) && typeof (step.physicsLab || step.physics_lab) === 'object'
        ? (step.physicsLab || step.physics_lab)
        : undefined,
      turkishCarousel: Array.isArray(step.turkishCarousel || step.turkish_carousel)
        ? (step.turkishCarousel || step.turkish_carousel)
        : undefined,
      turkishGrammarLab: (step.turkishGrammarLab || step.turkish_grammar_lab) && typeof (step.turkishGrammarLab || step.turkish_grammar_lab) === 'object'
        ? (step.turkishGrammarLab || step.turkish_grammar_lab)
        : undefined,
      turkishSpeaking: (step.turkishSpeaking || step.turkish_speaking) && typeof (step.turkishSpeaking || step.turkish_speaking) === 'object'
        ? (step.turkishSpeaking || step.turkish_speaking)
        : undefined,
      turkishVocabBank: (step.turkishVocabBank || step.turkish_vocab_bank) && typeof (step.turkishVocabBank || step.turkish_vocab_bank) === 'object'
        ? (step.turkishVocabBank || step.turkish_vocab_bank)
        : undefined,
      media: readApprovedLessonMedia(step.media),
      interactiveQuestion: rawQuestion
        ? sanitizeQuestion(rawQuestion, courseId, skillId, shouldNormalizeUzbek)
        : (step.type === 'interactive_question' || index === steps.length - 1) ? fallbackQuestion : undefined,
    };
  });
};

function isComputerLessonContent(value: unknown): value is Lesson['computerContent'] {
  if (!value || typeof value !== 'object') return false;
  const content = value as Partial<NonNullable<Lesson['computerContent']>>;
  return typeof content.moduleId === 'string' &&
    typeof content.moduleTitle === 'string' &&
    Array.isArray(content.objectives) &&
    Array.isArray(content.terms) &&
    Array.isArray(content.examples) &&
    Array.isArray(content.sources);
}

function isPhysicsLessonContent(value: unknown): value is NonNullable<Lesson['physicsContent']> {
  if (!value || typeof value !== 'object') return false;
  const content = value as Partial<NonNullable<Lesson['physicsContent']>>;
  return typeof content.moduleId === 'string' &&
    typeof content.moduleTitle === 'string' &&
    Array.isArray(content.objectives) &&
    Array.isArray(content.terms) &&
    Array.isArray(content.workedExamples);
}

/** Maps safe views without inventing unscorable synthetic question ids. */
export function mapLearnerLesson(row: any): Lesson {
  if (row.is_locked === true) throw new LocalizedError('lesson.prerequisites');
  const rowLanguage = typeof row.language === 'string' ? row.language.trim().toLowerCase() : undefined;
  const shouldNormalizeUzbek = !rowLanguage || rowLanguage === 'uz';
  const formatText = (value: string) =>
    shouldNormalizeUzbek ? updatedCourseText(value, row.course_id) : value;
  const firstQuestion = Array.isArray(row.questions) && row.questions.length > 0
    ? sanitizeQuestion(row.questions[0], row.course_id, row.skill_id, shouldNormalizeUzbek) : undefined;
  const steps = sanitizeSteps(row.steps, row.course_id, row.skill_id, firstQuestion, shouldNormalizeUzbek);
  const rawReinf = row.reinforcement_exercise || row.reinforcementExercise;
  const reinforcementExercise = rawReinf
    ? sanitizeQuestion(rawReinf, row.course_id, row.skill_id, shouldNormalizeUzbek)
    : firstQuestion || steps.find((step) => step.interactiveQuestion)?.interactiveQuestion;
  if (!isValidReinforcementShape(reinforcementExercise)) {
    throw new Error('Darsning serverda baholanadigan savoli topilmadi.');
  }
  const rawAlt = row.alternate_exercise || row.alternateExercise;
  const alternateExercise = rawAlt ? sanitizeQuestion(rawAlt, row.course_id, row.skill_id, shouldNormalizeUzbek) : undefined;
  const mapped: Lesson = {
    id: row.id,
    courseId: row.course_id,
    skillId: row.skill_id,
    ...(rowLanguage ? { language: rowLanguage } : {}),
    ...(typeof (row.skill_domain || row.skillDomain) === 'string' ? { skillDomain: row.skill_domain || row.skillDomain } : {}),
    ...(typeof (row.communicative_focus || row.communicativeFocus) === 'string'
      ? { communicativeFocus: row.communicative_focus || row.communicativeFocus }
      : {}),
    ...(typeof (row.cefr_level || row.cefrLevel) === 'string' ? { cefrLevel: row.cefr_level || row.cefrLevel } : {}),
    ...(typeof (row.module_id || row.moduleId) === 'string' ? { moduleId: row.module_id || row.moduleId } : {}),
    ...(typeof (row.unit_id || row.unitId) === 'string' ? { unitId: row.unit_id || row.unitId } : {}),
    ...(typeof (row.can_do_objective || row.canDoObjective) === 'string'
      ? { canDoObjective: row.can_do_objective || row.canDoObjective }
      : {}),
    ...(typeof (row.can_do_objective_ru || row.canDoObjectiveRu) === 'string'
      ? { canDoObjectiveRu: row.can_do_objective_ru || row.canDoObjectiveRu }
      : {}),
    ...(Array.isArray(row.prerequisites) ? { prerequisites: row.prerequisites } : {}),
    title: formatText(row.title),
    ...(typeof (row.title_ru || row.titleRu) === 'string' ? { titleRu: row.title_ru || row.titleRu } : {}),
    estimatedMinutes: row.estimated_minutes || 15,
    summary: formatText(row.summary || ''),
    ...(typeof (row.summary_ru || row.summaryRu) === 'string' ? { summaryRu: row.summary_ru || row.summaryRu } : {}),
    steps,
    ...(isComputerLessonContent(row.computer_content)
      ? { computerContent: row.computer_content }
      : {}),
    ...(isPhysicsLessonContent(row.physics_content || row.physicsContent)
      ? {
          physicsContent: {
            ...(row.physics_content || row.physicsContent),
            workedExamples: ((row.physics_content || row.physicsContent).workedExamples ?? []).map((we: any) => ({
              ...we,
              answer: we.resultText ?? we.answer ?? '',
            })),
          },
        }
      : {}),
    ...(row.turkish_content || row.turkishContent
      ? { turkishContent: row.turkish_content || row.turkishContent }
      : {}),
    requiresMastery:
      row.course_id !== 'course_physics_01' &&
      row.course_id !== 'course_turkish_01' &&
      steps.some((step) => step.masteryCheckpoint),
    reinforcementExercise,
    ...(alternateExercise ? { alternateExercise } : {}),
    isAiGenerated: Boolean(row.generation_model && row.generation_model !== 'deterministic-fallback'),
    isDeterministicFallback: row.generation_model === 'deterministic-fallback',
    ...((() => {
      const src = row.translation_source ?? row.translationSource ?? row.metadata?.translationSource;
      return src === 'ai' || src === 'human' ? { translationSource: src as 'human' | 'ai' } : {};
    })()),
    ...(row.metadata && typeof row.metadata === 'object' ? { metadata: row.metadata } : {}),
  };
  return shouldNormalizeUzbek ? normalizeUzbekData(mapped, row.course_id) : mapped;
}

export class SupabaseLessonRepository implements ILessonRepository {
  private demoLessons: InMemoryLessonRepository | null = null;
  private localGeneratedLessons = new Map<string, Lesson>();

  private async demoRepository() {
    if (!this.demoLessons) {
      const { inMemoryLessonRepository } = await import('./InMemoryLessonRepository');
      this.demoLessons = inMemoryLessonRepository;
    }
    return this.demoLessons;
  }

  private async requireAuthenticatedUser(): Promise<void> {
    await requireAuthenticatedUser();
  }

  getCachedDemoLessonSync(lessonId: string): Lesson | null {
    if (!isDemoRuntimeActive() && isSupabaseConfigured) {
      return null;
    }
    return this.localGeneratedLessons.get(lessonId) ?? this.demoLessons?.getLessonByIdSync(lessonId) ?? null;
  }

  async getLessonById(lessonId: string): Promise<Lesson | null> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getLessonById(lessonId);
    }

    try {
      await this.requireAuthenticatedUser();
      // 1. Check the learner-safe curated lesson view. The raw lessons table
      // contains answer keys in JSONB and is never queried by learners.
      const { data: lessonRow, error: lessonError } = await supabase
        .from('learner_lessons')
        .select('*')
        .eq('id', lessonId)
        .maybeSingle();
      if (lessonError) throw lessonError;

      if (lessonRow) {
        return mapLearnerLesson(lessonRow);
      }

      // 2. Check generated_lessons cache table
      const { data: genRow, error: generatedError } = await supabase
        .from('learner_generated_lessons')
        .select('*')
        .eq('id', lessonId)
        .maybeSingle();
      if (generatedError) throw generatedError;

      if (genRow) {
        return mapLearnerLesson(genRow);
      }

      return null;
    } catch (error) {
      console.warn('Error fetching Supabase lesson:', error);
      throw error;
    }
  }

  async getLessonByCourseAndSkill(courseId: string, skillId: string): Promise<Lesson | null> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getLessonByCourseAndSkill(courseId, skillId);
    }

    try {
      await this.requireAuthenticatedUser();
      const query = supabase
        .from('learner_lessons')
        .select('*')
        .eq('course_id', courseId)
        .eq('skill_id', skillId);
      if (courseId === MATH_MASTERY_COURSE) query.eq('is_locked', false);
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;

      return mapLearnerLesson(data);
    } catch (error) {
      console.warn('Error fetching Supabase lesson by course and skill:', error);
      throw error;
    }
  }

  async getBaseRoadmapNodes(courseId: string): Promise<LearningPathNode[]> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getBaseRoadmapNodes(courseId);
    }

    try {
      await this.requireAuthenticatedUser();
      if (courseId === MATH_MASTERY_COURSE) {
        const { data, error } = await supabase.rpc('get_math_progression');
        if (error) throw error;
        if (!Array.isArray(data) || !data.length) throw new LocalizedError('path.failed');
        return (data as MathProgressionRow[]).map((n) => ({
          id: n.id, courseId: n.course_id, skillId: n.skill_id, title: updatedUzbekSpelling(n.title),
          description: updatedUzbekSpelling(n.description), prerequisites: n.prerequisites, requiredScore: n.required_score,
          targetLessonId: n.target_lesson_id, estimatedMinutes: n.estimated_minutes, order: Number(n.order_index),
          status: n.status, isReinforcement: false, isOptional: n.is_optional,
          mastery: {
            state: n.mastery_state, answered: n.answered, correct: n.correct, requiredItems: n.required_items,
            passedCheckpoints: n.passed_checkpoints, requiredCheckpoints: n.required_checkpoints, reviewDue: n.review_due,
          },
        }));
      }
      const { data, error } = await supabase
        .from('roadmap_nodes')
        .select('*')
        .eq('course_id', courseId)
        .eq('is_active', true)
        .order('order_index', { ascending: true });

      if (error) throw error;
      if (!data) return [];

      return data.map((n) => ({
        id: n.id,
        courseId: n.course_id,
        skillId: n.skill_id,
        ...(typeof (n.skill_domain || n.skillDomain) === 'string' ? { skillDomain: n.skill_domain || n.skillDomain } : {}),
        ...(typeof (n.cefr_level || n.cefrLevel) === 'string' ? { cefrLevel: n.cefr_level || n.cefrLevel } : {}),
        ...(typeof (n.module_id || n.moduleId) === 'string' ? { moduleId: n.module_id || n.moduleId } : {}),
        ...(typeof (n.module_title || n.moduleTitle) === 'string' ? { moduleTitle: n.module_title || n.moduleTitle } : {}),
        ...(typeof (n.module_title_ru || n.moduleTitleRu) === 'string' ? { moduleTitleRu: n.module_title_ru || n.moduleTitleRu } : {}),
        ...(typeof (n.unit_id || n.unitId) === 'string' ? { unitId: n.unit_id || n.unitId } : {}),
        ...(typeof (n.can_do_objective || n.canDoObjective) === 'string' ? { canDoObjective: n.can_do_objective || n.canDoObjective } : {}),
        ...(typeof (n.can_do_objective_ru || n.canDoObjectiveRu) === 'string' ? { canDoObjectiveRu: n.can_do_objective_ru || n.canDoObjectiveRu } : {}),
        ...(typeof (n.node_kind || n.nodeKind) === 'string' ? { nodeKind: n.node_kind || n.nodeKind } : {}),
        ...(typeof (n.is_checkpoint ?? n.isCheckpoint) === 'boolean' ? { isCheckpoint: n.is_checkpoint ?? n.isCheckpoint } : {}),
        ...(typeof (n.has_rich_exercise ?? n.hasRichExercise) === 'boolean' ? { hasRichExercise: n.has_rich_exercise ?? n.hasRichExercise } : {}),
        ...(typeof (n.task_kind || n.taskKind) === 'string' ? { taskKind: n.task_kind || n.taskKind } : {}),
        title: updatedCourseText(n.title, n.course_id),
        ...(typeof (n.title_ru || n.titleRu) === 'string' ? { titleRu: n.title_ru || n.titleRu } : {}),
        description: updatedCourseText(n.description || '', n.course_id),
        ...(typeof (n.description_ru || n.descriptionRu) === 'string' ? { descriptionRu: n.description_ru || n.descriptionRu } : {}),
        prerequisites: Array.isArray(n.prerequisites) ? n.prerequisites : [],
        requiredScore: n.required_score ?? 50,
        isReinforcement: n.is_reinforcement ?? false,
        targetLessonId: n.target_lesson_id || undefined,
        estimatedMinutes: n.estimated_minutes ?? 15,
        order: Number(n.order_index ?? 0),
        orderIndex: Number(n.order_index ?? 0),
        status: 'locked' as const,
      }));
    } catch (error) {
      console.warn('Error fetching Supabase roadmap nodes:', error);
      throw error;
    }
  }

  async saveLesson(lesson: Lesson): Promise<void> {
    // Local cache only. Persisting AI-generated lessons to the global
    // `generated_lessons` table is exclusively the Edge Function's
    // responsibility (service_role) — clients must never write the shared
    // cache, otherwise one learner could poison content for everyone.
    const lessonLanguage = typeof lesson.language === 'string' ? lesson.language.trim().toLowerCase() : undefined;
    const shouldNormalizeUzbek = !lessonLanguage || lessonLanguage === 'uz';
    const normalized = shouldNormalizeUzbek
      ? normalizeUzbekData({ ...lesson }, lesson.courseId)
      : { ...lesson };
    this.localGeneratedLessons.set(lesson.id, normalized);
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      await (await this.demoRepository()).saveLesson(normalized);
    }
  }
}

export const supabaseLessonRepository = new SupabaseLessonRepository();
