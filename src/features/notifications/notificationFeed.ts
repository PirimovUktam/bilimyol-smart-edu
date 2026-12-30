// Learner notification feed: pure reducer + a tiny shared store so several
// mounted bells (desktop sidebar + mobile header) share one poller and one
// request stream. Nothing here ever loops over users: the server fans out.
import { formatCount } from '@/core/locales/pluralize';
import type { Language } from '@/core/preferences/preferences';
import type { MyNotification } from '@/features/admin-platform/types';

const RELATIVE_LOCALE_TAG: Record<Language, string> = {
  uz: 'uz-UZ',
  ru: 'ru-RU',
  en: 'en-US',
};

const JUST_NOW_COPY: Record<Language, string> = {
  uz: 'hozirgina',
  ru: 'только что',
  en: 'just now',
};

const AGO_SUFFIX: Record<Language, string> = {
  uz: 'oldin',
  ru: 'назад',
  en: 'ago',
};

export function formatNotificationRelative(
  iso: string | null | undefined,
  language: Language,
  nowMs = Date.now(),
): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.floor((nowMs - date.getTime()) / 1000);
  if (diffSec < 60) return JUST_NOW_COPY[language] ?? JUST_NOW_COPY.uz;
  const suffix = AGO_SUFFIX[language] ?? AGO_SUFFIX.uz;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${formatCount(language, 'minuteAgo', diffMin)} ${suffix}`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${formatCount(language, 'hour', diffHr)} ${suffix}`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${formatCount(language, 'day', diffDay)} ${suffix}`;
  return new Intl.DateTimeFormat(RELATIVE_LOCALE_TAG[language] ?? 'uz-UZ', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export const POLL_INTERVAL_MS = 120_000;
export const FEED_LIMIT = 20;

export interface FeedState {
  /** `hidden` = not loaded / unavailable / error before first success → render nothing. */
  status: 'hidden' | 'ready';
  userId: string | null;
  unread: number;
  rows: MyNotification[];
}

export const initialFeed: FeedState = { status: 'hidden', userId: null, unread: 0, rows: [] };

export type FeedAction =
  | { type: 'reset'; userId: string | null }
  | { type: 'loaded'; unread: number; rows: MyNotification[] }
  | { type: 'failed' }
  | { type: 'markRead'; ids?: number[]; at: string };

export function feedReducer(state: FeedState, action: FeedAction): FeedState {
  switch (action.type) {
    case 'reset':
      return { ...initialFeed, userId: action.userId };
    case 'loaded': {
      const rows = action.rows ?? [];
      const unread = Math.max(Number(action.unread) || 0, rows.filter((r) => !r.read_at).length);
      return { ...state, status: 'ready', unread, rows };
    }
    case 'failed':
      // Keep the last good data; never show an error UI in the learner app.
      return state.status === 'ready' ? state : { ...state, status: 'hidden' };
    case 'markRead': {
      const target = action.ids ? new Set(action.ids) : null;
      let changed = 0;
      const rows = state.rows.map((r) => {
        if (r.read_at || (target && !target.has(r.id))) return r;
        changed += 1;
        return { ...r, read_at: action.at };
      });
      // Mark-all clears every unread, including ones beyond the loaded page.
      const unread = target ? Math.max(0, state.unread - changed) : 0;
      return { ...state, rows, unread };
    }
    default:
      return state;
  }
}

export function unreadIds(state: Pick<FeedState, 'rows'>): number[] {
  return state.rows.filter((r) => !r.read_at).map((r) => r.id);
}

/** Badge text: hidden at 0, capped at `9+`. */
export function badgeLabel(unread: number): string | null {
  if (!unread || unread <= 0) return null;
  return unread > 9 ? '9+' : String(unread);
}

export function shouldPoll(env: { visible: boolean; backend: boolean; userId: string | null }): boolean {
  return env.visible && env.backend && Boolean(env.userId);
}

// ---------------------------------------------------------------------------
// Shared store
// ---------------------------------------------------------------------------

export interface FeedApi {
  myNotifications: (limit: number) => Promise<{ unread: number; rows: MyNotification[] }>;
  markNotificationsRead: (ids?: number[]) => Promise<{ updated: number }>;
  isBackendAvailable: () => boolean;
}

export function createFeedStore(api: FeedApi) {
  let state = initialFeed;
  const listeners = new Set<() => void>();
  let seq = 0;

  const dispatch = (action: FeedAction) => {
    const next = feedReducer(state, action);
    if (next !== state) {
      state = next;
      listeners.forEach((l) => l());
    }
  };

  const refresh = async () => {
    if (!state.userId || !api.isBackendAvailable()) return;
    const id = ++seq;
    const user = state.userId;
    try {
      const data = await api.myNotifications(FEED_LIMIT);
      if (id === seq && user === state.userId) dispatch({ type: 'loaded', unread: data?.unread ?? 0, rows: data?.rows ?? [] });
    } catch {
      if (id === seq && user === state.userId) dispatch({ type: 'failed' });
    }
  };

  const markRead = async (ids?: number[]) => {
    if (!state.userId || !api.isBackendAvailable()) return;
    if (ids && ids.length === 0) return;
    if (!ids && state.unread === 0) return;
    const before = state;
    dispatch({ type: 'markRead', ids, at: new Date().toISOString() });
    try {
      await api.markNotificationsRead(ids);
    } catch {
      // Roll back the optimistic update for the same user only.
      if (before.userId === state.userId) { state = before; listeners.forEach((l) => l()); }
    }
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    setUser: (userId: string | null) => { if (userId !== state.userId) { seq += 1; dispatch({ type: 'reset', userId }); } },
    refresh,
    markRead,
    dispatch,
  };
}

export type FeedStore = ReturnType<typeof createFeedStore>;
