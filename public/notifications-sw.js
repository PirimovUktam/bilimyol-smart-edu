const identifier = /^[A-Za-z0-9_-]{1,160}$/;
const recipientId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function notificationUrl(data) {
  if (!data || typeof data.recipient !== 'string' || !recipientId.test(data.recipient)) return null;
  if (data.kind !== 'lesson' && data.kind !== 'roadmap') return null;
  if (data.courseId != null && (typeof data.courseId !== 'string' || !identifier.test(data.courseId))) return null;
  if (data.kind === 'lesson' && (!data.courseId || typeof data.lessonId !== 'string' || !identifier.test(data.lessonId))) return null;
  const params = new URLSearchParams({ notify: data.kind, recipient: data.recipient });
  if (data.courseId) params.set('courseId', data.courseId);
  if (data.kind === 'lesson') params.set('lessonId', data.lessonId);
  return '/?' + params;
}

const SW_CACHE_VERSION = 'v3'; // stamped per production build by Vite
const cacheName = `bilimyol-app-${SW_CACHE_VERSION}`;
const cacheable = new Set(['script', 'style', 'font', 'image', 'manifest']);
const immutableAsset = /^\/assets\/.+-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2)$/;

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith('bilimyol-app-') && key !== cacheName).map(key => caches.delete(key)));
  await self.clients.claim();
})()));

// Offline app shell: navigations are network-first with a cached shell fallback;
// static assets are served from cache and refreshed in the background.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.headers.get('range')) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put('/', response.clone());
        return response;
      } catch {
        return (await cache.match('/')) ?? Response.error();
      }
    })());
    return;
  }
  if (!cacheable.has(request.destination)) return;
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) {
      if (!immutableAsset.test(url.pathname)) {
        fetch(request).then(response => {
          if (response.ok) caches.open(cacheName).then(cache => cache.put(request, response));
        }).catch(() => {});
      }
      return cached;
    }
    const response = await fetch(request);
    if (response.ok) await (await caches.open(cacheName)).put(request, response.clone());
    return response;
  })());
});

self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch { return; }
  if (!notificationUrl(data) || typeof data.title !== 'string' || typeof data.body !== 'string') return;
  event.waitUntil(self.registration.showNotification(data.title.slice(0, 120), {
    body: data.body.slice(0, 250),
    icon: '/images/bilimyol-icon-192.png',
    tag: typeof data.notificationId === 'string' ? data.notificationId.slice(0, 100) : undefined,
    data,
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = notificationUrl(event.notification.data);
  if (!url) return;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = clients.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) {
      const navigated = await existing.navigate(url).catch(() => null);
      if (navigated) return navigated.focus();
    }
    await self.clients.openWindow(url);
  })());
});
