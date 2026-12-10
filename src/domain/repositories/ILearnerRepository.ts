import { LearnerProfile } from '../entities/LearnerProfile';
import type { QuestionEvaluationMode, QuestionType } from '../entities/Question';
import { SkillScore } from '../entities/SkillScore';

export interface AnswerAttemptRecord {
  id: string;
  userId?: string;
  courseId: string;
  skillId: string;
  lessonId?: string;
  questionId: string;
  selectedIndex: number;
  selectedAnswer: string;
  isCorrect: boolean;
  xpAwarded?: number;
  idempotencyKey?: string;
  timestamp: number;
}

export interface PlacementAttemptSubmission {
  questionId: string;
  selectedIndex: number;
  isCorrect: boolean;
}

export interface PlacementAttemptData {
  courseId: string;
  score: number;
  weakestSkillId?: string;
  submissions: PlacementAttemptSubmission[];
}

export interface PlacementAnswerEvaluation {
  isCorrect: boolean;
}

export interface SubmitAnswerAttemptRequest {
  courseId: string;
  skillId: string;
  lessonId: string;
  questionId: string;
  selectedIndex: number;
  selectedAnswer: string;
  questionType?: QuestionType;
  evaluationMode?: QuestionEvaluationMode;
  language?: 'uz' | 'ru';
  idempotencyKey?: string;
}

export interface SubmitAIPracticeAttemptRequest {
  itemId: string;
  selectedIndex: number;
  courseId?: string;
  skillId?: string;
  lessonId?: string;
  selectedAnswer?: string;
  language?: 'uz' | 'ru';
}

export interface SubmitAnswerAttemptResult {
  isCorrect: boolean;
  correctIndex?: number;
  correctOption?: string;
  explanation: string;
  newSkillScore: number;
  overallScore: number;
  xpAwarded: number;
  totalXp?: number;
  totalAttempts?: number;
  correctAttempts?: number;
  effectiveAttemptCount?: number;
  streakDays?: number;
  lastActiveDate?: string;
  alreadyProcessed?: boolean;
}

export interface ReinforcementCompletionContext {
  courseId: string;
  skillId: string;
  questionId: string;
  beforeScore: number;
  afterScore: number;
  xpAwarded: number;
}

export interface ReinforcementCompletionResult {
  oldScore: number;
  newScore: number;
  xpAwarded: number;
  alreadyProcessed: boolean;
}

export interface DailyActivitySummary {
  date: string;
  activeMinutes: number;
  xpEarned: number;
  lessonsCompleted: number;
  questionsAnswered?: number;
  correctAnswers?: number;
  accuracyPercent?: number;
}

export interface ProfileUpdateOptions {
  isCurrent?: () => boolean;
  skipPreRead?: boolean;
  baseProfile?: LearnerProfile;
}

export interface ILearnerRepository {
  /**
   * In-memory repositories can persist roadmap-node completion locally. The
   * production contract currently persists lesson/reinforcement completion
   * through server RPCs, so callers must not manufacture a local success.
   */
  readonly supportsNodeCompletion?: boolean;
  /** Placement RPCs persist authoritative answers and completion rewards in one transaction. */
  readonly supportsServerPlacementPersistence?: boolean;
  /** Reinforcement RPCs persist authoritative scores, rewards and completion. */
  readonly supportsServerReinforcementPersistence?: boolean;
  getCachedProfile?(): LearnerProfile | null;
  invalidateProfileCache?(): void;
  applyAnswerAttemptDelta?(
    courseId: string,
    skillId: string,
    delta: {
      newSkillScore?: number;
      xpAwarded?: number;
      totalXp?: number;
      totalAttempts?: number;
      effectiveAttemptCount?: number;
      streakDays?: number;
      lastActiveDate?: string;
      alreadyProcessed?: boolean;
      idempotencyKey?: string;
    },
  ): LearnerProfile | null;
  getProfile(): Promise<LearnerProfile>;
  getCurrentProfile(): Promise<LearnerProfile>;
  updateProfile(updates: Partial<LearnerProfile>, options?: ProfileUpdateOptions): Promise<LearnerProfile>;
  saveSkillScores(courseId: string, scores: Record<string, SkillScore>): Promise<void>;
  savePlacementAttempt(data: PlacementAttemptData): Promise<string>;
  evaluatePlacementAnswer(
    courseId: string,
    questionId: string,
    selectedIndex: number
  ): Promise<PlacementAnswerEvaluation>;
  markLessonCompleted(lessonId: string, courseId?: string | null): Promise<void>;
  markNodeCompleted(nodeId: string): Promise<void>;
  markReinforcementCompleted(reinforcementId: string, context?: ReinforcementCompletionContext): Promise<ReinforcementCompletionResult | void>;
  submitAnswerAttempt(request: SubmitAnswerAttemptRequest): Promise<SubmitAnswerAttemptResult>;
  submitAIPracticeAttempt?(request: SubmitAIPracticeAttemptRequest): Promise<SubmitAnswerAttemptResult>;
  recordAnswerAttempt(attempt: Omit<AnswerAttemptRecord, 'id' | 'timestamp'>): Promise<AnswerAttemptRecord>;
  getAnswerAttempts(limit?: number): Promise<AnswerAttemptRecord[]>;
  getDailyActivity(days?: number): Promise<DailyActivitySummary[]>;
  addXp(amount: number, actionIdempotencyKey?: string): Promise<number>;
  recordDailyActivity(dateStr?: string): Promise<number>;
  recordFlashcardSrs?(
    courseId: string,
    cardId: string,
    rating: 'need_practice' | 'remembered',
    intervalsDays?: readonly number[],
  ): Promise<LearnerProfile>;
  resetAll(): Promise<LearnerProfile>;
}
