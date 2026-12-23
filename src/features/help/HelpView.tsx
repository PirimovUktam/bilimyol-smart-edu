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
import { useTranslation } from '@/core/locales/useTranslation';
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

function formatShortDateTime(iso: string, lang: 'uz' | 'ru'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'uz-UZ', {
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
  const lang: 'uz' | 'ru' = language === 'ru' ? 'ru' : 'uz';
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
      setReplyError(
        lang === 'ru'
          ? 'Введите ответ (минимум 2 символа).'
          : 'Javob matnini kiriting (kamida 2 ta belgi).',
      );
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
                aria-label={lang === 'ru' ? 'Назад' : 'Orqaga'}
                className="shrink-0 px-2.5 sm:px-3.5"
                leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
              >
                <span className="hidden sm:inline">{lang === 'ru' ? 'Назад' : 'Orqaga'}</span>
              </Button>
            )}
            <div className="min-w-0 overflow-hidden">
              <BilimYolLogo variant="auto" size="sm" showSubtitle={false} />
            </div>
          </div>
          {!session?.user && onOpenLogin && (
            <Button variant="primary" size="sm" onClick={onOpenLogin} className="shrink-0">
              {lang === 'ru' ? 'Войти' : 'Kiriş'}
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
                {lang === 'ru'
                  ? `Новых ответов: ${unreadCount}`
                  : `Yangi javoblar: ${unreadCount}`}
              </button>
            )}
          </div>

          <h1 className="heading text-2xl font-extrabold tracking-tight sm:text-4xl">
            {lang === 'ru' ? (
              <>
                Как мы можем <span className="heading-accent">вам помочь?</span>
              </>
            ) : (
              <>
                Qanday yordam <span className="heading-accent">bera olamiz?</span>
              </>
            )}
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
              placeholder={
                lang === 'ru'
                  ? 'Поиск: лаб, пароль, TYS…'
                  : 'Qidiriş: lab, parol, TYS…'
              }
              aria-label={lang === 'ru' ? 'Поиск по центру помощи' : 'Yordam markazidan qidiriş'}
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
              {lang === 'ru' ? 'Среднее время ответа: 2–4 часа' : 'Örtaça javob vaqti: 2–4 soat'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck aria-hidden="true" className="size-3.5 text-emerald-500" />
              {lang === 'ru' ? 'Поддержка на узбекском и русском' : 'Özbek va rus tillarida yordam'}
            </span>
          </div>
        </div>
      </section>

      {/* 3 Quick Support Channels */}
      <section aria-label={lang === 'ru' ? 'Способы связи' : 'Tezkor yordam kanallari'} className="grid gap-3 sm:grid-cols-3">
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
              {lang === 'ru' ? 'Отправить обращение' : 'Murojaat yuboriş'}
            </p>
            <p className="text-xs leading-relaxed text-slatefine">
              {lang === 'ru'
                ? 'Опишите проблему и отслеживайте статус ответа прямо в платформе.'
                : 'Muammoni yozing va javob holatini platformaning özida kuzating.'}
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
                {lang === 'ru' ? 'Спросить Yölçi AI' : 'Yölçi AI ustoz'}
              </p>
              <p className="text-xs leading-relaxed text-slatefine">
                {lang === 'ru'
                  ? 'Мгновенная помощь по формулам, задачам и правилам уроков.'
                  : 'Formula, masala va dars qoidalari böyiça tezkor AI tahlil.'}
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
                {lang === 'ru' ? 'Руководство по урокам' : 'Darslar qöllanmasi'}
              </p>
              <p className="text-xs leading-relaxed text-slatefine">
                {lang === 'ru'
                  ? 'Виртуальные лаборатории, SRS-карточки и динамические задания.'
                  : 'Virtual laboratoriyalar, SRS kartalar va dinamik topşiriqlar.'}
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
              {lang === 'ru'
                ? 'Срочные вопросы и B2B-подключение напрямую в @pirimovuktam.'
                : 'Şoşilinç savollar va B2B ulaniş uçun töğridan-töğri @pirimovuktam.'}
            </p>
          </div>
        </a>
      </section>

      {/* Main Segmented Tabs */}
      <div
        role="tablist"
        aria-label={lang === 'ru' ? 'Разделы центра помощи' : 'Yordam bölimlari'}
        className="flex flex-wrap gap-2 border-b border-hairline pb-3"
      >
        {(
          [
            {
              id: 'faq' as const,
              icon: Search,
              label: lang === 'ru' ? 'Частые вопросы (FAQ)' : 'Köp söraladigan savollar',
              count: filteredFaq.length,
            },
            {
              id: 'new_ticket' as const,
              icon: MessageSquarePlus,
              label: lang === 'ru' ? 'Новое обращение' : 'Murojaat yuboriş',
            },
            {
              id: 'my_tickets' as const,
              icon: Inbox,
              label: lang === 'ru' ? 'Мои обращения' : 'Mening murojaatlarim',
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
                  {lang === 'ru' ? cat.ru : cat.uz}
                </button>
              );
            })}
          </div>

          {filteredFaq.length === 0 ? (
            <Card className="space-y-4 text-center" padding="lg">
              <SectionState
                title={
                  lang === 'ru'
                    ? 'По вашему запросу ничего не найдено'
                    : 'Sörovingiz böyiça savol topilmadi'
                }
                description={
                  lang === 'ru'
                    ? 'Попробуйте другие слова или отправьте нам обращение — мы обязательно поможем.'
                    : 'Boşqa kalit söz bilan qidiring yoki murojaat yuboring — jamoamiz albatta yordam beradi.'
                }
              />
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => { setSearch(''); setFaqCategory('all'); }}>
                  {lang === 'ru' ? 'Сбросить фильтры' : 'Filtrni tozalaş'}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => jumpToNewTicket('other', search.trim().slice(0, 120))}
                >
                  {lang === 'ru' ? 'Задать вопрос поддержке' : 'Murojaat yuboriş'}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {filteredFaq.map((item) => {
                const isOpen = openFaqId === item.id;
                const question = lang === 'ru' ? item.qRu : item.qUz;
                const answer = lang === 'ru' ? item.aRu : item.aUz;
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
                            {lang === 'ru' ? catMeta.ru : catMeta.uz}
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
                            {helpfulIds[item.id]
                              ? lang === 'ru'
                                ? 'Спасибо за отзыв!'
                                : 'Fikringiz uçun rahmat!'
                              : lang === 'ru'
                              ? 'Ответ помог?'
                              : 'Bu javob foydali böldimi?'}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {!helpfulIds[item.id] && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setHelpfulIds((prev) => ({ ...prev, [item.id]: true }))}
                              >
                                {lang === 'ru' ? 'Да, помогло' : 'Ha, foydali böldi'}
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
                              {lang === 'ru' ? 'Всё ещё нужна помощь' : 'Murojaat yoziş'}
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
        <section className="space-y-4" aria-label={lang === 'ru' ? 'Форма обращения' : 'Murojaat formasi'}>
          {!isAuthenticated ? (
            <Card className="space-y-4 text-center" padding="lg">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand/12 text-brand">
                <Ticket aria-hidden="true" className="size-6" />
              </div>
              <h2 className="heading text-xl font-extrabold">
                {lang === 'ru'
                  ? 'Войдите, чтобы отправить обращение'
                  : 'Murojaat yuboriş uçun hisobingizga kiring'}
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slatefine">
                {lang === 'ru'
                  ? 'После входа вы сможете отправлять обращения и видеть ответы команды поддержки в личном кабинете.'
                  : 'Hisobga kirganingizdan söng murojaat yuborişingiz va yordam jamoasi javoblarini şaxsiy kabinetda kuzatişingiz mumkin.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {onOpenLogin && (
                  <Button variant="primary" onClick={onOpenLogin}>
                    {lang === 'ru' ? 'Войти' : 'Kiriş'}
                  </Button>
                )}
                {onOpenRegister && (
                  <Button variant="outline" onClick={onOpenRegister}>
                    {lang === 'ru' ? 'Регистрация' : 'Röyxatdan ötiş'}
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
                    {lang === 'ru' ? 'Обращение принято!' : 'Murojaatingiz qabul qilindi!'}
                  </h2>
                  <p className="text-sm leading-relaxed text-slatefine">
                    {lang === 'ru'
                      ? 'Команда BilimYöl уже получила ваше сообщение. Ответ появится в разделе «Мои обращения».'
                      : 'BilimYöl yordam jamoasi xabaringizni oldi. Javob «Mening murojaatlarim» bölimida körinadi.'}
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
                  {lang === 'ru' ? 'Открыть обращение' : 'Murojaatni köriş'}
                </Button>
                <Button variant="outline" onClick={() => setCreatedReceipt(null)}>
                  {lang === 'ru' ? 'Отправить ещё одно' : 'Yana murojaat yuboriş'}
                </Button>
              </div>
            </Card>
          ) : (
            <Card padding="lg">
              <form onSubmit={handleCreateTicket} className="space-y-5" noValidate>
                <div className="space-y-1">
                  <h2 className="heading text-lg font-extrabold">
                    {lang === 'ru' ? 'Новое обращение в поддержку' : 'Yordam xizmatiga yangi murojaat'}
                  </h2>
                  <p className="text-xs text-slatefine">
                    {lang === 'ru'
                      ? 'Выберите тему и подробно опишите ситуацию — так мы поможем быстрее.'
                      : 'Yönalişni tanlang va vaziyatni aniq yozing — bu yordam berişni tezlaştiradi.'}
                  </p>
                </div>

                {/* Category Grid */}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-bold uppercase tracking-wider text-slatefine">
                    {lang === 'ru' ? 'Категория' : 'Kategoriya'}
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
                            {lang === 'ru' ? meta.ru : meta.uz}
                          </p>
                          <p className="mt-0.5 text-xs leading-snug text-slatefine">
                            {lang === 'ru' ? meta.hintRu : meta.hintUz}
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
                      {lang === 'ru' ? 'Приоритет' : 'Muhimlik darajasi'}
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
                            {lang === 'ru' ? SUPPORT_PRIORITY_META[p].ru : SUPPORT_PRIORITY_META[p].uz}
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
                      {lang === 'ru' ? 'Предмет (необязательно)' : 'Fan (ixtiyoriy)'}
                    </label>
                    <select
                      id={courseFieldId}
                      name="courseId"
                      value={selectedCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm font-medium text-ink outline-none focus:border-brand"
                    >
                      <option value="">
                        {lang === 'ru' ? 'Не связано с предметом' : 'Muayyan fanga boğliq emas'}
                      </option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Subject */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={subjectFieldId} className="text-xs font-bold uppercase tracking-wider text-slatefine">
                      {lang === 'ru' ? 'Тема обращения' : 'Murojaat mavzusi'}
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
                    placeholder={
                      lang === 'ru'
                        ? 'Например: Не открывается виртуальная лаборатория по физике'
                        : 'Masalan: Fizika 4-darsdagi virtual laboratoriya yuklanmayapti'
                    }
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
                      {lang === 'ru' ? 'Подробное описание' : 'Batafsil izoh'}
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
                    placeholder={
                      lang === 'ru'
                        ? 'Опишите, что произошло, на каком шаге или экране, и что вы ожидали увидеть…'
                        : 'Nima sodir bölganini, qaysi dars yoki qadamda xato çiqqanini batafsil yozing…'
                    }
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
                    {lang === 'ru'
                      ? 'Технический контекст (язык и размер экрана) прикрепится автоматически.'
                      : 'Texnik kontekst (til va ekran ölçami) yordamni tezlaştiriş uçun avtomatik qöşiladi.'}
                  </p>
                  <Button
                    type="submit"
                    variant="primary"
                    isLoading={submitting}
                    leftIcon={<Send aria-hidden="true" className="size-4" />}
                  >
                    {lang === 'ru' ? 'Отправить обращение' : 'Murojaatni yuboriş'}
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </section>
      )}

      {/* TAB 3: MY TICKETS & LIVE THREAD */}
      {tab === 'my_tickets' && (
        <section className="space-y-4" aria-label={lang === 'ru' ? 'Мои обращения' : 'Mening murojaatlarim'}>
          {!isAuthenticated ? (
            <Card className="space-y-4 text-center" padding="lg">
              <SectionState
                title={lang === 'ru' ? 'Войдите для просмотра обращений' : 'Murojaatlarni köriş uçun kiring'}
                description={
                  lang === 'ru'
                    ? 'История ваших обращений привязана к вашему аккаунту.'
                    : 'Murojaatlar tarixi sizning şaxsiy hisobingizga biriktirilgan.'
                }
              />
              {onOpenLogin && (
                <div className="flex justify-center">
                  <Button variant="primary" onClick={onOpenLogin}>
                    {lang === 'ru' ? 'Войти' : 'Kiriş'}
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
                title={lang === 'ru' ? 'Не удалось загрузить обращения' : 'Murojaatlarni yuklab bölmadi'}
                description={ticketsError}
                onRetry={() => void loadMyTickets()}
              />
            </Card>
          ) : tickets.length === 0 ? (
            <Card className="space-y-4 text-center" padding="lg">
              <SectionState
                title={lang === 'ru' ? 'У вас пока нет обращений' : 'Hozirça murojaatlaringiz yöq'}
                description={
                  lang === 'ru'
                    ? 'Если возник вопрос или техническая ошибка, отправьте обращение — мы ответим здесь.'
                    : 'Savolingiz yoki texnik muammo bölsa, murojaat yuboring — javobni şu yerda olasiz.'
                }
              />
              <div className="flex justify-center">
                <Button variant="primary" onClick={() => jumpToNewTicket()}>
                  {lang === 'ru' ? 'Создать обращение' : 'Birinçi murojaatni yuboriş'}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
              {/* Ticket list */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-slatefine">
                    {lang === 'ru' ? `Всего: ${tickets.length}` : `Jami: ${tickets.length}`}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadMyTickets()}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold text-brand-dark hover:bg-brand/10 dark:text-brand"
                  >
                    <RefreshCw className={`size-3.5 ${ticketsLoading ? 'animate-spin' : ''}`} />
                    {lang === 'ru' ? 'Обновить' : 'Yangilaş'}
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
                          {lang === 'ru' ? statusMeta.ru : statusMeta.uz}
                        </Badge>
                      </div>
                      <p className="mt-1.5 line-clamp-1 text-sm font-extrabold text-ink">{item.subject}</p>
                      {item.last_message_preview && (
                        <p className="mt-1 line-clamp-2 text-xs text-slatefine">{item.last_message_preview}</p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-slatefine">
                        <span>{lang === 'ru' ? catMeta.ru : catMeta.uz}</span>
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
                        {lang === 'ru' ? 'Выберите обращение' : 'Murojaatni tanlang'}
                      </p>
                      <p className="text-xs text-slatefine">
                        {lang === 'ru'
                          ? 'Нажмите на обращение слева, чтобы увидеть переписку и ответ поддержки.'
                          : 'Yozişma tarixi va yordam jamoasi javobini köriş uçun çap tomondan murojaatni bosing.'}
                      </p>
                    </div>
                  </div>
                ) : threadLoading ? (
                  <SectionState kind="loading" title={t('common.loading')} />
                ) : threadError || !thread ? (
                  <SectionState
                    kind="error"
                    title={lang === 'ru' ? 'Не удалось открыть переписку' : 'Yozişmani oçib bölmadi'}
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
                            {lang === 'ru'
                              ? SUPPORT_STATUS_META[thread.ticket.status].ru
                              : SUPPORT_STATUS_META[thread.ticket.status].uz}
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
                                  {isStaff ? msg.sender_name : lang === 'ru' ? 'Вы' : 'Siz'}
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
                          {lang === 'ru'
                            ? 'Это обращение закрыто.'
                            : 'Bu murojaat yopilgan.'}
                        </span>
                        <Button variant="outline" size="sm" onClick={() => jumpToNewTicket(thread.ticket.category)}>
                          {lang === 'ru' ? 'Открыть новое обращение' : 'Yangi murojaat oçiş'}
                        </Button>
                      </div>
                    ) : (
                      <form onSubmit={handleReply} className="space-y-2 border-t border-hairline pt-3">
                        <label htmlFor={replyFieldId} className="sr-only">
                          {lang === 'ru' ? 'Текст ответа' : 'Javob matni'}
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
                          placeholder={
                            lang === 'ru'
                              ? 'Допишите уточнение или ответ…'
                              : 'Qöşimça ma’lumot yoki javob yozing…'
                          }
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
                            {lang === 'ru' ? 'Отправить' : 'Yuboriş'}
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
