export const views = [
  'pitch', 'demo', 'tour', 'course-selection', 'onboarding', 'placement', 'knowledge-map',
  'roadmap', 'lesson', 'dashboard', 'ai-tutor', 'progress', 'login', 'register',
  'forgot-password', 'reset-password', 'callback', 'profile', 'admin', 'welcome',
] as const;

export type AppView = typeof views[number];

const routeAliases = new Map<string, AppView>([
  ['courses', 'course-selection'],
]);

const normalizeRouteCandidate = (raw: string | null): string | null => {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  return routeAliases.get(cleaned) ?? cleaned;
};

const isKnownView = (candidate: string | null): candidate is AppView =>
  candidate !== null && views.some((supported) => supported === candidate);

export const readRouteFromParts = (pathname: string, search: string, hash: string) => {
  const path = pathname.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  const params = new URLSearchParams(search);
  let view: AppView = 'welcome';
  if (path && path !== 'index.html') {
    const resolvedPath = normalizeRouteCandidate(path);
    view = isKnownView(resolvedPath) ? resolvedPath : 'welcome';
  } else {
    const queryOrHash = [
      normalizeRouteCandidate(params.get('view')),
      normalizeRouteCandidate(hash.slice(1)),
    ].find(isKnownView);
    view = queryOrHash ?? 'welcome';
  }
  return { view, lessonId: view === 'lesson' ? params.get('lessonId') : null };
};
