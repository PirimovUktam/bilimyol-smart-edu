import type { Lesson } from '@/domain/entities/Lesson';

function key(accountId: string, lesson: Lesson) {
  return 'bilimyol-reading:' + JSON.stringify([accountId, lesson.courseId, lesson.id]);
}

function safePosition(lesson: Lesson, index: number, unrestricted = false) {
  if (unrestricted) {
    const lastStep = Math.max(0, lesson.steps.length - 1);
    return Number.isInteger(index) && index >= 0 ? Math.max(0, Math.min(lastStep, index)) : 0;
  }
  const gated = lesson.steps.findIndex(
    (step) =>
      Boolean(
        step.interactiveQuestion ||
          step.type === 'interactive_question' ||
          step.physicsLab ||
          step.computerActivity,
      ),
  );
  const last = gated === -1 ? lesson.steps.length - 1 : gated;
  return Number.isInteger(index) && index >= 0 ? Math.max(0, Math.min(last, index)) : 0;
}

export function readLessonPosition(accountId: string, lesson: Lesson, unrestricted = false) {
  try { return safePosition(lesson, Number(sessionStorage.getItem(key(accountId, lesson))), unrestricted); }
  catch { return 0; }
}

export function saveLessonPosition(accountId: string, lesson: Lesson, step: number, unrestricted = false) {
  // A browser checkpoint can restore reading. Only the assessment service can confirm answers.
  try { sessionStorage.setItem(key(accountId, lesson), String(safePosition(lesson, step, unrestricted))); }
  catch { /* Reading remains available without browser storage. */ }
}

export function clearLessonPosition(accountId: string, lesson: Lesson) {
  try { sessionStorage.removeItem(key(accountId, lesson)); }
  catch { /* Optional browser storage. */ }
}
