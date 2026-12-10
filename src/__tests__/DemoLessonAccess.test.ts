import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('demo lesson access', () => {
  beforeEach(() => {
    vi.resetModules();
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('allows one lesson and revisiting it, then blocks another lesson', async () => {
    const access = await import('@/core/runtime/demoLessonAccess');
    expect(access.canStartDemoLesson('first')).toBe(true);
    expect(access.markDemoLessonStarted('first')).toBe(true);
    expect(access.canStartDemoLesson('first')).toBe(true);
    expect(access.markDemoLessonStarted('second')).toBe(false);
  });

  it('does not allow another course to restart the demo allowance', async () => {
    const access = await import('@/core/runtime/demoLessonAccess');
    access.markDemoLessonStarted('english-first');
    expect(access.markDemoLessonStarted('computer-first')).toBe(false);
  });

  it('restores the allowed lesson after the module is reloaded', async () => {
    const access = await import('@/core/runtime/demoLessonAccess');
    access.markDemoLessonStarted('first');
    vi.resetModules();
    const reloaded = await import('@/core/runtime/demoLessonAccess');
    expect(reloaded.canStartDemoLesson('first')).toBe(true);
    expect(reloaded.canStartDemoLesson('second')).toBe(false);
  });

  it('keeps the current page limited when browser storage is unavailable', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('Storage blocked'); },
      setItem: () => { throw new Error('Storage blocked'); },
    });
    const access = await import('@/core/runtime/demoLessonAccess');
    expect(access.markDemoLessonStarted('first')).toBe(true);
    expect(access.canStartDemoLesson('first')).toBe(true);
    expect(access.markDemoLessonStarted('second')).toBe(false);
  });
});
