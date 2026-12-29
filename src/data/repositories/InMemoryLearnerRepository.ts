import {
  ILearnerRepository,
  AnswerAttemptRecord,
  PlacementAttemptData,
  ReinforcementCompletionContext,
  SubmitAnswerAttemptRequest,
  SubmitAnswerAttemptResult,
  DailyActivitySummary,
  LessonQuestionVariantState,
  RequestQuestionVariantResult,
  VariantIssueMeta,
} from '@/domain/repositories/ILearnerRepository';
import { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { Lesson } from '@/domain/entities/Lesson';
import { SkillScore } from '@/domain/entities/SkillScore';
import { computeNextFlashcardSrs } from '@/domain/personalization/FlashcardSrsEngine';
import { SkillScoringEngine } from '@/domain/personalization/SkillScoringEngine';
import { SEED_ROADMAP_NODES } from '@/data/datasources/roadmaps';
import {
  findQuestionInLesson,
  loadDemoStarterLessonByCourse,
  loadDemoStarterLessonById,
} from '@/data/datasources/demoStarterLessons';
import {
  loadComputerLiteracyRoadmapIndex,
  loadPhysicsRoadmapIndex,
  loadTurkishRoadmapOnly,
} from '@/data/datasources/roadmapIndexes';
import { getQuestionAnswerKey } from '@/core/runtime/questionAnswerKeys';
import { normalizeUzbekData, updatedCourseText } from '@/core/locales/uzbekAlphabet';
import { computeQuestionContentHash } from '@/domain/variants/contentHash';
import { deriveDemoSeed } from '@/domain/variants/prng';
import { issueVariant, type VariantHistory } from '@/domain/variants/engine';
import type { ParametricKindId } from '@/domain/variants/generators';
import type { PoolCandidate } from '@/domain/variants/pool';
import questionTemplatesJson from '../../../content/variants/question-templates.json';
import {
  Question,
  evaluateSentenceOrder,
  evaluateWordMatch,
  getLocalizedMistakeFeedback,
  getLocalizedQuestionExplanation,
  matchesAcceptedAnswer,
  normalizeFreeTextAnswer,
} from '@/domain/entities/Question';
import { countWords } from '@/domain/assessment/tysScoring';

function buildFreeTextWrongFeedback(
  rawAnswer: string,
  question: Question,
  language: 'uz' | 'ru' = 'uz'
): string {
  const normalized = normalizeFreeTextAnswer(rawAnswer);
  if (question.id === 'q_lesson_eng_starter_quiz') {
    if (!normalized) {
      return language === 'ru'
        ? 'Поле ответа пустое. Напишите полную фразу знакомства на английском.'
        : 'Javob maydoni böş. Ingliz tilida töliq tanişuv gapini yozing.';
    }
    if (normalized === 'sam') {
      return language === 'ru'
        ? 'Одного имени недостаточно. Чтобы представиться по-английски, напишите полную фразу с «I\'m ...» или «My name is ...».'
        : 'Faqat ismning özi yetarli emas. Ingliz tilida özingizni taniştiriş uçun «I\'m ...» yoki «My name is ...» şaklida töliq gap yozing.';
    }
    if (normalized === 'goodbye' || normalized === 'bye' || normalized === 'good bye') {
      return language === 'ru'
        ? '«Goodbye» означает «до свидания». Собеседник спросил ваше имя («What\'s your name?»), поэтому ответьте фразой «I\'m ...» или «My name is ...».'
        : '«Goodbye» — xayrlaşuv sözi. Suhbatdoş «What\'s your name?» deb ismingizni söradi, şuning uçun «I\'m ...» yoki «My name is ...» deb özingizni taniştiring.';
    }
    if (normalized === 'hello' || normalized === 'hi') {
      return language === 'ru'
        ? 'Приветствие верное, но нужно также назвать своё имя с помощью «I\'m ...» или «My name is ...».'
        : 'Salomlaşiş yaxşi, lekin ismingizni ham aytişingiz kerak. «I\'m ...» yoki «My name is ...» şaklida töliq gap yozing.';
    }
  } else if (!normalized) {
    return language === 'ru'
      ? 'Поле ответа пустое. Напишите ответ на английском.'
      : 'Javob maydoni böş. Ingliz tilida javob yozing.';
  }
  return getLocalizedMistakeFeedback(question, rawAnswer, language);
}

function parseWordMatchSubmission(rawAnswer: string): Record<string, string> {
  try {
    const parsed = JSON.parse(rawAnswer) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const safe: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        if (typeof value === 'string') {
          safe[key] = value;
        }
      }
      return safe;
    }
  } catch { /* fallback empty */ }
  return {};
}

function canonicalizeWordMatchJson(rawAnswer: string): string {
  const parsed = parseWordMatchSubmission(rawAnswer);
  const sortedEntries = Object.entries(parsed).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(sortedEntries));
}

function parseSentenceOrderSubmission(rawAnswer: string): string[] {
  try {
    const parsed = JSON.parse(rawAnswer) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch { /* fallback split */ }
  return rawAnswer.trim() ? rawAnswer.trim().split(/\s+/) : [];
}

function parseSelfAssessedSubmission(rawAnswer: string): { response: string; criteria: string[] } {
  try {
    const parsed = JSON.parse(rawAnswer) as unknown;
    if (parsed && typeof parsed === 'object' && 'response' in parsed) {
      const obj = parsed as { response?: unknown; criteria?: unknown };
      return {
        response: typeof obj.response === 'string' ? obj.response.trim() : '',
        criteria: Array.isArray(obj.criteria)
          ? obj.criteria.filter((c): c is string => typeof c === 'string')
          : [],
      };
    }
  } catch { /* raw string fallback */ }
  return { response: rawAnswer.trim(), criteria: [] };
}

const DEFAULT_PROFILE: LearnerProfile = {
  id: 'learner_default_01',
  name: 'Foydalanuvçi',
  firstName: 'Foydalanuvçi',
  lastName: '',
  email: '',
  selectedCourseId: 'course_math_01',
  goal: 'mastery',
  dailyMinutes: 15,
  initialLevel: 'intermediate',
  xp: 0,
  streakDays: 0,
  lastActiveDate: '',
  scoresByCourse: {},
  placementScoreByCourse: {},
  placementCefrByCourse: {},
  placementSkillScoresByCourse: {},
  completedLessonIds: [],
  completedNodeIds: [],
  completedReinforcementIds: [],
  flashcardSrsByCourse: {},
  createdAt: Date.now(),
};

// Deep clone: DEFAULT_PROFILE's nested objects/arrays must NEVER be shared
// between repository instances (shallow spreads leaked completed-node and
// score state across instances — a cross-profile data leak).
const createDefaultProfile = (): LearnerProfile =>
  JSON.parse(JSON.stringify(DEFAULT_PROFILE)) as LearnerProfile;
const DEMO_PROGRESS_KEY = 'bilimyol_demo_progress';

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const normalizeStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const normalizeNestedRecordMap = <T,>(value: unknown): Record<string, Record<string, T>> => {
  if (!isPlainRecord(value)) return {};
  const result: Record<string, Record<string, T>> = {};
  for (const [courseId, inner] of Object.entries(value)) {
    if (isPlainRecord(inner)) {
      result[courseId] = inner as Record<string, T>;
    }
  }
  return result;
};

const normalizeStoredProfile = (raw: unknown): LearnerProfile => {
  const defaults = createDefaultProfile();
  if (!isPlainRecord(raw)) return defaults;

  const dailyMinutes =
    raw.dailyMinutes === 15 || raw.dailyMinutes === 30 || raw.dailyMinutes === 60
      ? raw.dailyMinutes
      : defaults.dailyMinutes;
  const goal =
    raw.goal === 'mastery' || raw.goal === 'exam_prep' || raw.goal === 'skills_boost'
      ? raw.goal
      : defaults.goal;
  const initialLevel =
    raw.initialLevel === 'beginner' || raw.initialLevel === 'intermediate' || raw.initialLevel === 'advanced'
      ? raw.initialLevel
      : defaults.initialLevel;

  return {
    ...defaults,
    id: typeof raw.id === 'string' && raw.id ? raw.id : defaults.id,
    name: typeof raw.name === 'string' ? raw.name : defaults.name,
    firstName: typeof raw.firstName === 'string' ? raw.firstName : defaults.firstName,
    lastName: typeof raw.lastName === 'string' ? raw.lastName : defaults.lastName,
    email: typeof raw.email === 'string' ? raw.email : defaults.email,
    avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : undefined,
    selectedCourseId:
      typeof raw.selectedCourseId === 'string' && raw.selectedCourseId.trim()
        ? raw.selectedCourseId
        : defaults.selectedCourseId,
    goal,
    dailyMinutes,
    initialLevel,
    courseLevels: isPlainRecord(raw.courseLevels) ? (raw.courseLevels as LearnerProfile['courseLevels']) : undefined,
    xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) && raw.xp >= 0 ? raw.xp : defaults.xp,
    streakDays:
      typeof raw.streakDays === 'number' && Number.isFinite(raw.streakDays) && raw.streakDays >= 0
        ? raw.streakDays
        : defaults.streakDays,
    lastActiveDate: typeof raw.lastActiveDate === 'string' ? raw.lastActiveDate : defaults.lastActiveDate,
    scoresByCourse: normalizeNestedRecordMap(raw.scoresByCourse),
    placementScoreByCourse: isPlainRecord(raw.placementScoreByCourse)
      ? (raw.placementScoreByCourse as Record<string, number>)
      : {},
    placementCefrByCourse: isPlainRecord(raw.placementCefrByCourse)
      ? (raw.placementCefrByCourse as LearnerProfile['placementCefrByCourse'])
      : {},
    placementSkillScoresByCourse: normalizeNestedRecordMap(raw.placementSkillScoresByCourse),
    completedLessonIds: normalizeStringArray(raw.completedLessonIds),
    completedNodeIds: normalizeStringArray(raw.completedNodeIds),
    completedReinforcementIds: normalizeStringArray(raw.completedReinforcementIds),
    flashcardSrsByCourse: normalizeNestedRecordMap(raw.flashcardSrsByCourse),
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : defaults.createdAt,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : undefined,
  };
};

const DEMO_VARIANT_TEMPLATES = new Map<string, ParametricKindId>(
  (questionTemplatesJson as Array<{ questionId: string; kind: ParametricKindId }>).map((entry) => [
    entry.questionId,
    entry.kind,
  ]),
);

interface DemoIssuedVariantRecord {
  issueId: string;
  lessonId: string;
  courseId: string;
  skillId: string;
  baseQuestionId: string;
  variantQuestionId: string;
  kind: 'parametric' | 'pool' | 'ai';
  templateId?: string | null;
  generationSeed?: number;
  contentHash: string;
  attemptNo: number;
  requestKey: string;
  status: 'active' | 'answered_correct' | 'answered_wrong';
  question: Question;
  privateKey: {
    correctIndex: number;
    acceptedAnswers?: string[];
    explanation: string;
    explanationRu?: string;
    wrongFeedback?: string;
    wrongFeedbackRu?: string;
    matchPairs?: Question['matchPairs'];
    orderedTokens?: Question['orderedTokens'];
  };
}

export class InMemoryLearnerRepository implements ILearnerRepository {
  readonly supportsNodeCompletion = true;
  private profile: LearnerProfile = createDefaultProfile();
  private answerAttempts: AnswerAttemptRecord[] = [];
  private processedActionKeys: Set<string> = new Set();
  private recordedActivityDates: Set<string> = new Set();
  private studyMinutesByDate: Record<string, number> = {};
  private lessonsCompletedByDate: Record<string, number> = {};
  private issuedVariants: DemoIssuedVariantRecord[] = [];
  private variantKeysByQuestionId: Map<string, Question> = new Map();

  constructor(private readonly tabStorage?: () => Storage) {
    try {
      const stored = JSON.parse(this.tabStorage?.().getItem(DEMO_PROGRESS_KEY) ?? 'null');
      if (stored?.profile?.id !== DEFAULT_PROFILE.id || !Array.isArray(stored.answerAttempts) ||
        !Array.isArray(stored.processedActionKeys) || !Array.isArray(stored.recordedActivityDates)) return;
      this.profile = normalizeStoredProfile(stored.profile);
      this.answerAttempts = stored.answerAttempts.filter(
        (attempt: unknown): attempt is AnswerAttemptRecord => isPlainRecord(attempt),
      );
      this.processedActionKeys = new Set(normalizeStringArray(stored.processedActionKeys));
      this.recordedActivityDates = new Set(normalizeStringArray(stored.recordedActivityDates));
      if (isPlainRecord(stored.studyMinutesByDate)) {
        for (const [date, mins] of Object.entries(stored.studyMinutesByDate)) {
          if (typeof mins === 'number' && Number.isFinite(mins) && mins >= 0) {
            this.studyMinutesByDate[date] = Math.round(mins);
          }
        }
      }
      if (isPlainRecord(stored.lessonsCompletedByDate)) {
        for (const [date, count] of Object.entries(stored.lessonsCompletedByDate)) {
          if (typeof count === 'number' && Number.isFinite(count) && count >= 0) {
            this.lessonsCompletedByDate[date] = Math.round(count);
          }
        }
      }
      if (Array.isArray(stored.issuedVariants)) {
        this.issuedVariants = stored.issuedVariants.filter(
          (item: unknown): item is DemoIssuedVariantRecord =>
            isPlainRecord(item) &&
            typeof item.variantQuestionId === 'string' &&
            typeof item.baseQuestionId === 'string' &&
            isPlainRecord(item.question) &&
            isPlainRecord(item.privateKey),
        );
        for (const v of this.issuedVariants) {
          this.registerPrivateVariantGradingKey(v);
        }
      }
    } catch { /* A malformed snapshot starts a fresh demo. */ }
  }

  private registerPrivateVariantGradingKey(rec: DemoIssuedVariantRecord) {
    this.variantKeysByQuestionId.set(rec.variantQuestionId, {
      ...rec.question,
      correctIndex: rec.privateKey.correctIndex,
      acceptedAnswers: rec.privateKey.acceptedAnswers,
      explanation: rec.privateKey.explanation,
      explanationRu: rec.privateKey.explanationRu,
      wrongFeedback: rec.privateKey.wrongFeedback,
      wrongFeedbackRu: rec.privateKey.wrongFeedbackRu,
      matchPairs: rec.privateKey.matchPairs ?? rec.question.matchPairs,
      orderedTokens: rec.privateKey.orderedTokens ?? rec.question.orderedTokens,
    });
  }

  private saveTabProgress() {
    try {
      this.tabStorage?.().setItem(DEMO_PROGRESS_KEY, JSON.stringify({
        profile: this.profile,
        answerAttempts: this.answerAttempts,
        processedActionKeys: [...this.processedActionKeys],
        recordedActivityDates: [...this.recordedActivityDates],
        studyMinutesByDate: this.studyMinutesByDate,
        lessonsCompletedByDate: this.lessonsCompletedByDate,
        issuedVariants: this.issuedVariants,
      }));
    } catch { /* The demo still works when browser storage is unavailable. */ }
  }

  async getCurrentProfile(): Promise<LearnerProfile> {
    return this.getProfile();
  }

  async getProfile(): Promise<LearnerProfile> {
    return JSON.parse(JSON.stringify(this.profile));
  }

  /**
   * Mirrors the server-side anti-cheat scoring: a skill score is computed over
   * UNIQUE questions only, using each question's LATEST attempt. Re-solving or
   * deliberately failing the same question can no longer inflate/deflate the
   * score, keeping the client cache consistent with `submit_answer_attempt`.
   */
  private computeUniqueSkillScore(courseId: string, skillId: string): { score: number; total: number; correct: number } {
    const latestByQuestion = new Map<string, boolean>();
    for (const a of this.answerAttempts) {
      if (a.courseId === courseId && a.skillId === skillId && a.lessonId !== 'placement_test') {
        latestByQuestion.set(a.questionId, a.isCorrect);
      }
    }
    let correct = 0;
    latestByQuestion.forEach((isCorrect) => {
      if (isCorrect) correct += 1;
    });
    const total = latestByQuestion.size;
    return { score: SkillScoringEngine.computeSkillScore(correct, total), total, correct };
  }

  async updateProfile(updates: Partial<LearnerProfile>): Promise<LearnerProfile> {
    this.profile = {
      ...this.profile,
      ...updates,
      scoresByCourse: updates.scoresByCourse || this.profile.scoresByCourse,
      placementScoreByCourse: updates.placementScoreByCourse || this.profile.placementScoreByCourse || {},
      placementCefrByCourse: updates.placementCefrByCourse || this.profile.placementCefrByCourse || {},
      placementSkillScoresByCourse: updates.placementSkillScoresByCourse || this.profile.placementSkillScoresByCourse || {},
      flashcardSrsByCourse: updates.flashcardSrsByCourse || this.profile.flashcardSrsByCourse || {},
    };
    this.saveTabProgress();
    return this.getProfile();
  }

  async recordFlashcardSrs(
    courseId: string,
    cardId: string,
    rating: 'need_practice' | 'remembered',
    intervalsDays?: readonly number[],
  ): Promise<LearnerProfile> {
    const currentByCourse = this.profile.flashcardSrsByCourse ?? {};
    const courseDeck = currentByCourse[courseId] ?? {};
    const nextEntry = computeNextFlashcardSrs(courseDeck[cardId], cardId, rating, new Date(), intervalsDays);
    this.profile = {
      ...this.profile,
      flashcardSrsByCourse: {
        ...currentByCourse,
        [courseId]: {
          ...courseDeck,
          [cardId]: nextEntry,
        },
      },
    };
    this.saveTabProgress();
    return this.getProfile();
  }

  async saveSkillScores(courseId: string, scores: Record<string, SkillScore>): Promise<void> {
    if (!this.profile.scoresByCourse) {
      this.profile.scoresByCourse = {};
    }
    this.profile.scoresByCourse[courseId] = {
      ...(this.profile.scoresByCourse[courseId] || {}),
      ...scores,
    };
    this.saveTabProgress();
  }

  async savePlacementAttempt(_data: PlacementAttemptData): Promise<string> {
    const attemptId = 'plc_att_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    return attemptId;
  }

  async evaluatePlacementAnswer(
    courseId: string,
    questionId: string,
    selectedIndex: number
  ): Promise<{ isCorrect: boolean }> {
    if (import.meta.env.MODE !== 'production') {
      const { PLACEMENT_QUESTIONS } = await import('@/data/datasources/questions');
      const question = PLACEMENT_QUESTIONS[courseId]?.find((item) => item.id === questionId);
      return { isCorrect: question?.correctIndex === selectedIndex };
    }
    return { isCorrect: false };
  }

  async markLessonCompleted(lessonId: string, courseId?: string | null): Promise<void> {
    if (!this.profile.completedLessonIds.includes(lessonId)) {
      const roadmapNodes = courseId === 'course_computer_literacy_01'
        ? await loadComputerLiteracyRoadmapIndex()
        : courseId === 'course_physics_01'
        ? await loadPhysicsRoadmapIndex()
        : courseId === 'course_turkish_01'
        ? await loadTurkishRoadmapOnly()
        : courseId
        ? SEED_ROADMAP_NODES[courseId] || []
        : Object.values(SEED_ROADMAP_NODES).flat();
      this.profile.completedLessonIds.push(lessonId);
      const targetNodeIds = roadmapNodes
        .filter((node) => node.targetLessonId === lessonId)
        .map((node) => node.id);
      this.profile.completedNodeIds = [
        ...new Set([...this.profile.completedNodeIds, ...targetNodeIds]),
      ];
      const today = new Date().toISOString().split('T')[0];
      const lessonNode = roadmapNodes.find((node) => node.targetLessonId === lessonId);
      const studyMinutes = Math.max(1, Math.min(lessonNode?.estimatedMinutes ?? 5, 15));
      this.studyMinutesByDate[today] = (this.studyMinutesByDate[today] ?? 0) + studyMinutes;
      this.lessonsCompletedByDate[today] = (this.lessonsCompletedByDate[today] ?? 0) + 1;
      this.saveTabProgress();
      await this.addXp(20, `lesson_completed_${lessonId}`);
      await this.recordDailyActivity();
    }
  }

  async markNodeCompleted(nodeId: string): Promise<void> {
    if (!this.profile.completedNodeIds.includes(nodeId)) {
      this.profile.completedNodeIds.push(nodeId);
      this.saveTabProgress();
    }
  }

  async markReinforcementCompleted(reinforcementId: string, _context?: ReinforcementCompletionContext): Promise<void> {
    if (!this.profile.completedReinforcementIds.includes(reinforcementId)) {
      this.profile.completedReinforcementIds.push(reinforcementId);
      this.saveTabProgress();
      await this.addXp(15, `reinforcement_completed_${reinforcementId}`);
      await this.recordDailyActivity();
    }
  }

  private async findQuestionById(
    questionId: string,
    courseId?: string,
    lessonId?: string,
  ): Promise<Question | undefined> {
    if (import.meta.env.MODE !== 'production') {
      const [{ PLACEMENT_QUESTIONS }, { SEED_LESSONS }] = await Promise.all([
        import('@/data/datasources/questions'),
        import('@/data/datasources/lessons'),
      ]);
      for (const qList of Object.values(PLACEMENT_QUESTIONS)) {
        const found = qList.find((q) => q.id === questionId);
        if (found) return found;
      }
      for (const lesson of Object.values(SEED_LESSONS)) {
        const found = findQuestionInLesson(lesson, questionId);
        if (found) return found;
      }
      return undefined;
    }

    if (lessonId) {
      const byLesson = findQuestionInLesson(await loadDemoStarterLessonById(lessonId), questionId);
      if (byLesson) return byLesson;
    }
    if (courseId) {
      const byCourse = findQuestionInLesson(await loadDemoStarterLessonByCourse(courseId), questionId);
      if (byCourse) return byCourse;
    }
    return undefined;
  }

  async submitAnswerAttempt(request: SubmitAnswerAttemptRequest): Promise<SubmitAnswerAttemptResult> {
    // Server-side lookup of the authoritative question before computing idempotency key
    // so direct callers omitting questionType still get payload-keyed idempotency.
    let matchedQuestion: Question | undefined =
      this.variantKeysByQuestionId.get(request.questionId) ??
      (await this.findQuestionById(request.questionId, request.courseId, request.lessonId));
    if (import.meta.env.MODE !== 'production') {
      if (!matchedQuestion && request.courseId === 'course_math_01') {
        const { loadMathLessonById } = await import('../datasources/mathLazy');
        const mathLesson = await loadMathLessonById(request.lessonId);
        if (mathLesson) {
          matchedQuestion = findQuestionInLesson(mathLesson, request.questionId);
        }
      }
      if (!matchedQuestion && request.courseId === 'course_computer_literacy_01') {
        const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
        for (const lesson of Object.values(COMPUTER_LITERACY_LESSONS)) {
          const question = findQuestionInLesson(lesson, request.questionId);
          if (question) { matchedQuestion = question; break; }
        }
      }
      if (!matchedQuestion && request.courseId === 'course_physics_01') {
        const { PHYSICS_LESSONS } = await import('../datasources/physics');
        for (const lesson of Object.values(PHYSICS_LESSONS)) {
          const question = findQuestionInLesson(lesson, request.questionId);
          if (question) { matchedQuestion = question; break; }
        }
      }
      if (!matchedQuestion && request.courseId === 'course_turkish_01') {
        const { loadTurkishQuestionById } = await import('../datasources/turkishLazy');
        matchedQuestion = await loadTurkishQuestionById(request.questionId);
      }
      if (!matchedQuestion) {
        const { CURATED_VARIANT_BANK_QUESTIONS } = await import('@/domain/variants/curatedBank');
        matchedQuestion = CURATED_VARIANT_BANK_QUESTIONS.find((q) => q.id === request.questionId);
      }
    }
    const resolvedType = matchedQuestion?.questionType ?? request.questionType ?? 'multiple_choice';
    const lang = request.language ?? 'uz';
    const isPayloadKeyedType =
      resolvedType === 'text_input' ||
      resolvedType === 'fill_blank' ||
      resolvedType === 'word_match' ||
      resolvedType === 'sentence_order' ||
      resolvedType === 'speaking_prompt' ||
      resolvedType === 'writing_prompt';
    const isTextRequest = resolvedType === 'text_input' || resolvedType === 'fill_blank';
    const answerLanguage =
      request.courseId === 'course_turkish_01'
        ? 'tr'
        : request.courseId === 'course_eng_01'
        ? undefined
        : 'uz';
    const normalizedPayload = isTextRequest
      ? normalizeFreeTextAnswer(request.selectedAnswer, answerLanguage)
      : resolvedType === 'word_match'
      ? canonicalizeWordMatchJson(request.selectedAnswer)
      : request.selectedAnswer.trim();
    const idempotencyKey =
      request.idempotencyKey ||
      (isPayloadKeyedType
        ? `${request.lessonId}:${request.questionId}:${resolvedType}:${normalizedPayload}`
        : `${request.lessonId}:${request.questionId}:${request.selectedIndex}`);
    if (this.processedActionKeys.has(idempotencyKey)) {
      const existing = this.answerAttempts.find((a) =>
        isPayloadKeyedType
          ? a.questionId === request.questionId &&
            (isTextRequest
              ? normalizeFreeTextAnswer(a.selectedAnswer, answerLanguage) === normalizedPayload
              : resolvedType === 'word_match'
              ? canonicalizeWordMatchJson(a.selectedAnswer) === normalizedPayload
              : a.selectedAnswer.trim() === normalizedPayload)
          : a.questionId === request.questionId && a.selectedIndex === request.selectedIndex
      );
      const isCorrectExisting = existing ? existing.isCorrect : false;
      const repeatedExplanation =
        isPayloadKeyedType && matchedQuestion && !isCorrectExisting
          ? (isTextRequest
              ? buildFreeTextWrongFeedback(request.selectedAnswer, matchedQuestion, lang)
              : getLocalizedMistakeFeedback(matchedQuestion, request.selectedAnswer, lang))
          : lang === 'ru'
            ? 'Ответ уже был сохранён ранее.'
            : 'Javob avval qayd etilgan.';
      const skillScore = this.profile.scoresByCourse[request.courseId]?.[request.skillId]?.score ?? 50;
      const overall = SkillScoringEngine.computeOverallScore(this.profile.scoresByCourse[request.courseId] || {});
      return {
        isCorrect: isCorrectExisting,
        explanation: repeatedExplanation,
        newSkillScore: skillScore,
        overallScore: overall,
        xpAwarded: 0,
        totalXp: this.profile.xp,
        alreadyProcessed: true,
      };
    }

    let correctIndex: number | undefined;
    let correctOption: string | undefined;
    let explanation = lang === 'ru'
      ? 'Верное решение и педагогическое объяснение.'
      : 'Töğri yeçim va pedagogik tuşuntiriş.';

    let isCorrect = false;
    if (matchedQuestion && (resolvedType === 'text_input' || resolvedType === 'fill_blank')) {
      isCorrect = matchesAcceptedAnswer(
        request.selectedAnswer,
        matchedQuestion.acceptedAnswers ?? [],
        answerLanguage,
      );
      correctIndex = 0;
      correctOption = undefined;
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(matchedQuestion, lang)
        : buildFreeTextWrongFeedback(request.selectedAnswer, matchedQuestion, lang);
    } else if (matchedQuestion && resolvedType === 'word_match') {
      const submittedPairs = parseWordMatchSubmission(request.selectedAnswer);
      isCorrect = evaluateWordMatch(submittedPairs, matchedQuestion.matchPairs ?? [], answerLanguage);
      correctIndex = 0;
      correctOption = undefined;
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(matchedQuestion, lang)
        : getLocalizedMistakeFeedback(matchedQuestion, request.selectedAnswer, lang);
    } else if (matchedQuestion && resolvedType === 'sentence_order') {
      const tokens = parseSentenceOrderSubmission(request.selectedAnswer);
      isCorrect = evaluateSentenceOrder(
        tokens,
        matchedQuestion.orderedTokens ?? [],
        matchedQuestion.acceptedAnswers ?? [],
        answerLanguage,
      );
      correctIndex = 0;
      correctOption = undefined;
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(matchedQuestion, lang)
        : getLocalizedMistakeFeedback(matchedQuestion, tokens.join(' '), lang);
    } else if (matchedQuestion && (resolvedType === 'speaking_prompt' || resolvedType === 'writing_prompt')) {
      const submission = parseSelfAssessedSubmission(request.selectedAnswer);
      const words = countWords(submission.response);
      const minWords = matchedQuestion.minWords ?? 0;
      isCorrect = minWords > 0 ? words >= minWords : submission.response.length >= 3;
      correctIndex = 0;
      correctOption = undefined;
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(matchedQuestion, lang)
        : minWords > 0
        ? (lang === 'ru'
            ? `Нужно минимум ${minWords} слов (сейчас: ${words}). Дополните текст и отправьте снова.`
            : `Kamida ${minWords} ta söz yozing (hozir: ${words} ta). Matnni töldirib qayta topşiring.`)
        : (lang === 'ru'
            ? 'Пожалуйста, сначала напишите свой ответ (не менее 3 символов).'
            : 'Iltimos, avval javobingizni yozing (kamida 3 ta belgi).');
    } else if (matchedQuestion) {
      correctIndex = matchedQuestion.correctIndex;
      const selectedOption = matchedQuestion.options[request.selectedIndex] ?? request.selectedAnswer;
      if (correctIndex !== undefined && matchedQuestion.options[correctIndex]) {
        correctOption = matchedQuestion.options[correctIndex];
      }
      isCorrect = correctIndex !== undefined ? request.selectedIndex === correctIndex : false;
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(matchedQuestion, lang)
        : getLocalizedMistakeFeedback(matchedQuestion, selectedOption, lang);
    } else {
      // 3. Check runtime-registered answer keys (AI / deterministic-fallback
      // questions that are not part of the static seed banks).
      const runtimeKey = getQuestionAnswerKey(request.questionId);
      if (runtimeKey) {
        correctIndex = runtimeKey.correctIndex;
        if (runtimeKey.explanation) explanation = runtimeKey.explanation;
        correctOption = runtimeKey.options[correctIndex];
      }
      // Anti-cheat verification: If question is unknown, do NOT assume 0
      isCorrect = correctIndex !== undefined ? request.selectedIndex === correctIndex : false;
    }

    this.processedActionKeys.add(idempotencyKey);

    const record: AnswerAttemptRecord = {
      id: 'att_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      userId: this.profile.id,
      courseId: request.courseId,
      skillId: request.skillId,
      lessonId: request.lessonId,
      questionId: request.questionId,
      selectedIndex: request.selectedIndex,
      selectedAnswer: request.selectedAnswer,
      isCorrect,
      timestamp: Date.now(),
    };
    this.answerAttempts.push(record);

    // Mirror server-side credit_variant_attempt trigger in demo runtime
    const activeVariant = this.issuedVariants.find(
      (item) =>
        item.lessonId === request.lessonId &&
        item.variantQuestionId === request.questionId &&
        item.status === 'active',
    );
    if (activeVariant) {
      activeVariant.status = isCorrect ? 'answered_correct' : 'answered_wrong';
      if (isCorrect) {
        const creditKey = `variant-credit:${activeVariant.issueId}`;
        if (!this.processedActionKeys.has(creditKey)) {
          this.processedActionKeys.add(creditKey);
          this.answerAttempts.push({
            id: `att_credit_${activeVariant.issueId}`,
            userId: this.profile.id,
            courseId: activeVariant.courseId,
            skillId: activeVariant.skillId,
            lessonId: activeVariant.lessonId,
            questionId: activeVariant.baseQuestionId,
            selectedIndex: request.selectedIndex,
            selectedAnswer: `variant:${request.questionId}`,
            isCorrect: true,
            timestamp: Date.now() + 1,
          });
        }
      }
    }

    let xpAwarded = 0;
    if (isCorrect) {
      const xpKey = `xp_question_${request.questionId}`;
      if (!this.processedActionKeys.has(xpKey)) {
        this.processedActionKeys.add(xpKey);
        xpAwarded = 2;
        this.profile.xp = (this.profile.xp || 0) + 2;
      }
    }
    await this.recordDailyActivity();

    // Recalculate skill score over unique questions (latest attempt each) for non-placement attempts only.
    const { score: newScoreVal, total: uniqueTotal, correct: uniqueCorrect } =
      this.computeUniqueSkillScore(request.courseId, request.skillId);

    if (request.lessonId !== 'placement_test') {
      if (!this.profile.scoresByCourse[request.courseId]) {
        this.profile.scoresByCourse[request.courseId] = {};
      }

      this.profile.scoresByCourse[request.courseId][request.skillId] = {
        skillId: request.skillId,
        courseId: request.courseId,
        score: newScoreVal,
        lastUpdated: Date.now(),
        masteryLevel: SkillScoringEngine.getMasteryLevel(newScoreVal),
      };
    }

    const overallScore = SkillScoringEngine.computeOverallScore(this.profile.scoresByCourse[request.courseId] || {});
    this.saveTabProgress();

    return {
      isCorrect,
      correctIndex,
      correctOption:
        lang === 'uz' && typeof correctOption === 'string'
          ? updatedCourseText(correctOption, request.courseId)
          : correctOption,
      explanation: lang === 'uz' ? updatedCourseText(explanation, request.courseId) : explanation,
      newSkillScore: newScoreVal,
      overallScore,
      xpAwarded,
      totalXp: this.profile.xp,
      totalAttempts: uniqueTotal,
      correctAttempts: uniqueCorrect,
      alreadyProcessed: false,
    };
  }

  async recordAnswerAttempt(attempt: Omit<AnswerAttemptRecord, 'id' | 'timestamp'>): Promise<AnswerAttemptRecord> {
    const record: AnswerAttemptRecord = {
      ...attempt,
      id: 'att_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      timestamp: Date.now(),
    };
    this.answerAttempts.push(record);

    // Mirror server-side credit_variant_attempt trigger in demo runtime
    const activeVariant = this.issuedVariants.find(
      (item) =>
        item.lessonId === attempt.lessonId &&
        item.variantQuestionId === attempt.questionId &&
        item.status === 'active',
    );
    if (activeVariant) {
      activeVariant.status = attempt.isCorrect ? 'answered_correct' : 'answered_wrong';
      if (attempt.isCorrect) {
        const creditKey = `variant-credit:${activeVariant.issueId}`;
        if (!this.processedActionKeys.has(creditKey)) {
          this.processedActionKeys.add(creditKey);
          this.answerAttempts.push({
            id: `att_credit_${activeVariant.issueId}`,
            userId: this.profile.id,
            courseId: activeVariant.courseId,
            skillId: activeVariant.skillId,
            lessonId: activeVariant.lessonId,
            questionId: activeVariant.baseQuestionId,
            selectedIndex: attempt.selectedIndex,
            selectedAnswer: `variant:${attempt.questionId}`,
            isCorrect: true,
            timestamp: Date.now() + 1,
          });
        }
      }
    }

    // If answer is correct, award +2 XP idempotently
    if (attempt.isCorrect) {
      await this.addXp(2, `answer_${attempt.questionId}_${record.id}`);
    }
    await this.recordDailyActivity();

    // Recalculate cumulative unique-question skill score for independent lesson/reinforcement attempts only.
    if (attempt.lessonId !== 'placement_test') {
      const { score: newScoreVal } = this.computeUniqueSkillScore(attempt.courseId, attempt.skillId);

      if (!this.profile.scoresByCourse[attempt.courseId]) {
        this.profile.scoresByCourse[attempt.courseId] = {};
      }

      this.profile.scoresByCourse[attempt.courseId][attempt.skillId] = {
        skillId: attempt.skillId,
        courseId: attempt.courseId,
        score: newScoreVal,
        lastUpdated: Date.now(),
        masteryLevel: SkillScoringEngine.getMasteryLevel(newScoreVal),
      };
    }

    this.saveTabProgress();
    return record;
  }

  async getAnswerAttempts(limit: number = 10): Promise<AnswerAttemptRecord[]> {
    return [...this.answerAttempts].slice(-limit);
  }

  async getDailyActivity(days: number = 7): Promise<DailyActivitySummary[]> {
    const result: DailyActivitySummary[] = [];
    const dayMs = 1000 * 60 * 60 * 24;
    const now = Date.now();

    for (let i = days - 1; i >= 0; i--) {
      const dateStr = new Date(now - i * dayMs).toISOString().split('T')[0];
      const dayAttempts = this.answerAttempts.filter(
        (a) => new Date(a.timestamp).toISOString().split('T')[0] === dateStr
      );
      const correct = dayAttempts.filter((a) => a.isCorrect).length;
      const recordedMinutes = this.studyMinutesByDate[dateStr] ?? 0;
      const lessonsCompleted = this.lessonsCompletedByDate[dateStr] ?? 0;
      const activeMinutes = recordedMinutes > 0
        ? recordedMinutes
        : dayAttempts.length > 0
        ? Math.max(1, Math.ceil(dayAttempts.length * 0.5))
        : 0;
      result.push({
        date: dateStr,
        activeMinutes,
        xpEarned: correct * 2 + lessonsCompleted * 20,
        lessonsCompleted,
        questionsAnswered: dayAttempts.length,
        correctAnswers: correct,
      });
    }

    return result;
  }

  async addXp(amount: number, actionIdempotencyKey?: string): Promise<number> {
    if (actionIdempotencyKey) {
      if (this.processedActionKeys.has(actionIdempotencyKey)) {
        return this.profile.xp;
      }
      this.processedActionKeys.add(actionIdempotencyKey);
    }
    this.profile.xp = (this.profile.xp || 0) + amount;
    this.saveTabProgress();
    return this.profile.xp;
  }

  async recordDailyActivity(dateStr?: string): Promise<number> {
    const today = dateStr || new Date().toISOString().split('T')[0];

    if (this.recordedActivityDates.has(today)) {
      return this.profile.streakDays;
    }

    this.recordedActivityDates.add(today);

    const lastDate = this.profile.lastActiveDate;
    if (!lastDate) {
      this.profile.streakDays = 1;
    } else if (lastDate === today) {
      // Same day, streak unchanged
    } else {
      const prevMs = new Date(lastDate).getTime();
      const currMs = new Date(today).getTime();
      const diffDays = Math.round((currMs - prevMs) / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        this.profile.streakDays = (this.profile.streakDays || 0) + 1;
      } else if (diffDays === 2) {
        // Streak grace: one missed day is forgiven, the streak survives but does not grow
        this.profile.streakDays = Math.max(this.profile.streakDays || 0, 1);
      } else {
        this.profile.streakDays = 1;
      }
    }

    this.profile.lastActiveDate = today;
    this.saveTabProgress();
    return this.profile.streakDays;
  }

  async resetAll(): Promise<LearnerProfile> {
    this.profile = createDefaultProfile();
    this.answerAttempts = [];
    this.processedActionKeys.clear();
    this.recordedActivityDates.clear();
    this.studyMinutesByDate = {};
    this.lessonsCompletedByDate = {};
    this.issuedVariants = [];
    this.variantKeysByQuestionId.clear();
    this.saveTabProgress();
    return this.getProfile();
  }

  private async loadDemoCourseLessons(courseId: string, preferredLessonId?: string): Promise<Lesson[]> {
    if (import.meta.env.MODE !== 'production') {
      if (courseId === 'course_physics_01') {
        const { PHYSICS_LESSONS } = await import('../datasources/physics');
        return Object.values(PHYSICS_LESSONS);
      }
      if (courseId === 'course_computer_literacy_01') {
        const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
        return Object.values(COMPUTER_LITERACY_LESSONS);
      }
      if (courseId === 'course_turkish_01') {
        const { loadTurkishLessonById } = await import('../datasources/turkishLazy');
        const loaded = preferredLessonId ? await loadTurkishLessonById(preferredLessonId) : null;
        return loaded ? [loaded] : [];
      }
      const { SEED_LESSONS } = await import('@/data/datasources/lessons');
      return Object.values(SEED_LESSONS).filter((l) => l.courseId === courseId);
    }
    const starter = await loadDemoStarterLessonByCourse(courseId);
    return starter ? [starter] : [];
  }

  private async resolveDemoLessonAndPool(
    lessonId: string,
    context?: { courseId?: string; skillId?: string },
  ): Promise<{
    lesson: Lesson | null;
    courseLessons: Lesson[];
    isReinforcement: boolean;
    resolvedCourseId?: string;
    resolvedSkillId?: string;
  }> {
    let lesson: Lesson | null = null;
    if (import.meta.env.MODE !== 'production') {
      const { SEED_LESSONS } = await import('@/data/datasources/lessons');
      lesson = SEED_LESSONS[lessonId] ?? null;
      if (!lesson && lessonId.startsWith('lesson_phys_')) {
        const { PHYSICS_LESSONS } = await import('../datasources/physics');
        lesson = PHYSICS_LESSONS[lessonId] ?? null;
      }
      if (!lesson && lessonId.startsWith('lesson_computer_')) {
        const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
        lesson = COMPUTER_LITERACY_LESSONS[lessonId] ?? null;
      }
      if (!lesson && lessonId.startsWith('lesson_math_')) {
        const { loadMathLessonById } = await import('../datasources/mathLazy');
        lesson = (await loadMathLessonById(lessonId)) ?? null;
      }
      if (!lesson && lessonId.startsWith('lesson_tr_')) {
        const { loadTurkishLessonById } = await import('../datasources/turkishLazy');
        lesson = (await loadTurkishLessonById(lessonId)) ?? null;
      }
    } else {
      lesson = await loadDemoStarterLessonById(lessonId);
    }

    if (lesson) {
      const courseLessons = await this.loadDemoCourseLessons(lesson.courseId, lesson.id);
      return {
        lesson,
        courseLessons,
        isReinforcement: false,
        resolvedCourseId: lesson.courseId,
        resolvedSkillId: lesson.skillId,
      };
    }

    // Support reinforcement node IDs (reinf_*) identically to server resolve_variant_base
    if (lessonId.startsWith('reinf_')) {
      let courseId = context?.courseId;
      let skillId = context?.skillId;
      let targetLessonId: string | undefined;

      for (const [cid, nodes] of Object.entries(SEED_ROADMAP_NODES)) {
        const hit = nodes.find(
          (n) => `reinf_${n.id}` === lessonId || (n.isReinforcement && n.id === lessonId),
        );
        if (hit) {
          courseId = courseId ?? cid;
          skillId = skillId ?? hit.skillId;
          targetLessonId = hit.targetLessonId;
          break;
        }
      }

      if (!courseId) {
        const knownCourses = [
          'course_computer_literacy_01',
          'course_physics_01',
          'course_turkish_01',
          'course_math_01',
          'course_eng_01',
          'course_logic',
        ];
        for (const cid of knownCourses) {
          const prefix = `reinf_${cid}_`;
          if (lessonId.startsWith(prefix)) {
            courseId = cid;
            skillId = skillId ?? lessonId.slice(prefix.length);
            break;
          }
        }
      }

      if (courseId) {
        const courseLessons = await this.loadDemoCourseLessons(courseId, targetLessonId);
        let backingLesson: Lesson | null = targetLessonId
          ? (courseLessons.find((l) => l.id === targetLessonId) ?? null)
          : null;
        if (!backingLesson && targetLessonId && import.meta.env.MODE !== 'production') {
          const { SEED_LESSONS } = await import('@/data/datasources/lessons');
          backingLesson = SEED_LESSONS[targetLessonId] ?? null;
        }
        if (!backingLesson && skillId) {
          backingLesson = courseLessons.find((l) => l.skillId === skillId) ?? null;
        }
        return {
          lesson: backingLesson,
          courseLessons,
          isReinforcement: true,
          resolvedCourseId: courseId,
          resolvedSkillId: skillId ?? backingLesson?.skillId,
        };
      }
    }

    return { lesson: null, courseLessons: [], isReinforcement: false };
  }

  private getEffectiveLatestForBase(lessonId: string, baseQuestionId: string): boolean | null {
    const relatedIds = new Set<string>([baseQuestionId]);
    for (const v of this.issuedVariants) {
      if (v.lessonId === lessonId && v.baseQuestionId === baseQuestionId) {
        relatedIds.add(v.variantQuestionId);
      }
    }
    for (let i = this.answerAttempts.length - 1; i >= 0; i--) {
      const att = this.answerAttempts[i];
      if (att.lessonId === lessonId && relatedIds.has(att.questionId)) {
        return att.isCorrect;
      }
    }
    return null;
  }

  private toIssuedResult(
    rec: DemoIssuedVariantRecord,
    flags: { replayed?: boolean; reused?: boolean } = {},
  ): RequestQuestionVariantResult {
    const variant: VariantIssueMeta = {
      issueId: rec.issueId,
      baseQuestionId: rec.baseQuestionId,
      variantQuestionId: rec.variantQuestionId,
      kind: rec.kind,
      templateId: rec.templateId ?? null,
      attemptNo: rec.attemptNo,
    };
    return {
      status: 'issued',
      question: normalizeUzbekData(JSON.parse(JSON.stringify(rec.question)), rec.courseId),
      variant,
      replayed: flags.replayed,
      reused: flags.reused,
    };
  }

  async requestQuestionVariant(
    lessonId: string,
    baseQuestionId: string,
    requestKey: string,
    context?: { courseId?: string; skillId?: string },
  ): Promise<RequestQuestionVariantResult> {
    const replay = this.issuedVariants.find((v) => v.requestKey === requestKey);
    if (replay) {
      return this.toIssuedResult(replay, { replayed: true, reused: false });
    }

    // Map variant question ID back to root base ID
    const byVariant = this.issuedVariants.find(
      (v) => v.lessonId === lessonId && v.variantQuestionId === baseQuestionId,
    );
    const rootId = byVariant ? byVariant.baseQuestionId : baseQuestionId;

    const existingActive = this.issuedVariants.find(
      (v) => v.lessonId === lessonId && v.baseQuestionId === rootId && v.status === 'active',
    );
    if (existingActive) {
      return this.toIssuedResult(existingActive, { replayed: false, reused: true });
    }

    const latest = this.getEffectiveLatestForBase(lessonId, rootId);
    if (latest === null || latest === true) {
      return { status: 'not_needed' };
    }

    const { lesson, courseLessons, isReinforcement, resolvedCourseId, resolvedSkillId } =
      await this.resolveDemoLessonAndPool(lessonId, context);
    const effectiveCourseId = lesson?.courseId ?? resolvedCourseId;
    if (!effectiveCourseId) return { status: 'exhausted' };

    const stepQuestions = (lesson?.steps ?? [])
      .map((s) => s.interactiveQuestion)
      .filter((q): q is Question => Boolean(q));
    let base: Question | undefined =
      stepQuestions.find((q) => q.id === rootId) ??
      (lesson?.reinforcementExercise?.id === rootId ? lesson.reinforcementExercise : undefined) ??
      (lesson?.alternateExercise?.id === rootId ? lesson.alternateExercise : undefined);

    if (!base && isReinforcement) {
      for (const l of courseLessons) {
        if (l.reinforcementExercise?.id === rootId) {
          base = l.reinforcementExercise;
          break;
        }
        if (l.alternateExercise?.id === rootId) {
          base = l.alternateExercise;
          break;
        }
        const hitStep = l.steps.find((s) => s.interactiveQuestion?.id === rootId)?.interactiveQuestion;
        if (hitStep) {
          base = hitStep;
          break;
        }
      }
      if (!base && import.meta.env.MODE !== 'production') {
        const { CURATED_VARIANT_BANK_QUESTIONS } = await import('@/domain/variants/curatedBank');
        base = CURATED_VARIANT_BANK_QUESTIONS.find(
          (q) => q.id === rootId && q.courseId === effectiveCourseId,
        );
      }
    }
    if (!base) return { status: 'exhausted' };

    const gradedSkillId = resolvedSkillId ?? lesson?.skillId ?? base.skillId;
    const stepQuestionIds = isReinforcement
      ? new Set<string>()
      : new Set(stepQuestions.map((q) => q.id));

    const catalog: PoolCandidate[] = [];
    for (const l of courseLessons) {
      if (l.reinforcementExercise) {
        catalog.push({
          question: l.reinforcementExercise,
          gradedSkillId: l.skillId,
          source: 'lesson_reinforcement',
          lessonId: l.id,
          moduleId: l.moduleId,
          topic: l.reinforcementExercise.topic,
        });
      }
      if (l.alternateExercise) {
        catalog.push({
          question: l.alternateExercise,
          gradedSkillId: l.skillId,
          source: 'lesson_alternate',
          lessonId: l.id,
          moduleId: l.moduleId,
          topic: l.alternateExercise.topic,
        });
      }
    }
    if (import.meta.env.MODE !== 'production') {
      const { CURATED_VARIANT_BANK_QUESTIONS } = await import('@/domain/variants/curatedBank');
      for (const bankQ of CURATED_VARIANT_BANK_QUESTIONS) {
        if (bankQ.courseId === effectiveCourseId) {
          catalog.push({
            question: bankQ,
            gradedSkillId: bankQ.skillId,
            source: 'question_bank',
          });
        }
      }
    }

    const priorForBase = this.issuedVariants.filter(
      (v) => v.lessonId === lessonId && v.baseQuestionId === rootId,
    );
    const seenQuestionIds = new Set<string>([
      rootId,
      ...stepQuestionIds,
      ...this.answerAttempts.map((a) => a.questionId),
      ...priorForBase.map((v) => v.variantQuestionId),
    ]);
    const seenContentHashes = new Set<string>([
      computeQuestionContentHash(base.text, base.contextSnippet, base.options),
      ...priorForBase.map((v) => v.contentHash),
    ]);
    const priorTexts = [base.text, ...priorForBase.map((v) => v.question.text)];
    const lastCorrectIndex =
      priorForBase.length > 0
        ? priorForBase[priorForBase.length - 1].privateKey.correctIndex
        : (base.correctIndex ?? -1);
    const attemptNo = priorForBase.length + 1;

    const history: VariantHistory = {
      seenQuestionIds,
      seenContentHashes,
      priorTexts,
      lastCorrectIndex,
      attemptCount: priorForBase.length,
    };

    const result = await issueVariant({
      base,
      gradedSkillId,
      lessonId: lesson?.id ?? lessonId,
      lessonStepQuestionIds: stepQuestionIds,
      moduleId: lesson?.moduleId,
      topic: base.topic,
      userId: this.profile.id,
      catalog,
      templates: DEMO_VARIANT_TEMPLATES,
      history,
      seedFor: (tryNo) => deriveDemoSeed(this.profile.id, rootId, attemptNo, tryNo),
    });

    if (result.status !== 'issued') {
      return result;
    }

    const rec: DemoIssuedVariantRecord = {
      issueId: `demo_issue_${lessonId}_${rootId}_${attemptNo}_${Date.now()}`,
      lessonId,
      courseId: effectiveCourseId,
      skillId: gradedSkillId,
      baseQuestionId: rootId,
      variantQuestionId: result.question.id,
      kind: result.meta.kind,
      templateId: result.meta.templateId ?? null,
      generationSeed: result.meta.generationSeed,
      contentHash: result.meta.contentHash,
      attemptNo,
      requestKey,
      status: 'active',
      question: result.question,
      privateKey: {
        correctIndex: result.meta.correctIndex,
        acceptedAnswers: result.meta.acceptedAnswers,
        explanation: result.meta.explanation,
        explanationRu: result.meta.explanationRu,
        wrongFeedback: result.meta.wrongFeedback,
        wrongFeedbackRu: result.meta.wrongFeedbackRu,
        matchPairs: result.meta.matchPairs,
        orderedTokens: result.meta.orderedTokens,
      },
    };

    this.issuedVariants.push(rec);
    this.registerPrivateVariantGradingKey(rec);
    this.saveTabProgress();
    return this.toIssuedResult(rec, { replayed: false, reused: false });
  }

  async getLessonVariantState(lessonId: string): Promise<LessonQuestionVariantState[]> {
    const { lesson, isReinforcement } = await this.resolveDemoLessonAndPool(lessonId);
    if (!lesson && !isReinforcement) return [];

    const baseIds = new Set<string>();
    if (lesson) {
      for (const step of lesson.steps) {
        if (step.interactiveQuestion?.id) baseIds.add(step.interactiveQuestion.id);
      }
      if (lesson.reinforcementExercise?.id) baseIds.add(lesson.reinforcementExercise.id);
    }
    if (isReinforcement) {
      for (const v of this.issuedVariants) {
        if (v.lessonId === lessonId) baseIds.add(v.baseQuestionId);
      }
      const issuedVariantIds = new Set(
        this.issuedVariants.filter((v) => v.lessonId === lessonId).map((v) => v.variantQuestionId),
      );
      for (const a of this.answerAttempts) {
        if (a.lessonId === lessonId && !issuedVariantIds.has(a.questionId)) {
          baseIds.add(a.questionId);
        }
      }
    }

    const states: LessonQuestionVariantState[] = [];
    for (const baseQuestionId of baseIds) {
      const active = this.issuedVariants.find(
        (v) => v.lessonId === lessonId && v.baseQuestionId === baseQuestionId && v.status === 'active',
      );
      if (active) {
        const res = this.toIssuedResult(active, { reused: true });
        if (res.status === 'issued') {
          states.push({
            baseQuestionId,
            state: 'active_variant',
            activeVariant: { question: res.question, variant: res.variant },
          });
          continue;
        }
      }

      const latest = this.getEffectiveLatestForBase(lessonId, baseQuestionId);
      if (latest !== null) {
        states.push({
          baseQuestionId,
          state: latest ? 'mastered' : 'needs_variant',
        });
      }
    }
    return states;
  }
}

export const inMemoryLearnerRepository = new InMemoryLearnerRepository();
