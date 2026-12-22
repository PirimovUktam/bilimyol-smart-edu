import c1CurriculumJson from '../../../../content/english/c1-curriculum.json';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { Lesson } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';
import type { CanonicalLevelCurriculum } from './types';

export const ENGLISH_C1_CURRICULUM = c1CurriculumJson as unknown as CanonicalLevelCurriculum;

export const ENGLISH_C1_CURRICULUM_META = {
  courseId: ENGLISH_C1_CURRICULUM.courseId,
  cefrLevel: ENGLISH_C1_CURRICULUM.cefrLevel,
  starterLessonId: ENGLISH_C1_CURRICULUM.starterLessonId,
  foundationLessonIds: ENGLISH_C1_CURRICULUM.foundationLessonIds,
  skills: ENGLISH_C1_CURRICULUM.skills,
  lessonsOrder: ENGLISH_C1_CURRICULUM.lessonsOrder,
  modules: ENGLISH_C1_CURRICULUM.modules,
  officialCefrDisclaimerUz: ENGLISH_C1_CURRICULUM.officialCefrDisclaimerUz,
  officialCefrDisclaimerRu: ENGLISH_C1_CURRICULUM.officialCefrDisclaimerRu,
};

export const ENGLISH_C1_LESSONS_LIST: Lesson[] = ENGLISH_C1_CURRICULUM.lessons;

export const ENGLISH_C1_LESSONS: Record<string, Lesson> = Object.fromEntries(
  ENGLISH_C1_LESSONS_LIST.map((lesson) => [lesson.id, lesson]),
);

export const ENGLISH_C1_ROADMAP_NODES: LearningPathNode[] = ENGLISH_C1_CURRICULUM.roadmapNodes;

export const ENGLISH_C1_QUESTIONS: Question[] = ENGLISH_C1_LESSONS_LIST.flatMap((lesson) => [
  ...lesson.steps.flatMap((step) => (step.interactiveQuestion ? [step.interactiveQuestion] : [])),
  ...(lesson.reinforcementExercise ? [lesson.reinforcementExercise] : []),
  ...(lesson.alternateExercise ? [lesson.alternateExercise] : []),
]);
