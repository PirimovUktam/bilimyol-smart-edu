import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { isNotificationLessonInCourse, parseNotificationDestination } from '@/app/router/notificationDestination';
import type { Course } from '@/domain/entities/Course';

const recipient = '0ac12fb7-c4e1-43b1-9b49-a12d16729fee';
const data = {
  recipient,
  kind: 'lesson',
  courseId: 'course_logic',
  lessonId: 'lesson_logic_01',
  notificationId: 'logic-1',
  title: 'BilimYöl',
  body: 'Darsga qayting',
};

describe('notification destinations', () => {
  it('accepts an exact lesson target and a route without a course', () => {
    const target = parseNotificationDestination(
      `?notify=lesson&recipient=${recipient}&courseId=course_logic&lessonId=lesson_logic_01`,
    );
    expect(target).toEqual({ kind: 'lesson', recipient, courseId: 'course_logic', lessonId: 'lesson_logic_01' });
    const course = { id: 'course_logic', lessons: ['lesson_logic_01'] } as Course;
    expect(isNotificationLessonInCourse(target!, course)).toBe(true);
    expect(isNotificationLessonInCourse(target!, { ...course, id: 'another_course' })).toBe(false);
    expect(isNotificationLessonInCourse(target!, { ...course, lessons: ['another_lesson'] })).toBe(false);
    expect(parseNotificationDestination(`?notify=roadmap&recipient=${recipient}`)).toEqual({ kind: 'roadmap', recipient });
  });

  it('rejects incomplete, unauthorized-shaped and external routes', () => {
    expect(parseNotificationDestination(`?notify=lesson&recipient=${recipient}&courseId=course_logic`)).toBeNull();
    expect(parseNotificationDestination('?notify=roadmap&recipient=guest')).toBeNull();
    expect(parseNotificationDestination(`?notify=roadmap&recipient=${recipient}&courseId=https%3A%2F%2Fexample.com`)).toBeNull();
    expect(parseNotificationDestination(`?notify=profile&recipient=${recipient}`)).toBeNull();
  });
});

describe('Web Push service worker', () => {
  function worker(existing = false) {
    const handlers = new Map<string, (event: Record<string, unknown>) => void>();
    const focus = vi.fn();
    const navigate = vi.fn().mockResolvedValue({ focus });
    const openWindow = vi.fn();
    const showNotification = vi.fn();
    const close = vi.fn();
    const self = {
      location: { origin: 'https://bilimyol.uz' },
      addEventListener: (type: string, callback: (event: Record<string, unknown>) => void) => handlers.set(type, callback),
      clients: {
        matchAll: async () => existing ? [{ url: 'https://bilimyol.uz/?view=dashboard', navigate }] : [],
        openWindow,
      },
      registration: { showNotification },
    };
    runInNewContext(readFileSync('public/notifications-sw.js', 'utf8'), { self, URL, URLSearchParams });
    const fire = async (name: string, event: Record<string, unknown>) => {
      let pending: Promise<unknown> | undefined;
      handlers.get(name)!({ ...event, waitUntil: (promise: Promise<unknown>) => { pending = promise; } });
      await pending;
    };
    return { fire, focus, navigate, openWindow, showNotification, close };
  }

  it('displays the foreground or background payload and opens the exact lesson from a closed tab', async () => {
    const w = worker();
    await w.fire('push', { data: { json: () => data } });
    expect(w.showNotification).toHaveBeenCalledWith(data.title, expect.objectContaining({ body: data.body, tag: data.notificationId }));
    await w.fire('notificationclick', { notification: { data, close: w.close } });
    expect(w.close).toHaveBeenCalledOnce();
    const url = new URL(w.openWindow.mock.calls[0][0], 'https://bilimyol.uz');
    expect(url.origin).toBe('https://bilimyol.uz');
    expect(parseNotificationDestination(url.search)).toEqual({
      kind: 'lesson', recipient, courseId: data.courseId, lessonId: data.lessonId,
    });
  });

  it('uses the existing tab and refuses a malformed destination', async () => {
    const w = worker(true);
    await w.fire('notificationclick', {
      notification: { data: { ...data, kind: 'roadmap', courseId: 'https://example.com' }, close: w.close },
    });
    expect(w.navigate).not.toHaveBeenCalled();
    await w.fire('notificationclick', { notification: { data: { ...data, kind: 'roadmap' }, close: w.close } });
    expect(w.navigate).toHaveBeenCalledWith(`/?notify=roadmap&recipient=${recipient}&courseId=course_logic`);
    expect(w.focus).toHaveBeenCalledOnce();
    expect(w.openWindow).not.toHaveBeenCalled();
  });
});
