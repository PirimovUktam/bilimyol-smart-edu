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
    variables: { symbol: string; meaning: string }[];
  };
  visualModelData?: {
    type: 'function_graph' | 'audio_wave';
    functionExpr?: string; // e.g. "2x + 3"
    points?: { x: number; y: number; label?: string }[];
    audioTranscript?: string;
    speakerName?: string;
  };
  flashcards?: LessonFlashcard[];
  interactiveQuestion?: Question;
  masteryCheckpoint?: 'application' | 'retrieval';
  computerVisual?: ComputerVisual;
  computerActivity?: ComputerActivity;
  physicsVisual?: PhysicsVisual;
  physicsLab?: PhysicsLabConfig;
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
  computerContent?: ComputerLessonContent;
  physicsContent?: PhysicsLessonContent;
}

export type PhysicsSimKind =
  | 'measurement_si'
  | 'measurement_error'
  | 'math_trig_toolkit'
  | 'vector_addition'
  | 'motion_graphs'
  | 'kinematics_1d'
  | 'projectile_freefall'
  | 'newton_dynamics'
  | 'energy_skate_ramp'
  | 'momentum_collisions'
  | 'rotational_statics'
  | 'universal_gravitation'
  | 'buoyancy_archimedes'
  | 'kinetic_gas_particles'
  | 'ideal_gas_laws'
  | 'humidity_surface_tension'
  | 'solids_elasticity_young'
  | 'calorimetry_heating'
  | 'thermodynamic_engine'
  | 'coulomb_electric_field'
  | 'capacitor_lab'
  | 'ohm_circuit_lab'
  | 'series_parallel_circuits'
  | 'kirchhoff_networks'
  | 'current_in_media_electrolysis'
  | 'magnetic_induction'
  | 'ac_transformer_lab'
  | 'harmonic_oscillator'
  | 'resonance_damping'
  | 'wave_propagation'
  | 'lc_electromagnetic_wave'
  | 'snell_refraction'
  | 'spherical_mirror_lab'
  | 'thin_lens_optics'
  | 'double_slit_interference'
  | 'polarization_malus'
  | 'relativistic_kinematics'
  | 'relativistic_energy'
  | 'photoelectric_effect'
  | 'bohr_atom_levels'
  | 'radioactive_decay'
  | 'nuclear_fission_fusion';

export type PhysicsDiagramKind =
  | 'vectors'
  | 'mechanics'
  | 'fluids'
  | 'thermodynamics'
  | 'electrostatics'
  | 'circuit'
  | 'magnetism'
  | 'waves'
  | 'optics'
  | 'relativity'
  | 'quantum';

export interface PhysicsVisual {
  kind: PhysicsDiagramKind;
  simKind: PhysicsSimKind;
  title: string;
  caption: string;
  altText: string;
  callouts: { symbol: string; label: string; valueHint?: string }[];
}

export interface PhysicsSliderSpec {
  id: string;
  symbol: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface PhysicsLabConfig {
  simKind: PhysicsSimKind;
  title: string;
  goal: string;
  formulaLatex: string;
  predictionPrompt: string;
  predictionOptions: string[];
  correctPredictionIndex: number;
  predictionExplanation: string;
  instructions: string[];
  conclusion: string;
  safetyLevel: 'safe_home' | 'virtual_only';
  safetyNote: string;
  sliders?: PhysicsSliderSpec[];
}

export interface PhysicsWorkedExample {
  title: string;
  problem: string;
  given: string;
  formulaLatex: string;
  solutionSteps: string[];
  answer: string;
  resultText?: string;
}

export interface PhysicsPracticalActivity {
  title: string;
  goal: string;
  safetyLevel: 'safe_home' | 'virtual_only';
  safetyRules: string[];
  measuredQuantities: string[];
  steps: string[];
  expectedOutcome: string;
}

export interface PhysicsLessonContent {
  moduleId: string;
  moduleTitle: string;
  description: string;
  priorKnowledge: string[];
  objectives: string[];
  phenomenon: string;
  terms: { term: string; symbol?: string; siUnit?: string; meaning: string; en: string; ru: string }[];
  workedExamples: PhysicsWorkedExample[];
  practicalActivity: PhysicsPracticalActivity;
  commonMistakes: string[];
  summary: string[];
  nextStepBridge: string;
}
