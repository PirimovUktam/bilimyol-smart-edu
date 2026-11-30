import { supabase, isSupabaseConfigured } from '@/core/config/supabase';
import type { Json } from '@/core/config/database.types';
import { fetchAllPostgrestPages } from '@/core/utils/postgrestPagination';
import { Course } from '@/domain/entities/Course';
import { Skill } from '@/domain/entities/Skill';
import { Lesson } from '@/domain/entities/Lesson';
import { Question } from '@/domain/entities/Question';
import { mapCourseSubject } from '@/data/repositories/SupabaseCourseRepository';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { registerSessionResetHandler } from '@/core/runtime/sessionReset';

export interface AdminCourseRecord extends Course {
  isArchived: boolean;
}

export interface AdminSkillRecord extends Skill {
  isArchived: boolean;
}

export interface AdminLessonRecord extends Omit<Lesson, 'reinforcementExercise'> {
  reinforcementExercise: Lesson['reinforcementExercise'] | null;
  isPublished: boolean;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminQuestionRecord extends Question {
  isPlacement?: boolean;
  isArchived?: boolean;
  createdAt?: string;
}

const pageSize = 20;
function pageOf<T>(rows: T[]) {
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}
function demoPage<T>(rows: T[], page: number) {
  return pageOf(rows.slice(page * pageSize, (page + 1) * pageSize + 1));
}

interface AdminDemoStores {
  courses: AdminCourseRecord[];
  skills: AdminSkillRecord[];
  lessons: AdminLessonRecord[];
  questions: AdminQuestionRecord[];
}

let demoStores: AdminDemoStores | null = null;
let demoStoresPromise: Promise<AdminDemoStores> | null = null;

export function clearAdminDemoStores(): void {
  demoStores = null;
  demoStoresPromise = null;
}

registerSessionResetHandler(clearAdminDemoStores);

async function ensureDemoStores(): Promise<AdminDemoStores> {
  if (demoStores) return demoStores;
  if (!demoStoresPromise) {
    const pending = Promise.all([
      import('../datasources/courses'),
      import('../datasources/skills'),
      import('../datasources/lessons'),
      import('../datasources/questions'),
    ]).then(([coursesMod, skillsMod, lessonsMod, questionsMod]) => {
      const questions: AdminQuestionRecord[] = [];
      for (const [courseId, qList] of Object.entries(questionsMod.PLACEMENT_QUESTIONS)) {
        for (const q of qList) {
          questions.push({
            ...q,
            courseId,
            isPlacement: true,
            isArchived: false,
          });
        }
      }
      const initialized: AdminDemoStores = {
        courses: coursesMod.SEED_COURSES.map((c) => ({ ...c, isArchived: false })),
        skills: skillsMod.SEED_SKILLS.map((s) => ({ ...s, isArchived: false })),
        lessons: Object.values(lessonsMod.SEED_LESSONS).map((l) => ({
          ...l,
          isPublished: true,
          isArchived: false,
        })),
        questions,
      };
      if (demoStoresPromise === pending) {
        demoStores = initialized;
      }
      return initialized;
    }).catch((err) => {
      if (demoStoresPromise === pending) {
        demoStoresPromise = null;
      }
      throw err;
    });
    demoStoresPromise = pending;
  }
  return demoStoresPromise;
}

export class AdminContentService {
  async requireAdminSession(): Promise<void> {
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      throw error instanceof Error
        ? error
        : new Error((error as { message?: string }).message || 'Autentifikatsiyadan o‘tilmagan.');
    }
    if (!data?.user) {
      throw new Error('Autentifikatsiyadan o‘tilmagan.');
    }
  }

  // =========================================================================
  // 1. COURSES MANAGEMENT (FANLAR)
  // =========================================================================
  async getCourses(): Promise<AdminCourseRecord[]> {
    if (!isSupabaseConfigured || isDemoRuntimeActive()) {
      const stores = await ensureDemoStores();
      return stores.courses.map((c) => ({
        ...c,
        isArchived: Boolean(c.isArchived),
        skills:
          c.skills.length > 0
            ? c.skills
            : stores.skills.filter((s) => s.courseId === c.id && !s.isArchived).map((s) => s.id),
        lessons:
          c.lessons.length > 0
            ? c.lessons
            : stores.lessons.filter((l) => l.courseId === c.id && !l.isArchived).map((l) => l.id),
      }));
    }
    await this.requireAdminSession();
    let data: Array<Record<string, unknown>>;
    try {
      data = await fetchAllPostgrestPages<Record<string, unknown>>(
        () =>
          supabase
            .from('courses')
            .select('*')
            .order('created_at', { ascending: false }) as never,
        undefined,
        undefined,
        'id',
      );
    } catch {
      throw new Error('Fanlarni serverdan yuklab bo‘lmadi.');
    }
    return data.map((c) => ({
        id: String(c.id ?? ''),
        title: String(c.title ?? ''),
        ...(typeof c.title_ru === 'string' && c.title_ru.trim().length > 0 ? { titleRu: c.title_ru } : {}),
        subject: mapCourseSubject({ id: String(c.id ?? ''), subject: typeof c.subject === 'string' ? c.subject : null }),
        description: typeof c.description === 'string' ? c.description : '',
        ...(typeof c.description_ru === 'string' && c.description_ru.trim().length > 0
          ? { descriptionRu: c.description_ru }
          : {}),
        iconName: typeof c.icon_name === 'string' && c.icon_name ? c.icon_name : 'BookOpen',
        primaryColor: typeof c.primary_color_hex === 'string' && c.primary_color_hex ? c.primary_color_hex : '#4F46E5',
        secondaryColor: typeof c.secondary_color_hex === 'string' && c.secondary_color_hex ? c.secondary_color_hex : '#818CF8',
        primaryColorHex: typeof c.primary_color_hex === 'string' && c.primary_color_hex ? c.primary_color_hex : '#4F46E5',
        secondaryColorHex: typeof c.secondary_color_hex === 'string' && c.secondary_color_hex ? c.secondary_color_hex : '#818CF8',
        skills: [],
        lessons: [],
        ...(typeof c.total_students_estimate === 'number' && c.total_students_estimate > 0
          ? { totalStudentsEstimate: c.total_students_estimate }
          : {}),
        isActive: typeof c.is_active === 'boolean' ? c.is_active : true,
        isArchived: typeof c.is_archived === 'boolean' ? c.is_archived : false,
    }));
  }

  async saveCourse(course: Partial<AdminCourseRecord>): Promise<AdminCourseRecord> {
    const id = course.id || `course_${Date.now()}`;
    const newCourse: AdminCourseRecord = {
      id,
      title: course.title || 'Yangi Fan',
      ...(course.titleRu ? { titleRu: course.titleRu } : {}),
      subject: course.subject || 'other',
      description: course.description || '',
      ...(course.descriptionRu ? { descriptionRu: course.descriptionRu } : {}),
      iconName: course.iconName || 'BookOpen',
      primaryColor: course.primaryColor || course.primaryColorHex || '#4F46E5',
      secondaryColor: course.secondaryColor || course.secondaryColorHex || '#818CF8',
      primaryColorHex: course.primaryColorHex || course.primaryColor || '#4F46E5',
      secondaryColorHex: course.secondaryColorHex || course.secondaryColor || '#818CF8',
      skills: course.skills || [],
      lessons: course.lessons || [],
      ...(typeof course.totalStudentsEstimate === 'number'
        ? { totalStudentsEstimate: course.totalStudentsEstimate }
        : {}),
      isActive: course.isActive ?? true,
      isArchived: course.isArchived ?? false,
    };

    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { error } = await supabase.from('courses').upsert({
        id: newCourse.id,
        title: newCourse.title,
        ...(newCourse.titleRu ? { title_ru: newCourse.titleRu } : {}),
        subject: newCourse.subject,
        description: newCourse.description,
        ...(newCourse.descriptionRu ? { description_ru: newCourse.descriptionRu } : {}),
        icon_name: newCourse.iconName,
        primary_color_hex: newCourse.primaryColorHex || newCourse.primaryColor,
        secondary_color_hex: newCourse.secondaryColorHex || newCourse.secondaryColor,
        ...(newCourse.totalStudentsEstimate !== undefined
          ? { total_students_estimate: newCourse.totalStudentsEstimate }
          : {}),
        is_active: newCourse.isActive,
        is_archived: newCourse.isArchived,
      });
      if (error) throw new Error(`Fan saqlashda xatolik: ${error.message}`);
      return newCourse;
    }

    // Update in-memory
    const stores = await ensureDemoStores();
    const idx = stores.courses.findIndex((c) => c.id === id);
    if (idx >= 0) stores.courses[idx] = newCourse;
    else stores.courses.unshift(newCourse);

    return newCourse;
  }

  async toggleCourseArchive(courseId: string, isArchived: boolean): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { error } = await supabase.rpc('admin_archive_course', {
        p_course_id: courseId,
        p_archived: isArchived,
      });
      if (error) throw new Error(`Fanni arxivlashda xatolik: ${error.message}`);
      return;
    }
    const stores = await ensureDemoStores();
    const c = stores.courses.find((item) => item.id === courseId);
    if (c) {
      c.isArchived = isArchived;
      c.isActive = !isArchived;
    }
  }

  async deleteCourse(courseId: string): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.toggleCourseArchive(courseId, true);
      return;
    }
    const stores = await ensureDemoStores();
    stores.courses = stores.courses.filter((c) => c.id !== courseId);
  }

  // =========================================================================
  // 2. SKILLS MANAGEMENT (KO‘NIKMALAR VA MAVZULAR)
  // =========================================================================
  async getSkills(courseId: string, page = 0) {
    if (!isSupabaseConfigured || isDemoRuntimeActive()) {
      const stores = await ensureDemoStores();
      return demoPage(
        stores.skills
          .filter((s) => s.courseId === courseId)
          .map((s) => ({ ...s, isArchived: Boolean(s.isArchived) })),
        page,
      );
    }
    await this.requireAdminSession();
    const { data, error } = await supabase.from('skills')
      .select('id,course_id,name,code,description,order_index,icon_name,is_archived')
      .eq('course_id', courseId).order('order_index').order('id')
      .range(page * pageSize, (page + 1) * pageSize);
    if (error && error.code !== 'PGRST103') throw new Error(error.message);
    return pageOf<AdminSkillRecord>((data ?? []).map((s) => ({
        id: s.id,
        courseId: s.course_id,
        name: s.name,
        code: s.code || '',
        description: s.description || '',
        order: s.order_index ?? 0,
        orderIndex: s.order_index ?? 0,
        iconName: s.icon_name || 'Target',
        isArchived: s.is_archived ?? false,
    })));
  }

  async getSkillOptions(courseId: string): Promise<Pick<Skill, 'id' | 'name'>[]> {
    if (!isSupabaseConfigured || isDemoRuntimeActive()) {
      const stores = await ensureDemoStores();
      return stores.skills.filter((skill) => skill.courseId === courseId && !skill.isArchived);
    }
    await this.requireAdminSession();
    const rows: Pick<Skill, 'id' | 'name'>[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await supabase
        .from('skills')
        .select('id,name')
        .eq('course_id', courseId)
        .order('order_index')
        .order('id')
        .range(offset, offset + 99);
      if (error && error.code !== 'PGRST103') throw new Error(error.message);
      rows.push(...(data ?? []));
      if (!data || data.length < 100) return rows;
    }
  }

  async saveSkill(skill: Partial<AdminSkillRecord>): Promise<AdminSkillRecord> {
    const id = skill.id || `skill_${Date.now()}`;
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const fallbackOrder = skill.order ?? skill.orderIndex ?? 1;
      const newSkill: AdminSkillRecord = {
        id,
        courseId: skill.courseId || 'course_math_01',
        name: skill.name || 'Yangi Ko‘nikma',
        code: skill.code || 'SKILL_NEW',
        description: skill.description || '',
        order: fallbackOrder,
        orderIndex: skill.orderIndex ?? skill.order ?? fallbackOrder,
        iconName: skill.iconName || 'Target',
        isArchived: skill.isArchived ?? false,
      };
      const { error } = await supabase.from('skills').upsert({
        id: newSkill.id,
        course_id: newSkill.courseId,
        name: newSkill.name,
        code: newSkill.code,
        description: newSkill.description,
        order_index: newSkill.orderIndex ?? newSkill.order,
        icon_name: newSkill.iconName,
        is_archived: newSkill.isArchived,
      });
      if (error) throw new Error(`Ko‘nikma saqlashda xatolik: ${error.message}`);
      return newSkill;
    }

    const stores = await ensureDemoStores();
    const defaultOrder = stores.skills.length + 1;
    const newSkill: AdminSkillRecord = {
      id,
      courseId: skill.courseId || 'course_math_01',
      name: skill.name || 'Yangi Ko‘nikma',
      code: skill.code || 'SKILL_NEW',
      description: skill.description || '',
      order: skill.order ?? skill.orderIndex ?? defaultOrder,
      orderIndex: skill.orderIndex ?? skill.order ?? defaultOrder,
      iconName: skill.iconName || 'Target',
      isArchived: skill.isArchived ?? false,
    };
    const idx = stores.skills.findIndex((s) => s.id === id);
    if (idx >= 0) stores.skills[idx] = newSkill;
    else stores.skills.push(newSkill);

    return newSkill;
  }

  async toggleSkillArchive(skillId: string, isArchived: boolean): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { error } = await supabase.rpc('admin_archive_skill', {
        p_skill_id: skillId,
        p_archived: isArchived,
      });
      if (error) throw new Error(`Ko‘nikmani arxivlashda xatolik: ${error.message}`);
      return;
    }
    const stores = await ensureDemoStores();
    const s = stores.skills.find((item) => item.id === skillId);
    if (s) s.isArchived = isArchived;
  }

  async deleteSkill(skillId: string): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.toggleSkillArchive(skillId, true);
      return;
    }
    const stores = await ensureDemoStores();
    stores.skills = stores.skills.filter((s) => s.id !== skillId);
  }

  // =========================================================================
  // 3. LESSONS MANAGEMENT (DARSLAR VA MATERIALLAR)
  // =========================================================================
  async getLessons(courseId: string, page = 0) {
    if (!isSupabaseConfigured || isDemoRuntimeActive()) {
      const stores = await ensureDemoStores();
      return demoPage(stores.lessons.filter((l) => l.courseId === courseId), page);
    }
    await this.requireAdminSession();
    // Learner access uses learner_lessons; CMS reads use the role-gated view
    // so answer-key JSON never travels to ordinary authenticated clients.
    const { data, error } = await supabase.from('admin_lessons')
      .select('id,course_id,skill_id,title,estimated_minutes,summary,is_published,is_archived,created_at,updated_at')
      .eq('course_id', courseId).order('created_at', { ascending: false }).order('id')
      .range(page * pageSize, (page + 1) * pageSize);
    if (error && error.code !== 'PGRST103') throw new Error(error.message);
    return pageOf((data ?? []).map((l) => ({
        id: l.id,
        courseId: l.course_id,
        skillId: l.skill_id,
        title: l.title,
        estimatedMinutes: l.estimated_minutes || 15,
        summary: l.summary || '',
        isPublished: l.is_published ?? true,
        isArchived: l.is_archived ?? false,
        createdAt: l.created_at ?? undefined,
        updatedAt: l.updated_at ?? undefined,
    })));
  }

  async getLessonDetails(lessonId: string): Promise<Pick<AdminLessonRecord, 'steps' | 'reinforcementExercise'>> {
    if (!isSupabaseConfigured || isDemoRuntimeActive()) {
      const stores = await ensureDemoStores();
      const lesson = stores.lessons.find((row) => row.id === lessonId);
      if (!lesson) throw new Error('Dars topilmadi.');
      return { steps: lesson.steps, reinforcementExercise: lesson.reinforcementExercise };
    }
    await this.requireAdminSession();
    const { data, error } = await supabase.from('admin_lessons')
      .select('steps,reinforcement_exercise').eq('id', lessonId).single();
    if (error || !data) throw new Error(error?.message ?? 'Dars topilmadi.');
    return {
      steps: Array.isArray(data.steps) ? (data.steps as unknown as AdminLessonRecord['steps']) : [],
      reinforcementExercise:
        data.reinforcement_exercise && typeof data.reinforcement_exercise === 'object' && !Array.isArray(data.reinforcement_exercise)
          ? (data.reinforcement_exercise as unknown as AdminLessonRecord['reinforcementExercise'])
          : null,
    };
  }

  async saveLesson(lesson: Partial<AdminLessonRecord>): Promise<AdminLessonRecord> {
    const id = lesson.id || `lesson_${Date.now()}`;
    const newLesson: AdminLessonRecord = {
      id,
      courseId: lesson.courseId || 'course_math_01',
      skillId: lesson.skillId || 'skill_math_functions',
      title: lesson.title || 'Yangi Dars',
      estimatedMinutes: lesson.estimatedMinutes || 15,
      summary: lesson.summary || '',
      steps: lesson.steps ?? [
        {
          id: `step_${Date.now()}_1`,
          stepNumber: 1,
          type: 'concept',
          title: 'Asosiy tushuncha',
          content: 'Darsning nazariy qismi...',
        },
      ],
      reinforcementExercise: lesson.reinforcementExercise !== undefined ? lesson.reinforcementExercise : {
        id: `q_reinf_${id}`,
        courseId: lesson.courseId || 'course_math_01',
        skillId: lesson.skillId || 'skill_math_functions',
        text: 'Mavzuni to‘liq o‘zlashtirdingizmi?',
        options: ['Ha, to‘liq', 'Qisman', 'Yana takrorlash kerak', 'Boshqatdan'],
        difficulty: 'medium',
        explanation: 'Mustahkamlash savoli',
      },
      isPublished: lesson.isPublished ?? true,
      isArchived: lesson.isArchived ?? false,
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { data, error } = await supabase.rpc('admin_save_lesson', { p_lesson: {
        id: newLesson.id,
        course_id: newLesson.courseId,
        skill_id: newLesson.skillId,
        title: newLesson.title,
        summary: newLesson.summary,
        estimated_minutes: newLesson.estimatedMinutes,
        steps: newLesson.steps,
        reinforcement_exercise: newLesson.reinforcementExercise,
        is_published: newLesson.isPublished,
        is_archived: newLesson.isArchived,
        updated_at: newLesson.updatedAt,
      } as unknown as Json });
      if (error || data?.saved !== true) throw new Error(`Darsni saqlashda xatolik: ${error?.message || 'Server saqlashni tasdiqlamadi.'}`);
      return newLesson;
    }

    const stores = await ensureDemoStores();
    const idx = stores.lessons.findIndex((l) => l.id === id);
    if (idx >= 0) stores.lessons[idx] = newLesson;
    else stores.lessons.unshift(newLesson);

    return newLesson;
  }

  async toggleLessonPublish(lessonId: string, isPublished: boolean): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { error } = await supabase
        .from('lessons')
        .update({ is_published: isPublished, updated_at: new Date().toISOString() })
        .eq('id', lessonId);
      if (error) throw new Error(`Nashr holatini o‘zgartirishda xatolik: ${error.message}`);
      return;
    }
    const stores = await ensureDemoStores();
    const l = stores.lessons.find((item) => item.id === lessonId);
    if (l) l.isPublished = isPublished;
  }

  async toggleLessonArchive(lessonId: string, isArchived: boolean): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { error } = await supabase.rpc('admin_archive_lesson', {
        p_lesson_id: lessonId,
        p_archived: isArchived,
      });
      if (error) throw new Error(`Arxiv holatini o‘zgartirishda xatolik: ${error.message}`);
      return;
    }
    const stores = await ensureDemoStores();
    const l = stores.lessons.find((item) => item.id === lessonId);
    if (l) l.isArchived = isArchived;
  }

  async deleteLesson(lessonId: string): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.toggleLessonArchive(lessonId, true);
      return;
    }
    const stores = await ensureDemoStores();
    stores.lessons = stores.lessons.filter((l) => l.id !== lessonId);
  }

  // =========================================================================
  // 4. QUESTIONS MANAGEMENT (SAVOLLAR VA TESTLAR)
  // =========================================================================
  async getQuestions(courseId: string, skillId?: string, page = 0) {
    if (!isSupabaseConfigured || isDemoRuntimeActive()) {
      const stores = await ensureDemoStores();
      return demoPage(
        stores.questions
          .filter((q) => q.courseId === courseId && (!skillId || q.skillId === skillId))
          .map((q) => ({ ...q, isArchived: Boolean(q.isArchived) })),
        page,
      );
    }
    await this.requireAdminSession();
    // Answer keys are exposed only through the admin-only security-definer
    // view; learner-facing question reads never receive correct_index.
    let query = supabase.from('admin_questions')
      .select('id,course_id,skill_id,text,options,correct_index,difficulty,explanation,formula_latex,is_placement,is_archived,created_at')
      .eq('course_id', courseId).order('created_at', { ascending: false }).order('id');
    if (skillId) query = query.eq('skill_id', skillId);

    const { data, error } = await query.range(page * pageSize, (page + 1) * pageSize);
    if (error && error.code !== 'PGRST103') throw new Error(error.message);
    return pageOf<AdminQuestionRecord>((data ?? []).map((q) => ({
        id: q.id,
        courseId: q.course_id,
        skillId: q.skill_id,
        text: q.text,
        options: Array.isArray(q.options) ? q.options : [],
        correctIndex: q.correct_index ?? undefined,
        difficulty:
          q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard'
            ? q.difficulty
            : 'medium',
        explanation: q.explanation || '',
        formulaLatex: q.formula_latex || undefined,
        isPlacement: q.is_placement ?? false,
        isArchived: q.is_archived ?? false,
        createdAt: q.created_at ?? undefined,
    })));
  }

  async saveQuestion(question: Partial<AdminQuestionRecord>): Promise<AdminQuestionRecord> {
    const id = question.id || `q_${Date.now()}`;
    const newQuestion: AdminQuestionRecord = {
      id,
      courseId: question.courseId || 'course_math_01',
      skillId: question.skillId || 'skill_math_algebra',
      text: question.text || 'Savol matni',
      options: question.options && question.options.length === 4 ? question.options : ['Variant 1', 'Variant 2', 'Variant 3', 'Variant 4'],
      correctIndex: typeof question.correctIndex === 'number' ? question.correctIndex : 0,
      difficulty: question.difficulty || 'medium',
      explanation: question.explanation || 'Pedagogik tushuntirish va to‘g‘ri yechim.',
      formulaLatex: question.formulaLatex || undefined,
      isPlacement: question.isPlacement ?? false,
      isArchived: question.isArchived ?? false,
    };

    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { data, error } = await supabase.rpc('admin_save_question', { p_question: {
        id: newQuestion.id,
        course_id: newQuestion.courseId,
        skill_id: newQuestion.skillId,
        text: newQuestion.text,
        options: newQuestion.options,
        correct_index: newQuestion.correctIndex,
        difficulty: newQuestion.difficulty,
        explanation: newQuestion.explanation,
        formula_latex: newQuestion.formulaLatex || null,
        is_placement: newQuestion.isPlacement,
      } });
      if (error || data?.saved !== true) throw new Error(`Savolni saqlashda xatolik: ${error?.message || 'Server saqlashni tasdiqlamadi.'}`);
      return newQuestion;
    }

    const stores = await ensureDemoStores();
    const idx = stores.questions.findIndex((q) => q.id === id);
    if (idx >= 0) stores.questions[idx] = newQuestion;
    else stores.questions.unshift(newQuestion);

    return newQuestion;
  }

  async toggleQuestionArchive(questionId: string, isArchived: boolean): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const { error } = await supabase.rpc('admin_archive_question', {
        p_question_id: questionId,
        p_archived: isArchived,
      });
      if (error) throw new Error(`Savolni arxivlashda xatolik: ${error.message}`);
      return;
    }
    const stores = await ensureDemoStores();
    const q = stores.questions.find((item) => item.id === questionId);
    if (q) q.isArchived = isArchived;
  }

  async deleteQuestion(questionId: string): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.toggleQuestionArchive(questionId, true);
      return;
    }
    const stores = await ensureDemoStores();
    stores.questions = stores.questions.filter((q) => q.id !== questionId);
  }
}

export const adminContentService = new AdminContentService();
