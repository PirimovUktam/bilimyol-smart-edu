import b2CurriculumJson from '../../../../content/english/b2-curriculum.json';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { Lesson } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';
import type { CanonicalLevelCurriculum } from './types';

export const ENGLISH_B2_CURRICULUM = b2CurriculumJson as unknown as CanonicalLevelCurriculum;

export const ENGLISH_B2_CURRICULUM_META = {
  courseId: ENGLISH_B2_CURRICULUM.courseId,
  cefrLevel: ENGLISH_B2_CURRICULUM.cefrLevel,
  starterLessonId: ENGLISH_B2_CURRICULUM.starterLessonId,
  foundationLessonIds: ENGLISH_B2_CURRICULUM.foundationLessonIds,
  skills: ENGLISH_B2_CURRICULUM.skills,
  lessonsOrder: ENGLISH_B2_CURRICULUM.lessonsOrder,
  modules: ENGLISH_B2_CURRICULUM.modules,
  officialCefrDisclaimerUz: ENGLISH_B2_CURRICULUM.officialCefrDisclaimerUz,
  officialCefrDisclaimerRu: ENGLISH_B2_CURRICULUM.officialCefrDisclaimerRu,
};

export const ENGLISH_B2_LESSONS_LIST: Lesson[] = ENGLISH_B2_CURRICULUM.lessons;

export const ENGLISH_B2_LESSONS: Record<string, Lesson> = Object.fromEntries(
  ENGLISH_B2_LESSONS_LIST.map((lesson) => [lesson.id, lesson]),
);

export const ENGLISH_B2_ROADMAP_NODES: LearningPathNode[] = ENGLISH_B2_CURRICULUM.roadmapNodes;

export const ENGLISH_B2_QUESTIONS: Question[] = ENGLISH_B2_LESSONS_LIST.flatMap((lesson) => [
  ...lesson.steps.flatMap((step) => (step.interactiveQuestion ? [step.interactiveQuestion] : [])),
  ...(lesson.reinforcementExercise ? [lesson.reinforcementExercise] : []),
  ...(lesson.alternateExercise ? [lesson.alternateExercise] : []),
]);
