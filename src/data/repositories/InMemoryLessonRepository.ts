import { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import { Lesson } from '@/domain/entities/Lesson';
import { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';
import { SEED_ROADMAP_NODES } from '../datasources/roadmaps';
import {
  loadDemoStarterLessonByCourse,
  loadDemoStarterLessonById,
} from '../datasources/demoStarterLessons';
import {
  loadComputerLiteracyRoadmapIndex,
  loadMathRoadmapIndex,
  loadPhysicsRoadmapIndex,
  loadTurkishRoadmapOnly,
} from '../datasources/roadmapIndexes';

export class InMemoryLessonRepository implements ILessonRepository {
  private runtimeLessons: Map<string, Lesson> = new Map();

  private normalizeLesson(lesson: Lesson | null | undefined): Lesson | null {
    return lesson ? normalizeUzbekData(lesson, lesson.courseId) : null;
  }

  private cacheAndNormalize(lesson: Lesson | null | undefined): Lesson | null {
    const normalized = this.normalizeLesson(lesson);
    if (normalized) {
      this.runtimeLessons.set(normalized.id, normalized);
    }
    return normalized;
  }

  getLessonByIdSync(lessonId: string): Lesson | null {
    if (this.runtimeLessons.has(lessonId)) {
      return this.normalizeLesson(this.runtimeLessons.get(lessonId)!);
    }
    return null;
  }

  async getLessonById(lessonId: string): Promise<Lesson | null> {
    const cached = this.getLessonByIdSync(lessonId);
    if (cached) return cached;

    if (import.meta.env.MODE !== 'production') {
      if (lessonId.startsWith('lesson_computer_')) {
        const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
        return this.cacheAndNormalize(COMPUTER_LITERACY_LESSONS[lessonId]);
      }
      if (lessonId.startsWith('lesson_phys_')) {
        const { PHYSICS_LESSONS } = await import('../datasources/physics');
        return this.cacheAndNormalize(PHYSICS_LESSONS[lessonId]);
      }
      if (lessonId.startsWith('lesson_tr_')) {
        const { loadTurkishLessonById } = await import('../datasources/turkishLazy');
        return this.cacheAndNormalize(await loadTurkishLessonById(lessonId));
      }
      const { SEED_LESSONS } = await import('../datasources/lessons');
      if (SEED_LESSONS[lessonId]) {
        return this.cacheAndNormalize(SEED_LESSONS[lessonId]);
      }
      if (lessonId.startsWith('lesson_math_')) {
        const { loadMathLessonById } = await import('../datasources/mathLazy');
        return this.cacheAndNormalize(await loadMathLessonById(lessonId));
      }
      return null;
    }

    return this.cacheAndNormalize(await loadDemoStarterLessonById(lessonId));
  }

  async getLessonByCourseAndSkill(courseId: string, skillId: string): Promise<Lesson | null> {
    for (const l of this.runtimeLessons.values()) {
      if (l.courseId === courseId && l.skillId === skillId) {
        return this.normalizeLesson(l);
      }
    }

    if (import.meta.env.MODE !== 'production') {
      if (courseId === 'course_computer_literacy_01') {
        const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
        return this.cacheAndNormalize(
          Object.values(COMPUTER_LITERACY_LESSONS).find((lesson) => lesson.skillId === skillId),
        );
      }
      if (courseId === 'course_physics_01') {
        const { PHYSICS_LESSONS } = await import('../datasources/physics');
        return this.cacheAndNormalize(
          Object.values(PHYSICS_LESSONS).find((lesson) => lesson.skillId === skillId),
        );
      }
      if (courseId === 'course_turkish_01') {
        const { loadTurkishLessonBySkill } = await import('../datasources/turkishLazy');
        return this.cacheAndNormalize(await loadTurkishLessonBySkill(skillId));
      }
      const { SEED_LESSONS } = await import('../datasources/lessons');
      const lesson = Object.values(SEED_LESSONS).find(
        (l) => l.courseId === courseId && l.skillId === skillId,
      );
      if (lesson) return this.cacheAndNormalize(lesson);
      if (courseId === 'course_math_01') {
        const { loadMathLessonBySkill } = await import('../datasources/mathLazy');
        return this.cacheAndNormalize(await loadMathLessonBySkill(skillId));
      }
      return null;
    }

    const starter = await loadDemoStarterLessonByCourse(courseId);
    if (starter && starter.skillId === skillId) {
      return this.cacheAndNormalize(starter);
    }
    return null;
  }

  async getBaseRoadmapNodes(courseId: string): Promise<LearningPathNode[]> {
    if (courseId === 'course_computer_literacy_01') {
      return (await loadComputerLiteracyRoadmapIndex()).map((node) => ({ ...node }));
    }
    if (courseId === 'course_physics_01') {
      return (await loadPhysicsRoadmapIndex()).map((node) => ({ ...node }));
    }
    if (courseId === 'course_turkish_01') {
      return (await loadTurkishRoadmapOnly()).map((node) => ({ ...node }));
    }
    if (courseId === 'course_math_01') {
      const seedNodes = (SEED_ROADMAP_NODES[courseId] ?? []).map((n) => normalizeUzbekData({ ...n }, courseId));
      const moduleNodes = (await loadMathRoadmapIndex()).map((n) => normalizeUzbekData({ ...n }, courseId));
      const seen = new Set(seedNodes.map((n) => n.id));
      return [...seedNodes, ...moduleNodes.filter((n) => !seen.has(n.id))];
    }
    const nodes = SEED_ROADMAP_NODES[courseId];
    return nodes ? nodes.map((n) => normalizeUzbekData({ ...n }, courseId)) : [];
  }

  async saveLesson(lesson: Lesson): Promise<void> {
    const isUzbek = !lesson.language || lesson.language.trim().toLowerCase() === 'uz';
    this.runtimeLessons.set(
      lesson.id,
      isUzbek ? normalizeUzbekData({ ...lesson }, lesson.courseId) : { ...lesson },
    );
  }

  clearRuntimeCache(): void {
    this.runtimeLessons.clear();
  }
}

export const inMemoryLessonRepository = new InMemoryLessonRepository();

