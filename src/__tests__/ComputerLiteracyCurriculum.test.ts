import curriculum from '../../content/computer-literacy/published.json';
import {
  COMPUTER_LITERACY_LESSONS,
  COMPUTER_LITERACY_ROADMAP,
  COMPUTER_LITERACY_SKILLS,
} from '@/data/datasources/computerLiteracy';
import { COMPUTER_LITERACY_COURSE } from '@/data/datasources/computerLiteracyCatalog';
import { COMPUTER_LITERACY_ASSESSMENTS, COMPUTER_LITERACY_FINAL_ASSESSMENT } from '@/data/datasources/computerLiteracy';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { InMemoryLessonRepository } from '@/data/repositories/InMemoryLessonRepository';
import { GetRoadmapUseCase } from '@/domain/usecases/GetRoadmapUseCase';

type AssessmentDocument = {
  modules: Array<{ id: string; lessons: Array<{ id: string; quiz: Array<{ id: string; prompt: string }> }>; assessment?: { id: string; questions: Array<{ id: string; prompt: string; options: string[]; correctIndex: number; explanations: string[] }> } }>;
  finalAssessment?: { id: string; questions: Array<{ id: string; prompt: string; options: string[]; correctIndex: number; explanations: string[] }> };
};

describe('computer literacy course', () => {
  it('unlocks the next lesson after saving computer progress in the demo repository', async () => {
    const learner = new InMemoryLearnerRepository();
    const courseId = 'course_computer_literacy_01';
    await learner.markLessonCompleted('lesson_computer_00_01', courseId);
    const profile = await learner.getProfile();
    expect(profile.completedNodeIds).toContain('node_computer_00_01');
    const roadmap = await new GetRoadmapUseCase(new InMemoryLessonRepository(), learner).execute(courseId);
    expect(roadmap.nodes.find((node) => node.id === 'node_computer_00_01')?.status).toBe('completed');
    expect(roadmap.nodes.find((node) => node.id === 'node_computer_00_02')?.status).not.toBe('locked');
    expect(roadmap.nodes.find((node) => node.id === 'node_computer_01_01')?.status).toBe('locked');
  });
  it('publishes all 11 modules and 50 linked beginner lessons with five explained choices per lesson', () => {
    expect(curriculum.modules).toHaveLength(11);
    expect(curriculum.modules.map((module) => module.lessons.length)).toEqual([2, 4, 4, 5, 5, 4, 5, 4, 7, 5, 5]);
    const lessons = curriculum.modules.flatMap((module) => module.lessons);
    const lessonIds = new Set(lessons.map((lesson) => lesson.id));
    expect(lessons).toHaveLength(50);
    expect(lessonIds.size).toBe(50);

    const questionIds = new Set<string>();
    for (const lesson of lessons) {
      expect(lesson.objectives.length).toBeGreaterThanOrEqual(2);
      expect(lesson.explanation.length).toBeGreaterThanOrEqual(3);
      expect(lesson.visual.labels.length).toBeGreaterThanOrEqual(2);
      expect(lesson.activity.instructions.length).toBeGreaterThanOrEqual(2);
      expect(lesson.quiz).toHaveLength(5);
      expect(lesson.sources.every((source) => source.startsWith('https://'))).toBe(true);
      for (const id of lesson.prerequisites) expect(lessonIds.has(id)).toBe(true);
      if (lesson.nextLessonId) expect(lessonIds.has(lesson.nextLessonId)).toBe(true);
      for (const question of lesson.quiz) {
        expect(questionIds.has(question.id)).toBe(false);
        questionIds.add(question.id);
        expect(question.options).toHaveLength(4);
        expect(question.explanations).toHaveLength(4);
        expect(question.correctIndex).toBeGreaterThanOrEqual(0);
        expect(question.correctIndex).toBeLessThan(question.options.length);
      }
    }
    expect(questionIds.size).toBe(250);
  });

  it('registers one isolated course, its 11 module skills, 50 ordered lessons and prerequisite nodes', () => {
    expect(COMPUTER_LITERACY_COURSE.id).toBe('course_computer_literacy_01');
    expect(COMPUTER_LITERACY_COURSE.subject).toBe('it');
    expect(COMPUTER_LITERACY_COURSE.lessons).toHaveLength(62);
    expect(COMPUTER_LITERACY_SKILLS).toHaveLength(11);
    expect(Object.keys(COMPUTER_LITERACY_LESSONS).sort()).toEqual([...COMPUTER_LITERACY_COURSE.lessons].sort());
    expect(COMPUTER_LITERACY_ROADMAP).toHaveLength(62);
    expect(COMPUTER_LITERACY_ROADMAP[0].prerequisites).toEqual([]);
    for (const node of COMPUTER_LITERACY_ROADMAP.slice(1)) {
      expect(node.prerequisites).toHaveLength(1);
      expect(node.courseId).toBe(COMPUTER_LITERACY_COURSE.id);
    }
    for (const lesson of Object.values(COMPUTER_LITERACY_LESSONS)) {
      if (lesson.id.endsWith('_99') || lesson.id === 'lesson_computer_11_01') continue;
      expect(lesson.steps.some((step) => step.computerVisual)).toBe(true);
      expect(lesson.steps.some((step) => step.computerActivity)).toBe(true);
      expect(lesson.steps.filter((step) => step.interactiveQuestion)).toHaveLength(5);
    }
  });

  it('adds 11 distinct 80% module checkpoints and a separate final assessment without adding teaching lessons', () => {
    const document = curriculum as unknown as AssessmentDocument;
    const teachingLessonIds = document.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id));
    const lessonQuestions = document.modules.flatMap((module) => module.lessons.flatMap((lesson) => lesson.quiz));
    const lessonQuestionIds = new Set(lessonQuestions.map((question) => question.id));
    const lessonPrompts = new Set(lessonQuestions.map((question) => question.prompt.trim().toLocaleLowerCase('uz')));
    expect(teachingLessonIds).toHaveLength(50);
    expect(document.modules).toHaveLength(11);
    expect(COMPUTER_LITERACY_ASSESSMENTS).toHaveLength(11);
    expect(COMPUTER_LITERACY_FINAL_ASSESSMENT.steps.filter((step) => step.interactiveQuestion).length).toBeGreaterThanOrEqual(5);
    expect(document.finalAssessment?.id).toBe('assessment_computer_final');

    const assessments = [...document.modules.map((module) => module.assessment), document.finalAssessment];
    const questionIds = new Set<string>();
    let assessmentQuestionCount = 0;
    for (const [index, assessment] of assessments.entries()) {
      expect(assessment).toBeDefined();
      expect(assessment!.questions.length).toBeGreaterThanOrEqual(5);
      for (const question of assessment!.questions) {
        expect(questionIds.has(question.id)).toBe(false);
        expect(lessonQuestionIds.has(question.id)).toBe(false);
        questionIds.add(question.id);
        assessmentQuestionCount++;
        expect(question.prompt.length).toBeGreaterThan(10);
        expect(lessonPrompts.has(question.prompt.trim().toLocaleLowerCase('uz'))).toBe(false);
        expect(question.options).toHaveLength(4);
        expect(question.explanations).toHaveLength(4);
        expect(question.correctIndex).toBeGreaterThanOrEqual(0);
        expect(question.correctIndex).toBeLessThan(4);
      }
      if (index < 11) expect(assessment!.id).toBe(`assessment_computer_m${String(index).padStart(2, '0')}`);
    }
    expect(assessmentQuestionCount).toBe(65);
    expect(questionIds.size).toBe(65);

    const assessmentLessons = [...COMPUTER_LITERACY_ASSESSMENTS, COMPUTER_LITERACY_FINAL_ASSESSMENT];
    expect(assessmentLessons).toHaveLength(12);
    expect(assessmentLessons.every((lesson) => lesson.steps.filter((step) => step.interactiveQuestion).length >= 5)).toBe(true);
    expect(COMPUTER_LITERACY_COURSE.lessons).toHaveLength(62);
    expect(COMPUTER_LITERACY_ROADMAP).toHaveLength(62);
    const checkpointNodes = COMPUTER_LITERACY_ROADMAP.filter((node) => node.nodeKind === 'unit_checkpoint');
    const finalNodes = COMPUTER_LITERACY_ROADMAP.filter((node) => node.nodeKind === 'level_assessment');
    expect(checkpointNodes).toHaveLength(11);
    expect(finalNodes).toHaveLength(1);
    for (let index = 0; index < 11; index++) {
      const module = document.modules[index];
      const checkpoint = checkpointNodes[index];
      const lessonNode = COMPUTER_LITERACY_ROADMAP.find((node) => node.targetLessonId === module.lessons.at(-1)?.id);
      expect(checkpoint.targetLessonId).toBe(`lesson_computer_${String(index).padStart(2, '0')}_99`);
      expect(checkpoint.requiredScore).toBe(70);
      expect(checkpoint.prerequisites).toEqual(lessonNode ? [lessonNode.id] : []);
      if (index < 10) {
        const nextModuleNode = COMPUTER_LITERACY_ROADMAP.find((node) => node.targetLessonId === document.modules[index + 1].lessons[0].id);
        expect(nextModuleNode?.prerequisites).toEqual([checkpoint.id]);
      }
    }
    expect(finalNodes[0].targetLessonId).toBe('lesson_computer_11_01');
    expect(finalNodes[0].requiredScore).toBe(80);
    expect(finalNodes[0].prerequisites).toEqual([checkpointNodes.at(-1)!.id]);
    expect(COMPUTER_LITERACY_FINAL_ASSESSMENT.steps.filter((step) => step.interactiveQuestion).every((step) => step.interactiveQuestion?.skillId === COMPUTER_LITERACY_FINAL_ASSESSMENT.skillId)).toBe(true);
  });
});
