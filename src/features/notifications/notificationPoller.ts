import { adminPlatformService, isBackendAvailable } from '@/features/admin-platform/adminPlatformService';
import { createFeedStore, POLL_INTERVAL_MS, shouldPoll } from './notificationFeed';

export const sharedFeed = createFeedStore({
  myNotifications: (limit) => adminPlatformService.myNotifications(limit),
  markNotificationsRead: (ids) => adminPlatformService.markNotificationsRead(ids),
  isBackendAvailable,
});

// Reference-counted poller so desktop sidebar + mobile header bells share one
// timer and one network stream.
let mountedCount = 0;
let pollTimer: number | null = null;
let visibilityBound = false;
let refreshingUser: string | null = null;

export function requestRefresh() {
  const userId = sharedFeed.getState().userId;
  if (!userId || !isBackendAvailable() || refreshingUser === userId) return;
  refreshingUser = userId;
  void sharedFeed.refresh().finally(() => {
    if (refreshingUser === userId) refreshingUser = null;
  });
}

function runPollIfAllowed() {
  const state = sharedFeed.getState();
  const visible = typeof document !== 'undefined' && document.visibilityState === 'visible';
  if (shouldPoll({ visible, backend: isBackendAvailable(), userId: state.userId })) {
    requestRefresh();
  }
}

function stopTimer() {
  if (pollTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

export function syncTimer() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const visible = document.visibilityState === 'visible';
  const active = mountedCount > 0 && shouldPoll({
    visible,
    backend: isBackendAvailable(),
    userId: sharedFeed.getState().userId,
  });
  if (active && pollTimer === null) {
    pollTimer = window.setInterval(runPollIfAllowed, POLL_INTERVAL_MS);
  } else if (!active && pollTimer !== null) {
    stopTimer();
  }
}

function onVisibilityChange() {
  syncTimer();
  if (typeof document !== 'undefined' && document.visibilityState === 'visible' && mountedCount > 0) {
    runPollIfAllowed();
  }
}

export function attachPoller() {
  mountedCount += 1;
  if (!visibilityBound && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
    visibilityBound = true;
  }
  syncTimer();
}

export function detachPoller() {
  mountedCount = Math.max(0, mountedCount - 1);
  if (mountedCount === 0) {
    stopTimer();
    if (visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      visibilityBound = false;
    }
  }
}

export function refreshSharedNotifications() {
  requestRefresh();
}
