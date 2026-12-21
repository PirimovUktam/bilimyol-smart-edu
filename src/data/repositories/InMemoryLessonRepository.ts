import { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import { Lesson } from '@/domain/entities/Lesson';
import { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { SEED_LESSONS } from '../datasources/lessons';
import { SEED_ROADMAP_NODES } from '../datasources/roadmaps';

export class InMemoryLessonRepository implements ILessonRepository {
  private runtimeLessons: Map<string, Lesson> = new Map();

  getLessonByIdSync(lessonId: string): Lesson | null {
    if (this.runtimeLessons.has(lessonId)) {
      return { ...this.runtimeLessons.get(lessonId)! };
    }
    const lesson = SEED_LESSONS[lessonId];
    return lesson ? { ...lesson } : null;
  }

  async getLessonById(lessonId: string): Promise<Lesson | null> {
    if (lessonId.startsWith('lesson_computer_')) {
      const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
      return COMPUTER_LITERACY_LESSONS[lessonId] ?? null;
    }
    if (lessonId.startsWith('lesson_phys_')) {
      const { PHYSICS_LESSONS } = await import('../datasources/physics');
      return PHYSICS_LESSONS[lessonId] ?? null;
    }
    if (lessonId.startsWith('lesson_tr_')) {
      const { loadTurkishLessonById } = await import('../datasources/turkishLazy');
      return loadTurkishLessonById(lessonId);
    }
    const syncLesson = this.getLessonByIdSync(lessonId);
    if (syncLesson) return syncLesson;
    if (lessonId.startsWith('lesson_math_')) {
      const { loadMathLessonById } = await import('../datasources/mathLazy');
      return loadMathLessonById(lessonId);
    }
    return null;
  }

  async getLessonByCourseAndSkill(courseId: string, skillId: string): Promise<Lesson | null> {
    if (courseId === 'course_computer_literacy_01') {
      const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
      return Object.values(COMPUTER_LITERACY_LESSONS).find((lesson) => lesson.skillId === skillId) ?? null;
    }
    if (courseId === 'course_physics_01') {
      const { PHYSICS_LESSONS } = await import('../datasources/physics');
      return Object.values(PHYSICS_LESSONS).find((lesson) => lesson.skillId === skillId) ?? null;
    }
    if (courseId === 'course_turkish_01') {
      const { loadTurkishLessonBySkill } = await import('../datasources/turkishLazy');
      return loadTurkishLessonBySkill(skillId);
    }
    for (const l of this.runtimeLessons.values()) {
      if (l.courseId === courseId && l.skillId === skillId) {
        return { ...l };
      }
    }
    const lesson = Object.values(SEED_LESSONS).find(
      (l) => l.courseId === courseId && l.skillId === skillId
    );
    if (lesson) return { ...lesson };
    if (courseId === 'course_math_01') {
      const { loadMathLessonBySkill } = await import('../datasources/mathLazy');
      return loadMathLessonBySkill(skillId);
    }
    return null;
  }

  async getBaseRoadmapNodes(courseId: string): Promise<LearningPathNode[]> {
    if (courseId === 'course_computer_literacy_01') {
      const { COMPUTER_LITERACY_ROADMAP } = await import('../datasources/computerLiteracy');
      return COMPUTER_LITERACY_ROADMAP.map((node) => ({ ...node }));
    }
    if (courseId === 'course_physics_01') {
      const { PHYSICS_ROADMAP } = await import('../datasources/physics');
      return PHYSICS_ROADMAP.map((node) => ({ ...node }));
    }
    if (courseId === 'course_turkish_01') {
      const { loadTurkishRoadmap } = await import('../datasources/turkishLazy');
      return (await loadTurkishRoadmap()).map((node) => ({ ...node }));
    }
    if (courseId === 'course_math_01') {
      const seedNodes = (SEED_ROADMAP_NODES[courseId] ?? []).map((n) => ({ ...n }));
      const { loadMathRoadmap } = await import('../datasources/mathLazy');
      const moduleNodes = (await loadMathRoadmap()).map((n) => ({ ...n }));
      const seen = new Set(seedNodes.map((n) => n.id));
      return [...seedNodes, ...moduleNodes.filter((n) => !seen.has(n.id))];
    }
    const nodes = SEED_ROADMAP_NODES[courseId];
    return nodes ? nodes.map((n) => ({ ...n })) : [];
  }

  async saveLesson(lesson: Lesson): Promise<void> {
    this.runtimeLessons.set(lesson.id, { ...lesson });
  }

  clearRuntimeCache(): void {
    this.runtimeLessons.clear();
  }
}

export const inMemoryLessonRepository = new InMemoryLessonRepository();

