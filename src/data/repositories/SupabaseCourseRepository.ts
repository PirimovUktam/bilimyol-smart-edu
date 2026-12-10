import { legacyUzbekSpelling, updatedCourseText, updatedUzbekSpelling } from '@/core/locales/uzbekAlphabet';
import { ICourseRepository } from '@/domain/repositories/ICourseRepository';
import { Course } from '@/domain/entities/Course';
import { Skill } from '@/domain/entities/Skill';
import { CefrLevelId, Question, QuestionType } from '@/domain/entities/Question';
import { readApprovedLessonMedia } from '@/domain/entities/LessonMedia';
import { SubjectType } from '@/core/types/common';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import * as supabaseConfig from '@/core/config/supabase';
import { isSupabaseConfigured, type Database } from '@/core/config/supabase';
import { fetchAllPostgrestPages } from '@/core/utils/postgrestPagination';

const normalizeSubjectValue = (value: string): SubjectType | null => {
  const v = legacyUzbekSpelling(value.trim()).toLowerCase();
  if (['mathematics', 'math', 'matematika'].includes(v)) return 'mathematics';
  if (['english', 'ingliz', 'ingliz tili'].includes(v)) return 'english';
  if (['it', 'code', 'programming', 'dasturlash'].includes(v)) return 'it';
  if (['logic', 'mantiq', 'mantiqiy', 'mantiqiy fikrlash'].includes(v)) return 'logic';
  return null;
};

/**
 * Resolves a course subject from the DB `subject` column first (source of
 * truth), only falling back to id-based inference for legacy rows.
 * Never assumes "not english ⇒ mathematics" — that mislabeled IT/logic rows.
 */
export function mapCourseSubject(row: { id: string; subject?: string | null }): SubjectType {
  if (row.subject) {
    const normalized = normalizeSubjectValue(row.subject);
    if (normalized) return normalized;
  }
  const id = row.id.toLowerCase();
  if (id.includes('eng')) return 'english';
  if (id.includes('logic') || id.includes('mantiq')) return 'logic';
  if (id.includes('it') || id.includes('code') || id.includes('program')) return 'it';
  if (id.includes('math')) return 'mathematics';
  return 'other';
}

/**
 * Course rows describe subjects. Published lesson metadata is read separately
 * from the learner-safe view.
 */
export const mapCourseRow = (c: Record<string, unknown>): Course => ({
  id: c.id as string,
  title: updatedUzbekSpelling(c.title as string),
  ...(typeof c.title_ru === 'string' && c.title_ru ? { titleRu: c.title_ru } : {}),
  subject: mapCourseSubject({ id: c.id as string, subject: (c.subject as string | null) ?? null }),
  description: updatedUzbekSpelling((c.description as string) || ''),
  ...(typeof c.description_ru === 'string' && c.description_ru ? { descriptionRu: c.description_ru } : {}),
  iconName: (c.icon_name as string) || 'BookOpen',
  primaryColor: (c.primary_color_hex as string) || '#4F46E5',
  secondaryColor: (c.secondary_color_hex as string) || '#818CF8',
  primaryColorHex: (c.primary_color_hex as string) || '#4F46E5',
  secondaryColorHex: (c.secondary_color_hex as string) || '#818CF8',
  skills: [],
  lessons: [],
  starterLessonId: typeof c.starter_lesson_id === 'string' ? c.starter_lesson_id : undefined,
  foundationLessonIds: Array.isArray(c.foundation_lesson_ids)
    ? c.foundation_lesson_ids.filter((id): id is string => typeof id === 'string')
    : undefined,
  ...(typeof c.total_students_estimate === 'number'
    ? { totalStudentsEstimate: c.total_students_estimate }
    : {}),
  isActive: (c.is_active as boolean | undefined) ?? true,
});

export class SupabaseCourseRepository implements ICourseRepository {
  private async demoRepository() {
    return (await import('./InMemoryDemoFacade')).inMemoryCourseRepository;
  }

  private async getClient() {
    return supabaseConfig.supabase ?? supabaseConfig.getSupabaseClient();
  }

  private async requireAuthenticatedUser() {
    const client = await this.getClient();
    if (typeof client.auth?.getSession === 'function') {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (!sessionError && sessionData?.session?.user) {
        return client;
      }
    }
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('Autentifikatsiyadan ötilmagan.');
    return client;
  }

  async getAllCourses(): Promise<Course[]> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getAllCourses();
    }

    try {
      const client = await this.requireAuthenticatedUser();
      const [coursesData, lessonsData] = await Promise.all([
        fetchAllPostgrestPages<Record<string, unknown>>(
          () => client.from('courses').select('*').eq('is_active', true).eq('is_archived', false).order('title') as never,
          undefined,
          undefined,
          'id',
        ),
        fetchAllPostgrestPages<{ id: string; course_id: string }>(() =>
          client.from('learner_lessons').select('id, course_id').order('id') as never,
        ),
      ]);
      const byCourse = new Map<string, string[]>();
      for (const lesson of lessonsData ?? []) {
        const ids = byCourse.get(lesson.course_id) ?? [];
        ids.push(lesson.id);
        byCourse.set(lesson.course_id, ids);
      }
      return (coursesData ?? [])
        .filter((row) => row.is_archived !== true)
        .map((row) => {
          const course = mapCourseRow(row);
          const published = byCourse.get(course.id) ?? [];
          return {
            ...course,
            lessons: published,
            starterLessonId: course.starterLessonId && published.includes(course.starterLessonId) ? course.starterLessonId : undefined,
            foundationLessonIds: course.foundationLessonIds?.filter((id) => published.includes(id)),
          };
        });
    } catch (error) {
      console.warn('Error fetching Supabase courses:', error);
      throw error;
    }
  }

  async getCourseById(courseId: string): Promise<Course | null> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getCourseById(courseId);
    }

    try {
      const client = await this.requireAuthenticatedUser();
      const [courseRes, lessonsData] = await Promise.all([
        client.from('courses').select('*').eq('id', courseId).eq('is_archived', false).maybeSingle(),
        fetchAllPostgrestPages<{ id: string }>(() =>
          client.from('learner_lessons').select('id').eq('course_id', courseId).order('id') as never,
        ),
      ]);

      if (courseRes.error) throw courseRes.error;
      if (!courseRes.data || courseRes.data.is_archived === true) return null;

      const course = mapCourseRow(courseRes.data);
      const published = (lessonsData ?? []).map((l) => l.id as string);
      return {
        ...course,
        lessons: published,
        starterLessonId:
          course.starterLessonId && published.includes(course.starterLessonId)
            ? course.starterLessonId
            : undefined,
        foundationLessonIds: course.foundationLessonIds?.filter((id) => published.includes(id)),
      };
    } catch (error) {
      console.warn(`Error fetching Supabase course "${courseId}":`, error);
      throw error;
    }
  }

  async getSkillsByCourseId(courseId: string): Promise<Skill[]> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getSkillsByCourseId(courseId);
    }

    try {
      const client = await this.requireAuthenticatedUser();
      const data = await fetchAllPostgrestPages<Database['public']['Tables']['skills']['Row']>(
        () =>
          client
            .from('skills')
            .select('*')
            .eq('course_id', courseId)
            .eq('is_archived', false)
            .order('order_index', { ascending: true }) as never,
        undefined,
        undefined,
        'id',
      );

      return data
        .filter((s) => s.is_archived !== true)
        .map((s) => ({
        id: s.id,
        courseId: s.course_id,
        name: updatedUzbekSpelling(s.name),
        ...(typeof s.name_ru === 'string' && s.name_ru ? { nameRu: s.name_ru } : {}),
        code: s.code || '',
        description: updatedUzbekSpelling(s.description || ''),
        ...(typeof s.description_ru === 'string' && s.description_ru ? { descriptionRu: s.description_ru } : {}),
        order: s.order_index ?? 0,
        orderIndex: s.order_index ?? 0,
        iconName: s.icon_name || 'Target',
      }));
    } catch (error) {
      console.warn(`Error fetching Supabase skills for course "${courseId}":`, error);
      throw error;
    }
  }

  async getPlacementQuestions(courseId: string): Promise<Question[]> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getPlacementQuestions(courseId);
    }

    try {
      // Placement content is read only from the learner-safe view. In a
      // configured deployment an auth/query failure is an error, never a
      // fallback to seed questions containing answer keys.
      const client = await this.requireAuthenticatedUser();
      const data = await fetchAllPostgrestPages<Database['public']['Views']['learner_questions']['Row']>(() =>
        client
          .from('learner_questions')
          .select(
            'id, course_id, skill_id, skill_domain, cefr_level, topic, question_type, text, text_ru, context_snippet, context_snippet_ru, options, options_ru, media, difficulty, formula_latex, audio_sim_text, audio_sim_speaker, is_placement',
          )
          .eq('course_id', courseId)
          .eq('is_placement', true)
          .order('id') as never,
      );

      return data
        .filter((q) => (q as { is_archived?: boolean }).is_archived !== true)
        .map((q) => ({
        id: q.id,
        courseId: q.course_id,
        skillId: q.skill_id,
        skillDomain:
          typeof q.skill_domain === 'string' && q.skill_domain
            ? (q.skill_domain as Question['skillDomain'])
            : undefined,
        cefrLevel: typeof q.cefr_level === 'string' && q.cefr_level ? (q.cefr_level as CefrLevelId) : undefined,
        topic: typeof q.topic === 'string' && q.topic ? q.topic : undefined,
        questionType:
          typeof q.question_type === 'string' && q.question_type ? (q.question_type as QuestionType) : undefined,
        isPlacement: typeof q.is_placement === 'boolean' ? q.is_placement : true,
        text: updatedCourseText(q.text, courseId),
        textRu: typeof q.text_ru === 'string' && q.text_ru ? q.text_ru : undefined,
        contextSnippet: q.context_snippet || undefined,
        ...(typeof q.context_snippet_ru === 'string' && q.context_snippet_ru
          ? { contextSnippetRu: q.context_snippet_ru }
          : {}),
        options: Array.isArray(q.options) ? q.options.map((text: string) => updatedCourseText(text, courseId)) : [],
        ...(Array.isArray(q.options_ru) && q.options_ru.length > 0 ? { optionsRu: q.options_ru } : {}),
        // The answer key is intentionally not exposed to the learner client.
        correctIndex: undefined,
        media: readApprovedLessonMedia(q.media),
        difficulty:
          q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard'
            ? q.difficulty
            : 'medium',
        explanation: '',
        formulaLatex: q.formula_latex || undefined,
        audioSimText: q.audio_sim_text || undefined,
        audioSimSpeaker: q.audio_sim_speaker || undefined,
      }));
    } catch (error) {
      console.warn(`Error fetching Supabase placement questions for course "${courseId}":`, error);
      throw error;
    }
  }
}

export const supabaseCourseRepository = new SupabaseCourseRepository();
