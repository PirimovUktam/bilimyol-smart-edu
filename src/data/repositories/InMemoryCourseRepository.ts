import { ICourseRepository } from '@/domain/repositories/ICourseRepository';
import { Course } from '@/domain/entities/Course';
import { Skill } from '@/domain/entities/Skill';
import { Question } from '@/domain/entities/Question';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';
import { SEED_COURSES } from '../datasources/courses';
import { SEED_SKILLS } from '../datasources/skills';

export class InMemoryCourseRepository implements ICourseRepository {
  async getAllCourses(): Promise<Course[]> {
    return SEED_COURSES.map((c) => normalizeUzbekData({ ...c }, c.id));
  }

  async getCourseById(courseId: string): Promise<Course | null> {
    const found = SEED_COURSES.find((c) => c.id === courseId);
    return found ? normalizeUzbekData({ ...found }, found.id) : null;
  }

  async getSkillsByCourseId(courseId: string): Promise<Skill[]> {
    return SEED_SKILLS
      .filter((s) => s.courseId === courseId)
      .map((s) => normalizeUzbekData({ ...s }, courseId));
  }

  async getPlacementQuestions(courseId: string): Promise<Question[]> {
    if (import.meta.env.MODE !== 'production') {
      const { PLACEMENT_QUESTIONS } = await import('../datasources/questions');
      return PLACEMENT_QUESTIONS[courseId]
        ? PLACEMENT_QUESTIONS[courseId].map((q) => normalizeUzbekData(q, courseId))
        : [];
    }
    return [];
  }
}

export const inMemoryCourseRepository = new InMemoryCourseRepository();
