import { CefrLevelId, Question } from './Question';
import type { LessonMedia } from './LessonMedia';

export type LessonStepType =
  | 'concept'
  | 'formula'
  | 'visual_example'
  | 'audio_simulation'
  | 'interactive_question'
  | 'flashcard';

export interface LessonFlashcard {
  id: string;
  front: string;
  backUz: string;
  backRu: string;
  ipa?: string;
  ipaAmE?: string;
  partOfSpeech?: string;
  cefrLevel?: string;
  example: string;
  exampleUz: string;
  exampleRu: string;
  audioSrc?: string;
  imageSrc?: string;
  alt?: string;
  altRu?: string;
  srsDefaults?: {
    initialBucket: number;
    intervalsDays: number[];
  };
}

export interface LessonStep {
  id: string;
  stepNumber: number;
  type: LessonStepType;
  title: string;
  titleRu?: string;
  subtitle?: string;
  subtitleRu?: string;
  content: string;
  contentRu?: string;
  highlightNotes?: string[];
  highlightNotesRu?: string[];
  formulaData?: {
    latex: string;
    description: string;
    descriptionRu?: string;
    variables: { symbol: string; meaning: string; meaningRu?: string }[];
  };
  visualModelData?: {
    type: 'function_graph' | 'audio_wave';
    functionExpr?: string; // e.g. "y = 2x - 4"
    k?: number;
    b?: number;
    points?: { x: number; y: number; label?: string }[];
    audioTranscript?: string;
    speakerName?: string;
  };
  flashcards?: LessonFlashcard[];
  interactiveQuestion?: Question;
  masteryCheckpoint?: 'application' | 'retrieval';
  computerVisual?: ComputerVisual;
  computerActivity?: ComputerActivity;
  media?: LessonMedia;
}

export interface ComputerVisual {
  kind: 'flow' | 'anatomy' | 'comparison' | 'hierarchy' | 'keyboard' | 'spreadsheet' | 'diagram';
  title: string;
  labels: string[];
  caption: string;
  altText: string;
  assetSource: string;
}

export interface ComputerActivity {
  kind: 'orientation' | 'anatomy' | 'mouse' | 'keyboard' | 'windows' | 'files' | 'apps' | 'browser' | 'search' | 'email' | 'sharing' | 'document' | 'spreadsheet' | 'slides' | 'phishing' | 'security' | 'troubleshooting' | 'capstone';
  goal: string;
  instructions: string[];
  task: string;
  successCriteria: string;
  errorFeedback: string;
  resetBehavior: string;
}

export interface ComputerLessonContent {
  moduleId: string;
  moduleTitle: string;
  description: string;
  objectives: string[];
  terms: { term: string; meaning: string; en: string; ru: string }[];
  examples: string[];
  assignment: { instructions: string[]; criteria: string[] };
  summary: string[];
  commonMistakes: string[];
  reminder: string;
  sources: string[];
}

export interface Lesson {
  id: string;
  courseId: string;
  skillId: string;
  skillDomain?: string;
  communicativeFocus?: string;
  cefrLevel?: CefrLevelId;
  moduleId?: string;
  unitId?: string;
  canDoObjective?: string;
  canDoObjectiveRu?: string;
  prerequisites?: string[];
  title: string;
  titleRu?: string;
  estimatedMinutes: number;
  summary: string;
  summaryRu?: string;
  officialCefrDisclaimerUz?: string;
  officialCefrDisclaimerRu?: string;
  pedagogy17?: unknown;
  steps: LessonStep[];
  reinforcementExercise: Question;
  alternateExercise?: Question;
  requiresMastery?: boolean;
  /** Set when the lesson was produced by the live AI edge function. */
  isAiGenerated?: boolean;
  /** Set when AI failed and this is a deterministic demo fallback lesson. */
  isDeterministicFallback?: boolean;
  /** Formative practice lessons must never grant official XP, mastery, streak, or completion. */
  isFormativeOnly?: boolean;
  computerContent?: ComputerLessonContent;
}

export function isFormativeAILesson(
  lesson: Pick<Lesson, 'id' | 'isAiGenerated' | 'isDeterministicFallback' | 'isFormativeOnly'> | null | undefined,
): boolean {
  if (!lesson) return false;
  return Boolean(
    lesson.isFormativeOnly ||
      lesson.isAiGenerated ||
      lesson.isDeterministicFallback ||
      lesson.id.startsWith('lesson_ai_') ||
      lesson.id.startsWith('lesson_fallback_'),
  );
}
