import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import type { MessageKey } from '@/core/locales/messages';
import { useTranslation } from '@/core/locales/useTranslation';
import { adminPlatformService, isBackendAvailable } from '@/features/admin-platform/adminPlatformService';
import { formatRelative } from '@/features/admin-platform/format';
import { Pill } from '@/features/admin-platform/components/ui';
import { NOTIFICATION_KIND_TONES } from '@/features/admin-platform/pages/notifications/notificationsModel';
import { badgeLabel, createFeedStore, POLL_INTERVAL_MS, shouldPoll } from './notificationFeed';

const NOTIFICATION_KIND_KEY: Record<string, MessageKey> = {
  system: 'shell.notificationsKindSystem',
  announcement: 'shell.notificationsKindAnnouncement',
  course_update: 'shell.notificationsKindCourseUpdate',
  reminder: 'shell.notificationsKindReminder',
  support_reply: 'shell.notificationsKindSupportReply',
};

const sharedFeed = createFeedStore({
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

function requestRefresh() {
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

function syncTimer() {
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

function attachPoller() {
  mountedCount += 1;
  if (!visibilityBound && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
    visibilityBound = true;
  }
  syncTimer();
}

function detachPoller() {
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

export interface NotificationBellProps {
  /** Controls popover placement so the sidebar overflow never clips it. */
  placement?: 'sidebar' | 'header';
  /** Opens a support ticket thread directly when a support_reply notification is clicked. */
  onOpenSupportTicket?: (ticketId: string) => void;
}

export function NotificationBell({ placement = 'header', onOpenSupportTicket }: NotificationBellProps) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const userId = profile?.id ?? null;
  const backendReady = isBackendAvailable();
  const state = useSyncExternalStore(sharedFeed.subscribe, sharedFeed.getState, sharedFeed.getState);

  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!backendReady || !userId) {
      sharedFeed.setUser(null);
      syncTimer();
      return;
    }
    const prevUser = sharedFeed.getState().userId;
    sharedFeed.setUser(userId);
    attachPoller();
    if (prevUser !== userId || sharedFeed.getState().status === 'hidden') {
      requestRefresh();
    }
    return () => {
      detachPoller();
    };
  }, [backendReady, userId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  if (!backendReady || !userId || state.status === 'hidden') {
    return null;
  }

  const badge = badgeLabel(state.unread);
  const label = state.unread > 0
    ? t('shell.notificationsUnreadAria', { count: state.unread })
    : t('shell.notificationsTitle');

  const popoverPosition = placement === 'sidebar'
    ? 'fixed left-[17rem] top-[4.25rem] z-[95] w-96 max-w-[calc(100vw-18rem)]'
    : 'fixed right-3 top-[4.5rem] z-[95] w-[calc(100vw-1.5rem)] max-w-sm';

  const popoverPanel = open ? (
    <div
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-labelledby={titleId}
      className={`${popoverPosition} flex max-h-[min(32rem,calc(100dvh-6rem))] flex-col overflow-hidden rounded-2xl border border-hairline bg-paper text-ink shadow-2xl`}
    >
      <header className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="text-sm font-extrabold text-ink">{t('shell.notificationsTitle')}</h2>
          {state.unread > 0 && <Pill tone="brand">{t('shell.notificationsNew', { count: state.unread })}</Pill>}
        </div>
        {state.unread > 0 && (
          <button
            type="button"
            onClick={() => { void sharedFeed.markRead(); }}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-brand hover:bg-brand/10"
          >
            <CheckCheck aria-hidden="true" className="size-3.5" />
            {t('shell.notificationsMarkAllRead')}
          </button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-hairline">
        {state.rows.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <span className="mx-auto mb-2 grid size-10 place-items-center rounded-xl bg-brand/10 text-brand">
              <Bell aria-hidden="true" className="size-4.5" />
            </span>
            <p className="text-sm font-bold text-ink">{t('shell.notificationsEmpty')}</p>
            <p className="mt-1 text-xs text-slatefine">{t('shell.notificationsEmptyDesc')}</p>
          </div>
        ) : (
          state.rows.map((item) => {
            const unread = !item.read_at;
            const expanded = expandedId === item.id;
            const ticketId = item.support_ticket_id ?? null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (unread) void sharedFeed.markRead([item.id]);
                  if (ticketId && onOpenSupportTicket) {
                    setOpen(false);
                    onOpenSupportTicket(ticketId);
                    return;
                  }
                  setExpandedId(expanded ? null : item.id);
                }}
                className={`block w-full cursor-pointer px-4 py-3 text-left transition-colors hover:bg-sand/70 ${
                  unread ? 'bg-brand/6' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Pill tone={NOTIFICATION_KIND_TONES[item.kind] ?? 'slate'}>
                    {t(NOTIFICATION_KIND_KEY[item.kind] ?? 'shell.notificationsKindSystem')}
                  </Pill>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-faint">
                    {unread && <span aria-label={t('shell.notificationsUnreadDot')} className="size-2 rounded-full bg-brand" />}
                    {formatRelative(item.created_at)}
                  </span>
                </div>
                <p className={`mt-1.5 text-sm ${unread ? 'font-extrabold text-ink' : 'font-semibold text-ink/90'}`}>
                  {item.title}
                </p>
                <p className={`mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-slatefine ${expanded ? '' : 'line-clamp-2'}`}>
                  {item.body}
                </p>
                {ticketId && onOpenSupportTicket && (
                  <p className="mt-1.5 text-[11px] font-bold text-brand-dark dark:text-brand">
                    {t('shell.notificationsOpenTicket')}
                  </p>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="relative grid size-10 cursor-pointer place-items-center rounded-xl border border-hairline bg-paper text-slatefine transition-colors hover:border-brand/50 hover:text-ink"
      >
        <Bell aria-hidden="true" className="size-4.5" />
        {badge && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 grid min-h-4.5 min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-paper"
          >
            {badge}
          </span>
        )}
      </button>

      {popoverPanel && (typeof document !== 'undefined' ? createPortal(popoverPanel, document.body) : popoverPanel)}
    </div>
  );
}
