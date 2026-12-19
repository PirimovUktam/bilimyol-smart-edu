import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle, Clock, Info, LogOut, Monitor, RefreshCw, Smartphone, Tablet,
} from 'lucide-react';
import type { MessageKey } from '@/core/locales/messages';
import { useTranslation } from '@/core/locales/useTranslation';
import {
  listMyDeviceSessions,
  revokeDeviceSession,
  type DeviceClient,
  type DeviceSession,
} from '@/core/services/deviceSessions';
import { describeUserAgent, type DeviceKind } from '@/core/utils/userAgent';
import { Button } from '@/presentation/components/Button';
import { Modal } from '@/presentation/components/Modal';

type Translator = (key: MessageKey, values?: Record<string, string | number>) => string;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDeviceDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatDeviceRelative(
  iso: string | null | undefined,
  t: Translator,
  now: Date = new Date(),
): string {
  if (!iso) return '—';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '—';
  const diffSec = Math.max(0, Math.round((now.getTime() - ms) / 1000));
  if (diffSec < 60) return t('profile.devicesJustNow');
  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return t('profile.devicesMinutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('profile.devicesHoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t('profile.devicesDaysAgo', { count: days });
  return formatDeviceDateTime(iso);
}

function resolveKind(session: DeviceSession): DeviceKind {
  const uaKind = describeUserAgent(session.user_agent).kind;
  if (session.client === 'android' || session.client === 'ios') {
    return uaKind === 'tablet' ? 'tablet' : 'mobile';
  }
  return uaKind;
}

function formatClient(client: DeviceClient | null): string | null {
  if (client === 'web') return 'Web';
  if (client === 'android') return 'Android';
  if (client === 'ios') return 'iOS';
  return null;
}

function DeviceIcon({ kind }: { kind: DeviceKind }) {
  if (kind === 'mobile') return <Smartphone aria-hidden="true" className="size-4.5" />;
  if (kind === 'tablet') return <Tablet aria-hidden="true" className="size-4.5" />;
  return <Monitor aria-hidden="true" className="size-4.5" />;
}

export interface DeviceSessionsListProps {
  sessions: DeviceSession[];
  loading: boolean;
  error: string | null;
  actionError: string | null;
  confirmId: string | null;
  revokingId: string | null;
  onRefresh: () => void;
  onRequestConfirm: (id: string | null) => void;
  onConfirmRevoke: (id: string) => void;
}

export function DeviceSessionsList({
  sessions,
  loading,
  error,
  actionError,
  confirmId,
  revokingId,
  onRefresh,
  onRequestConfirm,
  onConfirmRevoke,
}: DeviceSessionsListProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slatefine">{t('profile.devicesSubtitle')}</p>
        <Button
          variant="outline"
          size="sm"
          disabled={loading || revokingId !== null}
          onClick={onRefresh}
          leftIcon={<RefreshCw aria-hidden="true" className={'size-3.5' + (loading ? ' animate-spin' : '')} />}
        >
          {t('profile.devicesRefresh')}
        </Button>
      </div>

      {actionError && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {loading && sessions.length === 0 ? (
        <div className="space-y-3" aria-busy="true" aria-label={t('profile.devicesLoading')}>
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="rounded-xl border border-hairline bg-canvas/60 p-4">
              <div className="flex items-center gap-3">
                <div className="size-10 animate-pulse rounded-xl bg-sand" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-40 animate-pulse rounded bg-sand" />
                  <div className="h-3 w-56 animate-pulse rounded bg-sand" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center">
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
          <Button variant="outline" size="sm" onClick={onRefresh}>{t('profile.devicesRetry')}</Button>
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-canvas/50 px-4 py-8 text-center text-sm text-slatefine">
          {t('profile.devicesEmpty')}
        </div>
      ) : (
        <ul className="space-y-3">
          {sessions.map((session) => {
            const described = describeUserAgent(session.user_agent);
            const title = session.device_label?.trim() || described.label;
            const kind = resolveKind(session);
            const clientLabel = formatClient(session.client);
            const metaParts = [clientLabel, session.ip].filter(Boolean);
            const signedInAbsolute = formatDeviceDateTime(session.created_at);
            const lastActiveAbsolute = formatDeviceDateTime(session.last_active_at);
            const lastActiveRelative = formatDeviceRelative(session.last_active_at, t);
            const isConfirming = confirmId === session.id;
            const isRevoking = revokingId === session.id;

            return (
              <li
                key={session.id}
                className={
                  'rounded-xl border p-3.5 transition-colors sm:p-4 '
                  + (session.is_current
                    ? 'border-brand/35 bg-brand/[0.04]'
                    : 'border-hairline bg-canvas/40')
                }
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={
                        'grid size-10 shrink-0 place-items-center rounded-xl '
                        + (session.is_current
                          ? 'bg-brand/15 text-brand-dark'
                          : 'bg-sand text-graphite')
                      }
                    >
                      <DeviceIcon kind={kind} />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-extrabold text-ink">{title}</p>
                        {session.is_current && (
                          <span className="inline-flex items-center rounded-full bg-brand/15 px-2.5 py-0.5 text-[11px] font-bold text-brand-dark">
                            {t('profile.devicesCurrent')}
                          </span>
                        )}
                      </div>
                      {metaParts.length > 0 && (
                        <p className="text-xs font-medium text-slatefine">{metaParts.join(' · ')}</p>
                      )}
                      <div className="flex flex-col gap-1 pt-0.5 text-xs text-slatefine sm:flex-row sm:flex-wrap sm:gap-x-4">
                        <span className="inline-flex items-center gap-1">
                          <Clock aria-hidden="true" className="size-3.5 shrink-0 text-faint" />
                          <span>{t('profile.devicesSignedInAt')}: <strong className="font-semibold text-ink">{signedInAbsolute}</strong></span>
                        </span>
                        <span title={lastActiveAbsolute}>
                          {t('profile.devicesLastActive')}: <strong className="font-semibold text-ink">{lastActiveRelative}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {!session.is_current && !isConfirming && (
                    <div className="flex shrink-0 sm:pt-0.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={revokingId !== null}
                        onClick={() => onRequestConfirm(session.id)}
                        leftIcon={<LogOut aria-hidden="true" className="size-3.5" />}
                      >
                        {t('profile.devicesSignOut')}
                      </Button>
                    </div>
                  )}
                </div>

                {!session.is_current && isConfirming && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
                    <p className="text-xs font-semibold text-ink">{t('profile.devicesSignOutConfirm')}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isRevoking}
                        onClick={() => onRequestConfirm(null)}
                      >
                        {t('courses.cancel')}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        isLoading={isRevoking}
                        onClick={() => onConfirmRevoke(session.id)}
                      >
                        {t('profile.devicesSignOutConfirmAction')}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-start gap-2 rounded-xl border border-hairline bg-canvas/50 px-3.5 py-2.5 text-xs leading-relaxed text-slatefine">
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-faint" />
        <span>{t('profile.devicesDisconnectNote')}</span>
      </p>
    </div>
  );
}

export interface DeviceSessionsDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DeviceSessionsDialog({ isOpen, onClose }: DeviceSessionsDialogProps) {
  const { t } = useTranslation();
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const list = await listMyDeviceSessions();
      setSessions(list);
    } catch {
      setError(t('profile.devicesError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!isOpen) {
      setConfirmId(null);
      setActionError(null);
      return;
    }
    void load();
  }, [isOpen, load]);

  const handleConfirmRevoke = async (sessionId: string) => {
    setRevokingId(sessionId);
    setActionError(null);
    try {
      const ok = await revokeDeviceSession(sessionId);
      if (!ok) {
        setActionError(t('profile.devicesSignOutFailed'));
        return;
      }
      setConfirmId(null);
      await load();
    } catch {
      setActionError(t('profile.devicesSignOutFailed'));
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('profile.devicesTitle')} maxWidth="lg">
      <DeviceSessionsList
        sessions={sessions}
        loading={loading}
        error={error}
        actionError={actionError}
        confirmId={confirmId}
        revokingId={revokingId}
        onRefresh={() => void load()}
        onRequestConfirm={setConfirmId}
        onConfirmRevoke={(id) => void handleConfirmRevoke(id)}
      />
    </Modal>
  );
}
