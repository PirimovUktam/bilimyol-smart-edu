export const views = [
  'pitch', 'demo', 'tour', 'course-selection', 'onboarding', 'placement', 'knowledge-map',
  'roadmap', 'lesson', 'dashboard', 'ai-tutor', 'progress', 'login', 'register',
  'forgot-password', 'reset-password', 'callback', 'profile', 'admin', 'welcome',
] as const;

export type AppView = typeof views[number];

const routeAliases: Readonly<Record<string, AppView>> = {
  courses: 'course-selection',
};

const normalizeRouteCandidate = (raw: string | null): string | null => {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  return routeAliases[cleaned] ?? cleaned;
};

export const readRouteFromParts = (pathname: string, search: string, hash: string) => {
  const path = pathname.toLowerCase().replace(/^\/+|\/+$/g, '');
  const params = new URLSearchParams(search);
  const candidates = [
    normalizeRouteCandidate(path),
    normalizeRouteCandidate(params.get('view')),
    normalizeRouteCandidate(hash.slice(1)),
  ];
  const view = candidates.find((candidate): candidate is AppView =>
    views.some((supported) => supported === candidate),
  ) ?? 'welcome';
  return { view, lessonId: view === 'lesson' ? params.get('lessonId') : null };
};
