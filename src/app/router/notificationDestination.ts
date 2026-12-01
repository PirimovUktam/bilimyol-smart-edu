import type { Course } from '@/domain/entities/Course';

const itemId = /^[A-Za-z0-9_-]{1,160}$/;
const accountId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const pendingKey = 'bilimyol.pending-notification';
const lifetimeMs = 30 * 60_000;

type Destination = { recipient: string } & (
  { kind: 'roadmap'; courseId?: string } |
  { kind: 'lesson'; courseId: string; lessonId: string }
);

export function parseNotificationDestination(search: string): Destination | null {
  const params = new URLSearchParams(search);
  const recipient = params.get('recipient') ?? '';
  const courseId = params.get('courseId') ?? undefined;
  const kind = params.get('notify');
  if (!accountId.test(recipient) || (courseId !== undefined && !itemId.test(courseId))) return null;
  if (kind === 'roadmap') return { kind, recipient, courseId };
  const lessonId = params.get('lessonId') ?? '';
  if (kind === 'lesson' && courseId && itemId.test(lessonId)) return { kind, recipient, courseId, lessonId };
  return null;
}

export function readPendingNotification(search: string) {
  const fresh = parseNotificationDestination(search);
  if (fresh) return fresh;
  try {
    const stored = JSON.parse(sessionStorage.getItem(pendingKey) ?? 'null');
    if (typeof stored?.search === 'string' && stored.expires > Date.now()) {
      return parseNotificationDestination(stored.search);
    }
  } catch { /* In-memory notification routing still works. */ }
  return null;
}

export function keepPendingNotification(destination: Destination | null) {
  try {
    if (!destination) {
      sessionStorage.removeItem(pendingKey);
      return;
    }
    const params = new URLSearchParams({ notify: destination.kind, recipient: destination.recipient });
    if (destination.courseId) params.set('courseId', destination.courseId);
    if (destination.kind === 'lesson') params.set('lessonId', destination.lessonId);
    sessionStorage.setItem(pendingKey, JSON.stringify({ search: params.toString(), expires: Date.now() + lifetimeMs }));
  } catch { /* In-memory notification routing still works. */ }
}

export function isNotificationLessonInCourse(destination: Destination, course: Course) {
  return destination.kind === 'lesson' && destination.courseId === course.id &&
    (course.lessons.includes(destination.lessonId) || course.starterLessonId === destination.lessonId ||
      course.foundationLessonIds?.includes(destination.lessonId) === true);
}
