import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_COURSE_STORAGE_KEY, useCourseStore } from '../app/store/useCourseStore';
import { useLearnerStore } from '../app/store/useLearnerStore';

const root = resolve(__dirname, '../..');

const courseMocks = vi.hoisted(() => ({
  getAllCourses: vi.fn(),
  getSkillsByCourseId: vi.fn(),
}));
vi.mock('../data/repositories/SupabaseCourseRepository', () => ({
  supabaseCourseRepository: {
    getAllCourses: courseMocks.getAllCourses,
    getSkillsByCourseId: courseMocks.getSkillsByCourseId,
  },
}));

describe('Startup performance contracts', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('serves immutable cache headers for hashed Vite assets in vercel.json and preconnects Supabase in index.html', () => {
    const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8')) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const assetsRule = vercel.headers.find((h) => h.source === '/assets/(.*)');
    expect(assetsRule).toBeTruthy();
    const cacheHeader = assetsRule!.headers.find((h) => h.key.toLowerCase() === 'cache-control');
    expect(cacheHeader?.value).toContain('immutable');
    expect(cacheHeader?.value).toContain('max-age=31536000');

    const indexHtml = readFileSync(resolve(root, 'index.html'), 'utf8');
    expect(indexHtml).toContain('rel="preconnect"');
    expect(indexHtml).toContain('supabase.co');
  });

  it('keeps ProductTourView free of framer-motion so vendor-motion stays out of the initial entry bundle', () => {
    const tour = readFileSync(resolve(root, 'src/features/tour/ProductTourView.tsx'), 'utf8');
    expect(tour).not.toContain('framer-motion');
  });

  it('skips redundant background network fetches for content-hashed immutable Vite bundles in notifications-sw.js', async () => {
    const handlers = new Map<string, (event: Record<string, unknown>) => void>();
    const store = new Map<string, unknown>();
    const caches = {
      open: async () => ({
        put: async (req: { url: string }, res: unknown) => { store.set(req.url, res); },
        match: async (req: { url: string }) => store.get(req.url),
      }),
      keys: async () => [],
      delete: async () => true,
      match: async (req: { url: string }) => store.get(req.url),
    };
    const fetchMock = vi.fn();
    const self = {
      location: { origin: 'https://bilimyol.uz' },
      addEventListener: (type: string, cb: (e: Record<string, unknown>) => void) => handlers.set(type, cb),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn() },
    };
    runInNewContext(readFileSync(resolve(root, 'public/notifications-sw.js'), 'utf8'), {
      self, URL, URLSearchParams, caches, fetch: fetchMock, Response: { error: () => ({ ok: false }) }, Set,
    });
    const dispatch = (url: string) => {
      let response: Promise<unknown> | undefined;
      handlers.get('fetch')!({
        request: { method: 'GET', url, mode: 'cors', destination: 'script', headers: { get: () => null } },
        respondWith: (p: Promise<unknown>) => { response = p; },
      });
      return response;
    };

    const hashedBundle = { ok: true, clone() { return this; } };
    fetchMock.mockResolvedValueOnce(hashedBundle);
    expect(await dispatch('https://bilimyol.uz/assets/vendor-react-BIjToW26.js')).toBe(hashedBundle);
    fetchMock.mockClear();

    // Second request for content-hashed asset must be served straight from cache with ZERO background fetch
    expect(await dispatch('https://bilimyol.uz/assets/vendor-react-BIjToW26.js')).toBe(hashedBundle);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('starts fetching courses and persisted course skills in parallel with profile loading without duplicating skills queries', async () => {
    localStorage.setItem(ACTIVE_COURSE_STORAGE_KEY, 'course_physics_01');
    courseMocks.getAllCourses.mockResolvedValueOnce([
      {
        id: 'course_physics_01',
        title: 'Fizika',
        subject: 'other',
        description: '',
        iconName: 'Atom',
        primaryColor: '#4F46E5',
        secondaryColor: '#818CF8',
        skills: [],
        lessons: ['lesson_phys_01_01'],
      },
    ]);
    courseMocks.getSkillsByCourseId.mockResolvedValueOnce([
      { id: 'phys_m01', courseId: 'course_physics_01', name: 'Fizika asoslari', code: 'M1', description: '', order: 1, iconName: 'Atom' },
    ]);

    let resolveProfile!: () => void;
    const profileReady = new Promise<void>((resolve) => {
      resolveProfile = () => {
        useLearnerStore.setState({
          profile: {
            id: 'user-1',
            name: 'Test',
            selectedCourseId: 'course_physics_01',
            goal: 'mastery',
            dailyMinutes: 15,
            streak: 0,
            xp: 0,
            level: 1,
            completedLessons: [],
            completedNodes: [],
            skillScoresByCourse: {},
          } as never,
        });
        resolve();
      };
    });

    const loading = useCourseStore.getState().loadCourses(profileReady);

    // Even BEFORE profile finishes loading, both getAllCourses and persisted course skills must already be in flight!
    expect(courseMocks.getAllCourses).toHaveBeenCalledTimes(1);
    expect(courseMocks.getSkillsByCourseId).toHaveBeenCalledWith('course_physics_01');

    resolveProfile();
    await loading;

    // Authoritative server course matched local cache -> skills MUST NOT be fetched a second time!
    expect(courseMocks.getSkillsByCourseId).toHaveBeenCalledTimes(1);
    expect(useCourseStore.getState().activeCourse?.id).toBe('course_physics_01');
    expect(useCourseStore.getState().activeCourseSkills).toHaveLength(1);
  });
});
