const DEMO_LESSON_KEY = 'bilimyol_demo_started_lesson';
let currentDemoLessonId: string | null = null;

function readStartedLesson(): string | null {
  try {
    return localStorage.getItem(DEMO_LESSON_KEY) ?? currentDemoLessonId;
  } catch {
    return currentDemoLessonId;
  }
}

export function canStartDemoLesson(lessonId: string): boolean {
  const startedLessonId = readStartedLesson();
  return startedLessonId === null || startedLessonId === lessonId;
}

export function markDemoLessonStarted(lessonId: string): boolean {
  if (!canStartDemoLesson(lessonId)) return false;
  currentDemoLessonId ??= lessonId;
  try {
    localStorage.setItem(DEMO_LESSON_KEY, lessonId);
  } catch {
    // The in-memory reservation still limits this page when storage is blocked.
  }
  return true;
}
