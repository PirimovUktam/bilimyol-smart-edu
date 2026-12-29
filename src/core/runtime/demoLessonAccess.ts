import { DEMO_STARTER_LESSON_BY_COURSE } from '@/data/datasources/demoStarterLessons';

const DEMO_LESSONS_BY_COURSE_KEY = 'bilimyol_demo_started_lessons_by_course';
let inMemoryDemoLessonsByCourse: Record<string, string> = {};

function inferCourseBucket(lessonId: string, courseId?: string | null): string {
  const id = lessonId.toLowerCase();
  if (id.startsWith('lesson_phys_')) return 'course_physics_01';
  if (id.startsWith('lesson_logic_')) return 'course_logic';
  if (id.startsWith('lesson_computer_')) return 'course_computer_literacy_01';
  if (id.startsWith('lesson_eng_')) return 'course_eng_01';
  if (id.startsWith('lesson_tr_')) return 'course_turkish_01';
  if (id.startsWith('lesson_math_')) return 'course_math_01';
  if (courseId && courseId.trim()) return courseId.trim();
  return 'default';
}

function readStartedLessonsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DEMO_LESSONS_BY_COURSE_KEY);
    if (!raw) return { ...inMemoryDemoLessonsByCourse };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...inMemoryDemoLessonsByCourse };
    }
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) clean[k] = v;
    }
    return { ...inMemoryDemoLessonsByCourse, ...clean };
  } catch {
    return { ...inMemoryDemoLessonsByCourse };
  }
}

export function canStartDemoLesson(lessonId: string, courseId?: string | null): boolean {
  const bucket = inferCourseBucket(lessonId, courseId);
  if (import.meta.env.MODE === 'production') {
    const starterForCourse = DEMO_STARTER_LESSON_BY_COURSE[bucket];
    if (starterForCourse && lessonId !== starterForCourse) {
      return false;
    }
  }
  const startedMap = readStartedLessonsMap();
  const startedForCourse = startedMap[bucket];
  return startedForCourse === undefined || startedForCourse === lessonId;
}

export function markDemoLessonStarted(lessonId: string, courseId?: string | null): boolean {
  if (!canStartDemoLesson(lessonId, courseId)) return false;
  const bucket = inferCourseBucket(lessonId, courseId);
  const startedMap = readStartedLessonsMap();
  const nextMap: Record<string, string> = {
    ...startedMap,
    [bucket]: startedMap[bucket] ?? lessonId,
  };
  inMemoryDemoLessonsByCourse = nextMap;
  try {
    localStorage.setItem(DEMO_LESSONS_BY_COURSE_KEY, JSON.stringify(nextMap));
  } catch {
    // The in-memory reservation still limits this page when storage is blocked.
  }
  return true;
}
