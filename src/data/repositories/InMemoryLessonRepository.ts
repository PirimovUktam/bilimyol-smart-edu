import { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import { Lesson } from '@/domain/entities/Lesson';
import { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';
import { SEED_LESSONS } from '../datasources/lessons';
import { SEED_ROADMAP_NODES } from '../datasources/roadmaps';

export class InMemoryLessonRepository implements ILessonRepository {
  private runtimeLessons: Map<string, Lesson> = new Map();

  private normalizeLesson(lesson: Lesson | null | undefined): Lesson | null {
    return lesson ? normalizeUzbekData(lesson, lesson.courseId) : null;
  }

  getLessonByIdSync(lessonId: string): Lesson | null {
    if (this.runtimeLessons.has(lessonId)) {
      return this.normalizeLesson(this.runtimeLessons.get(lessonId)!);
    }
    const lesson = SEED_LESSONS[lessonId];
    return this.normalizeLesson(lesson);
  }

  async getLessonById(lessonId: string): Promise<Lesson | null> {
    if (lessonId.startsWith('lesson_computer_')) {
      const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
      return this.normalizeLesson(COMPUTER_LITERACY_LESSONS[lessonId]);
    }
    if (lessonId.startsWith('lesson_phys_')) {
      const { PHYSICS_LESSONS } = await import('../datasources/physics');
      return this.normalizeLesson(PHYSICS_LESSONS[lessonId]);
    }
    if (lessonId.startsWith('lesson_tr_')) {
      const { loadTurkishLessonById } = await import('../datasources/turkishLazy');
      return this.normalizeLesson(await loadTurkishLessonById(lessonId));
    }
    const syncLesson = this.getLessonByIdSync(lessonId);
    if (syncLesson) return syncLesson;
    if (lessonId.startsWith('lesson_math_')) {
      const { loadMathLessonById } = await import('../datasources/mathLazy');
      return this.normalizeLesson(await loadMathLessonById(lessonId));
    }
    return null;
  }

  async getLessonByCourseAndSkill(courseId: string, skillId: string): Promise<Lesson | null> {
    if (courseId === 'course_computer_literacy_01') {
      const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
      return this.normalizeLesson(
        Object.values(COMPUTER_LITERACY_LESSONS).find((lesson) => lesson.skillId === skillId),
      );
    }
    if (courseId === 'course_physics_01') {
      const { PHYSICS_LESSONS } = await import('../datasources/physics');
      return this.normalizeLesson(
        Object.values(PHYSICS_LESSONS).find((lesson) => lesson.skillId === skillId),
      );
    }
    if (courseId === 'course_turkish_01') {
      const { loadTurkishLessonBySkill } = await import('../datasources/turkishLazy');
      return this.normalizeLesson(await loadTurkishLessonBySkill(skillId));
    }
    for (const l of this.runtimeLessons.values()) {
      if (l.courseId === courseId && l.skillId === skillId) {
        return this.normalizeLesson(l);
      }
    }
    const lesson = Object.values(SEED_LESSONS).find(
      (l) => l.courseId === courseId && l.skillId === skillId
    );
    if (lesson) return this.normalizeLesson(lesson);
    if (courseId === 'course_math_01') {
      const { loadMathLessonBySkill } = await import('../datasources/mathLazy');
      return this.normalizeLesson(await loadMathLessonBySkill(skillId));
    }
    return null;
  }

  async getBaseRoadmapNodes(courseId: string): Promise<LearningPathNode[]> {
    if (courseId === 'course_computer_literacy_01') {
      const { COMPUTER_LITERACY_ROADMAP } = await import('../datasources/computerLiteracy');
      return COMPUTER_LITERACY_ROADMAP.map((node) => normalizeUzbekData({ ...node }, courseId));
    }
    if (courseId === 'course_physics_01') {
      const { PHYSICS_ROADMAP } = await import('../datasources/physics');
      return PHYSICS_ROADMAP.map((node) => normalizeUzbekData({ ...node }, courseId));
    }
    if (courseId === 'course_turkish_01') {
      const { loadTurkishRoadmap } = await import('../datasources/turkishLazy');
      return (await loadTurkishRoadmap()).map((node) => normalizeUzbekData({ ...node }, courseId));
    }
    if (courseId === 'course_math_01') {
      const seedNodes = (SEED_ROADMAP_NODES[courseId] ?? []).map((n) => normalizeUzbekData({ ...n }, courseId));
      const { loadMathRoadmap } = await import('../datasources/mathLazy');
      const moduleNodes = (await loadMathRoadmap()).map((n) => normalizeUzbekData({ ...n }, courseId));
      const seen = new Set(seedNodes.map((n) => n.id));
      return [...seedNodes, ...moduleNodes.filter((n) => !seen.has(n.id))];
    }
    const nodes = SEED_ROADMAP_NODES[courseId];
    return nodes ? nodes.map((n) => normalizeUzbekData({ ...n }, courseId)) : [];
  }

  async saveLesson(lesson: Lesson): Promise<void> {
    this.runtimeLessons.set(lesson.id, normalizeUzbekData({ ...lesson }, lesson.courseId));
  }

  clearRuntimeCache(): void {
    this.runtimeLessons.clear();
  }
}

export const inMemoryLessonRepository = new InMemoryLessonRepository();

