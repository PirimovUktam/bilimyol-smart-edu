import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Inbox,
  LifeBuoy,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_META,
  SUPPORT_PRIORITIES,
  SUPPORT_PRIORITY_META,
  SUPPORT_STATUSES,
  SUPPORT_STATUS_META,
  type SupportCategory,
  type SupportPriority,
  type SupportStatus,
  type SupportTicketThread,
} from '@/features/help/supportService';
import { adminPlatformService } from '../adminPlatformService';
import {
  KpiCard,
  Notice,
  PageTitle,
  Pagination,
  Panel,
  Pill,
  SkeletonRows,
  StateBlock,
  UserAvatar,
} from '../components/ui';
import { formatDateTime, formatNumber } from '../format';
import { adminErrorMessage, ROLE_LABELS } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import { useAsync, useDebounced } from '../useAsync';

const PAGE_SIZE = 20;

const STATUS_PILL_TONE: Record<SupportStatus, 'brand' | 'amber' | 'sky' | 'green' | 'slate'> = {
  open: 'brand',
  in_progress: 'amber',
  answered: 'sky',
  resolved: 'green',
  closed: 'slate',
};

const PRIORITY_PILL_TONE: Record<SupportPriority, 'slate' | 'sky' | 'amber' | 'red'> = {
  low: 'slate',
  normal: 'sky',
  high: 'amber',
  urgent: 'red',
};

const QUICK_REPLIES = [
  {
    label: 'Qabul qilindi',
    text: 'Assalomu alaykum! Murojaatingizni qabul qildik va tekşirişni boşladik. Natija böyiça tez orada javob beramiz.',
  },
  {
    label: 'Tuzatildi',
    text: 'Assalomu alaykum! Keltirilgan texnik muammo tuzatildi. Iltimos, sahifani yangilab qayta urinib köring.',
  },
  {
    label: 'Aniqlik kerak',
    text: 'Assalomu alaykum! Muammoni aniqroq tekşirişimiz uçun qaysi fan, dars raqami va qurilmadan kirayotganingizni yozib yubora olasizmi?',
  },
] as const;

export default function SupportPage(_props: AdminPageProps) {
  const [statusFilter, setStatusFilter] = useState<SupportStatus | ''>('');
  const [categoryFilter, setCategoryFilter] = useState<SupportCategory | ''>('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debouncedSearch = useDebounced(search, 250);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<SupportTicketThread | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<Exclude<SupportStatus, 'open'>>('answered');
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [readOverlayIds, setReadOverlayIds] = useState<string[]>([]);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const searchFieldId = useId();
  const categoryFieldId = useId();
  const statusFieldId = useId();
  const priorityFieldId = useId();
  const replyFieldId = useId();
  const replyStatusFieldId = useId();

  const list = useAsync(
    () =>
      adminPlatformService.listSupportTickets({
        status: statusFilter || null,
        category: categoryFilter || null,
        search: debouncedSearch,
        limit: PAGE_SIZE,
        offset,
      }),
    [statusFilter, categoryFilter, debouncedSearch, offset],
  );

  // Clear local optimistic read overlay once fresh server rows arrive
  useEffect(() => {
    setReadOverlayIds([]);
  }, [list.data]);

  const loadThread = useCallback(async (ticketId: string) => {
    setSelectedId(ticketId);
    setThreadLoading(true);
    setThreadError(null);
    setNotice(null);
    try {
      const res = await adminPlatformService.supportTicketThread(ticketId);
      setThread(res);
      setReadOverlayIds((prev) => (prev.includes(ticketId) ? prev : [...prev, ticketId]));
    } catch (err) {
      setThreadError(adminErrorMessage(err));
    } finally {
      setThreadLoading(false);
    }
  }, []);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [selectedId, thread?.messages.length]);

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    const clean = replyText.trim();
    if (clean.length < 2) {
      setNotice({ tone: 'error', text: 'Javob matnini kiriting (kamida 2 ta belgi).' });
      return;
    }
    setSending(true);
    setNotice(null);
    try {
      await adminPlatformService.replySupportTicket(selectedId, clean, replyStatus);
      setReplyText('');
      setNotice({ tone: 'success', text: 'Javob yuborildi va foydalanuvçi kabinetida körsatildi.' });
      await loadThread(selectedId);
      list.reload();
    } catch (err) {
      setNotice({ tone: 'error', text: adminErrorMessage(err) });
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (nextStatus: SupportStatus, nextPriority?: SupportPriority) => {
    if (!selectedId) return;
    setUpdatingStatus(true);
    setNotice(null);
    try {
      await adminPlatformService.updateSupportTicketStatus(selectedId, nextStatus, nextPriority);
      setNotice({ tone: 'success', text: 'Murojaat holati yangilandi.' });
      await loadThread(selectedId);
      list.reload();
    } catch (err) {
      setNotice({ tone: 'error', text: adminErrorMessage(err) });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const counts = list.data?.counts ?? {
    all: 0,
    open: 0,
    in_progress: 0,
    answered: 0,
    resolved: 0,
    closed: 0,
    unread: 0,
  };
  const readSet = useMemo(() => new Set(readOverlayIds), [readOverlayIds]);
  const rawRows = useMemo(() => list.data?.rows ?? [], [list.data?.rows]);
  const rows = useMemo(
    () =>
      rawRows.map((item) =>
        item.admin_has_unread && readSet.has(item.id)
          ? { ...item, admin_has_unread: false }
          : item,
      ),
    [rawRows, readSet],
  );
  const newlyReadOnPage = useMemo(
    () => rawRows.filter((item) => item.admin_has_unread && item.status !== 'closed' && readSet.has(item.id)).length,
    [rawRows, readSet],
  );
  const unreadKpiCount = Math.max(0, counts.unread - newlyReadOnPage);

  return (
    <div className="space-y-5">
      <PageTitle
        title="Yordam va murojaatlar"
        description="Foydalanuvçilardan kelgan texnik, kontent va hisob murojaatlariga tezkor javob beriş markazi."
        actions={
          <button
            type="button"
            className="admin-btn admin-btn-outline"
            onClick={() => {
              list.reload();
              if (selectedId) void loadThread(selectedId);
            }}
          >
            <RefreshCw aria-hidden="true" className={list.loading ? 'size-4 animate-spin' : 'size-4'} />
            Yangilaş
          </button>
        }
      />

      {/* KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Öqilmagan murojaatlar"
          value={formatNumber(unreadKpiCount)}
          icon={<LifeBuoy className="size-4" />}
          tone={unreadKpiCount > 0 ? 'rose' : 'brand'}
        />
        <KpiCard
          label="Yangi (kutilmoqda)"
          value={formatNumber(counts.open)}
          icon={<Inbox className="size-4" />}
          tone="brand"
        />
        <KpiCard
          label="Körib çiqilmoqda"
          value={formatNumber(counts.in_progress)}
          icon={<Clock className="size-4" />}
          tone="amber"
        />
        <KpiCard
          label="Hal qilingan / Javob berilgan"
          value={formatNumber(counts.answered + counts.resolved)}
          icon={<CheckCircle2 className="size-4" />}
          tone="emerald"
        />
      </div>

      {/* Filters */}
      <Panel bodyClassName="space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-56 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
            />
            <label htmlFor={searchFieldId} className="sr-only">
              Murojaat qidiriş
            </label>
            <input
              id={searchFieldId}
              name="supportSearch"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (offset !== 0) setOffset(0);
              }}
              placeholder="SUP-kod, mavzu, ism yoki username…"
              aria-label="Murojaat qidiriş"
              className="admin-input min-h-11 pl-9"
            />
          </div>
          <select
            id={categoryFieldId}
            name="supportCategory"
            aria-label="Kategoriya filtri"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as SupportCategory | '');
              if (offset !== 0) setOffset(0);
            }}
            className="admin-input min-h-11 w-auto min-w-44"
          >
            <option value="">Barça kategoriyalar</option>
            {SUPPORT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {SUPPORT_CATEGORY_META[cat].uz}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { value: '' as const, label: `Barçasi (${counts.all})` },
              { value: 'open' as const, label: `Yangi (${counts.open})` },
              { value: 'in_progress' as const, label: `Jarayonda (${counts.in_progress})` },
              { value: 'answered' as const, label: `Javob berildi (${counts.answered})` },
              { value: 'resolved' as const, label: `Hal qilindi (${counts.resolved})` },
              { value: 'closed' as const, label: `Yopildi (${counts.closed})` },
            ] as const
          ).map((item) => {
            const active = statusFilter === item.value;
            return (
              <button
                key={item.value || 'all'}
                type="button"
                onClick={() => {
                  setStatusFilter(item.value);
                  if (offset !== 0) setOffset(0);
                }}
                className={
                  active
                    ? 'min-h-11 cursor-pointer rounded-xl border border-[#4539a1] bg-[#4539a1] px-3.5 py-2 text-xs font-bold text-white dark:border-[#6366f1] dark:bg-[#4f46e5] dark:text-white'
                    : 'min-h-11 cursor-pointer rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs font-bold text-slatefine hover:border-brand/40 hover:text-ink'
                }
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </Panel>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {/* Two-column Split Support Inbox */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        {/* Queue Column */}
        <Panel
          title="Murojaatlar navbati"
          subtitle={`Topildi: ${formatNumber(list.data?.total ?? 0)}`}
          bodyClassName="space-y-3"
        >
          {list.loading && rows.length === 0 ? (
            <SkeletonRows rows={5} />
          ) : list.error ? (
            <StateBlock
              kind="error"
              title="Murojaatlar yuklanmadi"
              description={adminErrorMessage(list.error)}
              onRetry={list.reload}
              compact
            />
          ) : rows.length === 0 ? (
            <StateBlock
              kind="empty"
              title="Murojaatlar topilmadi"
              description="Tanlangan filtr böyiça hozirça murojaat yöq."
              compact
            />
          ) : (
            <div className="space-y-2">
              {rows.map((item) => {
                const selected = selectedId === item.id;
                const userName = item.user?.name || 'Foydalanuvçi';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void loadThread(item.id)}
                    className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-brand bg-brand/6 ring-1 ring-brand/25'
                        : 'border-hairline bg-canvas/50 hover:border-brand/35 hover:bg-canvas'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-slatefine">
                        {item.admin_has_unread && <span className="size-2 rounded-full bg-rose-500" />}
                        {item.ticket_code}
                      </span>
                      <div className="flex items-center gap-1">
                        <Pill tone={PRIORITY_PILL_TONE[item.priority]}>
                          {SUPPORT_PRIORITY_META[item.priority].uz}
                        </Pill>
                        <Pill tone={STATUS_PILL_TONE[item.status]}>
                          {SUPPORT_STATUS_META[item.status].uz}
                        </Pill>
                      </div>
                    </div>

                    <p className="mt-1.5 line-clamp-1 text-sm font-bold text-ink">{item.subject}</p>
                    {item.last_message_preview && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-slatefine">
                        {item.last_message_preview}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slatefine">
                      <span className="flex min-w-0 items-center gap-1.5 font-semibold text-graphite">
                        <UserAvatar name={userName} url={item.user?.avatar_url} size="sm" />
                        <span className="truncate">{userName}</span>
                        {item.user?.username && (
                          <span className="truncate font-normal text-faint">@{item.user.username}</span>
                        )}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1">
                        <MessageSquare className="size-3" />
                        {item.message_count}
                      </span>
                    </div>
                  </button>
                );
              })}

              <Pagination
                total={list.data?.total ?? 0}
                limit={PAGE_SIZE}
                offset={offset}
                onChange={setOffset}
              />
            </div>
          )}
        </Panel>

        {/* Thread Inspector Column */}
        <Panel title="Murojaat tafsiloti va javob" bodyClassName="min-h-[28rem]">
          {!selectedId ? (
            <StateBlock
              kind="empty"
              title="Murojaatni tanlang"
              description="Çap röyxatdan istalgan murojaatni bosib yozişmani öqing va javob yuboring."
            />
          ) : threadLoading ? (
            <StateBlock kind="loading" title="Yozişma yuklanmoqda…" />
          ) : threadError || !thread ? (
            <StateBlock
              kind="error"
              title="Murojaat tafsiloti yuklanmadi"
              description={threadError ?? undefined}
              onRetry={() => void loadThread(selectedId)}
            />
          ) : (
            <div className="flex h-full flex-col gap-4">
              {/* Ticket Header & Metadata */}
              <div className="space-y-3 rounded-xl border border-hairline bg-canvas p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-brand">
                        {thread.ticket.ticket_code}
                      </span>
                      <Pill tone={STATUS_PILL_TONE[thread.ticket.status]}>
                        {SUPPORT_STATUS_META[thread.ticket.status].uz}
                      </Pill>
                      <Pill tone="slate">{SUPPORT_CATEGORY_META[thread.ticket.category].uz}</Pill>
                      <Pill tone="slate">{thread.ticket.platform.toUpperCase()}</Pill>
                    </div>
                    <h3 className="text-base font-extrabold text-ink">{thread.ticket.subject}</h3>
                  </div>

                  {/* Status & Priority Quick Switch */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      id={statusFieldId}
                      name="ticketStatus"
                      aria-label="Murojaat holati"
                      disabled={updatingStatus}
                      value={thread.ticket.status}
                      onChange={(e) => void handleStatusChange(e.target.value as SupportStatus)}
                      className="admin-input min-h-11 w-auto py-1.5 text-xs font-semibold"
                    >
                      {SUPPORT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {SUPPORT_STATUS_META[st].uz}
                        </option>
                      ))}
                    </select>
                    <select
                      id={priorityFieldId}
                      name="ticketPriority"
                      aria-label="Muhimlik darajasi"
                      disabled={updatingStatus}
                      value={thread.ticket.priority}
                      onChange={(e) =>
                        void handleStatusChange(thread.ticket.status, e.target.value as SupportPriority)
                      }
                      className="admin-input min-h-11 w-auto py-1.5 text-xs font-semibold"
                    >
                      {SUPPORT_PRIORITIES.map((pr) => (
                        <option key={pr} value={pr}>
                          {SUPPORT_PRIORITY_META[pr].uz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* User Info & Context */}
                {thread.ticket.user && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-xs text-slatefine">
                    <div className="flex items-center gap-2">
                      <UserAvatar
                        name={thread.ticket.user.name}
                        url={thread.ticket.user.avatar_url}
                        size="sm"
                      />
                      <span className="font-bold text-ink">{thread.ticket.user.name}</span>
                      {thread.ticket.user.username && <span>@{thread.ticket.user.username}</span>}
                      {thread.ticket.user.email && <span>· {thread.ticket.user.email}</span>}
                      {thread.ticket.user.role && (
                        <Pill tone="slate">
                          {ROLE_LABELS[thread.ticket.user.role as keyof typeof ROLE_LABELS] ??
                            thread.ticket.user.role}
                        </Pill>
                      )}
                    </div>
                    <span>{formatDateTime(thread.ticket.created_at)}</span>
                  </div>
                )}

                {(thread.ticket.course_id ||
                  thread.ticket.lesson_id ||
                  (thread.ticket.app_context && Object.keys(thread.ticket.app_context).length > 0)) && (
                  <details className="border-t border-hairline pt-2 text-xs text-slatefine">
                    <summary className="cursor-pointer font-semibold text-brand">
                      Texnik kontekst
                    </summary>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-paper p-2.5 font-mono text-[11px] text-graphite">
                      {JSON.stringify(
                        {
                          course_id: thread.ticket.course_id,
                          lesson_id: thread.ticket.lesson_id,
                          platform: thread.ticket.platform,
                          ...(thread.ticket.app_context ?? {}),
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                )}
              </div>

              {/* Conversation Thread */}
              <div ref={chatScrollRef} className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                {thread.messages.map((msg) => {
                  const isStaff = msg.sender_role === 'staff';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isStaff ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                          isStaff
                            ? 'border-brand/30 bg-brand/10 text-ink'
                            : 'border-hairline bg-canvas text-ink'
                        }`}
                      >
                        <div className="mb-1 flex items-center gap-2 text-[11px] font-bold">
                          <span className={isStaff ? 'text-brand' : 'text-graphite'}>
                            {msg.sender_name}
                          </span>
                          <span className="font-normal text-faint">
                            · {formatDateTime(msg.created_at)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Admin Reply Composer */}
              <form onSubmit={handleReply} className="space-y-3 border-t border-hairline pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-faint">
                    Tezkor şablonlar:
                  </span>
                  {QUICK_REPLIES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setReplyText(tpl.text)}
                      className="min-h-11 cursor-pointer rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs font-semibold text-graphite hover:border-brand/40 hover:text-ink"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                <label htmlFor={replyFieldId} className="sr-only">
                  Rasmiy javob matni
                </label>
                <textarea
                  id={replyFieldId}
                  name="replyBody"
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Foydalanuvçiga rasmiy javob yozing…"
                  className="admin-input min-h-24 resize-y py-2.5"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor={replyStatusFieldId} className="inline-flex items-center gap-2 text-xs font-semibold text-slatefine">
                    Javobdan keyingi holat:
                    <select
                      id={replyStatusFieldId}
                      name="replyStatus"
                      value={replyStatus}
                      onChange={(e) =>
                        setReplyStatus(e.target.value as Exclude<SupportStatus, 'open'>)
                      }
                      className="admin-input min-h-11 w-auto py-1 text-xs font-semibold"
                    >
                      <option value="answered">Javob berildi</option>
                      <option value="in_progress">Körib çiqilmoqda</option>
                      <option value="resolved">Hal qilindi</option>
                      <option value="closed">Yopildi</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    disabled={sending}
                    className="admin-btn admin-btn-primary"
                  >
                    <Send aria-hidden="true" className="size-4" />
                    {sending ? 'Yuborilmoqda…' : 'Javobni yuboriş'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
