import * as supabaseConfig from '@/core/config/supabase';
import { isSupabaseConfigured } from '@/core/config/supabase';
import type { Json } from '@/core/config/database.types';
import { fetchAllPostgrestPages } from '@/core/utils/postgrestPagination';
import { Course } from '@/domain/entities/Course';
import { Skill } from '@/domain/entities/Skill';
import { Lesson, LessonStep, LessonStepType } from '@/domain/entities/Lesson';
import { Question, QuestionType } from '@/domain/entities/Question';
import { mapCourseSubject } from '@/data/repositories/SupabaseCourseRepository';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { updatedCourseText, updatedUzbekSpelling } from '@/core/locales/uzbekAlphabet';
import { AppLogger } from '@/core/runtime/appLogger';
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

const VALID_LESSON_STEP_TYPES = new Set<LessonStepType>([
  'concept',
  'formula',
  'visual_example',
  'audio_simulation',
  'interactive_question',
  'flashcard',
]);

const VALID_QUESTION_TYPES = new Set<QuestionType>([
  'multiple_choice',
  'text_input',
  'fill_blank',
  'word_match',
  'sentence_order',
  'error_correction',
  'conversation_completion',
  'speaking_prompt',
  'writing_prompt',
]);

function normalizeAdminText(value: unknown): string {
  return typeof value === 'string'
    ? value
        .trim()
        .replace(/[’‘`´\u02BB\u02BC]/g, "'")
        .replace(/\s+/g, ' ')
        .toLowerCase()
    : '';
}

function isDummyStepPayload(step: Partial<LessonStep>): boolean {
  const titleNorm = normalizeAdminText(step.title);
  const contentNorm = normalizeAdminText(step.content);
  if (contentNorm.includes('darsning nazariy qismi...')) {
    return true;
  }
  if (titleNorm === 'asosiy tushuncha' && (!contentNorm || contentNorm === 'darsning nazariy qismi...')) {
    return true;
  }
  return false;
}

function isDummyQuestionPayload(question: Partial<Question>): boolean {
  const textNorm = normalizeAdminText(question.text);
  const explanationNorm = normalizeAdminText(question.explanation);
  const options = Array.isArray(question.options) ? question.options.map((o) => normalizeAdminText(o)) : [];
  if (textNorm === "mavzuni to'liq o'zlashtirdingizmi?") {
    return true;
  }
  if (explanationNorm === 'mustahkamlash savoli') {
    return true;
  }
  if (options.some((o) => o === "ha, to'liq")) {
    return true;
  }
  return false;
}

function validateLessonQuestion(question: unknown, label: string): Question {
  if (!question || typeof question !== 'object' || Array.isArray(question)) {
    throw new Error(`${label} obyekti noto‘g‘ri.`);
  }
  const q = question as Partial<Question>;
  if (isDummyQuestionPayload(q)) {
    throw new Error(`${label} ichida namuna (dummy) o‘zini baholash matnidan foydalanish taqiqlangan.`);
  }
  if (typeof q.id !== 'string' || !q.id.trim()) {
    throw new Error(`${label} identifikatori (id) majburiy.`);
  }
  if (typeof q.text !== 'string' || !q.text.trim()) {
    throw new Error(`${label} savol matni (text) majburiy.`);
  }

  const qType = q.questionType === undefined ? 'multiple_choice' : q.questionType;
  if (typeof qType !== 'string' || !VALID_QUESTION_TYPES.has(qType as QuestionType)) {
    throw new Error(`${label} turi (questionType) noto‘g‘ri.`);
  }
  if (qType === 'text_input' || qType === 'fill_blank') {
    if (!Array.isArray(q.acceptedAnswers) || !q.acceptedAnswers.some((a) => typeof a === 'string' && a.trim().length > 0)) {
      throw new Error(`${label} uchun kamida bitta to‘g‘ri javob (acceptedAnswers) kiritilishi shart.`);
    }
  } else if (qType === 'word_match') {
    if (!Array.isArray(q.matchPairs) || q.matchPairs.length < 2) {
      throw new Error(`${label} uchun kamida 2 ta moslashtirish juftligi (matchPairs) kerak.`);
    }
  } else if (qType === 'sentence_order') {
    if (!Array.isArray(q.orderedTokens) || q.orderedTokens.length < 2) {
      throw new Error(`${label} uchun kamida 2 ta so‘z bo‘lagi (orderedTokens) kerak.`);
    }
  } else if (qType === 'speaking_prompt' || qType === 'writing_prompt') {
    const hasRubric = Array.isArray(q.rubricCriteria) && q.rubricCriteria.length >= 1;
    const hasSample = typeof q.sampleResponse === 'string' && q.sampleResponse.trim().length > 0;
    if (!hasRubric && !hasSample) {
      throw new Error(`${label} uchun baholash mezoni (rubricCriteria) yoki namuna javob (sampleResponse) kerak.`);
    }
  } else {
    if (
      !Array.isArray(q.options) ||
      q.options.length < 2 ||
      q.options.some((opt) => typeof opt !== 'string' || opt.trim().length === 0)
    ) {
      throw new Error(`${label} uchun kamida 2 ta bo‘sh bo‘lmagan javob varianti (options) majburiy.`);
    }
    if (
      typeof q.correctIndex !== 'number' ||
      !Number.isInteger(q.correctIndex) ||
      q.correctIndex < 0 ||
      q.correctIndex >= q.options.length
    ) {
      throw new Error(`${label} uchun to‘g‘ri javob indeksi (correctIndex) variantlar oralig‘ida bo‘lishi shart.`);
    }
  }

  return q as Question;
}

function validateAdminLessonPayload(lesson: Partial<AdminLessonRecord>): {
  courseId: string;
  skillId: string;
  title: string;
  steps: LessonStep[];
  reinforcementExercise: Question | null;
  isPublished: boolean;
} {
  const courseId = typeof lesson.courseId === 'string' ? lesson.courseId.trim() : '';
  const skillId = typeof lesson.skillId === 'string' ? lesson.skillId.trim() : '';
  const title = typeof lesson.title === 'string' ? lesson.title.trim() : '';
  if (!title) {
    throw new Error('Dars nomi kiritilishi shart.');
  }
  if (!courseId || !skillId) {
    throw new Error('Dars uchun fan (courseId) va ko‘nikma (skillId) majburiy.');
  }
  if (!Array.isArray(lesson.steps)) {
    throw new Error('Dars qadamlari (steps) massivi majburiy.');
  }

  const isPublished = lesson.isPublished ?? true;
  const hasReinforcement = lesson.reinforcementExercise !== null && lesson.reinforcementExercise !== undefined;
  const isUnpublishedDraftMetadataEdit = !isPublished && lesson.steps.length === 0 && !hasReinforcement;

  if (lesson.steps.length === 0 && !isUnpublishedDraftMetadataEdit) {
    throw new Error('Nashr qilinadigan darsda kamida bitta o‘quv qadami (step) bo‘lishi shart.');
  }

  const validatedSteps: LessonStep[] = lesson.steps.map((rawStep, index) => {
    if (!rawStep || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
      throw new Error(`${index + 1}-qadam tuzilmasi noto‘g‘ri.`);
    }
    const step = rawStep as Partial<LessonStep>;
    if (isDummyStepPayload(step)) {
      throw new Error(`${index + 1}-qadamda namuna (dummy) matndan foydalanish taqiqlangan.`);
    }
    if (typeof step.id !== 'string' || !step.id.trim()) {
      throw new Error(`${index + 1}-qadam identifikatori (id) majburiy.`);
    }
    if (typeof step.type !== 'string' || !VALID_LESSON_STEP_TYPES.has(step.type as LessonStepType)) {
      throw new Error(`${index + 1}-qadam turi (type) noto‘g‘ri.`);
    }
    if (typeof step.title !== 'string' || !step.title.trim()) {
      throw new Error(`${index + 1}-qadam sarlavhasi (title) majburiy.`);
    }

    const validatedInteractive =
      step.type === 'interactive_question' &&
      step.interactiveQuestion !== undefined &&
      step.interactiveQuestion !== null
        ? validateLessonQuestion(step.interactiveQuestion, `${index + 1}-qadam savoli`)
        : undefined;

    if (step.type === 'interactive_question') {
      if (!validatedInteractive) {
        throw new Error(`${index + 1}-qadam (interactive_question) uchun interaktiv savol majburiy.`);
      }
    } else if (step.type === 'flashcard') {
      const hasContent = typeof step.content === 'string' && step.content.trim().length > 0;
      const hasCards = Array.isArray(step.flashcards) && step.flashcards.length > 0;
      if (!hasContent && !hasCards) {
        throw new Error(`${index + 1}-qadam (flashcard) uchun matn yoki kartochkalar majburiy.`);
      }
    } else if (typeof step.content !== 'string' || !step.content.trim()) {
      throw new Error(`${index + 1}-qadam matni (content) majburiy.`);
    }

    const { interactiveQuestion: _droppedInteractive, ...stepRest } = step as LessonStep;
    return {
      ...stepRest,
      id: step.id.trim(),
      stepNumber: typeof step.stepNumber === 'number' && step.stepNumber > 0 ? step.stepNumber : index + 1,
      title: step.title.trim(),
      content: typeof step.content === 'string' ? step.content : '',
      ...(validatedInteractive ? { interactiveQuestion: validatedInteractive } : {}),
    };
  });

  let validatedReinforcement: Question | null = null;
  if (hasReinforcement) {
    validatedReinforcement = validateLessonQuestion(lesson.reinforcementExercise, 'Mustahkamlaş savoli');
  } else if (isPublished) {
    throw new Error('Nashr qilinadigan dars uchun haqiqiy mustahkamlash savoli (reinforcementExercise) majburiy.');
  }

  return {
    courseId,
    skillId,
    title,
    steps: validatedSteps,
    reinforcementExercise: validatedReinforcement,
    isPublished,
  };
}

export class AdminContentService {
  private async getClient() {
    return supabaseConfig.supabase ?? supabaseConfig.getSupabaseClient();
  }

  async requireAdminSession(): Promise<void> {
    const client = await this.getClient();
    const { data, error } = await client.auth.getUser();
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
    const client = await this.getClient();
    let data: Array<Record<string, unknown>>;
    try {
      data = await fetchAllPostgrestPages<Record<string, unknown>>(
        () =>
          client
            .from('courses')
            .select('*')
            .order('created_at', { ascending: false }) as never,
        undefined,
        undefined,
        'id',
      );
    } catch (err) {
      AppLogger.warn('AdminContentService', 'Failed to fetch admin courses', err);
      throw new Error('Fanlarni serverdan yuklab bölmadi.');
    }
    return data.map((c) => ({
        id: String(c.id ?? ''),
        title: updatedUzbekSpelling(String(c.title ?? '')),
        ...(typeof c.title_ru === 'string' && c.title_ru.trim().length > 0 ? { titleRu: c.title_ru } : {}),
        subject: mapCourseSubject({ id: String(c.id ?? ''), subject: typeof c.subject === 'string' ? c.subject : null }),
        description: typeof c.description === 'string' ? updatedUzbekSpelling(c.description) : '',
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
      const client = await this.getClient();
      const { error } = await client.from('courses').upsert({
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
      if (error) throw new Error(`Fan saqlaşda xatolik: ${error.message}`);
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
      const client = await this.getClient();
      const { error } = await client.rpc('admin_archive_course', {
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
  // 2. SKILLS MANAGEMENT (KÖNIKMALAR VA MAVZULAR)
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
    const client = await this.getClient();
    const { data, error } = await client.from('skills')
      .select('id,course_id,name,code,description,order_index,icon_name,is_archived')
      .eq('course_id', courseId).order('order_index').order('id')
      .range(page * pageSize, (page + 1) * pageSize);
    if (error && error.code !== 'PGRST103') throw new Error(error.message);
    return pageOf<AdminSkillRecord>((data ?? []).map((s) => ({
        id: s.id,
        courseId: s.course_id,
        name: updatedUzbekSpelling(s.name),
        code: s.code || '',
        description: updatedUzbekSpelling(s.description || ''),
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
    const client = await this.getClient();
    const rows: Pick<Skill, 'id' | 'name'>[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await client
        .from('skills')
        .select('id,name')
        .eq('course_id', courseId)
        .order('order_index')
        .order('id')
        .range(offset, offset + 99);
      if (error && error.code !== 'PGRST103') throw new Error(error.message);
      rows.push(...(data ?? []).map((skill) => ({ ...skill, name: updatedUzbekSpelling(skill.name) })));
      if (!data || data.length < 100) return rows;
    }
  }

  async saveSkill(skill: Partial<AdminSkillRecord>): Promise<AdminSkillRecord> {
    const id = skill.id || `skill_${Date.now()}`;
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const client = await this.getClient();
      const fallbackOrder = skill.order ?? skill.orderIndex ?? 1;
      const newSkill: AdminSkillRecord = {
        id,
        courseId: skill.courseId || 'course_math_01',
        name: skill.name || 'Yangi Könikma',
        code: skill.code || 'SKILL_NEW',
        description: skill.description || '',
        order: fallbackOrder,
        orderIndex: skill.orderIndex ?? skill.order ?? fallbackOrder,
        iconName: skill.iconName || 'Target',
        isArchived: skill.isArchived ?? false,
      };
      const { error } = await client.from('skills').upsert({
        id: newSkill.id,
        course_id: newSkill.courseId,
        name: newSkill.name,
        code: newSkill.code,
        description: newSkill.description,
        order_index: newSkill.orderIndex ?? newSkill.order,
        icon_name: newSkill.iconName,
        is_archived: newSkill.isArchived,
      });
      if (error) throw new Error(`Könikma saqlaşda xatolik: ${error.message}`);
      return newSkill;
    }

    const stores = await ensureDemoStores();
    const defaultOrder = stores.skills.length + 1;
    const newSkill: AdminSkillRecord = {
      id,
      courseId: skill.courseId || 'course_math_01',
      name: skill.name || 'Yangi Könikma',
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
      const client = await this.getClient();
      const { error } = await client.rpc('admin_archive_skill', {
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
    const client = await this.getClient();
    // Learner access uses learner_lessons; CMS reads use the role-gated view
    // so answer-key JSON never travels to ordinary authenticated clients.
    const { data, error } = await client.from('admin_lessons')
      .select('id,course_id,skill_id,title,estimated_minutes,summary,is_published,is_archived,created_at,updated_at')
      .eq('course_id', courseId).order('created_at', { ascending: false }).order('id')
      .range(page * pageSize, (page + 1) * pageSize);
    if (error && error.code !== 'PGRST103') throw new Error(error.message);
    return pageOf((data ?? []).map((l) => ({
        id: l.id,
        courseId: l.course_id,
        skillId: l.skill_id,
        title: updatedCourseText(l.title, courseId),
        estimatedMinutes: l.estimated_minutes || 15,
        summary: updatedCourseText(l.summary || '', courseId),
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
    const client = await this.getClient();
    const { data, error } = await client.from('admin_lessons')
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
    const isLiveSupabase = isSupabaseConfigured && !isDemoRuntimeActive();
    if (isLiveSupabase) {
      await this.requireAdminSession();
    }

    const validated = validateAdminLessonPayload(lesson);
    const id = lesson.id?.trim() || `lesson_${Date.now()}`;
    const newLesson: AdminLessonRecord = {
      id,
      courseId: validated.courseId,
      skillId: validated.skillId,
      title: validated.title,
      estimatedMinutes: lesson.estimatedMinutes || 15,
      summary: lesson.summary || '',
      steps: validated.steps,
      reinforcementExercise: validated.reinforcementExercise,
      isPublished: validated.isPublished,
      isArchived: lesson.isArchived ?? false,
      updatedAt: new Date().toISOString(),
    };

    if (isLiveSupabase) {
      const client = await this.getClient();
      const { data, error } = await client.rpc('admin_save_lesson', { p_lesson: {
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
      if (error || data?.saved !== true) throw new Error(`Darsni saqlaşda xatolik: ${error?.message || 'Server saqlashni tasdiqlamadi.'}`);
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
      const client = await this.getClient();
      if (isPublished) {
        const { data: row, error: fetchError } = await client
          .from('admin_lessons')
          .select('id,course_id,skill_id,title,estimated_minutes,summary,steps,reinforcement_exercise,is_archived')
          .eq('id', lessonId)
          .single();
        if (fetchError || !row) {
          throw new Error(fetchError?.message ?? 'Dars topilmadi.');
        }
        validateAdminLessonPayload({
          id: row.id,
          courseId: row.course_id,
          skillId: row.skill_id,
          title: row.title,
          estimatedMinutes: row.estimated_minutes ?? 15,
          summary: row.summary ?? '',
          steps: Array.isArray(row.steps) ? (row.steps as unknown as AdminLessonRecord['steps']) : [],
          reinforcementExercise:
            row.reinforcement_exercise &&
            typeof row.reinforcement_exercise === 'object' &&
            !Array.isArray(row.reinforcement_exercise)
              ? (row.reinforcement_exercise as unknown as AdminLessonRecord['reinforcementExercise'])
              : null,
          isPublished: true,
          isArchived: row.is_archived ?? false,
        });
      }
      const { error } = await client
        .from('lessons')
        .update({ is_published: isPublished, updated_at: new Date().toISOString() })
        .eq('id', lessonId);
      if (error) throw new Error(`Naşr holatini özgartirişda xatolik: ${error.message}`);
      return;
    }
    const stores = await ensureDemoStores();
    const l = stores.lessons.find((item) => item.id === lessonId);
    if (!l) {
      if (isPublished) throw new Error('Dars topilmadi.');
      return;
    }
    if (isPublished) {
      validateAdminLessonPayload({ ...l, isPublished: true });
    }
    l.isPublished = isPublished;
  }

  async toggleLessonArchive(lessonId: string, isArchived: boolean): Promise<void> {
    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const client = await this.getClient();
      const { error } = await client.rpc('admin_archive_lesson', {
        p_lesson_id: lessonId,
        p_archived: isArchived,
      });
      if (error) throw new Error(`Arxiv holatini özgartirişda xatolik: ${error.message}`);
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
    const client = await this.getClient();
    // Answer keys are exposed only through the admin-only security-definer
    // view; learner-facing question reads never receive correct_index.
    let query = client.from('admin_questions')
      .select('id,course_id,skill_id,text,options,correct_index,difficulty,explanation,formula_latex,is_placement,is_archived,created_at')
      .eq('course_id', courseId).order('created_at', { ascending: false }).order('id');
    if (skillId) query = query.eq('skill_id', skillId);

    const { data, error } = await query.range(page * pageSize, (page + 1) * pageSize);
    if (error && error.code !== 'PGRST103') throw new Error(error.message);
    return pageOf<AdminQuestionRecord>((data ?? []).map((q) => ({
        id: q.id,
        courseId: q.course_id,
        skillId: q.skill_id,
        text: updatedCourseText(q.text, courseId),
        options: Array.isArray(q.options) ? q.options.map((text: string) => updatedCourseText(text, courseId)) : [],
        correctIndex: q.correct_index ?? undefined,
        difficulty:
          q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard'
            ? q.difficulty
            : 'medium',
        explanation: updatedCourseText(q.explanation || '', courseId),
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
      explanation: question.explanation || 'Pedagogik tuşuntiriş va töğri yeçim.',
      formulaLatex: question.formulaLatex || undefined,
      isPlacement: question.isPlacement ?? false,
      isArchived: question.isArchived ?? false,
    };

    if (isSupabaseConfigured && !isDemoRuntimeActive()) {
      await this.requireAdminSession();
      const client = await this.getClient();
      const { data, error } = await client.rpc('admin_save_question', { p_question: {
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
      if (error || data?.saved !== true) throw new Error(`Savolni saqlaşda xatolik: ${error?.message || 'Server saqlashni tasdiqlamadi.'}`);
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
      const client = await this.getClient();
      const { error } = await client.rpc('admin_archive_question', {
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
