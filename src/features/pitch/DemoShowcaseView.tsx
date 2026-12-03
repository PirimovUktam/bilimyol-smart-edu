import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Smartphone,
  Bot,
  Zap,
  BookOpen,
  Compass,
  TrendingUp,
  ShieldCheck,
  Video,
  Download,
  ExternalLink,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/presentation/components/Button';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';
import { useTranslation } from '@/core/locales/useTranslation';

interface DemoShowcaseViewProps {
  onNavigateCourses: () => void;
  onNavigateDashboard: () => void;
  onNavigateAiTutor: () => void;
  onNavigatePitch: () => void;
}

const DEMO_CHAPTERS = [
  {
    title: '1. Kirish va Platforma Missiyasi',
    timestamp: '00:00 - 00:11',
    secondsStart: 0,
    description: 'BilimYo‘l Smart Edu — bir xil darslik emas, har bir o‘quvchiga mos shaxsiy ta’lim yo‘lidir.',
    screen: 'pitch',
    highlightBadge: 'Platforma Missiyasi',
  },
  {
    title: '2. Fan Tanlash va Kurslar',
    timestamp: '00:11 - 00:21',
    secondsStart: 11,
    description: 'Matematika, Ingliz tili, IT va Mantiq fanlari to‘liq integratsiya qilingan, har biri mustaqil ta’lim traektoriyasiga ega.',
    screen: 'course-selection',
    highlightBadge: 'Fan Tanlash',
  },
  {
    title: '3. Daraja, Maqsad va Kunlik Vaqtni Tanlash',
    timestamp: '00:21 - 00:32',
    secondsStart: 21,
    description: 'O‘quvchi boshlang‘ich daraja, o‘quv maqsadi va kunlik vaqt byudjetini (15 / 30 / 60 daqiqa) tanlaydi.',
    screen: 'onboarding',
    highlightBadge: 'Onboarding & Profil',
  },
  {
    title: '4. Adaptiv Diagnostika Testi',
    timestamp: '00:32 - 00:44',
    secondsStart: 32,
    description: '8 ta aqlli diagnostika savoli orqali bilimdagi bo‘shliqlar xolis skanerlanadi va boshlang‘ich daraja aniqlanadi.',
    screen: 'placement',
    highlightBadge: 'Placement Test',
  },
  {
    title: '5. Ko‘nikmalar Xaritasi (Knowledge Map)',
    timestamp: '00:44 - 00:56',
    secondsStart: 44,
    description: 'O‘quvchining barcha mavzular bo‘yicha ko‘nikmalari 0% dan 100% gacha interaktiv grafik matritsada namoyon bo‘ladi.',
    screen: 'knowledge-map',
    highlightBadge: 'Bilim Xaritasi',
  },
  {
    title: '6. Shaxsiy O‘quv Yo‘li (Roadmap)',
    timestamp: '00:56 - 01:08',
    secondsStart: 56,
    description: 'Standart kitob ketma-ketligi emas, aynan shu o‘quvchi o‘rganishi zarur bo‘lgan darslar qadamma-qadam ochiladi.',
    screen: 'roadmap',
    highlightBadge: 'Adaptiv Yo‘l',
  },
  {
    title: '7. Interaktiv Nazariya va Tushuncha',
    timestamp: '01:08 - 01:19',
    secondsStart: 68,
    description: 'Boy nazariya, LaTeX formulalar va vizual tushuntirishlar bilan qoidaning mohiyati anglatiladi.',
    screen: 'lesson',
    highlightBadge: 'Nazariya & Formula',
  },
  {
    title: '8. Amaliyot va Server-Side Scoring',
    timestamp: '01:19 - 01:30',
    secondsStart: 79,
    description: 'Javoblar PostgreSQL RPC orqali serverda xavfsiz tekshiriladi, anti-cheat ball soxtalashtirishni to‘sadi.',
    screen: 'scoring',
    highlightBadge: 'Amaliyot & Scoring',
  },
  {
    title: '9. Yo‘lchi AI Pedagogik Mentori',
    timestamp: '01:30 - 01:42',
    secondsStart: 90,
    description: 'Xato bo‘lganda Yo‘lchi AI tayyor javobni bermasdan, tushunishga yordam beradi va mustahkamlovchi mashq beradi.',
    screen: 'ai-tutor',
    highlightBadge: 'Yo‘lchi AI & Gemini',
  },
  {
    title: '10. O‘quvchi Dashboardi va Doimiy Rivojlanish',
    timestamp: '01:42 - 01:54',
    secondsStart: 102,
    description: 'Bosh sahifada kunlik darslar, to‘plangan XP, streak va o‘zlashtirish foizining yaxlit ko‘rinishi.',
    screen: 'dashboard',
    highlightBadge: 'Dashboard',
  },
  {
    title: '11. O‘zlashtirish dinamikasi',
    timestamp: '01:54 - 02:03',
    secondsStart: 114,
    description: 'O‘quvchi natijalari real vaqtda yangilanadi va shaxsiy rivojlanish dinamikasida aks etadi.',
    screen: 'dashboard',
    highlightBadge: 'Progress',
  },
  {
    title: '12. Yakun (Pitch Day 3.0)',
    timestamp: '02:03 - 02:07',
    secondsStart: 123,
    description: 'BilimYo‘l Smart Edu: Darslik emas — shaxsiy ta’lim yo‘li. Har bir o‘quvchiga o‘z imkoniyatlarini ochish uchun ishonchli zanjir.',
    screen: 'pitch',
    highlightBadge: 'Pitch Day 3.0',
  },
];

const TOTAL_DURATION_SECONDS = 127; // 2 minutes 7 seconds (Exact MP4 length: 127.44s)

export const DemoShowcaseView: React.FC<DemoShowcaseViewProps> = ({
  onNavigateCourses,
  onNavigateDashboard,
  onNavigateAiTutor,
  onNavigatePitch,
}) => {
  // Player mode: real MP4 video or interactive simulation
  const [playerMode, setPlayerMode] = useState<'video' | 'simulation'>('video');

  // Video element ref and playback state
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Simulation state
  const { language } = useTranslation();
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentSeconds, setCurrentSeconds] = useState(25);
  const [isMuted, setIsMuted] = useState(false);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);

  const seekSimulation = (nextSeconds: number) => {
    const clamped = Math.max(0, Math.min(TOTAL_DURATION_SECONDS, Math.floor(nextSeconds)));
    setCurrentSeconds(clamped);
    const foundIndex = DEMO_CHAPTERS.findLastIndex((c) => clamped >= c.secondsStart);
    if (foundIndex !== -1) {
      setActiveChapterIndex(foundIndex);
    }
  };

  // Simulation timer (pure state updater; chapter sync happens cleanly via effect below)
  useEffect(() => {
    if (playerMode !== 'simulation' || !isPlaying) return undefined;
    const interval = setInterval(() => {
      setCurrentSeconds((prev) => (prev >= TOTAL_DURATION_SECONDS ? 0 : prev + 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [playerMode, isPlaying]);

  useEffect(() => {
    if (playerMode !== 'simulation' || !isPlaying) return;
    const foundIndex = DEMO_CHAPTERS.findLastIndex((c) => currentSeconds >= c.secondsStart);
    if (foundIndex !== -1) {
      setActiveChapterIndex((prev) => (prev === foundIndex ? prev : foundIndex));
    }
  }, [playerMode, isPlaying, currentSeconds]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const currentChapter = DEMO_CHAPTERS[activeChapterIndex] || DEMO_CHAPTERS[0];

  const handleToggleVideoPlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current
        .play()
        .then(() => {
          setIsVideoPlaying(true);
          setVideoError(null);
        })
        .catch((err) => {
          console.warn('Video playback trigger:', err);
          // If browser blocked unmuted autoplay, try with muted
          if (videoRef.current) {
            videoRef.current.muted = true;
            videoRef.current.play().then(() => {
              setIsVideoPlaying(true);
              setVideoError(null);
            }).catch(() => {
              setVideoError("Videoni ijro etishda xatolik yuz berdi. Iltimos quyidagi 'Alohida oynada ochish' havolasidan foydalaning.");
            });
          }
        });
    } else {
      videoRef.current.pause();
      setIsVideoPlaying(false);
    }
  };

  const handleJumpToChapter = (idx: number) => {
    setActiveChapterIndex(idx);
    const targetSeconds = DEMO_CHAPTERS[idx].secondsStart;
    setCurrentSeconds(targetSeconds);

    if (playerMode === 'video' && videoRef.current) {
      videoRef.current.currentTime = targetSeconds;
      videoRef.current.play().then(() => {
        setIsVideoPlaying(true);
        setVideoError(null);
      }).catch(() => {});
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-canvas text-ink selection:bg-[var(--cta-primary)] selection:text-white">
      {/* Background Decorative Mesh Gradients */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-brand/25 rounded-full blur-[140px]" />
        <div className="absolute top-1/3 -right-40 w-[500px] h-[500px] bg-path/20 rounded-full blur-[160px]" />
        <div className="absolute bottom-10 left-1/4 w-[450px] h-[450px] bg-mint/15 rounded-full blur-[150px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        {/* TOP BAR */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-hairline">
          <div className="flex items-center gap-3">
            <BilimYolLogo size="md" />
            <span className="text-slatefine">/</span>
            <span className="text-xs font-black uppercase tracking-wider text-[var(--status-teal-fg)] bg-[var(--status-teal-bg)] border border-[var(--status-teal-border)] px-2.5 py-1 rounded-xl">
              Demo Showcase (/demo)
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigatePitch}
              className="inline-flex min-h-11 items-center px-2 text-xs font-bold text-slatefine hover:text-ink transition-colors cursor-pointer"
            >
              ← Pitch Day 3.0 Taqdimotiga Qaytish
            </button>
            <Button
              variant="primary"
              size="sm"
              onClick={onNavigateCourses}
              className="bg-[var(--cta-primary)] hover:bg-[var(--cta-primary-hover)] text-white font-black text-xs px-4 py-2 rounded-xl cursor-pointer shadow-sm"
            >
              Jonli Prototipni Ochish <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* DEMO HERO HEADER */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[var(--status-blue-bg)] border border-[var(--status-blue-border)] text-[var(--status-blue-fg)] text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Pitch Day 3.0 — 6-Talab: /demo Sahifasi</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-ink tracking-tight">
            BilimYo‘l Smart Edu Demo Videosi
          </h1>

          <p className="text-sm sm:text-base text-slatefine leading-relaxed">
            Haqiqiy ishlayotgan ilovadan 16:9 desktop (1920×1080) formatida yozib olingan 2 daqiqa 7 soniyalik ovozli demo video: diagnostikadan tortib to Yo‘lchi AI orqali darsni mustahkamlashgacha.
          </p>

          {/* Mode Switcher Tabs */}
          <div className="inline-flex p-1 rounded-2xl bg-sand border border-hairline">
            <button
              type="button"
              aria-pressed={playerMode === 'video'}
              onClick={() => setPlayerMode('video')}
              className={`flex min-h-11 items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                playerMode === 'video'
                  ? 'bg-[#0E7490] text-white shadow-md font-black'
                  : 'text-slatefine hover:text-ink'
              }`}
            >
              <Video className="w-3.5 h-3.5" aria-hidden="true" />
              <span>1. Haqiqiy MP4 Video Pleer (16:9 Ovozli)</span>
            </button>
            <button
              type="button"
              aria-pressed={playerMode === 'simulation'}
              onClick={() => setPlayerMode('simulation')}
              className={`flex min-h-11 items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                playerMode === 'simulation'
                  ? 'bg-[var(--cta-primary)] text-white shadow-md font-black'
                  : 'text-slatefine hover:text-ink'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>2. Interaktiv Qadamlar Simulyatori</span>
            </button>
          </div>
        </div>

        {/* 6.1. DEMO-VIDEO PLAYER CONTAINER */}
        <div className="rounded-3xl bg-paper border border-hairline shadow-xl overflow-hidden">
          {/* Top Video Header Bar */}
          <div className="p-4 bg-sand border-b border-hairline flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5">
                <span className="w-3 h-3 rounded-full bg-rose-500 inline-block" />
                <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
                <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
              </div>
              <span className="text-xs font-bold text-ink">
                BilimYo‘l Smart Edu — Haqiqiy Mahsulot Ekran Yozuvi (1080p Desktop • O‘zbekcha Ovoz)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[var(--status-teal-bg)] text-[var(--status-teal-fg)] text-[10px] font-black border border-[var(--status-teal-border)]">
                1920×1080 Full HD (16:9)
              </span>
              <a
                href="/videos/bilimyol-pitch-demo.mp4"
                download="bilimyol-pitch-demo.mp4"
                className="min-h-11 px-3 py-1 rounded-lg bg-paper hover:bg-sand text-ink border border-hairline text-[11px] font-bold inline-flex items-center gap-1 transition-colors shadow-sm"
                title="Videoni yuklab olish"
              >
                <Download className="w-3 h-3" aria-hidden="true" />
                <span>MP4</span>
              </a>
            </div>
          </div>

          {/* MAIN PLAYER AREA */}
          {playerMode === 'video' ? (
            /* 1. Real Video Player with Dual MP4/WebM Fallback */
            <div className="w-full bg-black/90 p-4 sm:p-8 flex flex-col items-center justify-center">
              <div className="w-full max-w-4xl rounded-2xl overflow-hidden shadow-2xl border-2 border-path/30 bg-black aspect-video relative group">
                <video
                  ref={videoRef}
                  poster="/videos/bilimyol-pitch-demo-poster.jpg"
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain bg-black text-white cursor-pointer"
                  onClick={handleToggleVideoPlay}
                  onPlay={() => {
                    setIsVideoPlaying(true);
                    setVideoError(null);
                  }}
                  onPause={() => setIsVideoPlaying(false)}
                  onError={() => {
                    setVideoError('Video formatini avtomatik yuklashda cheklov yuz berdi. Quyidagi havolalar orqali to‘g‘ridan-to‘g‘ri oching.');
                  }}
                >
                  <source src="/videos/bilimyol-pitch-demo.mp4" type="video/mp4" />
                  <source src="/videos/bilimyol-pitch-demo.webm" type="video/webm" />
                  <track
                    kind="captions"
                    src="/videos/bilimyol-pitch-demo.vtt"
                    srcLang="uz"
                    label="O‘zbekcha subtitrlar"
                    default
                  />
                  Sizning brauzeringiz HTML5 videoni qo‘llab-quvvatlamaydi.
                </video>

                {/* Big Center Play Overlay Button when paused */}
                {!isVideoPlaying && !videoError && (
                  <button
                    type="button"
                    onClick={handleToggleVideoPlay}
                    className="absolute inset-0 m-auto w-20 h-20 rounded-full bg-[#22D3EE] hover:bg-[#38BDF8] text-slate-950 flex items-center justify-center shadow-2xl shadow-cyan-400/40 transition-all hover:scale-110 cursor-pointer z-20 backdrop-blur-sm"
                    title={language === 'ru' ? 'Воспроизвести видео' : 'Videoni qo‘yish'}
                    aria-label={language === 'ru' ? 'Воспроизвести видео' : 'Videoni ijro etish'}
                  >
                    <Play className="w-9 h-9 fill-current ml-1" aria-hidden="true" />
                  </button>
                )}

                {/* Error Banner Fallback if decoding error occurs */}
                {videoError && (
                  <div className="absolute inset-0 bg-slate-950/95 p-6 flex flex-col items-center justify-center text-center space-y-4 z-30">
                    <AlertCircle className="w-12 h-12 text-amber-400" aria-hidden="true" />
                    <p className="text-xs text-slate-200 max-w-xs">{videoError}</p>
                    <div className="flex flex-wrap gap-2 justify-center">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={handleToggleVideoPlay}
                        className="min-h-11 bg-[#22D3EE] hover:bg-[#38BDF8] text-slate-950 font-bold text-xs"
                      >
                        <RefreshCw className="w-3.5 h-3.5 mr-1" aria-hidden="true" /> Qayta urinish
                      </Button>
                      <a
                        href="/videos/bilimyol-pitch-demo.mp4"
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-11 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white font-bold inline-flex items-center gap-1"
                      >
                        Alohida ochish ↗
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Direct Playback Action Bar */}
              <div className="w-full max-w-xl mt-4 p-3 rounded-2xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleVideoPlay}
                    className="min-h-11 px-4 py-2 rounded-xl bg-[#22D3EE] hover:bg-[#38BDF8] text-slate-950 font-black flex items-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95"
                  >
                    {isVideoPlaying ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>To‘xtatish</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>▶ Videoni Qo‘yish</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (videoRef.current) {
                        videoRef.current.currentTime = 0;
                        videoRef.current.play().then(() => setIsVideoPlaying(true)).catch(() => {});
                      }
                    }}
                    className="min-h-11 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title="Boshidan ijro etish"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Boshiga</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-slate-300 text-[11px]">
                  <span className="flex items-center gap-1 text-cyan-300 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    H.264 & WebM HD
                  </span>
                  <span>•</span>
                  <a
                    href="/videos/bilimyol-pitch-demo.mp4"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center px-1 hover:text-white underline text-slate-300 font-semibold"
                  >
                    Yangi tabda ochish ↗
                  </a>
                </div>
              </div>
            </div>
          ) : (
            /* 2. Interactive Chapter Simulation Player */
            <div>
              <div className="relative aspect-video max-h-[540px] w-full bg-black flex items-center justify-center overflow-hidden">
                <AnimatePresence mode="wait">
                  {currentChapter.screen === 'course-selection' && (
                    <motion.div
                      key="screen-1"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center shadow-lg">
                        <BookOpen className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-cyan-300 font-bold uppercase tracking-wider">
                          1-Qadam: Fan Tanlash
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          Matematika, Ingliz tili, IT va Mantiq Kurslari
                        </h2>
                        <p className="text-xs text-slate-300">
                          O‘quvchi platformaga kirgach, o‘rganmoqchi bo‘lgan fanini tanlaydi va o‘z maqsadini belgilaydi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'placement' && (
                    <motion.div
                      key="screen-2"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 text-cyan-300 flex items-center justify-center shadow-lg">
                        <Compass className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-cyan-300 font-bold uppercase tracking-wider">
                          2-Qadam: Adaptiv Diagnostika
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          8 Savol orqali Bo‘shliqlarni Aniqlash
                        </h2>
                        <p className="text-xs text-slate-300">
                          Standart test emas, har bir javobga qarab qiyinlik darajasi o‘zgaruvchi aqlli placement test.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'roadmap' && (
                    <motion.div
                      key="screen-3"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 text-cyan-300 flex items-center justify-center shadow-lg">
                        <Zap className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-cyan-300 font-bold uppercase tracking-wider">
                          3-Qadam: Shaxsiy Ta’lim Yo‘li
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          0-100% Ko‘nikmalar Xaritasi (Knowledge Map)
                        </h2>
                        <p className="text-xs text-slate-300">
                          O‘quvchining zaif nuqtalari aniqlanib, bosqichma-bosqich o‘zlashtirish yo‘li tuziladi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'lesson' && (
                    <motion.div
                      key="screen-4"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-cyan-950 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <YolchiAIMascot size="lg" mood="explaining" />
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-cyan-300 font-bold uppercase tracking-wider">
                          4-Qadam: Interaktiv Dars
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          Nazariya, Misol va Amaliy Mashq
                        </h2>
                        <p className="text-xs text-slate-300">
                          Tushuncha beriladi, misollar ko‘rsatiladi va o‘quvchi javob yuborib o‘zlashtirishni tekshiradi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'scoring' && (
                    <motion.div
                      key="screen-5"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-emerald-950 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shadow-lg">
                        <ShieldCheck className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-emerald-300 font-bold uppercase tracking-wider">
                          5-Qadam: Server-Side Scoring & Anti-Cheat
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          Serverda Xolis Tekshiruv & +20 XP
                        </h2>
                        <p className="text-xs text-slate-300">
                          Javoblar server RPC orqali xolis tekshiriladi, ballar va XP xavfsiz hisoblanadi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'ai-tutor' && (
                    <motion.div
                      key="screen-6"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 text-cyan-300 flex items-center justify-center shadow-lg">
                        <Bot className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-cyan-300 font-bold uppercase tracking-wider">
                          6-Qadam: Yo‘lchi AI Mentori
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          Xatolikni Pedagogik Tushuntirish
                        </h2>
                        <p className="text-xs text-slate-300">
                          Yo‘lchi AI (Gemini 3.6 Flash) tayyor javobni emas, xatoning tub sababini tushuntiradi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'onboarding' && (
                    <motion.div
                      key="screen-onboarding"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center shadow-lg">
                        <Compass className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-amber-300 font-bold uppercase tracking-wider">
                          2-Qadam: O‘quv Maqsadi
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          Daraja, Maqsad va Kunlik Vaqtni Tanlash
                        </h2>
                        <p className="text-xs text-slate-300">
                          Boshlang‘ich daraja, o‘quv maqsadi va kunlik vaqt byudjeti (15 / 30 / 60 daqiqa) tanlanadi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'knowledge-map' && (
                    <motion.div
                      key="screen-knowledge-map"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 text-cyan-300 flex items-center justify-center shadow-lg">
                        <Zap className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-cyan-300 font-bold uppercase tracking-wider">
                          4-Qadam: Ko‘nikmalar Xaritasi
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          0-100% Bilim Matritsasi (Knowledge Map)
                        </h2>
                        <p className="text-xs text-slate-300">
                          Har bir mavzuning o‘zlashtirish foizi va zaif/kuchli nuqtalar aniq tahlil qilinadi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'dashboard' && (
                    <motion.div
                      key="screen-7"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-emerald-950 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shadow-lg">
                        <TrendingUp className="w-8 h-8" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-emerald-300 font-bold uppercase tracking-wider">
                          10-Qadam: O‘quvchi Dashboardi
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          Bilim O‘sishi, Streak va Natijalar
                        </h2>
                        <p className="text-xs text-slate-300">
                          Har bir darsdan so‘ng o‘quvchining bilim darajasi real vaqtda yangilanadi.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {currentChapter.screen === 'pitch' && (
                    <motion.div
                      key="screen-pitch"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full p-8 flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-center space-y-6"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center shadow-lg">
                        <Sparkles className="w-8 h-8 text-amber-300" />
                      </div>
                      <div className="space-y-2 max-w-lg">
                        <span className="text-xs text-cyan-300 font-bold uppercase tracking-wider">
                          11-Qadam: Xulosa
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                          BilimYo‘l — Darslik emas, shaxsiy ta’lim yo‘li
                        </h2>
                        <p className="text-xs text-slate-300">
                          Pitch Day 3.0 uchun tayyorlangan milliy sun’iy intellekt ta’lim platformasi.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Floating Chapter Badge */}
                <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-black/75 border border-white/15 text-cyan-300 text-[11px] font-bold">
                  {currentChapter.highlightBadge}
                </div>
              </div>

              {/* Scrubber Controls */}
              <div className="p-4 bg-sand border-t border-hairline space-y-3">
                <div className="space-y-1">
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label={language === 'ru' ? 'Шкала времени демо' : 'Demo vaqt chizig‘i'}
                    aria-valuemin={0}
                    aria-valuemax={TOTAL_DURATION_SECONDS}
                    aria-valuenow={currentSeconds}
                    aria-valuetext={`${formatTime(currentSeconds)} / ${formatTime(TOTAL_DURATION_SECONDS)}`}
                    className="w-full py-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const clickX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                      const ratio = rect.width > 0 ? clickX / rect.width : 0;
                      seekSimulation(ratio * TOTAL_DURATION_SECONDS);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        seekSimulation(currentSeconds + 5);
                      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        seekSimulation(currentSeconds - 5);
                      } else if (e.key === 'Home') {
                        e.preventDefault();
                        seekSimulation(0);
                      } else if (e.key === 'End') {
                        e.preventDefault();
                        seekSimulation(TOTAL_DURATION_SECONDS);
                      }
                    }}
                  >
                    <div className="w-full h-2.5 bg-muted hover:h-3.5 rounded-full relative transition-all">
                      <div
                        className="h-full bg-gradient-to-r from-[#0E7490] to-[#4F46E5] rounded-full relative"
                        style={{ width: `${(currentSeconds / TOTAL_DURATION_SECONDS) * 100}%` }}
                      >
                        <span className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-paper shadow-md border border-hairline" />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between text-[11px] text-slatefine font-mono">
                    <span>{formatTime(currentSeconds)}</span>
                    <span className="text-ink font-bold">{currentChapter.title}</span>
                    <span>{formatTime(TOTAL_DURATION_SECONDS)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label={isPlaying ? (language === 'ru' ? 'Пауза' : 'Pauza') : (language === 'ru' ? 'Воспроизвести' : 'Ijro etish')}
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-[#0E7490] hover:bg-[#155E75] text-white font-bold transition-all cursor-pointer shadow-sm"
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-current" aria-hidden="true" /> : <Play className="w-4 h-4 fill-current" aria-hidden="true" />}
                    </button>

                    <button
                      type="button"
                      aria-label={language === 'ru' ? 'Начать сначала' : 'Qayta boshlash'}
                      onClick={() => {
                        seekSimulation(0);
                        setIsPlaying(true);
                      }}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-paper hover:bg-sand text-ink border border-hairline shadow-sm transition-colors cursor-pointer"
                      title={language === 'ru' ? 'Начать сначала' : 'Qayta boshlash'}
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      aria-label={isMuted ? (language === 'ru' ? 'Включить звук' : 'Ovozni yoqish') : (language === 'ru' ? 'Выключить звук' : 'Ovozni o‘chirish')}
                      onClick={() => setIsMuted(!isMuted)}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-paper hover:bg-sand text-ink border border-hairline shadow-sm transition-colors cursor-pointer"
                    >
                      {isMuted ? <VolumeX className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={onNavigateCourses}
                    className="bg-[#0E7490] hover:bg-[#155E75] text-white font-extrabold text-xs px-4 py-2 rounded-xl cursor-pointer shadow-sm"
                  >
                    ⚡ Bu Qadamni Jonli Sinash
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* CHAPTERS NAVIGATION CARDS */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold text-slatefine uppercase tracking-wider">
            Video Bo‘limlari va Vaqt Belgilari (Timeline)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
            {DEMO_CHAPTERS.map((ch, idx) => (
              <button
                key={idx}
                type="button"
                aria-pressed={activeChapterIndex === idx}
                onClick={() => handleJumpToChapter(idx)}
                className={`p-3 rounded-2xl text-left border transition-all cursor-pointer flex flex-col justify-between ${
                  activeChapterIndex === idx
                    ? 'bg-[var(--status-teal-bg)] border-[var(--status-teal-border)] shadow-sm text-[var(--status-teal-fg)]'
                    : 'bg-paper border-hairline hover:bg-sand text-ink shadow-sm'
                }`}
              >
                <div>
                  <span className="text-[10px] text-path font-bold block">{ch.timestamp}</span>
                  <span className="block text-xs font-bold text-ink mt-1 leading-tight">{ch.title}</span>
                </div>
                <span className="text-[10px] text-slatefine mt-2 block font-medium">
                  {activeChapterIndex === idx ? '▶ Faol' : 'Ko‘rish →'}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* 6.2. DEMO-VIDEONING BATAFSIL TAVSIFI */}
        <section className="p-8 sm:p-10 rounded-3xl bg-paper border border-hairline shadow-sm space-y-6">
          <div className="border-b border-hairline pb-4">
            <span className="text-[var(--status-teal-fg)] bg-[var(--status-teal-bg)] border border-[var(--status-teal-border)] px-3 py-1 rounded-full text-xs font-black tracking-widest uppercase">
              6.2-TALAB: TAVSIF
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink mt-2">
              Demo-videoning Pedagogik va Texnologik Tavsifi
            </h2>
          </div>

          <div className="space-y-4 text-graphite text-sm sm:text-base leading-relaxed">
            <p>
              Ushbu demo-video <strong>BilimYo‘l Smart Edu</strong> platformasining haqiqiy arxitekturasi va o‘quvchi ta’lim traektoriyasini boshidan oxirigacha yaqqol namoyish etadi:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="p-5 rounded-2xl bg-sand border border-hairline space-y-2">
                <h3 className="font-bold text-path flex items-center gap-2">
                  <Compass className="w-4 h-4 text-path" /> 1. Adaptiv Bo‘shliqni Aniqlash (00:00 - 00:44)
                </h3>
                <p className="text-xs text-slatefine leading-relaxed">
                  O‘quvchi fanni tanlaydi (Matematika, Ingliz tili, IT yoki Mantiq). 8 ta adaptiv savoldan iborat placement test o‘quvchining xatolarini o‘rganib, uning qaysi mavzularda oqsayotganini aniq bilim xaritasiga tushiradi.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-sand border border-hairline space-y-2">
                <h3 className="font-bold text-brand-dark flex items-center gap-2">
                  <Zap className="w-4 h-4 text-brand" /> 2. Shaxsiy Ta’lim Yo‘li & Dars (00:44 - 01:19)
                </h3>
                <p className="text-xs text-slatefine leading-relaxed">
                  O‘quvchiga standart kitobdagi barcha mavzular emas, aynan uning bo‘shlig‘i va kunlik vaqt byudjetiga (15 / 30 / 60 daqiqa) mos qadamli yo‘l ochiladi. Dars nazariya, vizual modellar va amaliy mashqlar orqali bosqichma-bosqich o‘zlashtiriladi.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-sand border border-hairline space-y-2">
                <h3 className="font-bold text-mint flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-mint" /> 3. Server-Side Scoring & Anti-Cheat (01:19 - 01:42)
                </h3>
                <p className="text-xs text-slatefine leading-relaxed">
                  O‘quvchi brauzer konsoli orqali javoblarni ko‘ra olmaydi yoki XP ni soxtalashtira olmaydi. PostgreSQL RPC funksiyasi serverda javobni xolis tekshirib, xavfsiz ball beradi.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-sand border border-hairline space-y-2">
                <h3 className="font-bold text-brand-dark flex items-center gap-2">
                  <Bot className="w-4 h-4 text-brand" /> 4. Yo‘lchi AI & Natijalar (01:42 - 02:07)
                </h3>
                <p className="text-xs text-slatefine leading-relaxed">
                  Supabase Edge Function orqali Yo‘lchi AI (Gemini 3.6 Flash) mentori xatolikning asl sababini pedagogik uslubda tushuntiradi. O‘quvchi paneli bilim darajasi o‘sganini real vaqtda aks ettiradi.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 6.3. ISHLAYOTGAN PROTOTIP HAVOLALARI */}
        <section className="p-8 sm:p-12 rounded-3xl bg-gradient-to-r from-[#0E7490] via-[#4F46E5] to-[#4338CA] text-white shadow-xl text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/20 text-white text-xs font-black backdrop-blur-md">
            <CheckCircle2 className="w-3.5 h-3.5" />
            6.3-TALAB: ISHLAYOTGAN PROTOTIP HAVOLASI
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
            Hozirning O‘zida Jonli Prototipni Sinab Ko‘ring
          </h2>

          <p className="text-cyan-50 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            Hakamlar va investorlar to‘g‘ridan-to‘g‘ri brauzerda yoki mobil ilova orqali real ta’lim jarayonini o‘z ko‘zlari bilan sinab ko‘rishlari mumkin:
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Button
              variant="primary"
              size="md"
              onClick={onNavigateCourses}
              className="bg-white hover:bg-slate-100 text-slate-950 font-black px-8 py-3.5 rounded-2xl shadow-xl flex items-center gap-3 cursor-pointer text-sm transition-all transform hover:-translate-y-0.5"
            >
              <Zap className="w-4 h-4 fill-current text-amber-600" />
              1. Fanni Tanlash va Diagnostika (/courses)
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={onNavigateDashboard}
              className="bg-white/15 hover:bg-white/25 border border-white/35 text-white font-bold px-8 py-3.5 rounded-2xl flex items-center gap-3 cursor-pointer text-sm backdrop-blur-md"
            >
              <TrendingUp className="w-4 h-4 text-emerald-300" />
              2. O‘quvchi Dashboardini Ko‘rish (/dashboard)
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={onNavigateAiTutor}
              className="bg-white/15 hover:bg-white/25 border border-white/35 text-white font-bold px-8 py-3.5 rounded-2xl flex items-center gap-3 cursor-pointer text-sm backdrop-blur-md"
            >
              <Bot className="w-4 h-4 text-cyan-200" />
              3. Yo‘lchi AI Chatini Sinash (/ai-tutor)
            </Button>

            <a
              href="https://github.com/pirimovuktam/bilimyol-smart-edu"
              target="_blank"
              rel="noreferrer"
              className="px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/30 text-white font-bold flex items-center gap-2 text-sm transition-colors backdrop-blur-md"
            >
              <ExternalLink className="w-4 h-4" />
              GitHub Repozitoriyasi (Open Source)
            </a>
          </div>
        </section>
      </div>
    </div>
    </MotionConfig>
  );
};
