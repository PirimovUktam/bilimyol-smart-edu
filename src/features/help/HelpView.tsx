import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Inbox,
  LifeBuoy,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import { useCourseStore } from '@/app/store/useCourseStore';
import { getLocalizedCourseTitle } from '@/core/locales/courseLocalization';
import { useTranslation } from '@/core/locales/useTranslation';
import type { Language } from '@/core/preferences/preferences';
import { Badge } from '@/presentation/components/Badge';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { CREATOR_TELEGRAM_URL } from '@/presentation/components/CreatorCredit';
import { SectionState } from '@/presentation/components/SectionState';
import { refreshSharedNotifications } from '@/features/notifications/NotificationBell';
import { FAQ_CATEGORIES, filterFaqItems, type FaqCategoryId } from './faqCatalog';
import {
  isSupportBackendAvailable,
  SUPPORT_BODY_MAX,
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_META,
  SUPPORT_PRIORITIES,
  SUPPORT_PRIORITY_META,
  SUPPORT_REPLY_MIN,
  SUPPORT_STATUS_META,
  SUPPORT_SUBJECT_MAX,
  supportErrorMessage,
  supportService,
  validateSupportTicketDraft,
  type CreateSupportTicketResult,
  type SupportCategory,
  type SupportPriority,
  type SupportTicketSummary,
  type SupportTicketThread,
} from './supportService';

type HelpTab = 'faq' | 'new_ticket' | 'my_tickets';

export interface HelpViewProps {
  initialTicketId?: string | null;
  onBack?: () => void;
  onOpenAiTutor?: () => void;
  onOpenLogin?: () => void;
  onOpenRegister?: () => void;
}

function formatShortDateTime(iso: string, lang: Language): string {
  try {
    const locale = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ';
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function HelpView({ initialTicketId, onBack, onOpenAiTutor, onOpenLogin, onOpenRegister }: HelpViewProps) {
  const { language, t } = useTranslation();
  const lang: Language = language;
  const { session, profile, isDemoMode } = useAuth();
  const activeCourse = useCourseStore((s) => s.activeCourse);
  const courses = useCourseStore((s) => s.courses);
  const isAuthenticated = Boolean(session?.user && profile && !isDemoMode && isSupportBackendAvailable());

  const [tab, setTab] = useState<HelpTab>('faq');
  const [search, setSearch] = useState('');
  const [faqCategory, setFaqCategory] = useState<FaqCategoryId>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>('subjects');
  const [helpfulIds, setHelpfulIds] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Ticket creation state
  const [category, setCategory] = useState<SupportCategory>('technical');
  const [priority, setPriority] = useState<SupportPriority>('normal');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(activeCourse?.id ?? '');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ subject?: string; body?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdReceipt, setCreatedReceipt] = useState<CreateSupportTicketResult | null>(null);

  // My tickets + thread state
  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [thread, setThread] = useState<SupportTicketThread | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replying, setReplying] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const deepLinkedRef = useRef<string | null>(null);

  const searchFieldId = useId();
  const subjectFieldId = useId();
  const bodyFieldId = useId();
  const courseFieldId = useId();
  const replyFieldId = useId();

  useEffect(() => {
    if (activeCourse?.id && !selectedCourseId) {
      setSelectedCourseId(activeCourse.id);
    }
  }, [activeCourse?.id, selectedCourseId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        setTab('faq');
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadMyTickets = useCallback(async () => {
    if (!isAuthenticated) return;
    setTicketsLoading(true);
    setTicketsError(null);
    try {
      const res = await supportService.listMyTickets(30, 0);
      setTickets(res.rows ?? []);
      setUnreadCount(res.unread ?? 0);
    } catch (err) {
      setTicketsError(supportErrorMessage(err, lang));
    } finally {
      setTicketsLoading(false);
    }
  }, [isAuthenticated, lang]);

  useEffect(() => {
    if (isAuthenticated) {
      void loadMyTickets();
    }
  }, [isAuthenticated, loadMyTickets]);

  const openThread = useCallback(
    async (ticketId: string) => {
      setActiveTicketId(ticketId);
      setThreadLoading(true);
      setThreadError(null);
      setReplyError(null);
      try {
        const res = await supportService.getThread(ticketId);
        setThread(res);
        setTickets((prev) => {
          let decremented = false;
          const next = prev.map((item) => {
            if (item.id === ticketId && item.user_has_unread) {
              decremented = true;
              return { ...item, user_has_unread: false };
            }
            return item;
          });
          if (decremented) {
            setUnreadCount((u) => Math.max(0, u - 1));
          }
          return next;
        });
        refreshSharedNotifications();
      } catch (err) {
        setThreadError(supportErrorMessage(err, lang));
      } finally {
        setThreadLoading(false);
      }
    },
    [lang],
  );

  useEffect(() => {
    if (!initialTicketId || !isAuthenticated || deepLinkedRef.current === initialTicketId) return;
    deepLinkedRef.current = initialTicketId;
    setTab('my_tickets');
    void openThread(initialTicketId);
  }, [initialTicketId, isAuthenticated, openThread]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [activeTicketId, thread?.messages.length]);

  const filteredFaq = useMemo(
    () => filterFaqItems(search, faqCategory, lang),
    [search, faqCategory, lang],
  );

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validateSupportTicketDraft(subject, body, lang);
    setFieldErrors(errs);
    setSubmitError(null);
    if (errs.subject || errs.body) return;

    setSubmitting(true);
    try {
      const appContext = {
        url: typeof window !== 'undefined' ? window.location.pathname + window.location.search : '',
        viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '',
        locale: lang,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 140) : '',
      };
      const result = await supportService.createTicket({
        category,
        priority,
        subject,
        body,
        courseId: selectedCourseId || null,
        platform: 'web',
        appContext,
      });
      setCreatedReceipt(result);
      setSubject('');
      setBody('');
      setFieldErrors({});
      void loadMyTickets();
    } catch (err) {
      setSubmitError(supportErrorMessage(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTicketId) return;
    const clean = replyBody.trim();
    if (clean.length < SUPPORT_REPLY_MIN) {
      setReplyError(t('help.replyTooShort'));
      return;
    }
    setReplying(true);
    setReplyError(null);
    try {
      await supportService.replyMyTicket(activeTicketId, clean);
      setReplyBody('');
      await Promise.all([openThread(activeTicketId), loadMyTickets()]);
    } catch (err) {
      setReplyError(supportErrorMessage(err, lang));
    } finally {
      setReplying(false);
    }
  };

  const jumpToNewTicket = (presetCategory?: SupportCategory, presetSubject?: string) => {
    if (presetCategory) setCategory(presetCategory);
    if (presetSubject) setSubject(presetSubject);
    setCreatedReceipt(null);
    setSubmitError(null);
    setTab('new_ticket');
  };

  const showStandaloneTopBar = !session?.user || isDemoMode;

  return (
    <div className="learning-page max-w-[68rem]! space-y-6">
      {showStandaloneTopBar && (
        <header className="flex items-center justify-between gap-2 border-b border-hairline pb-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {onBack && (
              <Button
                variant="outline"
                size="sm"
                onClick={onBack}
                aria-label={t('help.back')}
                className="shrink-0 px-2.5 sm:px-3.5"
                leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
              >
                <span className="hidden sm:inline">{t('help.back')}</span>
              </Button>
            )}
            <div className="min-w-0 overflow-hidden">
              <BilimYolLogo variant="auto" size="sm" showSubtitle={false} />
            </div>
          </div>
          {!session?.user && onOpenLogin && (
            <Button variant="primary" size="sm" onClick={onOpenLogin} className="shrink-0">
              {t('help.login')}
            </Button>
          )}
        </header>
      )}

      {/* Hero Search Banner */}
      <section className="edtech-card fade-up relative overflow-hidden p-5 sm:p-8">
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="highlight inline-flex items-center gap-1.5">
              <LifeBuoy aria-hidden="true" className="size-3.5" />
              {t('help.eyebrow')}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('my_tickets')}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1.5 text-xs font-bold text-brand-dark transition-colors hover:bg-brand/15 dark:text-brand"
              >
                <span className="size-2 rounded-full bg-brand" />
                {t('help.newReplies', { count: unreadCount })}
              </button>
            )}
          </div>

          <h1 className="heading text-2xl font-extrabold tracking-tight sm:text-4xl">
            {t('help.heroHeadingStart')}{' '}
            <span className="heading-accent">{t('help.heroHeadingAccent')}</span>
          </h1>

          <p className="text-sm leading-relaxed text-slatefine sm:text-base">{t('help.intro')}</p>

          {/* Live FAQ Search */}
          <div className="relative pt-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-[calc(50%+2px)] size-4 -translate-y-1/2 text-slatefine"
            />
            <input
              id={searchFieldId}
              name="faqSearch"
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (tab !== 'faq') setTab('faq');
              }}
              placeholder={t('help.searchPlaceholder')}
              aria-label={t('help.searchAria')}
              className={`min-h-12 w-full rounded-2xl border border-hairline bg-canvas pl-11 text-sm font-medium text-ink shadow-xs outline-none transition-all placeholder:text-slatefine focus:border-brand focus:ring-2 focus:ring-brand/20 sm:pr-16 ${
                search ? 'pr-12' : 'pr-4'
              }`}
            />
            {search ? (
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => setSearch('')}
                className="absolute right-1.5 top-[calc(50%+2px)] grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-xl text-slatefine hover:bg-sand hover:text-ink"
              >
                <X className="size-4" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-3.5 top-[calc(50%+2px)] hidden -translate-y-1/2 rounded-lg border border-hairline bg-paper px-2 py-0.5 font-mono text-[11px] font-semibold text-slatefine sm:inline-block">
                /
              </kbd>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs font-semibold text-slatefine">
            <span className="inline-flex items-center gap-1.5">
              <Clock aria-hidden="true" className="size-3.5 text-brand" />
              {t('help.responseTime')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck aria-hidden="true" className="size-3.5 text-emerald-500" />
              {t('help.languagesNote')}
            </span>
          </div>
        </div>
      </section>

      {/* 3 Quick Support Channels */}
      <section aria-label={t('help.channelsAria')} className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => jumpToNewTicket()}
          className="edtech-card edtech-card-hover fade-up stagger-1 flex cursor-pointer items-start gap-3.5 p-4 text-left"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/12 text-brand">
            <MessageSquarePlus aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-extrabold text-ink">
              {t('help.submitTicketTitle')}
            </p>
            <p className="text-xs leading-relaxed text-slatefine">
              {t('help.submitTicketDesc')}
            </p>
          </div>
        </button>

        {onOpenAiTutor && session?.user ? (
          <button
            type="button"
            onClick={onOpenAiTutor}
            className="edtech-card edtech-card-hover fade-up stagger-2 flex cursor-pointer items-start gap-3.5 p-4 text-left"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Bot aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-extrabold text-ink">
                {t('help.askAiTitle')}
              </p>
              <p className="text-xs leading-relaxed text-slatefine">
                {t('help.askAiDesc')}
              </p>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setTab('faq');
              setFaqCategory('learning');
            }}
            className="edtech-card edtech-card-hover fade-up stagger-2 flex cursor-pointer items-start gap-3.5 p-4 text-left"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Sparkles aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-extrabold text-ink">
                {t('help.lessonGuideTitle')}
              </p>
              <p className="text-xs leading-relaxed text-slatefine">
                {t('help.lessonGuideDesc')}
              </p>
            </div>
          </button>
        )}

        <a
          href={CREATOR_TELEGRAM_URL}
          target="_blank"
          rel="noreferrer"
          className="edtech-card edtech-card-hover fade-up stagger-3 flex items-start gap-3.5 p-4 text-left"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
            <ExternalLink aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-extrabold text-ink">Telegram Support</p>
            <p className="text-xs leading-relaxed text-slatefine">
              {t('help.telegramDesc')}
            </p>
          </div>
        </a>
      </section>

      {/* Main Segmented Tabs */}
      <div
        role="tablist"
        aria-label={t('help.tabsAria')}
        className="flex flex-wrap gap-2 border-b border-hairline pb-3"
      >
        {(
          [
            {
              id: 'faq' as const,
              icon: Search,
              label: t('help.tabFaq'),
              count: filteredFaq.length,
            },
            {
              id: 'new_ticket' as const,
              icon: MessageSquarePlus,
              label: t('help.tabNewTicket'),
            },
            {
              id: 'my_tickets' as const,
              icon: Inbox,
              label: t('help.tabMyTickets'),
              count: isAuthenticated ? tickets.length : undefined,
              badgeUnread: unreadCount > 0 ? unreadCount : undefined,
            },
          ] as Array<{
            id: HelpTab;
            icon: typeof Search;
            label: string;
            count?: number;
            badgeUnread?: number;
          }>
        ).map(({ id, icon: Icon, label, count, badgeUnread }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              data-testid={`support-tab-${id}`}
              onClick={() => {
                setTab(id);
                if (id === 'my_tickets' && isAuthenticated && tickets.length === 0 && !ticketsLoading) {
                  void loadMyTickets();
                }
              }}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition-all ${
                active
                  ? 'border-[#4539a1] bg-[#4539a1] text-white shadow-sm dark:border-[#6366f1] dark:bg-[#4f46e5] dark:text-white'
                  : 'border-hairline bg-paper text-graphite hover:border-brand/40 hover:text-ink'
              }`}
            >
              <Icon aria-hidden="true" className="size-4" />
              <span>{label}</span>
              {badgeUnread ? (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-extrabold text-white">
                  {badgeUnread}
                </span>
              ) : count !== undefined ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-sand text-slatefine'
                  }`}
                >
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SEARCHABLE FAQ */}
      {tab === 'faq' && (
        <section className="space-y-4" aria-label="FAQ">
          <div className="flex flex-wrap gap-2">
            {FAQ_CATEGORIES.map((cat) => {
              const selected = faqCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFaqCategory(cat.id)}
                  className={`min-h-11 cursor-pointer rounded-full border px-3.5 py-2 text-xs font-bold transition-colors ${
                    selected
                      ? 'border-brand bg-brand/12 text-brand-dark dark:text-brand'
                      : 'border-hairline bg-paper text-slatefine hover:border-brand/30 hover:text-ink'
                  }`}
                >
                  {cat[lang]}
                </button>
              );
            })}
          </div>

          {filteredFaq.length === 0 ? (
            <Card className="space-y-4 text-center" padding="lg">
              <SectionState
                title={t('help.faqEmptyTitle')}
                description={t('help.faqEmptyDesc')}
              />
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => { setSearch(''); setFaqCategory('all'); }}>
                  {t('help.resetFilters')}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => jumpToNewTicket('other', search.trim().slice(0, 120))}
                >
                  {t('help.askSupport')}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {filteredFaq.map((item) => {
                const isOpen = openFaqId === item.id;
                const question = lang === 'ru' ? item.qRu : lang === 'en' ? item.qEn : item.qUz;
                const answer = lang === 'ru' ? item.aRu : lang === 'en' ? item.aEn : item.aUz;
                const catMeta = FAQ_CATEGORIES.find((c) => c.id === item.category);
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border bg-paper transition-all ${
                      isOpen ? 'border-brand/40 shadow-sm' : 'border-hairline hover:border-brand/25'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 p-4 text-left sm:p-5"
                    >
                      <div className="min-w-0 space-y-1">
                        {catMeta && (
                          <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-brand-dark dark:text-brand">
                            {catMeta[lang]}
                          </span>
                        )}
                        <p className="text-sm font-extrabold text-ink sm:text-[15px]">{question}</p>
                      </div>
                      <ChevronDown
                        aria-hidden="true"
                        className={`size-5 shrink-0 text-slatefine transition-transform ${
                          isOpen ? 'rotate-180 text-brand' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-hairline/70 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
                        <p className="text-sm leading-relaxed text-graphite">{answer}</p>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hairline/60 pt-3">
                          <span className="text-xs font-medium text-slatefine">
                            {helpfulIds[item.id] ? t('help.thanksFeedback') : t('help.wasHelpful')}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {!helpfulIds[item.id] && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setHelpfulIds((prev) => ({ ...prev, [item.id]: true }))}
                              >
                                {t('help.yesHelpful')}
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                jumpToNewTicket(
                                  item.category === 'account'
                                    ? 'account_access'
                                    : item.category === 'technical'
                                    ? 'technical'
                                    : item.category === 'billing'
                                    ? 'billing'
                                    : 'lesson_content',
                                  question.slice(0, 120),
                                )
                              }
                            >
                              {t('help.stillNeedHelp')}
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: CREATE TICKET */}
      {tab === 'new_ticket' && (
        <section className="space-y-4" aria-label={t('help.ticketFormAria')}>
          {!isAuthenticated ? (
            <Card className="space-y-4 text-center" padding="lg">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand/12 text-brand">
                <Ticket aria-hidden="true" className="size-6" />
              </div>
              <h2 className="heading text-xl font-extrabold">
                {t('help.signInToSubmitTitle')}
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slatefine">
                {t('help.signInToSubmitDesc')}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {onOpenLogin && (
                  <Button variant="primary" onClick={onOpenLogin}>
                    {t('help.login')}
                  </Button>
                )}
                {onOpenRegister && (
                  <Button variant="outline" onClick={onOpenRegister}>
                    {t('help.register')}
                  </Button>
                )}
                <a
                  href={CREATOR_TELEGRAM_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-paper px-4 text-sm font-bold text-ink hover:border-brand/40"
                >
                  Telegram @pirimovuktam
                  <ExternalLink className="size-4" />
                </a>
              </div>
            </Card>
          ) : createdReceipt ? (
            <Card className="space-y-4" padding="lg" data-testid="support-ticket-receipt">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 aria-hidden="true" className="size-6" />
                </span>
                <div className="space-y-1">
                  <Badge variant="emerald" size="sm">
                    {createdReceipt.ticket_code}
                  </Badge>
                  <h2 className="heading text-xl font-extrabold">
                    {t('help.ticketReceivedTitle')}
                  </h2>
                  <p className="text-sm leading-relaxed text-slatefine">
                    {t('help.ticketReceivedDesc')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  variant="primary"
                  onClick={() => {
                    setTab('my_tickets');
                    void openThread(createdReceipt.id);
                  }}
                >
                  {t('help.openTicket')}
                </Button>
                <Button variant="outline" onClick={() => setCreatedReceipt(null)}>
                  {t('help.submitAnother')}
                </Button>
              </div>
            </Card>
          ) : (
            <Card padding="lg">
              <form onSubmit={handleCreateTicket} className="space-y-5" noValidate>
                <div className="space-y-1">
                  <h2 className="heading text-lg font-extrabold">
                    {t('help.newTicketTitle')}
                  </h2>
                  <p className="text-xs text-slatefine">
                    {t('help.newTicketDesc')}
                  </p>
                </div>

                {/* Category Grid */}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-bold uppercase tracking-wider text-slatefine">
                    {t('help.categoryLabel')}
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {SUPPORT_CATEGORIES.map((cat) => {
                      const meta = SUPPORT_CATEGORY_META[cat];
                      const active = category === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-brand bg-brand/10 ring-1 ring-brand/30'
                              : 'border-hairline bg-canvas hover:border-brand/30'
                          }`}
                        >
                          <p className={`text-sm font-bold ${active ? 'text-brand-dark dark:text-brand' : 'text-ink'}`}>
                            {meta[lang]}
                          </p>
                          <p className="mt-0.5 text-xs leading-snug text-slatefine">
                            {lang === 'ru' ? meta.hintRu : lang === 'en' ? meta.hintEn : meta.hintUz}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Priority & Optional Course */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold uppercase tracking-wider text-slatefine">
                      {t('help.priorityLabel')}
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {SUPPORT_PRIORITIES.map((p) => {
                        const active = priority === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPriority(p)}
                            className={`min-h-11 cursor-pointer rounded-xl border px-2 text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#4539a1] bg-[#4539a1] text-white dark:border-[#6366f1] dark:bg-[#4f46e5] dark:text-white'
                                : 'border-hairline bg-canvas text-graphite hover:border-brand/35'
                            }`}
                          >
                            {SUPPORT_PRIORITY_META[p][lang]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={courseFieldId}
                      className="block text-xs font-bold uppercase tracking-wider text-slatefine"
                    >
                      {t('help.subjectOptionalLabel')}
                    </label>
                    <select
                      id={courseFieldId}
                      name="courseId"
                      value={selectedCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm font-medium text-ink outline-none focus:border-brand"
                    >
                      <option value="">
                        {t('help.noSubjectOption')}
                      </option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {getLocalizedCourseTitle(c, t)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Subject */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={subjectFieldId} className="text-xs font-bold uppercase tracking-wider text-slatefine">
                      {t('help.topicLabel')}
                    </label>
                    <span className="font-mono text-[11px] text-slatefine">
                      {subject.trim().length}/{SUPPORT_SUBJECT_MAX}
                    </span>
                  </div>
                  <input
                    id={subjectFieldId}
                    name="subject"
                    type="text"
                    maxLength={SUPPORT_SUBJECT_MAX}
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      if (fieldErrors.subject) setFieldErrors((prev) => ({ ...prev, subject: undefined }));
                    }}
                    placeholder={t('help.topicPlaceholder')}
                    className="min-h-11 w-full rounded-xl border border-hairline bg-canvas px-3.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                  />
                  {fieldErrors.subject && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {fieldErrors.subject}
                    </p>
                  )}
                </div>

                {/* Body */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={bodyFieldId} className="text-xs font-bold uppercase tracking-wider text-slatefine">
                      {t('help.detailsLabel')}
                    </label>
                    <span className="font-mono text-[11px] text-slatefine">
                      {body.trim().length}/{SUPPORT_BODY_MAX}
                    </span>
                  </div>
                  <textarea
                    id={bodyFieldId}
                    name="body"
                    rows={5}
                    maxLength={SUPPORT_BODY_MAX}
                    value={body}
                    onChange={(e) => {
                      setBody(e.target.value);
                      if (fieldErrors.body) setFieldErrors((prev) => ({ ...prev, body: undefined }));
                    }}
                    placeholder={t('help.detailsPlaceholder')}
                    className="w-full resize-y rounded-xl border border-hairline bg-canvas p-3.5 text-sm leading-relaxed text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                  />
                  {fieldErrors.body && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {fieldErrors.body}
                    </p>
                  )}
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
                  >
                    {submitError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
                  <p className="text-xs text-slatefine">
                    {t('help.contextAutoNote')}
                  </p>
                  <Button
                    type="submit"
                    variant="primary"
                    isLoading={submitting}
                    leftIcon={<Send aria-hidden="true" className="size-4" />}
                  >
                    {t('help.sendTicket')}
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </section>
      )}

      {/* TAB 3: MY TICKETS & LIVE THREAD */}
      {tab === 'my_tickets' && (
        <section className="space-y-4" aria-label={t('help.myTicketsAria')}>
          {!isAuthenticated ? (
            <Card className="space-y-4 text-center" padding="lg">
              <SectionState
                title={t('help.signInToViewTitle')}
                description={t('help.signInToViewDesc')}
              />
              {onOpenLogin && (
                <div className="flex justify-center">
                  <Button variant="primary" onClick={onOpenLogin}>
                    {t('help.login')}
                  </Button>
                </div>
              )}
            </Card>
          ) : ticketsLoading && tickets.length === 0 ? (
            <Card padding="lg">
              <SectionState kind="loading" title={t('common.loading')} />
            </Card>
          ) : ticketsError ? (
            <Card padding="lg">
              <SectionState
                kind="error"
                title={t('help.ticketsLoadFailed')}
                description={ticketsError}
                onRetry={() => void loadMyTickets()}
              />
            </Card>
          ) : tickets.length === 0 ? (
            <Card className="space-y-4 text-center" padding="lg">
              <SectionState
                title={t('help.noTicketsTitle')}
                description={t('help.noTicketsDesc')}
              />
              <div className="flex justify-center">
                <Button variant="primary" onClick={() => jumpToNewTicket()}>
                  {t('help.createFirstTicket')}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
              {/* Ticket list */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-slatefine">
                    {t('help.totalCount', { count: tickets.length })}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadMyTickets()}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold text-brand-dark hover:bg-brand/10 dark:text-brand"
                  >
                    <RefreshCw className={`size-3.5 ${ticketsLoading ? 'animate-spin' : ''}`} />
                    {t('help.refresh')}
                  </button>
                </div>
                {tickets.map((item) => {
                  const selected = activeTicketId === item.id;
                  const statusMeta = SUPPORT_STATUS_META[item.status];
                  const catMeta = SUPPORT_CATEGORY_META[item.category];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void openThread(item.id)}
                      className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-all ${
                        selected
                          ? 'border-brand bg-brand/6 ring-1 ring-brand/25'
                          : 'border-hairline bg-paper hover:border-brand/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slatefine">
                          {item.user_has_unread && <span className="size-2 rounded-full bg-brand" />}
                          {item.ticket_code}
                        </span>
                        <Badge variant={statusMeta.badgeVariant} size="sm">
                          {statusMeta[lang]}
                        </Badge>
                      </div>
                      <p className="mt-1.5 line-clamp-1 text-sm font-extrabold text-ink">{item.subject}</p>
                      {item.last_message_preview && (
                        <p className="mt-1 line-clamp-2 text-xs text-slatefine">{item.last_message_preview}</p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-slatefine">
                        <span>{catMeta[lang]}</span>
                        <span>{formatShortDateTime(item.last_message_at, lang)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Ticket conversation thread */}
              <Card padding="lg" className="min-h-[22rem]">
                {!activeTicketId ? (
                  <div className="grid h-full place-items-center py-10 text-center">
                    <div className="max-w-xs space-y-2">
                      <Inbox aria-hidden="true" className="mx-auto size-8 text-slatefine" />
                      <p className="text-sm font-bold text-ink">
                        {t('help.selectTicketTitle')}
                      </p>
                      <p className="text-xs text-slatefine">
                        {t('help.selectTicketDesc')}
                      </p>
                    </div>
                  </div>
                ) : threadLoading ? (
                  <SectionState kind="loading" title={t('common.loading')} />
                ) : threadError || !thread ? (
                  <SectionState
                    kind="error"
                    title={t('help.threadLoadFailed')}
                    description={threadError ?? undefined}
                    onRetry={() => void openThread(activeTicketId)}
                  />
                ) : (
                  <div className="flex h-full flex-col gap-4">
                    <header className="flex flex-wrap items-start justify-between gap-2 border-b border-hairline pb-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slatefine">
                            {thread.ticket.ticket_code}
                          </span>
                          <Badge variant={SUPPORT_STATUS_META[thread.ticket.status].badgeVariant} size="sm">
                            {SUPPORT_STATUS_META[thread.ticket.status][lang]}
                          </Badge>
                        </div>
                        <h3 className="heading text-base font-extrabold text-ink">
                          {thread.ticket.subject}
                        </h3>
                      </div>
                      <span className="text-xs font-medium text-slatefine">
                        {formatShortDateTime(thread.ticket.created_at, lang)}
                      </span>
                    </header>

                    <div ref={chatScrollRef} className="max-h-[26rem] flex-1 space-y-3 overflow-y-auto pr-1">
                      {thread.messages.map((msg) => {
                        const isStaff = msg.sender_role === 'staff';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isStaff ? 'items-start' : 'items-end'}`}
                          >
                            <div
                              className={`max-w-[88%] rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                                isStaff
                                  ? 'border-brand/25 bg-brand/8 text-ink'
                                  : 'border-hairline bg-canvas text-ink'
                              }`}
                            >
                              <div className="mb-1 flex items-center gap-2 text-[11px] font-bold">
                                <span className={isStaff ? 'text-brand-dark dark:text-brand' : 'text-slatefine'}>
                                  {isStaff ? msg.sender_name : t('help.you')}
                                </span>
                                <span className="font-normal text-slatefine">
                                  · {formatShortDateTime(msg.created_at, lang)}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {thread.ticket.status === 'closed' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-4 py-3 text-xs text-slatefine">
                        <span>
                          {t('help.ticketClosedNotice')}
                        </span>
                        <Button variant="outline" size="sm" onClick={() => jumpToNewTicket(thread.ticket.category)}>
                          {t('help.openNewTicket')}
                        </Button>
                      </div>
                    ) : (
                      <form onSubmit={handleReply} className="space-y-2 border-t border-hairline pt-3">
                        <label htmlFor={replyFieldId} className="sr-only">
                          {t('help.replyLabel')}
                        </label>
                        <textarea
                          id={replyFieldId}
                          name="replyBody"
                          rows={2}
                          value={replyBody}
                          onChange={(e) => {
                            setReplyBody(e.target.value);
                            if (replyError) setReplyError(null);
                          }}
                          placeholder={t('help.replyPlaceholder')}
                          className="w-full resize-none rounded-xl border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                        />
                        {replyError && (
                          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            {replyError}
                          </p>
                        )}
                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            size="sm"
                            variant="primary"
                            isLoading={replying}
                            leftIcon={<Send aria-hidden="true" className="size-3.5" />}
                          >
                            {t('help.sendReply')}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </Card>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
