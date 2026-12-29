import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { stampServiceWorkerCacheVersion } from '../../vite.config';

describe('offline app shell service worker', () => {
  function setup() {
    const handlers = new Map<string, (event: Record<string, unknown>) => void>();
    const stores = new Map<string, Map<string, unknown>>();
    const cacheFor = (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        put: async (request: { url: string }, response: unknown) => { store.set(request.url, response); },
        match: async (request: { url: string }) => store.get(request.url),
      };
    };
    const caches = {
      open: async (name: string) => cacheFor(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      match: async (request: { url: string }) => {
        for (const store of stores.values()) if (store.has(request.url)) return store.get(request.url);
        return undefined;
      },
    };
    const fetch = vi.fn();
    const self = {
      location: { origin: 'https://bilimyol.uz' },
      addEventListener: (type: string, callback: (event: Record<string, unknown>) => void) => handlers.set(type, callback),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn() },
    };
    runInNewContext(readFileSync('public/notifications-sw.js', 'utf8'), { self, URL, URLSearchParams, caches, fetch, Response: { error: () => ({ ok: false, offline: true }) }, Set });
    const fire = async (name: string, event: Record<string, unknown>) => {
      let pending: Promise<unknown> | undefined;
      handlers.get(name)!({ ...event, waitUntil: (promise: Promise<unknown>) => { pending = promise; } });
      await pending;
      return pending;
    };
    const request = (url: string, mode = 'no-cors', destination = 'script') =>
      ({ method: 'GET', url, mode, destination, headers: { get: () => null } });
    const dispatch = (req: Record<string, unknown>) => {
      let response: Promise<unknown> | undefined;
      handlers.get('fetch')!({ request: req, respondWith: (promise: Promise<unknown>) => { response = promise; } });
      return response;
    };
    return { fire, dispatch, fetch, request, caches };
  }

  it('caches the shell on a navigation and serves it when offline', async () => {
    const { dispatch, fetch, request } = setup();
    const online = { ok: true, clone() { return this; } };
    fetch.mockResolvedValueOnce(online);
    expect(await dispatch(request('https://bilimyol.uz/?view=dashboard', 'navigate', 'document'))).toBe(online);
    fetch.mockRejectedValueOnce(new Error('offline'));
    expect(await dispatch(request('https://bilimyol.uz/?view=lesson', 'navigate', 'document'))).toBe(online);
  });

  it('serves cached assets and refreshes them in the background', async () => {
    const { dispatch, fetch, request } = setup();
    const asset = { ok: true, clone() { return this; } };
    fetch.mockResolvedValueOnce(asset);
    expect(await dispatch(request('https://bilimyol.uz/assets/app.js'))).toBe(asset);
    fetch.mockClear();
    fetch.mockResolvedValueOnce(asset);
    expect(await dispatch(request('https://bilimyol.uz/assets/app.js'))).toBe(asset);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('ignores cross-origin, non-GET and media requests', async () => {
    const { dispatch, fetch, request } = setup();
    expect(dispatch(request('https://jlqbenwojcgbloamfyis.supabase.co/rest/v1/learners'))).toBeUndefined();
    expect(dispatch({ ...request('https://bilimyol.uz/assets/app.js'), method: 'POST' })).toBeUndefined();
    expect(dispatch(request('https://bilimyol.uz/videos/intro.mp4', 'no-cors', 'video'))).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('deletes stale bilimyol-app-* caches on activate and supports build-version stamping', async () => {
    const handlers = new Map<string, (event: Record<string, unknown>) => void>();
    const stores = new Map<string, Map<string, unknown>>([
      ['bilimyol-app-v1', new Map()],
      ['bilimyol-app-v2', new Map()],
      ['unrelated-cache', new Map()],
    ]);
    const caches = {
      open: async (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name)!;
        return {
          put: async (request: { url: string }, response: unknown) => { store.set(request.url, response); },
          match: async (request: { url: string }) => store.get(request.url),
        };
      },
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      match: async () => undefined,
    };
    const self = {
      location: { origin: 'https://bilimyol.uz' },
      addEventListener: (type: string, callback: (event: Record<string, unknown>) => void) => handlers.set(type, callback),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn() },
    };
    const stamped = stampServiceWorkerCacheVersion(readFileSync('public/notifications-sw.js', 'utf8'), 'v3-abc1234567');
    expect(stamped).toContain("const SW_CACHE_VERSION = 'v3-abc1234567';");
    stores.set('bilimyol-app-v3-abc1234567', new Map());

    runInNewContext(stamped, { self, URL, URLSearchParams, caches, fetch: vi.fn(), Response: { error: () => ({ ok: false }) }, Set });
    let pending: Promise<unknown> | undefined;
    handlers.get('activate')!({ waitUntil: (promise: Promise<unknown>) => { pending = promise; } });
    await pending;

    expect(await caches.keys()).toEqual(['unrelated-cache', 'bilimyol-app-v3-abc1234567']);
    expect(self.clients.claim).toHaveBeenCalledOnce();
  });
});
