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

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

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
