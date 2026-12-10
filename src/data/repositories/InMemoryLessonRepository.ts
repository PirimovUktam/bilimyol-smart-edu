import { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import { Lesson } from '@/domain/entities/Lesson';
import { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { permuteQuestionOptions } from '@/core/utils/questionOptionOrder';
import { loadDemoLessonShard } from 'virtual:bilimyol-lesson-shards';
import { SEED_ROADMAP_NODES } from '../datasources/roadmaps';

type LessonMap = Record<string, Lesson>;

const UNPERMUTED_QUESTION_IDS = new Set([
  'q_eng_a1_u1_cp_main',
  'q_lesson_it_starter_quiz',
]);

const permuteQuestion = <T extends Lesson['reinforcementExercise']>(question: T): T =>
  UNPERMUTED_QUESTION_IDS.has(question.id) ? question : permuteQuestionOptions(question);

const permuteLessonLocal = (lesson: Lesson): Lesson => ({
  ...lesson,
  steps: lesson.steps.map((step) =>
    step.interactiveQuestion
      ? { ...step, interactiveQuestion: permuteQuestion(step.interactiveQuestion) }
      : step,
  ),
  reinforcementExercise: lesson.reinforcementExercise
    ? permuteQuestion(lesson.reinforcementExercise)
    : lesson.reinforcementExercise,
  alternateExercise: lesson.alternateExercise
    ? permuteQuestion(lesson.alternateExercise)
    : lesson.alternateExercise,
});

const cachedSeedLessons: Map<string, Lesson> = new Map();
let stemLoaded = false;
let engA1Loaded = false;
let engA2Loaded = false;
let engB1Loaded = false;

async function ensureStemLoaded(): Promise<void> {
  if (stemLoaded) return;
  const [{ STEM_LESSONS }, logicModule] = await Promise.all([
    import('../datasources/stemLessons'),
    import('../../../content/logic/published.json'),
  ]);
  for (const [id, lesson] of Object.entries(STEM_LESSONS)) {
    if (lesson.courseId === 'course_math_01') {
      cachedSeedLessons.set(id, lesson);
    }
  }
  const logicLessons = (logicModule.default.lessons as unknown as Lesson[]) ?? [];
  for (const lesson of logicLessons) {
    cachedSeedLessons.set(lesson.id, permuteLessonLocal(lesson));
  }
  stemLoaded = true;
}

async function ensureEngLevelLoaded(level: 'a1' | 'a2' | 'b1'): Promise<void> {
  if (level === 'a1' && engA1Loaded) return;
  if (level === 'a2' && engA2Loaded) return;
  if (level === 'b1' && engB1Loaded) return;

  const rawMap =
    level === 'a1'
      ? await import('../datasources/english/a1').then((m) => m.ENGLISH_A1_LESSONS as LessonMap)
      : level === 'a2'
      ? await import('../datasources/english/a2').then((m) => m.ENGLISH_A2_LESSONS as LessonMap)
      : await import('../datasources/english/b1').then((m) => m.ENGLISH_B1_LESSONS as LessonMap);
  for (const [id, lesson] of Object.entries(rawMap)) {
    cachedSeedLessons.set(id, permuteLessonLocal(lesson));
  }
  if (level === 'a1') engA1Loaded = true;
  if (level === 'a2') engA2Loaded = true;
  if (level === 'b1') engB1Loaded = true;
}

async function ensureLessonShardLoaded(lessonId: string): Promise<void> {
  if (cachedSeedLessons.has(lessonId)) return;
  try {
    const sharded = await loadDemoLessonShard(lessonId);
    if (sharded && sharded.id === lessonId) {
      cachedSeedLessons.set(lessonId, permuteLessonLocal(sharded));
      return;
    }
  } catch {
    /* Fall back to level/subject curriculum modules below. */
  }
  if (lessonId.startsWith('lesson_eng_a2_')) {
    await ensureEngLevelLoaded('a2');
  } else if (lessonId.startsWith('lesson_eng_b1_')) {
    await ensureEngLevelLoaded('b1');
  } else if (lessonId.startsWith('lesson_eng_')) {
    await ensureEngLevelLoaded('a1');
    if (!cachedSeedLessons.has(lessonId)) {
      await ensureStemLoaded();
    }
  } else {
    await ensureStemLoaded();
    if (!cachedSeedLessons.has(lessonId)) {
      await Promise.all([
        ensureEngLevelLoaded('a1'),
        ensureEngLevelLoaded('a2'),
        ensureEngLevelLoaded('b1'),
      ]);
    }
  }
}

async function ensureCourseLessonsLoaded(courseId: string): Promise<void> {
  if (courseId === 'course_eng_01') {
    await Promise.all([
      ensureEngLevelLoaded('a1'),
      ensureEngLevelLoaded('a2'),
      ensureEngLevelLoaded('b1'),
      ensureStemLoaded(),
    ]);
  } else {
    await ensureStemLoaded();
  }
}

if (import.meta.env.MODE === 'test') {
  await ensureCourseLessonsLoaded('course_eng_01');
}

export class InMemoryLessonRepository implements ILessonRepository {
  private runtimeLessons: Map<string, Lesson> = new Map();

  getLessonByIdSync(lessonId: string): Lesson | null {
    if (lessonId.startsWith('lesson_it_')) return null;
    if (this.runtimeLessons.has(lessonId)) {
      return { ...this.runtimeLessons.get(lessonId)! };
    }
    const lesson = cachedSeedLessons.get(lessonId);
    return lesson ? { ...lesson } : null;
  }

  async getLessonById(lessonId: string): Promise<Lesson | null> {
    if (lessonId.startsWith('lesson_it_')) return null;
    if (this.runtimeLessons.has(lessonId)) {
      return { ...this.runtimeLessons.get(lessonId)! };
    }
    if (lessonId.startsWith('lesson_computer_')) {
      const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
      const lesson = COMPUTER_LITERACY_LESSONS[lessonId];
      return lesson ? { ...lesson } : null;
    }
    await ensureLessonShardLoaded(lessonId);
    const lesson = cachedSeedLessons.get(lessonId);
    return lesson && lesson.courseId !== 'course_it' ? { ...lesson } : null;
  }

  async getLessonByCourseAndSkill(courseId: string, skillId: string): Promise<Lesson | null> {
    if (courseId === 'course_it') return null;
    for (const l of this.runtimeLessons.values()) {
      if (l.courseId === courseId && l.skillId === skillId) {
        return { ...l };
      }
    }
    if (courseId === 'course_computer_literacy_01') {
      const { COMPUTER_LITERACY_LESSONS } = await import('../datasources/computerLiteracy');
      const lesson = Object.values(COMPUTER_LITERACY_LESSONS).find((item) => item.skillId === skillId);
      return lesson ? { ...lesson } : null;
    }
    await ensureCourseLessonsLoaded(courseId);
    for (const l of cachedSeedLessons.values()) {
      if (l.courseId === courseId && l.skillId === skillId) {
        return { ...l };
      }
    }
    return null;
  }

  async getBaseRoadmapNodes(courseId: string): Promise<LearningPathNode[]> {
    if (courseId === 'course_computer_literacy_01') {
      const { COMPUTER_LITERACY_ROADMAP } = await import('../datasources/computerLiteracy');
      return COMPUTER_LITERACY_ROADMAP.map((node) => ({ ...node }));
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
