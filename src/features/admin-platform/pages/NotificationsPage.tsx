import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bell, CheckCheck, Info, LoaderCircle, Send, Users } from 'lucide-react';
import { adminPlatformService } from '../adminPlatformService';
import {
  ConfirmDialog, Field, Notice, PageTitle, Pagination, Panel, Pill, SkeletonRows, StateBlock,
} from '../components/ui';
import { formatDateTime, formatNumber } from '../format';
import { adminErrorMessage, AUDIENCE_LABELS, BROADCAST_KIND_LABELS } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { AudienceType, BroadcastInput, BroadcastKind } from '../types';
import { useAsync, useDebounced } from '../useAsync';
import {
  AUDIENCE_TYPES, audienceNeedsTarget, audienceQueryKey, BODY_MAX, BODY_MIN, BROADCAST_KIND_TONES,
  BROADCAST_KINDS, charCounter, cleanBroadcast, confirmWordFor, readRate, TITLE_MAX, TITLE_MIN,
  validateBroadcast, type BroadcastErrors,
} from './notifications/notificationsModel';

const PAGE_SIZE = 15;

export default function NotificationsPage({ can }: AdminPageProps) {
  const canSend = can('notifications.send');

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<BroadcastKind>('announcement');
  const [audienceType, setAudienceType] = useState<AudienceType>('students');
  const [audienceId, setAudienceId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<BroadcastErrors>({});
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const [offset, setOffset] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [audienceError, setAudienceError] = useState<string | null>(null);
  const audienceSeq = useRef(0);

  const titleId = useId();
  const bodyId = useId();
  const kindId = useId();
  const audienceIdField = useId();
  const targetIdField = useId();

  const broadcasts = useAsync(
    () => adminPlatformService.listBroadcasts(PAGE_SIZE, offset),
    [offset],
  );

  const orgs = useAsync(
    () => (canSend && audienceType === 'organization'
      ? adminPlatformService.listOrganizations(undefined, 'active')
      : Promise.resolve([])),
    [canSend, audienceType],
  );

  const groups = useAsync(
    () => (canSend && audienceType === 'group'
      ? adminPlatformService.listGroups({ status: 'active' })
      : Promise.resolve([])),
    [canSend, audienceType],
  );

  const rawAudienceKey = canSend ? audienceQueryKey(audienceType, audienceId) : null;
  const debouncedAudienceKey = useDebounced(rawAudienceKey, 250);

  useEffect(() => {
    if (!canSend || !rawAudienceKey) {
      audienceSeq.current += 1;
      setAudienceCount(null);
      setAudienceLoading(false);
      setAudienceError(null);
      return;
    }
    if (debouncedAudienceKey !== rawAudienceKey) return;
    const seq = ++audienceSeq.current;
    setAudienceLoading(true);
    setAudienceError(null);
    const [type, targetId] = debouncedAudienceKey.split(':') as [AudienceType, string | undefined];
    adminPlatformService.audienceSize(type, targetId ?? null).then(
      (res) => {
        if (seq === audienceSeq.current) {
          setAudienceCount(res?.recipients ?? 0);
          setAudienceLoading(false);
        }
      },
      (err) => {
        if (seq === audienceSeq.current) {
          setAudienceCount(null);
          setAudienceError(adminErrorMessage(err));
          setAudienceLoading(false);
        }
      },
    );
  }, [canSend, rawAudienceKey, debouncedAudienceKey]);

  const titleCounter = charCounter(title, TITLE_MIN, TITLE_MAX);
  const bodyCounter = charCounter(body, BODY_MIN, BODY_MAX);

  const selectedTargetName = useMemo(() => {
    if (audienceType === 'organization') {
      return (orgs.data ?? []).find((o) => o.id === audienceId)?.name ?? null;
    }
    if (audienceType === 'group') {
      return (groups.data ?? []).find((g) => g.id === audienceId)?.name ?? null;
    }
    return null;
  }, [audienceType, audienceId, orgs.data, groups.data]);

  const handleOpenConfirm = (e: FormEvent) => {
    e.preventDefault();
    setSendError(null);
    const draft: BroadcastInput = {
      title,
      body,
      kind,
      audience_type: audienceType,
      audience_id: audienceNeedsTarget(audienceType) ? audienceId || null : null,
    };
    const errors = validateBroadcast(draft);
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) return;
    setConfirmOpen(true);
  };

  const handleSend = async () => {
    const payload = cleanBroadcast({
      title,
      body,
      kind,
      audience_type: audienceType,
      audience_id: audienceNeedsTarget(audienceType) ? audienceId || null : null,
    });
    setSending(true);
    setSendError(null);
    try {
      const res = await adminPlatformService.sendBroadcast(payload);
      setConfirmOpen(false);
      setTitle('');
      setBody('');
      setFieldErrors({});
      setNotice({
        tone: 'success',
        text: `Bildirişnoma ${formatNumber(res.recipients)} ta faol foydalanuvçiga yuborildi.`,
      });
      if (offset === 0) broadcasts.reload();
      else setOffset(0);
    } catch (err) {
      setSendError(adminErrorMessage(err));
      setConfirmOpen(false);
    } finally {
      setSending(false);
    }
  };

  const historyRows = broadcasts.data?.rows ?? [];
  const totalBroadcasts = broadcasts.data?.total ?? 0;

  return (
    <div className="space-y-5">
      <PageTitle
        title="Bildirişnomalar"
        description="Foydalanuvçilar, ustozlar, taşkilot yoki guruhlarga ilova içi xabar yuboriş va öqiliş statistikasi."
      />

      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left column: Composer + Live Learner Preview */}
        <div className="space-y-5 xl:col-span-5">
          {canSend ? (
            <>
              <Panel
                title="Yangi bildirişnoma"
                subtitle="Xabar serverda bir martalik amal orqali tanlangan auditoriyaga tarqatiladi."
              >
                <form onSubmit={handleOpenConfirm} className="space-y-4">
                  {sendError && <Notice tone="error">{sendError}</Notice>}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={titleId} className="text-xs font-bold text-ink">Sarlavha</label>
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          titleCounter.over ? 'text-rose-600' : 'text-faint'
                        }`}
                      >
                        {titleCounter.label}
                      </span>
                    </div>
                    <input
                      id={titleId}
                      className="admin-input mt-1.5"
                      aria-invalid={Boolean(fieldErrors.title)}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Masalan: Yangi fizika darslari qöşildi"
                      maxLength={TITLE_MAX}
                    />
                    {fieldErrors.title && <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.title}</p>}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={bodyId} className="text-xs font-bold text-ink">Xabar matni</label>
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          bodyCounter.over ? 'text-rose-600' : 'text-faint'
                        }`}
                      >
                        {bodyCounter.label}
                      </span>
                    </div>
                    <textarea
                      id={bodyId}
                      className="admin-textarea mt-1.5"
                      aria-invalid={Boolean(fieldErrors.body)}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="Foydalanuvçilar uçun aniq va qisqa xabar yozing…"
                      maxLength={BODY_MAX}
                    />
                    {fieldErrors.body && <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.body}</p>}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Xabar turi" htmlFor={kindId} error={fieldErrors.kind}>
                      <select
                        id={kindId}
                        className="admin-select"
                        value={kind}
                        onChange={(e) => setKind(e.target.value as BroadcastKind)}
                      >
                        {BROADCAST_KINDS.map((k) => (
                          <option key={k} value={k}>{BROADCAST_KIND_LABELS[k]}</option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Auditoriya" htmlFor={audienceIdField} error={!audienceNeedsTarget(audienceType) ? fieldErrors.audience : undefined}>
                      <select
                        id={audienceIdField}
                        className="admin-select"
                        value={audienceType}
                        onChange={(e) => {
                          setAudienceType(e.target.value as AudienceType);
                          setAudienceId('');
                          setFieldErrors((fe) => ({ ...fe, audience: undefined }));
                        }}
                      >
                        {AUDIENCE_TYPES.map((a) => (
                          <option key={a} value={a}>{AUDIENCE_LABELS[a]}</option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  {audienceType === 'organization' && (
                    <Field label="Taşkilotni tanlang" htmlFor={targetIdField} error={fieldErrors.audience}>
                      <select
                        id={targetIdField}
                        className="admin-select"
                        value={audienceId}
                        disabled={orgs.loading}
                        onChange={(e) => setAudienceId(e.target.value)}
                      >
                        <option value="">{orgs.loading ? 'Taşkilotlar yuklanmoqda…' : 'Taşkilotni tanlang…'}</option>
                        {(orgs.data ?? []).map((o) => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                      </select>
                    </Field>
                  )}

                  {audienceType === 'group' && (
                    <Field label="Guruhni tanlang" htmlFor={targetIdField} error={fieldErrors.audience}>
                      <select
                        id={targetIdField}
                        className="admin-select"
                        value={audienceId}
                        disabled={groups.loading}
                        onChange={(e) => setAudienceId(e.target.value)}
                      >
                        <option value="">{groups.loading ? 'Guruhlar yuklanmoqda…' : 'Guruhni tanlang…'}</option>
                        {(groups.data ?? []).map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}{g.organization ? ` (${g.organization.name})` : ''}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}

                  {/* Debounced recipient count badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slatefine">
                      <Users aria-hidden="true" className="size-3.5 text-brand" />
                      Qabul qiluvçilar:
                    </span>
                    {audienceLoading ? (
                      <span className="inline-flex items-center gap-1 text-slatefine">
                        <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> Hisoblanmoqda…
                      </span>
                    ) : audienceError ? (
                      <span className="font-semibold text-rose-600">{audienceError}</span>
                    ) : audienceCount !== null ? (
                      audienceCount > 0 ? (
                        <Pill tone="brand">{formatNumber(audienceCount)} ta faol hisob</Pill>
                      ) : (
                        <Pill tone="amber">0 ta faol hisob</Pill>
                      )
                    ) : (
                      <span className="text-faint">Auditoriyani tanlang</span>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="admin-btn admin-btn-primary w-full sm:w-auto"
                      disabled={sending || (audienceCount === 0 && !audienceLoading)}
                    >
                      <Send aria-hidden="true" className="size-4" /> Yuboriş
                    </button>
                  </div>
                </form>
              </Panel>

              {/* Live Learner Inbox Preview */}
              <Panel
                title="Öquvçi körinişi (jonli namuna)"
                subtitle="Xabar ilovadagi qönğiroqça menyusida şunday körinadi."
              >
                <div className="rounded-xl border border-hairline bg-canvas p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand">
                      <Bell aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <Pill tone={BROADCAST_KIND_TONES[kind]}>{BROADCAST_KIND_LABELS[kind]}</Pill>
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-faint">
                          <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
                          hozirgina
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-bold text-ink">
                        {title.trim() || 'Bildirişnoma sarlavhasi'}
                      </p>
                      <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-slatefine">
                        {body.trim() || 'Xabar matni bu yerda körinadi…'}
                      </p>
                    </div>
                  </div>
                </div>
              </Panel>
            </>
          ) : (
            <Panel title="Yangi bildirişnoma">
              <Notice tone="info">
                Sizda bildirişnomalar tarixini faqat köriş huquqi mavjud. Ommaviy xabar yuboriş faqat Admin va Super Admin rollariga ruxsat etilgan.
              </Notice>
            </Panel>
          )}
        </div>

        {/* Right column: History */}
        <div className="xl:col-span-7">
          <Panel
            title="Yuborilgan bildirişnomalar tarixi"
            subtitle={broadcasts.loading ? 'Yuklanmoqda…' : `Jami ${formatNumber(totalBroadcasts)} ta yuboriş`}
          >
            <div className="mb-4">
              <Notice tone="info">
                <span className="inline-flex items-start gap-2 text-xs">
                  <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span>
                    <strong>Yetkaziliş</strong> — foydalanuvçining ilova içi xabarlar qutisida yozuv yaratilganini bildiradi;{' '}
                    <strong>öqilganlik</strong> esa foydalanuvçi xabarni oçganida qayd etiladi.
                  </span>
                </span>
              </Notice>
            </div>

            {broadcasts.loading ? (
              <SkeletonRows rows={5} />
            ) : broadcasts.error ? (
              <StateBlock
                kind="error"
                title="Tarixni yuklab bölmadi"
                description={adminErrorMessage(broadcasts.error)}
                onRetry={broadcasts.reload}
              />
            ) : historyRows.length === 0 ? (
              <StateBlock
                kind="empty"
                title="Hali bildirişnoma yuborilmagan"
                description="Birinçi xabarni yuborganingizdan söng uning yetkazilişi va öqiliş körsatkiçi bu yerda körinadi."
              />
            ) : (
              <>
                <ul className="space-y-3">
                  {historyRows.map((b) => {
                    const rate = readRate(b.read, b.recipients);
                    const expanded = expandedId === b.id;
                    const isLongBody = b.body.length > 180;
                    return (
                      <li
                        key={b.id}
                        className="rounded-xl border border-hairline bg-canvas p-4 transition-colors hover:border-brand/35"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Pill tone={BROADCAST_KIND_TONES[b.kind]}>{BROADCAST_KIND_LABELS[b.kind]}</Pill>
                              <span className="text-xs font-semibold text-slatefine">
                                {AUDIENCE_LABELS[b.audience_type]}
                                {b.audience_name ? ` · ${b.audience_name}` : ''}
                              </span>
                            </div>
                            <h3 className="mt-2 text-sm font-bold text-ink">{b.title}</h3>
                          </div>
                          <time className="shrink-0 text-[11px] font-semibold tabular-nums text-faint">
                            {formatDateTime(b.created_at)}
                          </time>
                        </div>

                        <p className={`mt-1.5 whitespace-pre-line break-words text-xs leading-relaxed text-slatefine ${expanded ? '' : 'line-clamp-3'}`}>
                          {b.body}
                        </p>
                        {isLongBody && (
                          <button
                            type="button"
                            className="mt-1 text-xs font-bold text-brand hover:underline"
                            onClick={() => setExpandedId(expanded ? null : b.id)}
                          >
                            {expanded ? 'Qisqartiriş' : 'Töliq öqiş'}
                          </button>
                        )}

                        <div className="mt-3 space-y-1.5 border-t border-hairline pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-slatefine">
                              Yuboruvçi:{' '}
                              <strong className="text-ink">
                                {b.sender ? `${b.sender.name} (@${b.sender.username})` : 'Tizim'}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-ink">
                              <CheckCheck aria-hidden="true" className="size-3.5 text-brand" />
                              Öqildi: {formatNumber(b.read)} / {formatNumber(b.recipients)} ({rate}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-sand" aria-hidden="true">
                            <div
                              className="h-full rounded-full bg-brand transition-[width] duration-300"
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {totalBroadcasts > PAGE_SIZE && (
                  <Pagination
                    total={totalBroadcasts}
                    limit={PAGE_SIZE}
                    offset={offset}
                    onChange={setOffset}
                  />
                )}
              </>
            )}
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Bildirişnomani yuborişni tasdiqlang"
        description={(
          <div className="space-y-2">
            <p>
              <strong>Auditoriya:</strong> {AUDIENCE_LABELS[audienceType]}
              {selectedTargetName ? ` — ${selectedTargetName}` : ''}
            </p>
            <p>
              <strong>Qabul qiluvçilar:</strong>{' '}
              {audienceCount !== null ? `${formatNumber(audienceCount)} ta faol foydalanuvçi` : 'Serverda hisoblanadi'}
            </p>
            {audienceType === 'all' && (
              <p className="font-semibold text-rose-600">
                Diqqat: bu xabar platformadagi barça faol foydalanuvçilarga yuboriladi va ortga qaytarib bölmaydi.
              </p>
            )}
          </div>
        )}
        confirmLabel="Yuboriş"
        danger={audienceType === 'all'}
        confirmText={confirmWordFor(audienceType)}
        busy={sending}
        onConfirm={handleSend}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
