import { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import { Lesson } from '@/domain/entities/Lesson';
import {
  readApprovedLessonMedia,
  sanitizeFlashcards,
} from '@/domain/entities/LessonMedia';
import { Question, QuestionType } from '@/domain/entities/Question';
import { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { registerSessionResetHandler } from '@/core/runtime/sessionReset';
import * as supabaseConfig from '@/core/config/supabase';
import { isSupabaseConfigured } from '@/core/config/supabase';
import { fetchAllPostgrestPages } from '@/core/utils/postgrestPagination';
import { isPlainRecord } from '@/core/utils/typeGuards';
import { updatedCourseText, updatedUzbekSpelling } from '@/core/locales/uzbekAlphabet';
import { LocalizedError } from '@/core/locales/LocalizedError';
import { MATH_MASTERY_COURSE } from '@/domain/personalization/learningStart';
import type { InMemoryLessonRepository } from './InMemoryLessonRepository';

interface MathProgressionRow {
  id: string;
  course_id: string;
  skill_id: string;
  title: string;
  title_ru?: string;
  description: string;
  description_ru?: string;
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

const sanitizeQuestion = (rawInput: unknown, courseId: string, skillId: string): Question => {
  const raw: Record<string, unknown> = isPlainRecord(rawInput) ? rawInput : {};
  const questionType = normalizeQuestionType(raw.questionType || raw.question_type);
  const rawEvalMode = raw.evaluationMode || raw.evaluation_mode;
  const evaluationMode =
    rawEvalMode === 'self_assessed' ||
    questionType === 'speaking_prompt' ||
    questionType === 'writing_prompt'
      ? 'self_assessed'
      : rawEvalMode === 'numeric' || rawEvalMode === 'code_exact' || rawEvalMode === 'deterministic'
      ? rawEvalMode
      : undefined;
  const media = readApprovedLessonMedia(raw.media);
  const rawPairs = raw.matchPairs || raw.match_pairs;
  const matchPairs = Array.isArray(rawPairs)
    ? rawPairs
        .filter(
          (pair): pair is { id: string; left: string; right: string; rightRu?: string } =>
            isPlainRecord(pair) &&
            typeof pair.id === 'string' &&
            typeof pair.left === 'string' &&
            typeof pair.right === 'string',
        )
    : undefined;
  const rawOrdered = raw.orderedTokens || raw.ordered_tokens;
  const orderedTokens = Array.isArray(rawOrdered)
    ? rawOrdered.filter((token: unknown): token is string => typeof token === 'string')
    : undefined;
  const rawRubric = raw.rubricCriteria || raw.rubric_criteria;
  const rubricCriteria = Array.isArray(rawRubric)
    ? rawRubric.filter(
        (crit): crit is { id: string; labelUz: string; labelRu: string } =>
          isPlainRecord(crit) &&
          typeof crit.id === 'string' &&
          typeof crit.labelUz === 'string' &&
          typeof crit.labelRu === 'string',
      )
    : undefined;
  const rawDialogue = raw.dialogueContext || raw.dialogue_context;
  const dialogueContext = Array.isArray(rawDialogue)
    ? rawDialogue.filter((line: unknown): line is string => typeof line === 'string')
    : undefined;
  const rawDialogueRu = raw.dialogueContextRu || raw.dialogue_context_ru;
  const dialogueContextRu = Array.isArray(rawDialogueRu)
    ? rawDialogueRu.filter((line: unknown): line is string => typeof line === 'string')
    : undefined;
  const rawOptionsRu = raw.optionsRu || raw.options_ru;
  const optionsRu = Array.isArray(rawOptionsRu)
    ? rawOptionsRu.filter((opt: unknown): opt is string => typeof opt === 'string')
    : undefined;

  const rawSkillVal = raw.skillId || raw.skill_id;
  const resolvedSkillId =
    typeof rawSkillVal === 'string' && rawSkillVal.trim().length > 0
      ? rawSkillVal.trim()
      : skillId;

  const pickStr = (a: unknown, b?: unknown): string | undefined => {
    if (typeof a === 'string' && a.length > 0) return a;
    if (typeof b === 'string' && b.length > 0) return b;
    return undefined;
  };
  const difficultyRaw = raw.difficulty;
  const difficulty: Question['difficulty'] =
    difficultyRaw === 'easy' || difficultyRaw === 'medium' || difficultyRaw === 'hard'
      ? difficultyRaw
      : 'medium';

  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    ...(pickStr(raw.practiceItemId, raw.practice_item_id)
      ? { practiceItemId: pickStr(raw.practiceItemId, raw.practice_item_id) }
      : {}),
    courseId,
    skillId: resolvedSkillId,
    ...(pickStr(raw.skillDomain, raw.skill_domain)
      ? { skillDomain: pickStr(raw.skillDomain, raw.skill_domain) }
      : {}),
    ...(pickStr(raw.cefrLevel, raw.cefr_level)
      ? { cefrLevel: pickStr(raw.cefrLevel, raw.cefr_level) as Question['cefrLevel'] }
      : {}),
    ...(typeof raw.topic === 'string' ? { topic: raw.topic } : {}),
    text: typeof raw.text === 'string' ? updatedCourseText(raw.text, courseId) : '',
    ...(pickStr(raw.textRu, raw.text_ru) ? { textRu: pickStr(raw.textRu, raw.text_ru) } : {}),
    contextSnippet: pickStr(raw.contextSnippet, raw.context_snippet),
    ...(pickStr(raw.contextSnippetRu, raw.context_snippet_ru)
      ? { contextSnippetRu: pickStr(raw.contextSnippetRu, raw.context_snippet_ru) }
      : {}),
    questionType,
    ...(evaluationMode ? { evaluationMode } : {}),
    formulaLatex: pickStr(raw.formulaLatex, raw.formula_latex),
    audioSimText: pickStr(raw.audioSimText, raw.audio_sim_text),
    audioSimSpeaker: pickStr(raw.audioSimSpeaker, raw.audio_sim_speaker),
    options: Array.isArray(raw.options)
      ? raw.options
          .filter((opt): opt is string => typeof opt === 'string')
          .map((text) => updatedCourseText(text, courseId))
      : [],
    ...(optionsRu && optionsRu.length > 0 ? { optionsRu } : {}),
    ...(pickStr(raw.blankTemplate, raw.blank_template)
      ? { blankTemplate: pickStr(raw.blankTemplate, raw.blank_template) }
      : {}),
    ...(pickStr(raw.sentenceWithError, raw.sentence_with_error)
      ? { sentenceWithError: pickStr(raw.sentenceWithError, raw.sentence_with_error) }
      : {}),
    ...(dialogueContext && dialogueContext.length > 0 ? { dialogueContext } : {}),
    ...(dialogueContextRu && dialogueContextRu.length > 0 ? { dialogueContextRu } : {}),
    ...(matchPairs && matchPairs.length > 0 ? { matchPairs } : {}),
    ...(orderedTokens && orderedTokens.length > 0 ? { orderedTokens } : {}),
    ...(pickStr(raw.sampleResponse, raw.sample_response)
      ? { sampleResponse: pickStr(raw.sampleResponse, raw.sample_response) }
      : {}),
    ...(rubricCriteria && rubricCriteria.length > 0 ? { rubricCriteria } : {}),
    ...(pickStr(raw.selfAssessmentNoticeUz, raw.self_assessment_notice_uz)
      ? { selfAssessmentNoticeUz: pickStr(raw.selfAssessmentNoticeUz, raw.self_assessment_notice_uz) }
      : {}),
    ...(pickStr(raw.selfAssessmentNoticeRu, raw.self_assessment_notice_ru)
      ? { selfAssessmentNoticeRu: pickStr(raw.selfAssessmentNoticeRu, raw.self_assessment_notice_ru) }
      : {}),
    difficulty,
    explanation: '',
    wrongFeedback: (() => {
      const value = pickStr(raw.wrongFeedback, raw.wrong_feedback);
      return value ? updatedCourseText(value, courseId) : undefined;
    })(),
    wrongFeedbackRu: pickStr(raw.wrongFeedbackRu, raw.wrong_feedback_ru),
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

const VALID_LESSON_STEP_TYPES = new Set<string>([
  'concept',
  'formula',
  'visual_example',
  'audio_simulation',
  'interactive_question',
  'flashcard',
  'theory',
  'summary',
  'flashcard_drill',
]);

const sanitizeSteps = (steps: unknown, courseId: string, skillId: string, fallbackQuestion?: Question): Lesson['steps'] => {
  if (!Array.isArray(steps)) return [];
  return steps.filter(isPlainRecord).map((step, index) => {
    const rawQuestion = step.interactiveQuestion || step.interactive_question;
    const rawNotes = step.highlightNotes || step.highlight_notes;
    const rawNotesRu = step.highlightNotesRu || step.highlight_notes_ru;
    const rawFormula = step.formulaData || step.formula_data;
    const rawVisual = step.visualModelData || step.visual_model_data;
    const pickStr = (a: unknown, b?: unknown): string | undefined => {
      if (typeof a === 'string' && a.length > 0) return a;
      if (typeof b === 'string' && b.length > 0) return b;
      return undefined;
    };
    const rawStepNum = step.stepNumber ?? step.step_number;
    const stepType =
      typeof step.type === 'string' && VALID_LESSON_STEP_TYPES.has(step.type)
        ? step.type
        : 'theory';
    return {
      id: typeof step.id === 'string' ? step.id : `step_${index + 1}`,
      stepNumber: typeof rawStepNum === 'number' && Number.isFinite(rawStepNum) ? rawStepNum : index + 1,
      type: stepType as Lesson['steps'][number]['type'],
      title: typeof step.title === 'string' ? updatedCourseText(step.title, courseId) : '',
      ...(pickStr(step.titleRu, step.title_ru) ? { titleRu: pickStr(step.titleRu, step.title_ru) } : {}),
      subtitle: typeof step.subtitle === 'string' ? updatedCourseText(step.subtitle, courseId) : undefined,
      ...(pickStr(step.subtitleRu, step.subtitle_ru) ? { subtitleRu: pickStr(step.subtitleRu, step.subtitle_ru) } : {}),
      content: typeof step.content === 'string' ? updatedCourseText(step.content, courseId) : '',
      ...(pickStr(step.contentRu, step.content_ru) ? { contentRu: pickStr(step.contentRu, step.content_ru) } : {}),
      highlightNotes: Array.isArray(rawNotes)
        ? rawNotes
            .filter((item): item is string => typeof item === 'string')
            .map((text) => updatedCourseText(text, courseId))
        : undefined,
      ...(Array.isArray(rawNotesRu)
        ? { highlightNotesRu: rawNotesRu.filter((item): item is string => typeof item === 'string') }
        : {}),
      formulaData: isPlainRecord(rawFormula) ? (rawFormula as unknown as Lesson['steps'][number]['formulaData']) : undefined,
      visualModelData: isPlainRecord(rawVisual)
        ? (rawVisual as unknown as Lesson['steps'][number]['visualModelData'])
        : undefined,
      flashcards: sanitizeFlashcards(step.flashcards)?.map((card) => ({
        ...card,
        backUz: updatedUzbekSpelling(card.backUz),
        exampleUz: updatedUzbekSpelling(card.exampleUz),
      })),
      masteryCheckpoint: step.masteryCheckpoint === 'application' || step.masteryCheckpoint === 'retrieval'
        ? step.masteryCheckpoint : undefined,
      computerVisual: isPlainRecord(step.computerVisual)
        ? (step.computerVisual as unknown as Lesson['steps'][number]['computerVisual'])
        : undefined,
      computerActivity: isPlainRecord(step.computerActivity)
        ? (step.computerActivity as unknown as Lesson['steps'][number]['computerActivity'])
        : undefined,
      media: readApprovedLessonMedia(step.media),
      interactiveQuestion: isPlainRecord(rawQuestion)
        ? sanitizeQuestion(rawQuestion, courseId, skillId)
        : (step.type === 'interactive_question' || index === steps.length - 1) ? fallbackQuestion : undefined,
    };
  });
};

function isComputerLessonContent(value: unknown): value is NonNullable<Lesson['computerContent']> {
  if (!isPlainRecord(value)) return false;
  return (
    typeof value.moduleId === 'string' &&
    typeof value.moduleTitle === 'string' &&
    Array.isArray(value.objectives) &&
    Array.isArray(value.terms) &&
    Array.isArray(value.examples) &&
    Array.isArray(value.sources)
  );
}

/** Maps safe views without inventing unscorable synthetic question ids. */
export function mapLearnerLesson(rowInput: unknown): Lesson {
  if (!isPlainRecord(rowInput)) {
    throw new Error('Dars ma’lumoti yaroqsiz formatda qaytdi.');
  }
  const row = rowInput;
  if (row.is_locked === true) throw new LocalizedError('lesson.prerequisites');
  const courseId = typeof row.course_id === 'string' ? row.course_id : String(row.courseId ?? '');
  const skillId = typeof row.skill_id === 'string' ? row.skill_id : String(row.skillId ?? '');
  const firstQuestion = Array.isArray(row.questions) && row.questions.length > 0 && isPlainRecord(row.questions[0])
    ? sanitizeQuestion(row.questions[0], courseId, skillId) : undefined;
  const steps = sanitizeSteps(row.steps, courseId, skillId, firstQuestion);
  const rawReinf = row.reinforcement_exercise || row.reinforcementExercise;
  const reinforcementExercise = isPlainRecord(rawReinf)
    ? sanitizeQuestion(rawReinf, courseId, skillId)
    : firstQuestion || steps.find((step) => step.interactiveQuestion)?.interactiveQuestion;
  if (!isValidReinforcementShape(reinforcementExercise)) {
    throw new Error('Darsning serverda baholanadigan savoli topilmadi.');
  }
  const rawAlt = row.alternate_exercise || row.alternateExercise;
  const alternateExercise = isPlainRecord(rawAlt) ? sanitizeQuestion(rawAlt, courseId, skillId) : undefined;
  const isDeterministicFallback =
    row.is_fallback === true ||
    row.isFallback === true ||
    row.generation_model === 'deterministic-fallback';
  const hasAiProvenance = Boolean(
    row.generation_model ||
      row.provider ||
      row.is_ai_generated === true ||
      row.isAiGenerated === true ||
      String(row.id ?? '').startsWith('lesson_ai_'),
  );
  const isAiGenerated = !isDeterministicFallback && hasAiProvenance;
  const isFormativeOnly =
    row.is_formative_only === true ||
    row.isFormativeOnly === true ||
    isAiGenerated ||
    isDeterministicFallback ||
    String(row.id ?? '').startsWith('lesson_ai_') ||
    String(row.id ?? '').startsWith('lesson_fallback_');
  const pickStr = (a: unknown, b?: unknown): string | undefined => {
    if (typeof a === 'string' && a.length > 0) return a;
    if (typeof b === 'string' && b.length > 0) return b;
    return undefined;
  };
  return {
    id: typeof row.id === 'string' ? row.id : String(row.id ?? ''),
    courseId,
    skillId,
    ...(pickStr(row.skill_domain, row.skillDomain) ? { skillDomain: pickStr(row.skill_domain, row.skillDomain) } : {}),
    ...(pickStr(row.communicative_focus, row.communicativeFocus)
      ? { communicativeFocus: pickStr(row.communicative_focus, row.communicativeFocus) }
      : {}),
    ...(pickStr(row.cefr_level, row.cefrLevel)
      ? { cefrLevel: pickStr(row.cefr_level, row.cefrLevel) as Lesson['cefrLevel'] }
      : {}),
    ...(pickStr(row.module_id, row.moduleId) ? { moduleId: pickStr(row.module_id, row.moduleId) } : {}),
    ...(pickStr(row.unit_id, row.unitId) ? { unitId: pickStr(row.unit_id, row.unitId) } : {}),
    ...(pickStr(row.can_do_objective, row.canDoObjective)
      ? { canDoObjective: pickStr(row.can_do_objective, row.canDoObjective) }
      : {}),
    ...(pickStr(row.can_do_objective_ru, row.canDoObjectiveRu)
      ? { canDoObjectiveRu: pickStr(row.can_do_objective_ru, row.canDoObjectiveRu) }
      : {}),
    ...(Array.isArray(row.prerequisites)
      ? { prerequisites: row.prerequisites.filter((p): p is string => typeof p === 'string') }
      : {}),
    title: typeof row.title === 'string' ? updatedCourseText(row.title, courseId) : '',
    ...(pickStr(row.title_ru, row.titleRu) ? { titleRu: pickStr(row.title_ru, row.titleRu) } : {}),
    estimatedMinutes: typeof row.estimated_minutes === 'number' && row.estimated_minutes > 0 ? row.estimated_minutes : 15,
    summary: typeof row.summary === 'string' ? updatedCourseText(row.summary, courseId) : '',
    ...(pickStr(row.summary_ru, row.summaryRu) ? { summaryRu: pickStr(row.summary_ru, row.summaryRu) } : {}),
    ...(pickStr(row.official_cefr_disclaimer_uz, row.officialCefrDisclaimerUz)
      ? { officialCefrDisclaimerUz: pickStr(row.official_cefr_disclaimer_uz, row.officialCefrDisclaimerUz) }
      : {}),
    ...(pickStr(row.official_cefr_disclaimer_ru, row.officialCefrDisclaimerRu)
      ? { officialCefrDisclaimerRu: pickStr(row.official_cefr_disclaimer_ru, row.officialCefrDisclaimerRu) }
      : {}),
    ...(isPlainRecord(row.pedagogy17) ? { pedagogy17: row.pedagogy17 as unknown as Lesson['pedagogy17'] } : {}),
    steps,
    ...(() => {
      const rawComputer = row.computer_content ?? row.computerContent;
      return isComputerLessonContent(rawComputer) ? { computerContent: rawComputer } : {};
    })(),
    requiresMastery: Boolean(row.requires_mastery || row.requiresMastery || steps.some((step) => step.masteryCheckpoint)),
    reinforcementExercise,
    ...(alternateExercise ? { alternateExercise } : {}),
    isAiGenerated,
    isDeterministicFallback,
    ...(isFormativeOnly ? { isFormativeOnly: true } : {}),
  };
}

export class SupabaseLessonRepository implements ILessonRepository {
  private demoRepoPromise?: Promise<InMemoryLessonRepository>;
  private demoRepoInstance?: InMemoryLessonRepository;
  private liveRuntimeLessons = new Map<string, Lesson>();

  private demoRepository(): Promise<InMemoryLessonRepository> {
    this.demoRepoPromise ??= import('./InMemoryDemoFacade').then((module) => {
      this.demoRepoInstance = module.inMemoryLessonRepository;
      return module.inMemoryLessonRepository;
    }).catch((err) => {
      this.demoRepoPromise = undefined;
      throw err;
    });
    return this.demoRepoPromise;
  }

  private async requireAuthenticatedUser() {
    const client = supabaseConfig.supabase ?? (await supabaseConfig.getSupabaseClient());
    if (typeof client.auth?.getSession === 'function') {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (!sessionError && sessionData?.session?.user) {
        return client;
      }
    }
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('Autentifikatsiyadan ötilmagan.');
    return client;
  }

  getCachedDemoLessonSync(lessonId: string): Lesson | null {
    if (!isDemoRuntimeActive() && isSupabaseConfigured) {
      return null;
    }
    return this.demoRepoInstance?.getLessonByIdSync(lessonId) ?? null;
  }

  async getLessonById(lessonId: string): Promise<Lesson | null> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getLessonById(lessonId);
    }

    try {
      const client = await this.requireAuthenticatedUser();
      // 1. Check the learner-safe curated lesson view. The raw lessons table
      // contains answer keys in JSONB and is never queried by learners.
      const { data: lessonRow, error: lessonError } = await client
        .from('learner_lessons')
        .select('*')
        .eq('id', lessonId)
        .maybeSingle();
      if (lessonError) throw lessonError;

      if (lessonRow) {
        return mapLearnerLesson(lessonRow);
      }

      // 2. Check generated_lessons cache table
      const { data: genRow, error: generatedError } = await client
        .from('learner_generated_lessons')
        .select('*')
        .eq('id', lessonId)
        .maybeSingle();
      if (generatedError) throw generatedError;

      if (genRow) {
        return mapLearnerLesson(genRow);
      }

      const liveCached = this.liveRuntimeLessons.get(lessonId);
      if (liveCached) {
        return { ...liveCached };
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
      const client = await this.requireAuthenticatedUser();
      const query = client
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
      if (data) return mapLearnerLesson(data);

      // 2. Check cached AI-generated lessons for non-Math courses (non-expired, no is_locked column)
      if (courseId !== MATH_MASTERY_COURSE) {
        const nowIso = new Date().toISOString();
        const { data: genData, error: genError } = await client
          .from('learner_generated_lessons')
          .select('*')
          .eq('course_id', courseId)
          .eq('skill_id', skillId)
          .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (genError) throw genError;
        if (genData) return mapLearnerLesson(genData);
      }

      // 3. Check live runtime cache (excluding deterministic fallbacks)
      const runtimeMatches = [...this.liveRuntimeLessons.values()].reverse();
      for (const cached of runtimeMatches) {
        if (
          cached.courseId === courseId &&
          cached.skillId === skillId &&
          !cached.isDeterministicFallback &&
          !cached.id.startsWith('lesson_fallback_')
        ) {
          return { ...cached };
        }
      }

      return null;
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
      const client = await this.requireAuthenticatedUser();
      if (courseId === MATH_MASTERY_COURSE) {
        const { data, error } = await client.rpc('get_math_progression');
        if (error) throw error;
        if (!Array.isArray(data) || !data.length) throw new LocalizedError('path.failed');
        return (data as unknown as MathProgressionRow[]).map((n) => ({
          id: n.id, courseId: n.course_id, skillId: n.skill_id, title: updatedUzbekSpelling(n.title),
          ...(typeof n.title_ru === 'string' && n.title_ru ? { titleRu: n.title_ru } : {}),
          description: updatedUzbekSpelling(n.description),
          ...(typeof n.description_ru === 'string' && n.description_ru ? { descriptionRu: n.description_ru } : {}),
          prerequisites: n.prerequisites, requiredScore: n.required_score,
          targetLessonId: n.target_lesson_id, estimatedMinutes: n.estimated_minutes, order: Number(n.order_index),
          status: n.status, isReinforcement: false, isOptional: n.is_optional,
          mastery: {
            state: n.mastery_state, answered: n.answered, correct: n.correct, requiredItems: n.required_items,
            passedCheckpoints: n.passed_checkpoints, requiredCheckpoints: n.required_checkpoints, reviewDue: n.review_due,
          },
        }));
      }
      const data = await fetchAllPostgrestPages<Record<string, unknown>>(
        () =>
          client
            .from('roadmap_nodes')
            .select('*')
            .eq('course_id', courseId)
            .eq('is_active', true)
            .order('order_index', { ascending: true }) as never,
        undefined,
        undefined,
        'id',
      );
      if (!data.length) return [];

      const pickNodeStr = (a: unknown, b?: unknown): string | undefined => {
        if (typeof a === 'string' && a.length > 0) return a;
        if (typeof b === 'string' && b.length > 0) return b;
        return undefined;
      };

      return data.map((n) => ({
        id: String(n.id ?? ''),
        courseId: String(n.course_id ?? courseId),
        skillId: String(n.skill_id ?? ''),
        ...(pickNodeStr(n.skill_domain, n.skillDomain) ? { skillDomain: pickNodeStr(n.skill_domain, n.skillDomain) } : {}),
        ...(pickNodeStr(n.cefr_level, n.cefrLevel)
          ? { cefrLevel: pickNodeStr(n.cefr_level, n.cefrLevel) as LearningPathNode['cefrLevel'] }
          : {}),
        ...(pickNodeStr(n.module_id, n.moduleId) ? { moduleId: pickNodeStr(n.module_id, n.moduleId) } : {}),
        ...(pickNodeStr(n.module_title, n.moduleTitle) ? { moduleTitle: pickNodeStr(n.module_title, n.moduleTitle) } : {}),
        ...(pickNodeStr(n.module_title_ru, n.moduleTitleRu)
          ? { moduleTitleRu: pickNodeStr(n.module_title_ru, n.moduleTitleRu) }
          : {}),
        ...(pickNodeStr(n.unit_id, n.unitId) ? { unitId: pickNodeStr(n.unit_id, n.unitId) } : {}),
        ...(pickNodeStr(n.can_do_objective, n.canDoObjective)
          ? { canDoObjective: pickNodeStr(n.can_do_objective, n.canDoObjective) }
          : {}),
        ...(pickNodeStr(n.can_do_objective_ru, n.canDoObjectiveRu)
          ? { canDoObjectiveRu: pickNodeStr(n.can_do_objective_ru, n.canDoObjectiveRu) }
          : {}),
        ...(pickNodeStr(n.node_kind, n.nodeKind)
          ? { nodeKind: pickNodeStr(n.node_kind, n.nodeKind) as LearningPathNode['nodeKind'] }
          : {}),
        ...(typeof (n.is_checkpoint ?? n.isCheckpoint) === 'boolean'
          ? { isCheckpoint: Boolean(n.is_checkpoint ?? n.isCheckpoint) }
          : {}),
        ...(typeof (n.has_rich_exercise ?? n.hasRichExercise) === 'boolean'
          ? { hasRichExercise: Boolean(n.has_rich_exercise ?? n.hasRichExercise) }
          : {}),
        ...(pickNodeStr(n.task_kind, n.taskKind)
          ? { taskKind: pickNodeStr(n.task_kind, n.taskKind) as LearningPathNode['taskKind'] }
          : {}),
        title: typeof n.title === 'string' ? updatedCourseText(n.title, courseId) : '',
        ...(pickNodeStr(n.title_ru, n.titleRu) ? { titleRu: pickNodeStr(n.title_ru, n.titleRu) } : {}),
        description: typeof n.description === 'string' ? updatedCourseText(n.description, courseId) : '',
        ...(pickNodeStr(n.description_ru, n.descriptionRu)
          ? { descriptionRu: pickNodeStr(n.description_ru, n.descriptionRu) }
          : {}),
        prerequisites: Array.isArray(n.prerequisites)
          ? n.prerequisites.filter((p): p is string => typeof p === 'string')
          : [],
        requiredScore: typeof n.required_score === 'number' ? n.required_score : 50,
        isReinforcement: typeof n.is_reinforcement === 'boolean' ? n.is_reinforcement : false,
        targetLessonId: typeof n.target_lesson_id === 'string' && n.target_lesson_id ? n.target_lesson_id : undefined,
        estimatedMinutes: typeof n.estimated_minutes === 'number' ? n.estimated_minutes : 15,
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
    // Never cache deterministic fallback lessons so recovery retries live generation cleanly.
    if (lesson.isDeterministicFallback || lesson.id.startsWith('lesson_fallback_')) {
      return;
    }
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      await (await this.demoRepository()).saveLesson(lesson);
      return;
    }
    this.liveRuntimeLessons.set(lesson.id, { ...lesson });
  }

  clearRuntimeCache(): void {
    this.liveRuntimeLessons.clear();
    this.demoRepoInstance?.clearRuntimeCache();
  }
}

export const supabaseLessonRepository = new SupabaseLessonRepository();

registerSessionResetHandler(() => {
  supabaseLessonRepository.clearRuntimeCache();
});
