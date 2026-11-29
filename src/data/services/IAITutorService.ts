import { LessonStep } from '../../domain/entities/Lesson';
import type { LessonMedia } from '../../domain/entities/LessonMedia';
import type { QuestionEvaluationMode, QuestionType } from '../../domain/entities/Question';

export interface AITutorTelemetry {
  provider?: string;
  model?: string;
  isFallback?: boolean;
  isDeterministicFallback?: boolean;
  status?: number;
  latencyMs?: number;
  errorCategory?: string;
}

export interface AIExplanationRequest {
  courseId: string;
  skillId: string;
  questionId: string;
  questionText: string;
  selectedOption: string;
  correctOption?: string;
  learnerName?: string;
  language?: 'uz' | 'ru';
  lessonId?: string;
  learnerScore?: number;
  recentMistakes?: string[];
}

export interface AIExplanationResponse extends AITutorTelemetry {
  tutorName: string;
  title: string;
  explanation: string;
  remediationStep: string;
  suggestedAction: string;
  motivation?: string;
  reinforcementNeeded?: boolean;
  isDeterministicFallback: boolean;
  isFallback?: boolean;
}

export interface GenerateQuestionRequest {
  courseId: string;
  skillId: string;
  skillName?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  language?: 'uz' | 'ru';
  learnerScore?: number;
  recentMistakes?: string[];
}

export interface GeneratedQuestionResponse extends AITutorTelemetry {
  id: string;
  practiceItemId?: string;
  courseId: string;
  skillId: string;
  text: string;
  textRu?: string;
  questionType?: QuestionType;
  evaluationMode?: QuestionEvaluationMode;
  acceptedAnswers?: string[];
  wrongFeedback?: string;
  wrongFeedbackRu?: string;
  formulaLatex?: string | null;
  options: string[];
  difficulty: 'easy' | 'medium' | 'hard';
  media?: LessonMedia;
  isAiGenerated: boolean;
  isFormativeOnly?: boolean;
  isDeterministicFallback?: boolean;
}

export interface GenerateReinforcementRequest {
  courseId: string;
  skillId: string;
  skillName?: string;
  misconceptionTitle?: string;
  previousQuestionText?: string;
  language?: 'uz' | 'ru';
}

export interface GenerateLessonRequest {
  courseId: string;
  skillId: string;
  topic?: string;
  level?: string;
  difficulty?: 'easy' | 'medium' | 'hard' | number;
  questionCount?: number;
  language?: string;
  learnerScore?: number;
  recentMistakes?: string[];
}

export interface AskTutorRequest {
  message: string;
  language?: 'uz' | 'ru';
  courseId?: string;
  skillId?: string;
  lessonId?: string;
  history?: { sender: 'user' | 'ai'; text: string }[];
  topic?: string;
  learnerName?: string;
  learnerScore?: number;
  recentMistakes?: string[];
  questionId?: string;
  questionPrompt?: string;
  questionSkillId?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface AskTutorResponse extends AITutorTelemetry {
  tutorName: string;
  answer: string;
  isAiGenerated: boolean;
  isDeterministicFallback: boolean;
}

export interface GeneratedLessonResponse extends AITutorTelemetry {
  lessonId: string;
  courseId: string;
  skillId: string;
  topic: string;
  level: string;
  difficulty: 'easy' | 'medium' | 'hard' | string;
  title: string;
  summary: string;
  objective: string;
  estimatedMinutes: number;
  steps: LessonStep[];
  questions: GeneratedQuestionResponse[];
  isAiGenerated: boolean;
  isFormativeOnly?: boolean;
  model?: string;
  isDeterministicFallback?: boolean;
}

export interface IAITutorService {
  explainMistake(request: AIExplanationRequest): Promise<AIExplanationResponse>;
  generateQuestion?(request: GenerateQuestionRequest): Promise<GeneratedQuestionResponse>;
  generateReinforcement?(request: GenerateReinforcementRequest): Promise<GeneratedQuestionResponse>;
  generateLesson?(request: GenerateLessonRequest): Promise<GeneratedLessonResponse>;
  askTutor?(request: AskTutorRequest): Promise<AskTutorResponse>;
}
