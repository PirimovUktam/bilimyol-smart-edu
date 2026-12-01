import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  Sparkles,
  ArrowRight,
  Play,
  Users,
  Target,
  Layers,
  ShieldCheck,
  Terminal,
  Globe,
  Zap,
  MessageSquare,
  ExternalLink,
  CheckCircle2,
  TrendingUp,
  Brain,
  Send,
  Briefcase,
  Calendar,
  DollarSign,
  Clock,
  Flame,
  Award,
  Info,
  ArrowUp,
  Crown,
  Rocket,
  GraduationCap,
  Lightbulb,
  RefreshCw,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';
import { isRemoteBackendConfigured } from '@/app/config/runtimeStatus';
import { aiTutorClient, GeminiAIServiceError } from '@/app/services/aiTutorClient';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { useTranslation } from '@/core/locales/useTranslation';
import type { MessageKey } from '@/core/locales/messages';
import type { AITutorTelemetry, IAITutorService } from '@/domain/services/IAITutorService';

interface PitchShowcaseViewProps {
  onNavigateDemo: () => void;
  onNavigateApp: () => void;
  onNavigateAiTutor: () => void;
  aiTutorService?: IAITutorService;
}

type RoadmapStage = 'now' | '6months' | '1year' | '3years';

interface ChatMessageItem {
  role: 'user' | 'assistant';
  text: string;
  time: string;
}

interface ChatErrorState {
  prompt: string;
  messageKey: MessageKey;
  isTimeout: boolean;
  isUnauthorized: boolean;
}

const SAMPLE_PROMPTS: readonly string[] = [
  'Kasrlarni qo‘shishda umumiy maxrajni qanday oson topish mumkin?',
  'Present Perfect va Past Simple o‘rtasidagi farq nima?',
  'Nega mening funksiyalar bo‘yicha bilim darajam 38% bo‘lib qoldi?',
];

const ROADMAP_STATUS_LABELS = {
  b2c: 'B2C — Live MVP',
  b2b: 'B2B SaaS — Phase 2 Roadmap',
} as const;

const ASK_TIMEOUT_MS = 15000;

function formatPitchProviderStatus(meta: AITutorTelemetry | null, isLocalDemoMode: boolean): string {
  if (meta) {
    if (meta.isDeterministicFallback || meta.isFallback || meta.provider === 'deterministic-fallback') {
      return 'Demo / Oflayn rejim (zaxira)';
    }
    const rawProvider = meta.provider?.trim().toLowerCase();
    const providerLabel =
      rawProvider === 'gemini'
        ? 'Gemini'
        : rawProvider === 'opencode'
          ? 'OpenCode'
          : rawProvider === 'custom-openai'
            ? 'Custom AI'
            : meta.provider?.trim() || 'Yo‘lchi AI';
    const parts = [providerLabel];
    if (meta.model && meta.model !== 'unknown') {
      parts.push(meta.model);
    }
    if (typeof meta.latencyMs === 'number' && meta.latencyMs > 0) {
      parts.push(`${meta.latencyMs} ms`);
    }
    return parts.join(' · ');
  }
  return isLocalDemoMode ? 'Demo / Oflayn rejim' : 'Yo‘lchi AI (Supabase Edge)';
}

export const PitchShowcaseView: React.FC<PitchShowcaseViewProps> = ({
  onNavigateDemo,
  onNavigateApp,
  onNavigateAiTutor,
  aiTutorService,
}) => {
  const { t, language } = useTranslation();
  // Top scroll progress bar
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });

  // Roadmap active stage (Slide 06)
  const [activeRoadmapStage, setActiveRoadmapStage] = useState<RoadmapStage>('now');

  // Real Yo'lchi AI chatbot state
  const tutorService = useMemo(() => aiTutorService ?? aiTutorClient, [aiTutorService]);
  const isLocalDemoMode = isDemoRuntimeActive() || !isRemoteBackendConfigured();
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([
    {
      role: 'assistant',
      text: 'Assalomu alaykum! Men Yo‘lchi AI, sizning shaxsiy ta’lim yo‘lboshchingizman. Har qanday fan, formulalar yoki o‘quv qiyinchiliklari bo‘yicha savol bering!',
      time: '18:20',
    },
  ]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [chatError, setChatError] = useState<ChatErrorState | null>(null);
  const [lastResponseMeta, setLastResponseMeta] = useState<AITutorTelemetry | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);
  const cancelledControllersRef = useRef(new WeakSet<AbortController>());

  useEffect(() => {
    mountedRef.current = true;
    const cancelledControllers = cancelledControllersRef.current;
    return () => {
      mountedRef.current = false;
      const controller = abortControllerRef.current;
      if (controller) {
        cancelledControllers.add(controller);
        controller.abort();
        abortControllerRef.current = null;
      }
      busyRef.current = false;
    };
  }, []);

  // API tab state
  const [activeApiTab, setActiveApiTab] = useState<'diagnostics' | 'lessons' | 'scoring'>('diagnostics');

  const handleSendQuestion = async (textToSend?: string, retry = false) => {
    const q = (textToSend ?? inputQuestion).trim();
    if (!q || busyRef.current) return;

    busyRef.current = true;
    setChatError(null);
    setIsBotThinking(true);

    if (!retry) {
      const userMsg: ChatMessageItem = {
        role: 'user',
        text: q,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setChatMessages((prev) => [...prev, userMsg]);
      setInputQuestion('');
    }

    if (abortControllerRef.current) {
      cancelledControllersRef.current.add(abortControllerRef.current);
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const startedAt = Date.now();

    try {
      if (!tutorService.askTutor) {
        throw new GeminiAIServiceError('tutor.unavailable');
      }
      const response = await tutorService.askTutor({
        message: q,
        language,
        signal: controller.signal,
        timeoutMs: ASK_TIMEOUT_MS,
      });
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        cancelledControllersRef.current.has(controller)
      ) {
        return;
      }

      setLastResponseMeta({
        provider: response.provider,
        model: response.model,
        isFallback: response.isFallback,
        isDeterministicFallback: response.isDeterministicFallback,
        status: response.status,
        latencyMs: response.latencyMs,
        errorCategory: response.errorCategory,
      });
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: response.answer,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      const userCancelled = cancelledControllersRef.current.has(controller);
      if (!mountedRef.current || userCancelled) return;
      const isAbort =
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError') ||
        (err instanceof GeminiAIServiceError &&
          err.messageKey === 'tutor.unavailable' &&
          Date.now() - startedAt >= ASK_TIMEOUT_MS - 100);
      const messageKey: MessageKey =
        err instanceof GeminiAIServiceError ? err.messageKey : 'tutor.unavailable';
      setChatError({
        prompt: q,
        messageKey,
        isTimeout: isAbort,
        isUnauthorized: messageKey === 'tutor.unauthorized',
      });
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        busyRef.current = false;
        if (mountedRef.current) {
          setIsBotThinking(false);
        }
      }
    }
  };

  const handleCancelQuestion = () => {
    const controller = abortControllerRef.current;
    if (controller) {
      cancelledControllersRef.current.add(controller);
      controller.abort();
      abortControllerRef.current = null;
    }
    busyRef.current = false;
    if (mountedRef.current) {
      setIsBotThinking(false);
    }
  };

  const triggerCelebration = () => {
    try {
      confetti({
        particleCount: 70,
        spread: 80,
        origin: { y: 0.65 },
        colors: ['#0d9ad6', '#3550d6', '#069669', '#f59f00', '#dc2828'],
      });
    } catch {
      // safe fallback
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const providerStatusLabel = formatPitchProviderStatus(lastResponseMeta, isLocalDemoMode);

  return (
    <div className="min-h-screen bg-pitch-bg text-slate-100 selection:bg-[var(--cta-primary)] selection:text-white relative overflow-x-clip font-sans">
      {/* 0. FIXED TOP SCROLL PROGRESS BAR */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-1 bg-path origin-left z-50 shadow-btn"
      />

      {/* 0. DYNAMIC COSMIC BACKGROUND */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        {/* Subtle Tech Dot Grid */}
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.25) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />

        {/* Ambient surface accents */}
        <div className="absolute -top-32 left-1/4 w-[600px] h-[600px] bg-path/12 rounded-full blur-[160px] motion-safe:animate-pulse motion-reduce:animate-none" />
        <div className="absolute top-1/3 -right-40 w-[650px] h-[650px] bg-brand/15 rounded-full blur-[180px]" />
        <div className="absolute top-2/3 -left-40 w-[550px] h-[550px] bg-mint/10 rounded-full blur-[170px]" />
        <div className="absolute -bottom-20 right-1/4 w-[600px] h-[600px] bg-brand/12 rounded-full blur-[180px]" />
      </div>

      <div className="relative z-10">
        {/* 1. TOP PITCH DAY 3.0 ANNOUNCEMENT BANNER */}
        <div className="bg-slate-950 border-b border-white/10 py-2 px-4 text-center text-slate-100">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 mx-auto sm:mx-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pitch-cyan text-slate-950 font-black text-xs shadow-sm">
                <Sparkles className="w-3 h-3 text-slate-950" aria-hidden="true" /> Pitch Day 3.0
              </span>
              <span className="text-slate-200 font-medium hidden sm:inline">
                AIFU, IT Park, Alibaba va Inno Technopark Saralash Bosqichi
              </span>
            </div>
            <div className="flex items-center gap-2 mx-auto sm:mx-0">
              <span className="text-emerald-300 font-bold flex items-center gap-1.5 text-xs">
                1-Bosqich: Onlayn Saralash
              </span>
              <button
                type="button"
                onClick={() => {
                  triggerCelebration();
                  onNavigateDemo();
                }}
                className="min-h-11 px-2 text-pitch-cyan hover:text-white underline font-black cursor-pointer ml-1 text-xs inline-flex items-center gap-1 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <span>Demo sahifasini ochish</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* 2. STICKY TOP NAVIGATION BAR (offset below preferences-bar) */}
        <div className="sticky top-14 z-30 bg-pitch-bg/95 backdrop-blur-2xl border-b border-white/10 px-4 sm:px-6 lg:px-8 py-3 shadow-editorial">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 shrink-0">
              <BilimYolLogo size="sm" showSubtitle={false} variant="dark" />
              <span className="hidden xl:inline-block text-xs font-semibold text-pitch-cyan bg-pitch-surface border border-pitch-cyan/40 px-2.5 py-0.5 rounded-md whitespace-nowrap">
                Pitch Day 3.0
              </span>
            </div>

            <nav className="hidden lg:flex items-center gap-1 xl:gap-2 text-xs font-bold text-slate-200">
              <button
                type="button"
                onClick={() => scrollToSection('problem-solution')}
                className="min-h-11 px-3 py-1.5 rounded-xl hover:bg-white/10 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Flame className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" /> Muammo va Yechim
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('team-section')}
                className="min-h-11 px-3 py-1.5 rounded-xl hover:bg-white/10 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Users className="w-3.5 h-3.5 text-pitch-cyan" aria-hidden="true" /> Jamoa
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('milestones-section')}
                className="min-h-11 px-3 py-1.5 rounded-xl hover:bg-white/10 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Target className="w-3.5 h-3.5 text-pitch-cyan" aria-hidden="true" /> Milestones
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('monetization-section')}
                className="min-h-11 px-3 py-1.5 rounded-xl hover:bg-white/10 hover:text-emerald-300 transition-colors cursor-pointer flex items-center gap-1.5 text-emerald-300 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <DollarSign className="w-3.5 h-3.5" aria-hidden="true" /> 59 900 so‘m
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('tech-architecture')}
                className="hidden xl:flex min-h-11 px-3 py-1.5 rounded-xl hover:bg-white/10 hover:text-white transition-colors cursor-pointer items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Terminal className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" /> Arxitektura
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('ai-chatbot')}
                className="hidden xl:flex min-h-11 px-3 py-1.5 rounded-xl hover:bg-white/10 hover:text-white transition-colors cursor-pointer items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Sparkles className="w-3.5 h-3.5 text-pitch-cyan" aria-hidden="true" /> AI Bot
              </button>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerCelebration();
                  onNavigateDemo();
                }}
                className="min-h-11 px-4 py-2 rounded-xl bg-pitch-cyan hover:bg-pitch-cyan/90 text-slate-950 font-black text-xs shadow-btn flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" /> Demo Video
              </button>
            </div>
          </div>
        </div>

        {/* 3. HERO SECTION */}
        <section className="pt-16 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center relative">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6 max-w-4xl mx-auto"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-pitch-surface border border-pitch-cyan/40 text-pitch-cyan text-xs font-bold shadow-editorial backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-pitch-cyan motion-safe:animate-spin motion-reduce:animate-none" style={{ animationDuration: '6s' }} aria-hidden="true" />
              <span>O‘zbekiston EdTech Bozorida 1-Raqamli AI Ta’lim Ekotizimi</span>
            </div>

            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-[1.08] text-white min-w-0 break-words">
              BilimYo‘l Smart Edu
              <span className="block mt-2 text-2xl sm:text-4xl lg:text-5xl font-extrabold text-pitch-cyan">
                Darslik emas, Shaxsiy Ta’lim Yo‘li
              </span>
            </h1>

            <p className="text-base sm:text-xl text-slate-300 font-normal max-w-3xl mx-auto leading-relaxed">
              Har bir o‘quvchi uchun <strong className="text-pitch-cyan font-bold">individual sun’iy intellekt repetitori</strong>, bilim bo‘shliqlarini aniqlaydigan adaptiv diagnostika va avtomatik tuziluvchi darslar oqimi.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
              <button
                type="button"
                onClick={() => {
                  triggerCelebration();
                  onNavigateDemo();
                }}
                className="px-8 py-4 rounded-2xl bg-pitch-cyan hover:bg-pitch-cyan/90 text-slate-950 font-black text-base shadow-btn flex items-center gap-3 cursor-pointer transition-transform hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Play className="w-5 h-5 fill-current text-slate-950" aria-hidden="true" />
                <span className="text-slate-950 font-black">Demo Sahifasini Ko‘rish (/demo)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerCelebration();
                  onNavigateApp();
                }}
                className="px-8 py-4 rounded-2xl bg-slate-900/90 hover:bg-slate-800 text-white font-bold text-base border-2 border-white/20 hover:border-pitch-cyan shadow-editorial backdrop-blur-md flex items-center gap-2.5 transition-colors transform hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Zap className="w-5 h-5 text-amber-400 fill-amber-400/30" aria-hidden="true" />
                <span className="text-white font-bold">Jonli Prototipni Ishga Tushirish</span>
              </button>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-12 max-w-5xl mx-auto">
              <motion.div
                whileHover={{ y: -4, scale: 1.02 }}
                className="p-5 rounded-2xl bg-white/[0.04] border border-pitch-cyan/30 backdrop-blur-xl shadow-editorial text-left group"
              >
                <div className="text-xs font-bold text-pitch-cyan flex items-center justify-between">
                  <span>Bozor auditoriyasi</span>
                  <Users className="w-3.5 h-3.5 text-pitch-cyan" aria-hidden="true" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white mt-1 group-hover:text-pitch-cyan transition-colors">
                  6 870 545
                </div>
                <div className="text-xs text-slate-400 mt-1 font-medium">2025-yilda umumta’lim o‘quvchilari (+9,3%)</div>
              </motion.div>

              <motion.div
                whileHover={{ y: -4, scale: 1.02 }}
                className="p-5 rounded-2xl bg-white/[0.04] border border-mint/30 backdrop-blur-xl shadow-editorial text-left group"
              >
                <div className="text-xs font-bold text-emerald-300 flex items-center justify-between">
                  <span>Adaptiv sikl</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white mt-1 group-hover:text-emerald-300 transition-colors">
                  5 Bosqich
                </div>
                <div className="text-xs text-slate-400 mt-1 font-medium">Diagnostika, Bo‘shliq, Yo‘l, Mashq, Progress</div>
              </motion.div>

              <motion.div
                whileHover={{ y: -4, scale: 1.02 }}
                className="p-5 rounded-2xl bg-white/[0.04] border border-brand/30 backdrop-blur-xl shadow-editorial text-left group"
              >
                <div className="text-xs font-bold text-pitch-cyan flex items-center justify-between">
                  <span>Explainable AI</span>
                  <Clock className="w-3.5 h-3.5 text-pitch-cyan" aria-hidden="true" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white mt-1 group-hover:text-pitch-cyan transition-colors">
                  6 Mezon
                </div>
                <div className="text-xs text-slate-400 mt-1 font-medium">Maqsad, Profil, Daraja, Xato, Tezlik, Vaqt</div>
              </motion.div>

              <motion.div
                whileHover={{ y: -4, scale: 1.02 }}
                className="p-5 rounded-2xl bg-white/[0.04] border border-brand/30 backdrop-blur-xl shadow-editorial text-left group"
              >
                <div className="text-xs font-bold text-pitch-cyan flex items-center justify-between">
                  <span>Tayyorlik</span>
                  <Award className="w-3.5 h-3.5 text-pitch-cyan" aria-hidden="true" />
                </div>
                <div className="text-3xl sm:text-4xl font-black text-white mt-1 group-hover:text-pitch-cyan transition-colors">
                  MVP
                </div>
                <div className="text-xs text-slate-400 mt-1 font-medium">React 19 va Flutter Mobile ishlaydi</div>
              </motion.div>
            </div>
          </motion.div>
        </section>

        {/* 4. SECTION 1: MUAMMO (SLIDE 01) & YECHIM (SLIDE 02) */}
        <section id="problem-solution" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-16"
          >
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-3 tracking-tight min-w-0 break-words">
              01 Ta’limda ehtiyoj va 02 Adaptiv ta’lim sikli
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-3 max-w-2xl mx-auto">
              Ta’lim bor, lekin har bir o‘quvchi uchun moslashtirilgan yo‘l yetishmaydi. Bir sinfda tayyorgarlik, tezlik va bilim bo‘shliqlari turlicha.
            </p>
          </motion.div>

          {/* Side-by-Side Comparison Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch relative">
            {/* SLIDE 01: THE PROBLEM */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.6 }}
              className="p-8 sm:p-10 rounded-3xl bg-slate-900/95 border border-coral/30 backdrop-blur-2xl shadow-editorial relative overflow-hidden flex flex-col justify-between group"
            >
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-coral/20">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-coral/20 border border-coral/40 text-rose-300 flex items-center justify-center font-black text-lg">
                      01
                    </div>
                    <div>
                      <h3 className="text-xl sm:text-2xl font-black text-white">Ta’limda ehtiyoj: har bir o‘quvchiga mos yo‘l</h3>
                      <p className="text-xs text-rose-300 mt-0.5">Bir sinfda tayyorgarlik, tezlik va bilim bo‘shliqlari turlicha</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-coral/15 text-rose-300 border border-coral/30">
                    Dolzarblik: 20 ball
                  </span>
                </div>

                {/* Official Stats Block from Slide 01 */}
                <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div>
                    <div className="text-2xl sm:text-3xl font-black text-pitch-cyan">6 870 545</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">2025-yilda umumta’lim o‘quvchilari</div>
                  </div>
                  <div className="border-l border-white/10 pl-4">
                    <div className="text-2xl sm:text-3xl font-black text-emerald-300">+9,3%</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">2020-2025 o‘sish</div>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <motion.div
                    whileHover={{ x: 6 }}
                    className="p-4 sm:p-5 rounded-2xl bg-white/[0.03] border border-coral/20 hover:border-coral/50 hover:bg-coral/20 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 mb-1">
                      <span className="w-6 h-6 rounded-lg bg-coral/20 text-rose-300 font-mono font-black text-xs flex items-center justify-center border border-coral/30">
                        01
                      </span>
                      <h4 className="font-bold text-sm text-white">Bir xil temp</h4>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed pl-8">
                      Kimdir tez o‘zlashtiradi, kimdir ko‘proq mustahkamlashga muhtoj. Umumiy dars rejasi bir o‘quvchi uchun juda oson, boshqasi uchun murakkab.
                    </p>
                  </motion.div>

                  <motion.div
                    whileHover={{ x: 6 }}
                    className="p-4 sm:p-5 rounded-2xl bg-white/[0.03] border border-coral/20 hover:border-coral/50 hover:bg-coral/20 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 mb-1">
                      <span className="w-6 h-6 rounded-lg bg-coral/20 text-rose-300 font-mono font-black text-xs flex items-center justify-center border border-coral/30">
                        02
                      </span>
                      <h4 className="font-bold text-sm text-white">Bo‘shliq kech aniqlanadi</h4>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed pl-8">
                      Tayanch mavzu to‘liq tushunilmay, keyingi bosqichga o‘tilishi mumkin. Bilim bo‘shlig‘i o‘z vaqtida aniqlanmasa, keyingi mavzularni o‘zlashtirish qiyinlashadi.
                    </p>
                  </motion.div>

                  <motion.div
                    whileHover={{ x: 6 }}
                    className="p-4 sm:p-5 rounded-2xl bg-white/[0.03] border border-coral/20 hover:border-coral/50 hover:bg-coral/20 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 mb-1">
                      <span className="w-6 h-6 rounded-lg bg-coral/20 text-rose-300 font-mono font-black text-xs flex items-center justify-center border border-coral/30">
                        03
                      </span>
                      <h4 className="font-bold text-sm text-white">Individual reja uchun vaqt kam</h4>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed pl-8">
                      O‘qituvchining har bir o‘quvchiga alohida tahlil va doimiy qayta tuziladigan reja berish vaqti cheklangan.
                    </p>
                  </motion.div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-coral/20 flex items-center justify-between text-xs text-rose-300">
                <span>Natija: past o‘zlashtirish va motivatsiya yo‘qolishi</span>
                <span className="font-bold">An’anaviy statik model</span>
              </div>
            </motion.div>

            {/* SLIDE 02: THE SOLUTION (5-STEP ADAPTIVE LOOP) */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.6 }}
              className="p-8 sm:p-10 rounded-3xl bg-slate-900/95 border-2 border-pitch-cyan/40 backdrop-blur-2xl shadow-paper relative overflow-hidden flex flex-col justify-between group"
            >
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-pitch-cyan" />

              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-pitch-cyan/25">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-pitch-cyan/20 border border-pitch-cyan/50 text-pitch-cyan flex items-center justify-center font-black text-lg">
                      02
                    </div>
                    <div>
                      <h3 className="text-xl sm:text-2xl font-black text-white">Yangilik: AI chatbot emas, adaptiv ta’lim sikli</h3>
                      <p className="text-xs text-pitch-cyan mt-0.5">Diagnostik baholash, mastery learning va formative feedback</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-pitch-cyan/15 text-pitch-cyan border border-pitch-cyan/30">
                    Innovatsion yangilik: 20 ball
                  </span>
                </div>

                {/* Amaliy yangilik & Innovatsion qiymat */}
                <div className="p-4 rounded-2xl bg-white/[0.04] border border-pitch-cyan/25 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-300">Innovatsion qiymat</div>
                  <p className="text-xs sm:text-sm font-bold text-white">
                    Lokal ta’lim kontenti, o‘quvchi profili va natijaga qarab qayta tavsiya.
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Bu jarayon bitta savolga javob berish bilan tugamaydi; o‘quvchi natijasi keyingi tavsiyaga bevosita ta’sir qiladi va sikl samaradorligi o‘lchanadi.
                  </p>
                </div>

                {/* 5 Connected Steps Visualization */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-400">
                    Bir-biriga ulangan 5 bosqich
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    {[
                      { code: '01', name: 'Diagnostika', desc: 'Boshlang‘ich bilim holati', color: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300' },
                      { code: '02', name: 'Bilim profili', desc: 'Kuchli va zaif mavzular', color: 'border-blue-400/50 bg-blue-500/15 text-blue-300' },
                      { code: '03', name: 'Individual yo‘l', desc: 'Keyingi qadam tanlanadi', color: 'border-violet-400/50 bg-violet-500/15 text-violet-300' },
                      { code: '04', name: 'Adaptiv mashq', desc: 'Darajaga mos topshiriq', color: 'border-amber-400/50 bg-amber-500/15 text-amber-300' },
                      { code: '05', name: 'Progress', desc: 'Natija qayta o‘lchanadi', color: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300' },
                    ].map((st) => (
                      <div key={st.code} className={`p-3 rounded-xl border ${st.color} flex flex-col justify-between gap-1`}>
                        <span className="font-mono text-xs font-black">{st.code}</span>
                        <div>
                          <div className="text-xs font-extrabold text-white">{st.name}</div>
                          <div className="text-[10px] text-slate-300 leading-tight mt-0.5">{st.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-pitch-cyan/25 flex items-center justify-between text-xs text-pitch-cyan">
                <span className="font-bold">Sikl har bir yangi natijadan so‘ng yangilanadi</span>
                <span className="font-bold text-emerald-300">Explainable AI</span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 5. SECTION 2: JAMOA (AXION TEAM: 3 ASOSIY USTUN) */}
        <section id="team-section" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-16"
          >
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-3 tracking-tight min-w-0 break-words">
              Axion Jamoa: 3 Ta Asosiy Ustun
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-3">
              Texnologik arxitektura, biznes o‘sish strategiyasi va pedagogik metodologiyani yagona maqsad atrofida birlashtirgan asoschilar jamoasi.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Member 1: Founder & Lead Developer */}
            <motion.div
              whileHover={{ y: -8, scale: 1.02 }}
              className="p-7 sm:p-8 rounded-3xl bg-slate-900/80 border-2 border-path/40 backdrop-blur-xl shadow-editorial flex flex-col justify-between group relative overflow-hidden"
            >
              <div>
                <div className="flex items-center gap-4 mb-5">
                  <div className="relative">
                    <img
                      src="/images/team/oktam_pirimov.jpg"
                      alt="Pirimov O‘ktam"
                      className="w-20 h-20 rounded-2xl object-cover ring-2 ring-pitch-cyan shadow-lg"
                    />
                    <span className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-full bg-pitch-cyan text-slate-950 text-xs font-black shadow-sm inline-flex items-center gap-1">
                      <Crown className="w-3 h-3" aria-hidden="true" /> Lead
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white group-hover:text-pitch-cyan transition-colors">
                      Pirimov O‘ktam
                    </h3>
                    <p className="text-xs text-pitch-cyan font-bold mt-0.5">Founder & Lead Developer</p>
                    <span className="inline-block mt-1 text-xs text-slate-400">Arxitektura va Muhandislik</span>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  BilimYo‘l ekotizimining asoschisi va bosh arxitektori. Web va Mobile ilovalar (React 19, Flutter), server-side anti-cheat scoring (PostgreSQL RPC) hamda Yo‘lchi AI Edge integratsiyasini to‘liq kod darajasida noldan yaratgan.
                </p>

                <div className="mt-5 pt-4 border-t border-white/10 space-y-2">
                  <div className="text-xs text-slate-400 font-bold">Asosiy ko‘nikmalar:</div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-pitch-cyan/15 text-pitch-cyan border border-pitch-cyan/40 font-semibold">Tizim Arxitekturasi</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">React 19 & TypeScript</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">Flutter 3.x (Mobile)</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">PostgreSQL RPC & RLS</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">Yo‘lchi AI / Deno Edge</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between pt-4 border-t border-white/10 text-xs">
                <div className="flex items-center gap-3">
                  <a
                    href="https://github.com/pirimovuktam"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-1 px-1 text-slate-300 hover:text-white font-bold transition-colors focus-visible:outline-2 focus-visible:outline-path"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" /> GitHub
                  </a>
                  <a
                    href="https://t.me/pirimovuktam"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-1 px-1 text-pitch-cyan hover:underline font-bold focus-visible:outline-2 focus-visible:outline-pitch-cyan"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" /> Telegram
                  </a>
                </div>
                <span className="text-xs text-emerald-300 font-bold bg-mint/15 px-2 py-0.5 rounded-md border border-mint/40">
                  Web, Mobile va SQL Tests
                </span>
              </div>
            </motion.div>

            {/* Member 2: Business & Growth Lead */}
            <motion.div
              whileHover={{ y: -8, scale: 1.02 }}
              className="p-7 sm:p-8 rounded-3xl bg-slate-900/80 border-2 border-brand/40 backdrop-blur-xl shadow-editorial flex flex-col justify-between group relative overflow-hidden"
            >
              <div>
                <div className="flex items-center gap-4 mb-5">
                  <div className="relative">
                    <img
                      src="/images/team/abdurauf_normuminov.jpg"
                      alt="Abdurauf Normuminov"
                      className="w-20 h-20 rounded-2xl object-cover ring-2 ring-path shadow-lg"
                    />
                    <span className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-full bg-[#4F46E5] text-white text-xs font-black shadow-sm inline-flex items-center gap-1">
                      <Rocket className="w-3 h-3" aria-hidden="true" /> Growth
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white group-hover:text-pitch-cyan transition-colors">
                      Abdurauf Normuminov
                    </h3>
                    <p className="text-xs text-pitch-cyan font-bold mt-0.5">Business & Growth Lead</p>
                    <span className="inline-block mt-1 text-xs text-slate-400">Bozor va Hamkorliklar</span>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Biznes modelni shakllantirish, bozorga chiqish (Go-To-Market) strategiyasi, maktablar va o‘quv markazlari bilan B2B hamkorlik hamda foydalanuvchilar oqimini (traction) kengaytirish rahbari.
                </p>

                <div className="mt-5 pt-4 border-t border-white/10 space-y-2">
                  <div className="text-xs text-slate-400 font-bold">Asosiy ko‘nikmalar:</div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-pitch-surface text-pitch-cyan border border-pitch-cyan/40 font-semibold">EdTech GTM Strategiyasi</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">B2B Maktablar Hamkorligi</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">Unit Economics & Monetizatsiya</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">Marketing Funnels</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">Investor Relations</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between pt-4 border-t border-white/10 text-xs">
                <div className="flex items-center gap-2 text-pitch-cyan font-bold">
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>EdTech Growth Strategy</span>
                </div>
                <span className="text-xs text-pitch-cyan font-bold bg-pitch-surface px-2 py-0.5 rounded-md border border-pitch-cyan/40">
                  B2B va B2C Focus
                </span>
              </div>
            </motion.div>

            {/* Member 3: Education & Product Lead */}
            <motion.div
              whileHover={{ y: -8, scale: 1.02 }}
              className="p-7 sm:p-8 rounded-3xl bg-slate-900/80 border-2 border-mint/40 backdrop-blur-xl shadow-editorial flex flex-col justify-between group relative overflow-hidden"
            >
              <div>
                <div className="flex items-center gap-4 mb-5">
                  <div className="relative">
                    <img
                      src="/images/team/dildora_hamdamova.jpg"
                      alt="Hamdamova Dildora"
                      className="w-20 h-20 rounded-2xl object-cover ring-2 ring-mint shadow-lg"
                    />
                    <span className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-xs font-black shadow-sm inline-flex items-center gap-1">
                      <GraduationCap className="w-3 h-3" aria-hidden="true" /> EdLead
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white group-hover:text-emerald-300 transition-colors">
                      Hamdamova Dildora
                    </h3>
                    <p className="text-xs text-emerald-300 font-bold mt-0.5">Education & Product Lead</p>
                    <span className="inline-block mt-1 text-xs text-slate-400">Pedagogika va Mahsulot</span>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Pedagogik metodika va mahsulot arxitekturasi bo‘yicha yetakchi. Milliy ta’lim standartlari, Bloom taksonomiyasi va adaptiv diagnostika metodikasi bo‘yicha kurikulum rahbari.
                </p>

                <div className="mt-5 pt-4 border-t border-white/10 space-y-2">
                  <div className="text-xs text-slate-400 font-bold">Asosiy ko‘nikmalar:</div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-mint/20 text-emerald-300 border border-mint/40 font-semibold">Adaptiv Kurikulum</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">Bloom Taksonomiyasi</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">Diagnostik Metodika</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">O‘quvchi UX & Psixologiyasi</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">4 Fan Standartlari</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between pt-4 border-t border-white/10 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-bold">
                  <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pedagogical Standards</span>
                </div>
                <span className="text-xs text-emerald-300 font-bold bg-mint/15 px-2 py-0.5 rounded-md border border-mint/40">
                  100% Moslik
                </span>
              </div>
            </motion.div>
          </div>

          {/* Technology Stack Carousel */}
          <div className="mt-12 p-6 rounded-3xl bg-slate-900/60 border border-white/10 backdrop-blur-xl flex flex-wrap items-center justify-center gap-2.5">
            <span className="text-xs text-slate-400 font-bold mr-2">Texnologik stek:</span>
            {[
              'Yo‘lchi AI (Gemini 3.6 Flash)',
              'React 19',
              'TypeScript',
              'Flutter 3.x',
              'PostgreSQL RPC',
              'Row Level Security (RLS)',
              'Deno Edge Functions',
              'Tailwind CSS v4',
              'Vitest, Playwright & Flutter Test',
              'Vite 8',
            ].map((tech) => (
              <span
                key={tech}
                className="px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 hover:border-path/50 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
              >
                {tech}
              </span>
            ))}
          </div>
        </section>

        {/* 6. SECTION 3: BIZNING USTUNLIGIMIZ & EXPLAINABLE AI (6 INPUTS) */}
        <section id="why-us-section" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-14"
          >
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-3 tracking-tight min-w-0 break-words">
              Explainable AI va Raqobatbardosh Ustunlik
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-3">
              Yo‘lchi AI 6 ta shaxsiylashtirish mezoni asosida shaffof tavsiya beradi va har bir adaptiv siklning real samaradorligini o‘lchaydi.
            </p>
          </motion.div>

          {/* 6 Personalization Inputs Showcase */}
              <div className="mb-10 p-6 rounded-3xl bg-slate-900/75 border border-white/10 backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <span className="text-xs font-bold text-pitch-cyan">
                Shaxsiy ta’lim oqimiga kiruvchi 6 ta mezon (kirish ma’lumotlaridan shaxsiy yo‘lga)
              </span>
              <span className="text-xs font-bold text-emerald-300 bg-mint/15 px-2.5 py-1 rounded-full border border-mint/30">
                Real vaqtda qayta hisoblanadi
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Goal (Maqsad)', desc: 'Maktab, imtihon yoki amaliy ko‘nikma' },
                { label: 'Skill profiling', desc: 'Kuchli va zaif mavzular xaritasi' },
                { label: 'Knowledge level', desc: 'Joriy o‘zlashtirish foizi (0-100%)' },
                { label: 'Errors (Xatolar)', desc: 'Bo‘shliq aniqlansa mustahkamlash' },
                { label: 'Learning speed', desc: 'Mavzuni o‘zlashtirish sur’ati' },
                { label: 'Daily time', desc: '15 / 30 / 60 daqiqalik kunlik byudjet' },
              ].map((item, idx) => (
                <div key={item.label} className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1">
                  <div className="text-[10px] font-mono font-bold text-pitch-cyan">0{idx + 1}</div>
                  <div className="text-xs font-extrabold text-white">{item.label}</div>
                  <div className="text-[11px] text-slate-400 leading-snug">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <motion.div
              whileHover={{ y: -6 }}
              className="p-6 rounded-3xl bg-slate-900/70 border border-pitch-cyan/30 backdrop-blur-xl shadow-editorial transition-colors"
            >
              <div className="w-12 h-12 rounded-2xl bg-pitch-cyan/20 text-pitch-cyan flex items-center justify-center mb-4 border border-pitch-cyan/40">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">AI asosida shaxsiy reja</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Bir xil darslik o‘rniga o‘quvchining maqsadi, boshlang‘ich darajasi va kunlik vaqtiga mos shaxsiy yo‘l xaritasi tuziladi.
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -6 }}
              className="p-6 rounded-3xl bg-slate-900/70 border border-brand/30 backdrop-blur-xl shadow-editorial transition-colors"
            >
              <div className="w-12 h-12 rounded-2xl bg-brand/20 text-pitch-cyan flex items-center justify-center mb-4 border border-brand/40">
                <Brain className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Adaptiv va dinamik ta’lim</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Jarayon bitta savol bilan tugamaydi: har bir javob va xato keyingi dars hamda mustahkamlash tavsiyasini avtomatik yangilaydi.
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -6 }}
              className="p-6 rounded-3xl bg-slate-900/70 border border-mint/30 backdrop-blur-xl shadow-editorial transition-colors"
            >
              <div className="w-12 h-12 rounded-2xl bg-mint/20 text-emerald-300 flex items-center justify-center mb-4 border border-mint/40">
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Tavsiyalar sababi (Explainable AI)</h3>
              <span className="inline-block mb-2 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                B2C Jonli MVP · Teacher XAI: Phase 2 Roadmap
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">
                O‘quvchi hozirgi MVPda nima uchun aynan shu mavzu tavsiya etilganini 6 ta mezon bo‘yicha shaffof tushuntirish bilan ko‘radi; o‘qituvchi XAI ko‘rinishi Phase 2 Roadmap bosqichida chiqariladi.
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -6 }}
              className="p-6 rounded-3xl bg-slate-900/70 border border-brand/30 backdrop-blur-xl shadow-editorial transition-colors"
            >
              <div className="w-12 h-12 rounded-2xl bg-brand/20 text-pitch-cyan flex items-center justify-center mb-4 border border-brand/40">
                <TrendingUp className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">O‘lchash va optimizatsiya</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Real-time analytics boshlang‘ich va joriy o‘zlashtirish (+Δ%), yopilgan bo‘shliqlar hamda server-side anti-cheat natijalarini o‘lchaydi.
              </p>
            </motion.div>
          </div>
        </section>

        {/* 7. SECTION 4: MILESTONES (SLIDE 06) */}
        <section id="milestones-section" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-16"
          >
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-3 tracking-tight min-w-0 break-words">
              Milestones: Maqsadlar va KPI
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-3">
              <strong className="text-white">Hozir, 6 oy, 1 yil va 3 yil.</strong> Raqamlar konservativ prognoz asosida ishlab chiqilgan.
            </p>
          </motion.div>

          {/* VISUAL TIMELINE BAR (SLIDE 06 ASOSIDA) */}
          <div className="max-w-5xl mx-auto mb-10 p-6 sm:p-8 rounded-3xl bg-slate-900/90 border border-white/10 text-white shadow-editorial relative overflow-hidden backdrop-blur-2xl">
            <div className="text-xs font-bold text-slate-400 mb-6 flex items-center justify-between">
              <span className="flex items-center gap-2">
                Vaqt o‘qi: Hozir, 6 oy, 1 yil, 3 yil
              </span>
              <span className="text-amber-400 text-xs">Konservativ prognoz</span>
            </div>

            {/* Connecting Timeline Line */}
            <div className="hidden lg:block absolute left-12 right-12 top-[125px] h-1 bg-path/40 rounded-full" />

            {/* 4 Timeline Stage Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
              {/* STAGE 1: HOZIR */}
              <button
                type="button"
                onClick={() => setActiveRoadmapStage('now')}
                className={`p-4 rounded-2xl text-left border transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-path ${
                  activeRoadmapStage === 'now'
                    ? 'bg-coral/25 border-coral shadow-editorial'
                    : 'bg-slate-800/80 border-slate-700 hover:border-slate-500 text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black text-rose-300">1-bosqich</span>
                  </div>
                  <h3 className="text-base font-black text-white">Hozir</h3>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-300 leading-snug list-disc pl-4">
                    <li>MVP va pilot bosqich</li>
                    <li>Asosiy o‘rganishning moslashuvchan oqimi</li>
                    <li>Dastlabki foydalanuvchilar</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-xs text-rose-300 font-bold flex items-center justify-between">
                  <span>Jonli ishlamoqda</span>
                  <span>Okt 2026</span>
                </div>
              </button>

              {/* STAGE 2: 6 OY */}
              <button
                type="button"
                onClick={() => setActiveRoadmapStage('6months')}
                className={`p-4 rounded-2xl text-left border transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-path ${
                  activeRoadmapStage === '6months'
                    ? 'bg-amber-950/80 border-amber-500 shadow-editorial'
                    : 'bg-slate-800/80 border-slate-700 hover:border-slate-500 text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black text-amber-400">2-bosqich</span>
                  </div>
                  <h3 className="text-base font-black text-white">6 oy</h3>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-300 leading-snug list-disc pl-4">
                    <li className="font-bold text-amber-300">500-700 pullik foydalanuvchi</li>
                    <li>Mahsulotning bozorga mos kelishi (PMF)</li>
                    <li>Takroriy mijozlarni jalb qilish</li>
                    <li>Birinchi B2B pilot</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-xs text-amber-300 font-bold flex items-center justify-between">
                  <span>Product-Market Fit</span>
                  <span>Apr 2027</span>
                </div>
              </button>

              {/* STAGE 3: 1 YIL */}
              <button
                type="button"
                onClick={() => setActiveRoadmapStage('1year')}
                className={`p-4 rounded-2xl text-left border transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-pitch-cyan ${
                  activeRoadmapStage === '1year'
                    ? 'bg-pitch-surface border-brand shadow-editorial'
                    : 'bg-slate-800/80 border-slate-700 hover:border-slate-500 text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black text-pitch-cyan">3-bosqich</span>
                  </div>
                  <h3 className="text-base font-black text-white">1 yil</h3>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-300 leading-snug list-disc pl-4">
                    <li className="font-bold text-pitch-cyan">2 500 pullik foydalanuvchi</li>
                    <li className="font-bold text-emerald-300">~ 638 mln so‘m gross revenue</li>
                    <li className="font-bold text-pitch-cyan">Zararsizlik nuqtasi: 10-oy</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-xs text-pitch-cyan font-bold flex items-center justify-between">
                  <span>Break-Even (10-oy)</span>
                  <span>Okt 2027</span>
                </div>
              </button>

              {/* STAGE 4: 3 YIL */}
              <button
                type="button"
                onClick={() => setActiveRoadmapStage('3years')}
                className={`p-4 rounded-2xl text-left border transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-path ${
                  activeRoadmapStage === '3years'
                    ? 'bg-mint/20 border-mint shadow-editorial'
                    : 'bg-slate-800/80 border-slate-700 hover:border-slate-500 text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black text-emerald-300">4-bosqich</span>
                  </div>
                  <h3 className="text-base font-black text-white">3 yil</h3>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-300 leading-snug list-disc pl-4">
                    <li>O‘zbekiston bo‘ylab masshtab</li>
                    <li>B2B: maktab va o‘quv markazi</li>
                    <li>Yangi fanlar, regional expansion</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-xs text-emerald-300 font-bold flex items-center justify-between">
                  <span>Respublika va Region</span>
                  <span>2029-yil</span>
                </div>
              </button>
            </div>

            {/* Footnote & Interactive Navigation Bar */}
            <div className="mt-8 pt-5 border-t border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-800/80 border border-slate-700/80 shadow-editorial backdrop-blur-md group hover:border-amber-500/40 transition-colors">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
                  <Info className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="text-xs sm:text-sm text-slate-200 font-medium leading-relaxed">
                  <span className="text-amber-300 font-bold">1-yil raqamlari</span> konservativ prognoz;{' '}
                  <span className="text-pitch-cyan font-bold">3-yil ko‘rsatkichlari</span> strategik maqsad (fakt emas).
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-start gap-3 px-4 py-3 rounded-2xl bg-pitch-surface border border-pitch-cyan/40 shadow-editorial backdrop-blur-md group hover:border-pitch-cyan transition-colors">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-pitch-cyan">
                  <span>Tugmalarni bosib, har bir bosqichning batafsil rejasini oching</span>
                </div>
                <div className="w-8 h-8 rounded-xl bg-pitch-cyan/20 border border-pitch-cyan/50 flex items-center justify-center shrink-0 text-pitch-cyan">
                  <ArrowUp className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>

          {/* DETAILED STAGE EXPLORATION CARD */}
          <div className="p-8 sm:p-10 rounded-3xl bg-slate-900/80 border border-white/10 max-w-5xl mx-auto shadow-editorial backdrop-blur-2xl mb-12">
            {activeRoadmapStage === 'now' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-xl font-black text-white">
                      1-Bosqich: HOZIR (MVP + Pilot Bosqich)
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1 font-semibold text-rose-300">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> 12-Sentabr - 11-Oktyabr 2026 (Pitch Day 3.0)
                      </span>
                      <span className="flex items-center gap-1 font-bold text-emerald-300 bg-mint/15 px-2 py-0.5 rounded border border-mint/40">
                        <DollarSign className="w-3.5 h-3.5" aria-hidden="true" /> Asoschilar mablag‘i
                      </span>
                    </p>
                  </div>
                  <span className="px-3.5 py-1.5 rounded-full bg-coral/20 text-rose-300 border border-coral/40 text-xs font-black self-start sm:self-auto">
                    100% Jonli Ishlamoqda
                  </span>
                </div>

                <p className="text-slate-300 text-sm leading-relaxed">
                  Platformaning dastlabki <strong>G‘oya (Idea)</strong> va <strong>Prototip (Prototype)</strong> bosqichlari to‘liq muvaffaqiyatli yakunlandi. Bugungi kunda BilimYo‘l Smart Edu to‘liq ishlayotgan <strong>MVP holatida</strong>: Web SPA (React 19) va Mobil (Flutter) ilovalari, adaptiv diagnostika, server-side anti-cheat scoring (PostgreSQL RPC) hamda Yo‘lchi AI (Gemini 3.6 Flash / Edge) mentori amalda sinovdan o‘tmoqda.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-rose-300" aria-hidden="true" /> MVP + Pilot
                    </div>
                    <p className="text-xs text-slate-400">
                      Matematika, Ingliz tili, IT va Mantiq fanlari integratsiyalangan; Vitest, Flutter va PostgreSQL avtotestlari bilan tekshiriladi.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-rose-300" aria-hidden="true" /> Moslashuvchan Oqim
                    </div>
                    <p className="text-xs text-slate-400">
                      Asosiy o‘rganishning moslashuvchan oqimi: diagnostika, bilim matritsasi (0-100%) va individual dars.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-rose-300" aria-hidden="true" /> Dastlabki Foydalanuvchilar
                    </div>
                    <p className="text-xs text-slate-400">
                      Dastlabki o‘quvchilar va repetitorlar platformani test qilmoqda, haftalik fikr-mulohazalar yig‘ilmoqda.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {activeRoadmapStage === '6months' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-xl font-black text-white">
                      2-Bosqich: 6 OY (Bozorga Moslik va Birinchi B2B Pilot)
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1 font-semibold text-amber-300">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Muddat: 6 oy (Noyabr 2026 - Aprel 2027)
                      </span>
                      <span className="flex items-center gap-1 font-bold text-pitch-cyan bg-pitch-surface px-2 py-0.5 rounded border border-brand-dark/50">
                        Pre-Seed Bosqichi
                      </span>
                    </p>
                  </div>
                  <span className="px-3.5 py-1.5 rounded-full bg-amber-950/80 text-amber-300 border border-amber-800 text-xs font-black self-start sm:self-auto">
                    Keyingi 6 Oylik Reja
                  </span>
                </div>

                <p className="text-slate-300 text-sm leading-relaxed">
                  Asosiy diqqat mahsulotning bozorga to‘liq mos kelishiga (<strong>Product-Market Fit</strong>) qaratiladi. B2C segmentida dastlabki <strong>500-700 nafar pullik faol obunachilar</strong> shakllantiriladi, o‘quvchilarning saqlanib qolish ko‘rsatkichi (Retention) oshiriladi va dastlabki B2B maktablar bilan pilot litsenziyalar yo‘lga qo‘yiladi.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-center">
                    <div className="text-xl sm:text-2xl font-black text-amber-300">500-700</div>
                    <div className="text-xs font-bold text-white mt-0.5">Pullik Foydalanuvchi</div>
                    <div className="text-xs text-slate-400">Oyiga 59 900 so‘m</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-center">
                    <div className="text-xl sm:text-2xl font-black text-pitch-cyan">PMF</div>
                    <div className="text-xs font-bold text-white mt-0.5">Bozorga Mos Kelish</div>
                    <div className="text-xs text-slate-400">Haftalik o‘sish va tahlil</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-center">
                    <div className="text-xl sm:text-2xl font-black text-emerald-300">Takroriy Jalb</div>
                    <div className="text-xs font-bold text-white mt-0.5">Retention & Streak</div>
                    <div className="text-xs text-slate-400">Muntazam ta’lim odati</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-center">
                    <div className="text-xl sm:text-2xl font-black text-pitch-cyan">1-B2B Pilot</div>
                    <div className="text-xs font-bold text-white mt-0.5">Maktablar Hamkorligi</div>
                    <div className="text-xs text-slate-400">Phase 2 Roadmap</div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeRoadmapStage === '1year' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-xl font-black text-white">
                      3-Bosqich: 1 YIL (Zararsizlik Nuqtasi va 638 Mln Gross Revenue)
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1 font-semibold text-pitch-cyan">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Muddat: 12 oy (Oktabr 2027 gacha)
                      </span>
                      <span className="flex items-center gap-1 font-bold text-emerald-300 bg-mint/15 px-2 py-0.5 rounded border border-mint/40">
                        Konservativ Iqtisodiy Prognoz
                      </span>
                    </p>
                  </div>
                  <span className="px-3.5 py-1.5 rounded-full bg-pitch-surface text-pitch-cyan border border-brand-dark/50 text-xs font-black self-start sm:self-auto">
                    Zararsizlik: 10-oy
                  </span>
                </div>

                <p className="text-slate-300 text-sm leading-relaxed">
                  Konservativ moliyaviy model asosida 1-yil yakuniga borib platforma <strong>2 500 nafar faol pullik o‘quvchiga</strong> va yil bo‘yicha jami <strong>~638 million so‘m gross revenue</strong>ga yetadi. Operatsion xarajatlar va daromadlar nisbati bo‘yicha <strong>zararsizlik nuqtasiga (Break-even) taxminan 10-oyda</strong> erishiladi.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-5 rounded-2xl bg-pitch-surface border border-brand/40 text-center">
                    <div className="text-2xl sm:text-3xl font-black text-pitch-cyan">2 500</div>
                    <div className="text-xs font-bold text-white mt-1">Pullik Foydalanuvchi</div>
                    <div className="text-xs text-slate-400 mt-0.5">B2C oylik faol obuna</div>
                  </div>

                  <div className="p-5 rounded-2xl bg-mint/15 border border-mint/40 text-center">
                    <div className="text-2xl sm:text-3xl font-black text-emerald-300">~ 638 Mln</div>
                    <div className="text-xs font-bold text-white mt-1">Gross Revenue (So‘m)</div>
                    <div className="text-xs text-slate-400 mt-0.5">Yillik yalpi tushum</div>
                  </div>

                  <div className="p-5 rounded-2xl bg-pitch-surface border border-brand/40 text-center">
                    <div className="text-2xl sm:text-3xl font-black text-pitch-cyan">10-oy</div>
                    <div className="text-xs font-bold text-white mt-1">Zararsizlik Nuqtasi</div>
                    <div className="text-xs text-slate-400 mt-0.5">O‘zini-o‘zi to‘liq qoplash</div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeRoadmapStage === '3years' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-xl font-black text-white">
                      4-Bosqich: 3 YIL (Respublika Masshtabi va Regional Ekspansiya)
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1 font-semibold text-emerald-300">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Uzoq Muddatli Strategik Maqsad (Target)
                      </span>
                      <span className="flex items-center gap-1 text-slate-400 text-xs">
                        2028-2029 Yillar
                      </span>
                    </p>
                  </div>
                  <span className="px-3.5 py-1.5 rounded-full bg-mint/15 text-emerald-300 border border-mint/40 text-xs font-black self-start sm:self-auto">
                    Kengayish Bosqichi
                  </span>
                </div>

                <p className="text-slate-300 text-sm leading-relaxed">
                  BilimYo‘l Smart Edu butun O‘zbekiston bo‘ylab maktablar, o‘quv markazlari va o‘quvchilar uchun yagona milliy adaptiv ta’lim standartiga aylanadi. B2B korporativ paketlar, yangi maktab fanlari va Markaziy Osiyo mintaqasiga lokalizatsiya orqali ekspansiya qilinadi.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-emerald-300" aria-hidden="true" /> O‘zbekiston Bo‘ylab Masshtab
                    </div>
                    <p className="text-xs text-slate-400">
                      Barcha viloyatlar va tuman maktablari o‘quvchilariga yetib borish, keng qamrovli B2C auditoriya.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs font-black text-white flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-emerald-300" aria-hidden="true" /> B2B: Maktab va O‘quv Markazi
                      </span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        Phase 2 Roadmap
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Maktab va xususiy o‘quv markazlari uchun o‘quvchilar bilimini avtomatik diagnostika qiluvchi SaaS obunasi (B2C MVP jonli).
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-emerald-300" aria-hidden="true" /> Yangi Fanlar va Regional
                    </div>
                    <p className="text-xs text-slate-400">
                      Fizika, Kimyo, Biologiya, IT fanlari qo‘shilishi hamda Markaziy Osiyo bozorlariga regional chiqish.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </section>

        {/* 8. SECTION 5: MONETIZATSIYA VA UNIT ECONOMICS (SLIDE 03 ASOSIDA) */}
        <section id="monetization-section" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-16"
          >
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-3 tracking-tight min-w-0 break-words">
              Monetizatsiya va Unit Economics
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-3">
              Freemiumdan Premium obunaga. To‘lovchi: o‘quvchi va oilalar ({ROADMAP_STATUS_LABELS.b2c}) hamda maktablar ({ROADMAP_STATUS_LABELS.b2b}).
            </p>
          </motion.div>

          {/* Keynote-Grade Pricing Box */}
          <div className="max-w-5xl mx-auto p-8 sm:p-12 rounded-3xl bg-slate-900/95 border-2 border-mint/40 text-white shadow-editorial relative overflow-hidden backdrop-blur-2xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6 mb-8">
              <div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                  B2C Freemium va Premium Obuna
                </h3>
                <p className="text-emerald-300 text-xs font-bold mt-1">
                  Biznes va daromad strukturasi
                </p>
              </div>
              <div className="self-start md:self-auto">
                <span className="px-4 py-1.5 rounded-full bg-mint/20 text-emerald-300 border border-mint/40 text-xs font-black">
                  B2C Live MVP · B2B SaaS (Phase 2 Roadmap)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Left Keynote Price Card */}
              <motion.div
                whileHover={{ scale: 1.02 }}
                className="lg:col-span-5 p-8 rounded-3xl bg-black/80 border-2 border-mint/70 shadow-editorial text-center space-y-3 relative group"
              >
                <div className="text-xs font-black text-emerald-300">
                  Premium obuna
                </div>
                <div className="text-5xl sm:text-6xl font-black text-white tracking-tight">
                  59 900
                </div>
                <div className="text-xs text-slate-400 font-bold">
                  so‘m / oy
                </div>
                <div className="pt-4 border-t border-white/10 text-xs text-slate-300 leading-relaxed">
                  Oddiy repetitorning bitta darsi narxiga butun 1 oylik cheksiz shaxsiy repetitor va Yo‘lchi AI mentori.
                </div>
                <div className="pt-2">
                  <span className="inline-block px-3 py-1 rounded-full bg-mint/20 border border-mint/50 text-xs text-emerald-300 font-bold">
                    Foydalanuvchilar uchun 10x arzonroq
                  </span>
                </div>
              </motion.div>

              {/* Right Value Propositions */}
              <div className="lg:col-span-7 space-y-4">
                <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.03] border-l-4 border-mint border-r border-t border-b border-white/10 space-y-1">
                  <div className="text-xs font-bold text-emerald-300">
                    Kim to‘laydi?
                  </div>
                  <div className="text-sm sm:text-base font-semibold text-white">
                    O‘quvchi va oilalar (B2C)
                  </div>
                  <p className="text-xs text-slate-400">
                    O‘quvchi bilim darajasini real vaqtda ko‘rib, samarasiz repetitor xarajatlarini tejaydi.
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.03] border-l-4 border-mint border-r border-t border-b border-white/10 space-y-1">
                  <div className="text-xs font-bold text-emerald-300">
                    Nima uchun to‘laydi?
                  </div>
                  <div className="text-sm sm:text-base font-semibold text-white">
                    Individual learning path, AI tavsiyalar va chuqur analitika
                  </div>
                  <p className="text-xs text-slate-400">
                    Xatolarni tushuntiruvchi Yo‘lchi AI mentori, zaif nuqtalarni mustahkamlash va shaxsiy o‘quv rejasi uchun.
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.03] border-l-4 border-mint border-r border-t border-b border-white/10 space-y-1">
                  <div className="text-xs font-bold text-emerald-300">
                    Free (Bepul) rejada nima bor?
                  </div>
                  <div className="text-sm sm:text-base font-semibold text-white">
                    Asosiy darslar va cheklangan mashqlar: konversiya kanali
                  </div>
                  <p className="text-xs text-slate-400">
                    Har bir yangi foydalanuvchi bepul diagnostika va dastlabki darslarni sinab ko‘rib, Premium obunaga oson konvertatsiya bo‘ladi.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 9. SECTION 6: TEXNOLOGIK ARXITEKTURA & INTERAKTIV KOD KONSOLE */}
        <section id="tech-architecture" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-16"
          >
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-3 tracking-tight min-w-0 break-words">
              Arxitektura va Jonli API Konsoli
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-3">
              Hakamlar va texnik ekspertlar uchun tizimning server arxitekturasi va real Edge kod namunalari.
            </p>
          </motion.div>

          <div className="max-w-4xl mx-auto rounded-3xl bg-slate-950 border border-white/10 overflow-hidden shadow-editorial backdrop-blur-2xl">
            {/* Terminal Header */}
            <div className="p-4 bg-slate-900/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-pitch-cyan" aria-hidden="true" />
                <span className="font-mono text-xs text-slate-300 font-bold">bilimyol-core-api</span>
              </div>

              {/* API Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  aria-pressed={activeApiTab === 'diagnostics'}
                  onClick={() => setActiveApiTab('diagnostics')}
                  className={`min-h-11 px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan ${
                    activeApiTab === 'diagnostics'
                      ? 'bg-pitch-cyan/20 text-pitch-cyan border border-pitch-cyan/50 font-bold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  1. Diagnostika
                </button>
                <button
                  type="button"
                  aria-pressed={activeApiTab === 'lessons'}
                  onClick={() => setActiveApiTab('lessons')}
                  className={`min-h-11 px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan ${
                    activeApiTab === 'lessons'
                      ? 'bg-brand/20 text-pitch-cyan border border-brand/50 font-bold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  2. AI Generator
                </button>
                <button
                  type="button"
                  aria-pressed={activeApiTab === 'scoring'}
                  onClick={() => setActiveApiTab('scoring')}
                  className={`min-h-11 px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-pitch-cyan ${
                    activeApiTab === 'scoring'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 font-bold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  3. Anti-Cheat RPC
                </button>
              </div>
            </div>

            {/* Terminal Body */}
            <div className="p-6 font-mono text-xs space-y-4">
              {activeApiTab === 'diagnostics' && (
                <>
                  <div className="text-slate-400 text-xs">
                    # Adaptiv Savol Tanlash Algoritmi (AdaptiveQuestionSelector.ts)
                  </div>
                  <div className="p-4 rounded-xl bg-black/60 border border-white/5 text-pitch-cyan overflow-x-auto">
                    <pre>{`// O‘quvchi javobiga qarab qiyinlik darajasi real vaqtda moslashadi
const nextQuestion = AdaptiveEngine.selectNextQuestion({
  currentSkillMastery: 42, // Foizda (0-100%)
  recentAttempts: ['correct', 'wrong', 'correct'],
  targetDifficulty: 'medium',
  excludedQuestionIds: ['q_math_01', 'q_math_02']
});

console.log('Keyingi optimal savol:', nextQuestion.id);`}</pre>
                  </div>
                  <div className="text-slate-400 text-xs">Server Response (JSON):</div>
                  <div className="p-4 rounded-xl bg-black/60 border border-pitch-cyan/40 text-emerald-300 overflow-x-auto">
                    <pre>{`{
  "status": "ready",
  "skill_id": "skill_math_functions",
  "recommended_difficulty": "medium",
  "reason": "O‘quvchi 'Tenglamalar' mavzusini 80% o‘zlashtirgan, endi 'Funksiyalar' ga o‘tildi.",
  "latency_ms": 48
}`}</pre>
                  </div>
                </>
              )}

              {activeApiTab === 'lessons' && (
                <>
                  <div className="text-slate-400 text-xs">
                    # Yo‘lchi AI (Gemini 3.6 Flash) bilan Dars Generatsiyasi (yolchi-tutor Edge Function)
                  </div>
                  <div className="p-4 rounded-xl bg-black/60 border border-white/5 text-pitch-cyan overflow-x-auto">
                    <pre>{`// Deno Edge Function: Yo'lchi AI (Gemini 3.6 Flash) chaqiruvi
const response = await aiClient.models.generateContent({
  model: 'gemini-3.6-flash',
  contents: [
    { role: 'user', parts: [{ text: generateLessonPrompt(skill, currentScore) }] }
  ],
  config: {
    temperature: 0.3,
    responseMimeType: 'application/json',
    responseSchema: LessonJsonSchema
  }
});`}</pre>
                  </div>
                  <div className="text-slate-400 text-xs">Server Response (JSON):</div>
                  <div className="p-4 rounded-xl bg-black/60 border border-brand/40 text-pitch-cyan overflow-x-auto">
                    <pre>{`{
  "lesson_id": "gen_lesson_9210",
  "title": "Chiziqli Funksiyaning Grafik Modeli",
  "steps": [
    { "type": "concept", "summary": "y = kx + b formulasi burchak koeffitsienti bilan ishlaydi" },
    { "type": "visual", "interactive_model": "linear_graph_builder" },
    { "type": "reinforcement", "check_question": "k musbat bo‘lsa grafik qaysi choraklardan o‘tadi?" }
  ]
}`}</pre>
                  </div>
                </>
              )}

              {activeApiTab === 'scoring' && (
                <>
                  <div className="text-slate-400 text-xs">
                    # PostgreSQL RPC: submit_answer_attempt() server-side xolis scoring va Anti-Cheat
                  </div>
                  <div className="p-4 rounded-xl bg-black/60 border border-white/5 text-amber-300 overflow-x-auto">
                    <pre>{`-- SQL RPC chaqiruvi (Frontend to‘g‘ri javob indeksini bila olmaydi)
SELECT public.submit_answer_attempt(
  p_user_id := auth.uid(),
  p_course_id := 'course_math_01',
  p_lesson_id := 'lesson_math_functions_01',
  p_skill_id := 'skill_math_functions',
  p_question_id := 'q_math_func_01',
  p_selected_index := 2,
  p_idempotency_key := 'uuid-v4-client-token'
);`}</pre>
                  </div>
                  <div className="text-slate-400 text-xs">Server Response (JSON):</div>
                  <div className="p-4 rounded-xl bg-black/60 border border-amber-500/40 text-amber-300 overflow-x-auto">
                    <pre>{`{
  "is_correct": true,
  "xp_awarded": 20,
  "streak_extended": true,
  "new_skill_mastery": 65,
  "message": "Tabriklaymiz! Savol to‘g‘ri yechildi va +20 XP hisobingizga qo‘shildi."
}`}</pre>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 10. SECTION 7: INTERAKTIV YO‘LCHI AI CHATBOT */}
        <section id="ai-chatbot" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-16"
          >
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-3 tracking-tight min-w-0 break-words">
              Yo‘lchi AI Bilan Jonli Muloqot
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-3">
              Yo‘lchi AI bilan hoziroq real backend orqali sinab ko‘ring yoki quyidagi namunaviy savollarni bosing.
            </p>
          </motion.div>

          <div className="max-w-3xl mx-auto rounded-3xl bg-slate-900/90 border border-white/15 overflow-hidden shadow-editorial backdrop-blur-2xl">
            {/* Chat Header */}
            <div className="p-4 bg-slate-950/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <YolchiAIMascot size="sm" mood="happy" />
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    Yo‘lchi AI Mentori
                  </h3>
                  <p
                    role="status"
                    aria-live="polite"
                    data-testid="pitch-provider-status"
                    className="text-xs text-slate-300 font-medium"
                  >
                    {providerStatusLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onNavigateAiTutor}
                className="min-h-11 px-2 text-xs text-pitch-cyan hover:text-white underline font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <span>To‘liq ekranda ochish</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Chat Body */}
            <div role="log" aria-label={language === 'ru' ? 'История диалога Yo‘lchi AI' : 'Yo‘lchi AI suhbat tarixi'} aria-live="polite" className="p-5 space-y-4 max-h-80 overflow-y-auto bg-black/40">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-pitch-cyan text-slate-950 font-semibold rounded-br-none shadow-md'
                        : 'bg-slate-800/90 text-slate-200 rounded-bl-none border border-white/10 shadow-md'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    <div
                      className={`text-[11px] mt-1 text-right ${
                        msg.role === 'user' ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {msg.time}
                    </div>
                  </div>
                </div>
              ))}

              {isBotThinking && (
                <div className="flex items-center justify-between gap-3">
                  <div className="p-3 rounded-2xl bg-slate-800 border border-white/10 text-xs text-pitch-cyan flex items-center gap-2 motion-safe:animate-pulse motion-reduce:animate-none shadow-md">
                    <Sparkles className="w-3.5 h-3.5 motion-safe:animate-spin motion-reduce:animate-none" aria-hidden="true" /> Yo‘lchi AI tahlil qilmoqda…
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelQuestion}
                    className="min-h-11 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-path"
                  >
                    <XCircle className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
                    <span>Bekor qilish</span>
                  </button>
                </div>
              )}

              {chatError && (
                <div
                  role="alert"
                  data-testid="pitch-chat-error"
                  className="p-4 rounded-2xl bg-rose-950/70 border border-coral/50 text-xs sm:text-sm text-rose-100 space-y-3"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-semibold">
                        {chatError.isTimeout
                          ? 'Yo‘lchi AI javob vaqti tugadi yoki so‘rov bekor qilindi. Qayta urinib ko‘ring.'
                          : t(chatError.messageKey)}
                      </p>
                      {chatError.isUnauthorized && (
                        <p className="text-xs text-rose-200">
                          Jonli Yo‘lchi AI bilan ishlash uchun hisobga kiring yoki Demo rejimini yoqing.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSendQuestion(chatError.prompt, true)}
                      disabled={isBotThinking}
                      className="min-h-11 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-path"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Qayta urinish</span>
                    </button>
                    {chatError.isUnauthorized && (
                      <button
                        type="button"
                        onClick={onNavigateAiTutor}
                        className="min-h-11 px-3 py-1.5 rounded-xl bg-pitch-cyan hover:bg-pitch-cyan/90 text-xs font-bold text-slate-950 inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-pitch-cyan"
                      >
                        <span>Hisobga kirish</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Sample Prompts */}
            <div className="p-3 bg-slate-950/60 border-t border-white/10">
              <div className="text-xs text-slate-400 font-bold mb-2">Namunaviy savollar (bir marta bosing):</div>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_PROMPTS.map((promptText, idx) => (
                  <button
                    type="button"
                    key={idx}
                    disabled={isBotThinking}
                    onClick={() => void handleSendQuestion(promptText)}
                    className="min-h-11 text-left text-xs px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-path"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>{promptText}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Chat Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendQuestion();
              }}
              className="p-3 bg-slate-900 border-t border-white/10 flex items-center gap-2"
            >
              <input
                type="text"
                aria-label={language === 'ru' ? 'Напишите вопрос Yo‘lchi AI' : 'Yo‘lchi AI ga savol yozing'}
                value={inputQuestion}
                onChange={(e) => setInputQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleSendQuestion();
                  }
                }}
                placeholder={language === 'ru' ? 'Задайте любой вопрос Yo‘lchi AI…' : 'Yo‘lchi AI ga ixtiyoriy savol bering…'}
                className="flex-1 h-11 min-w-0 bg-pitch-surface border-2 border-pitch-cyan/60 rounded-xl px-4 text-xs text-white placeholder-slate-400 focus-visible:outline-2 focus-visible:outline-pitch-cyan focus:border-pitch-cyan focus:bg-slate-900"
              />
              <button
                type="submit"
                aria-label={language === 'ru' ? 'Отправить вопрос' : 'Savolni yuborish'}
                disabled={isBotThinking || !inputQuestion.trim()}
                className="h-11 min-w-11 px-4 bg-pitch-cyan hover:bg-pitch-cyan/90 text-slate-950 rounded-xl font-bold transition-colors cursor-pointer shadow-md inline-flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-pitch-cyan"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>

        {/* 11. SECTION 8: /DEMO VIDEO CALLOUT & CTA */}
        <section id="demo-cta" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 relative">
          <motion.div
            whileHover={{ scale: 1.01 }}
            className="p-8 sm:p-14 rounded-3xl bg-pitch-surface border-2 border-pitch-cyan/40 shadow-paper text-center max-w-4xl mx-auto space-y-6 text-white backdrop-blur-2xl relative overflow-hidden"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 text-pitch-cyan text-xs font-black backdrop-blur-md border border-white/15">
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              6-talab: /demo sahifasi tayyor
            </div>

            <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight min-w-0 break-words">
              Haqiqiy Ekran Yozuvi va Ovozli Demo Video
            </h2>

            <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
              Hakamlar va investorlar uchun platformaning to‘liq 1-5 daqiqalik dars jarayoni, diagnostikasi va ishlash mexanizmi aks etgan maxsus <strong>/demo</strong> sahifasi tayyorlandi.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
              <button
                type="button"
                onClick={() => {
                  triggerCelebration();
                  onNavigateDemo();
                }}
                className="px-8 py-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-950 font-black text-base shadow-editorial flex items-center gap-2.5 cursor-pointer transition-transform hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-path"
              >
                <span className="text-slate-950 font-black">/demo Sahifasiga O‘tish</span>
                <ArrowRight className="w-4 h-4 text-slate-950" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerCelebration();
                  onNavigateApp();
                }}
                className="px-8 py-4 rounded-2xl bg-slate-900/90 hover:bg-slate-800 text-white font-bold text-base border border-white/25 hover:border-path shadow-editorial backdrop-blur-md flex items-center gap-2.5 transition-colors transform hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-path"
              >
                <Zap className="w-4 h-4 text-amber-400 fill-amber-400/30" aria-hidden="true" />
                <span className="text-white font-bold">Jonli Prototip</span>
              </button>
            </div>
          </motion.div>
        </section>

        {/* 12. FOOTER & FINAL CALL TO ACTION */}
        <footer className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10 text-center space-y-4 text-slate-400">
          <div className="flex items-center justify-center gap-2">
            <BilimYolLogo size="md" variant="dark" />
          </div>
          <p className="text-xs text-slate-400 max-w-xl mx-auto">
            BilimYo‘l Smart Edu: Pitch Day 3.0 (AIFU) ishtirokchisi. Barcha huquqlar himoyalangan © 2026.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-bold text-pitch-cyan">
            <button type="button" onClick={onNavigateDemo} className="inline-flex min-h-11 items-center px-2 hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-pitch-cyan">
              /demo Sahifasi
            </button>
            <button type="button" onClick={onNavigateApp} className="inline-flex min-h-11 items-center px-2 hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-pitch-cyan">
              Jonli Prototip
            </button>
            <a href="https://pitch-day.uz" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-pitch-cyan">
              pitch-day.uz Rasmiy Sayti
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
};
