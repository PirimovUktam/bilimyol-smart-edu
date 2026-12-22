import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpenCheck,
  CircleDot,
  Gamepad2,
  Heart,
  LockKeyhole,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { useTranslation } from "@/core/locales/useTranslation";
import { Button } from "@/presentation/components/Button";
import {
  advanceRunner,
  createRunnerState,
  getRunnerRank,
  jumpRunner,
  moveRunner,
  readRunnerRecord,
  saveRunnerResult,
  startRunner,
  toggleRunnerPause,
  type RunnerRecord,
  type RunnerEvent,
  type RunnerState,
  type RunnerStatus,
} from "./gameEngine";
import { drawRunnerScene } from "./gameScene";
import { getRunnerFrameSounds, getRunnerResultSounds, isRunnerSoundEnabled, playRunnerSound, setRunnerSoundEnabled, suspendRunnerAudio } from "./gameAudio";

const SECTOR_NAMES = [
  { uz: "Yorug‘lik bekati", ru: "Станция света" },
  { uz: "Sayyoralar yo‘li", ru: "Путь планет" },
  { uz: "Kashfiyotlar kamari", ru: "Пояс открытий" },
] as const;

const SECTOR_HINTS = [
  { uz: "Yorug‘lik kristalini tuting — yulduzlar o‘zidan nur taratadi", ru: "Поймайте кристалл света — звёзды излучают его сами" },
  { uz: "Sayyora belgisini toping — u yulduz nurini qaytaradi", ru: "Найдите планету — она отражает свет звезды" },
  { uz: "Asteroid ustidan sakrang — u kichik toshli osmon jismi", ru: "Перепрыгните астероид — это небольшое каменное тело" },
] as const;

const DISCOVERIES = [
  {
    icon: Sun,
    uz: { title: "Yulduzlar o‘zidan nur chiqaradi", fact: "Yulduzlar, jumladan Quyosh, o‘zidan yorug‘lik va issiqlik chiqaradi." },
    ru: { title: "Звёзды светят сами", fact: "Звёзды, в том числе Солнце, сами излучают свет и тепло." },
  },
  {
    icon: Orbit,
    uz: { title: "Sayyoralar yulduz nurini qaytaradi", fact: "Sayyoralar yulduzlar kabi ko‘rinadigan yorug‘lik chiqarmaydi; biz ularni ko‘pincha yulduz nurini qaytargani uchun ko‘ramiz." },
    ru: { title: "Планеты отражают свет звезды", fact: "Планеты не излучают видимый свет, как звёзды; чаще всего мы видим их благодаря отражённому звёздному свету." },
  },
  {
    icon: CircleDot,
    uz: { title: "Asteroidlar — tosh jismlar", fact: "Asteroidlar — Quyosh atrofida aylanadigan kichik tosh va metall jismlar." },
    ru: { title: "Астероиды — каменные тела", fact: "Астероиды — небольшие каменные и металлические тела, которые вращаются вокруг Солнца." },
  },
] as const;

const DISCOVERY_HINTS = [
  { uz: "Birinchi bekatda yorug‘lik kristalini tuting.", ru: "Поймайте кристалл света на первой станции." },
  { uz: "Ikkinchi bekatda sayyora bilan uchrashing.", ru: "Встретьте планету на второй станции." },
  { uz: "Uchinchi bekatda asteroid ustidan sakrang.", ru: "Перепрыгните астероид на третьей станции." },
] as const;

const RUNNER_RANK_NAMES = [
  { uz: "Koinot sayyohi", ru: "Космический путешественник" },
  { uz: "Yulduz izlovchi", ru: "Искатель звёзд" },
  { uz: "Orbita tadqiqotchisi", ru: "Исследователь орбит" },
  { uz: "Galaktika bilimdoni", ru: "Знаток галактики" },
  { uz: "Ziyo sardori", ru: "Мастер знаний" },
] as const;

const formatNumber = (value: number, language: string) =>
  new Intl.NumberFormat(language === "ru" ? "ru-RU" : "uz-UZ", {
    maximumFractionDigits: 0,
  }).format(Math.floor(value));

export function CosmicRunnerView({ onBack }: { onBack?: () => void } = {}) {
  const { language } = useTranslation();
  const ru = language === "ru";
  const t = (uz: string, russian: string) => ru ? russian : uz;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<RunnerState>(createRunnerState());
  const visualLaneRef = useRef(1);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const runIdRef = useRef(0);
  const savedRunIdRef = useRef(0);
  const [game, setGame] = useState(gameRef.current);
  const [record, setRecord] = useState<RunnerRecord>(readRunnerRecord);
  const [saved, setSaved] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(isRunnerSoundEnabled);
  const previousSoundStateRef = useRef<{ event: RunnerEvent; eventSequence: number; status: RunnerStatus }>({
    event: null,
    eventSequence: 0,
    status: "ready",
  });
  const newRecordRef = useRef(false);
  const [newRecord, setNewRecord] = useState(false);

  const commit = useCallback((next: RunnerState) => {
    gameRef.current = next;
    setGame(next);
  }, []);

  const start = useCallback(() => {
    runIdRef.current += 1;
    visualLaneRef.current = 1;
    setSaved(true);
    newRecordRef.current = false;
    setNewRecord(false);
    commit(startRunner());
    playRunnerSound("start");
  }, [commit]);

  const toggleSound = useCallback(() => {
    const next = !soundEnabled;
    setRunnerSoundEnabled(next);
    setSoundEnabled(next);
  }, [soundEnabled]);

  const move = useCallback((direction: -1 | 1) => {
    const current = gameRef.current;
    const next = moveRunner(current, direction);
    if (next !== current) playRunnerSound("move");
    commit(next);
  }, [commit]);

  const jump = useCallback(() => {
    const current = gameRef.current;
    const next = jumpRunner(current);
    if (next !== current) playRunnerSound("jump");
    commit(next);
  }, [commit]);

  const togglePause = useCallback(() => {
    const current = gameRef.current;
    const next = toggleRunnerPause(current);
    if (next.status === "paused") playRunnerSound("pause");
    else if (next.status === "running" && current.status === "paused") playRunnerSound("resume");
    commit(next);
  }, [commit]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setReducedMotion(media.matches);
    updateMotionPreference();
    media.addEventListener("change", updateMotionPreference);
    return () => media.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    if (game.status !== "over" && game.status !== "complete") return;
    if (savedRunIdRef.current === runIdRef.current) return;
    savedRunIdRef.current = runIdRef.current;
    const result = saveRunnerResult(gameRef.current);
    setRecord(result.record);
    setSaved(result.saved);
    newRecordRef.current = result.newRecord;
    setNewRecord(result.newRecord);
  }, [game.status]);

  useEffect(() => {
    const previous = previousSoundStateRef.current;
    if ((game.status === "complete" || game.status === "over") && previous.status !== game.status) {
      getRunnerResultSounds(game.status, newRecordRef.current).forEach((sound, index) => {
        playRunnerSound(sound, index === 0 ? 0 : 360);
      });
    }
    previousSoundStateRef.current = { event: game.event, eventSequence: game.eventSequence, status: game.status };
  }, [game.event, game.eventSequence, game.eventSource, game.status]);

  useEffect(() => {
    if (game.status === "running") stageRef.current?.focus({ preventScroll: true });
    else if (game.status === "paused") {
      stageRef.current?.querySelector<HTMLButtonElement>(".cosmic-start-button")?.focus({ preventScroll: true });
    }
  }, [game.status]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" || document.hidden) {
        suspendRunnerAudio();
        if (gameRef.current.status === "running") {
          // Pause silently when tab becomes hidden so no pause sound leaks in background.
          commit(toggleRunnerPause(gameRef.current));
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      suspendRunnerAudio();
    };
  }, [commit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    let width = 0;
    let height = 0;
    let pixelRatio = 0;
    let frameId = 0;
    let previousTime = performance.now();
    let lastPublish = previousTime;

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, bounds.width);
      const nextHeight = Math.max(1, bounds.height);
      const nextPixelRatio = Math.min(1.5, window.devicePixelRatio || 1);
      if (nextWidth !== width || nextHeight !== height || nextPixelRatio !== pixelRatio) {
        width = nextWidth;
        height = nextHeight;
        pixelRatio = nextPixelRatio;
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      }
    };

    const draw = (time: number) => {
      drawRunnerScene(
        context,
        width,
        height,
        gameRef.current,
        time,
        visualLaneRef.current,
        reducedMotion,
      );
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    resizeObserver.observe(canvas);
    resize();
    draw(performance.now());
    window.addEventListener("resize", resize);

    const frame = (time: number) => {
      const delta = Math.min(80, time - previousTime);
      previousTime = time;
      const next = advanceRunner(gameRef.current, delta);
      const frameSounds = getRunnerFrameSounds(gameRef.current, next);
      frameSounds.forEach((sound, index) => playRunnerSound(sound, index * 140));
      gameRef.current = next;
      if (reducedMotion) visualLaneRef.current = next.lane;
      else visualLaneRef.current += (next.lane - visualLaneRef.current) * (1 - Math.exp(-delta / 65));
      draw(time);

      if (time - lastPublish >= 120 || next.status !== "running") {
        lastPublish = time;
        setGame(next);
      }
      if (next.status === "running") frameId = requestAnimationFrame(frame);
    };

    if (game.status === "running") frameId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [game.status, reducedMotion]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, textarea, select")) return;
    if (gameRef.current.status !== "running" && gameRef.current.status !== "paused") return;

    if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
      event.preventDefault();
      move(1);
    } else if (event.code === "Space" || event.key === "ArrowUp" || event.key.toLowerCase() === "w") {
      event.preventDefault();
      jump();
    } else if (event.key === "Escape" || event.key.toLowerCase() === "p") {
      event.preventDefault();
      togglePause();
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") return;
    const target = event.target as HTMLElement;
    if (target.closest("button, a")) return;
    pointerRef.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch" || !pointerRef.current) return;
    const origin = pointerRef.current;
    pointerRef.current = null;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 36) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? -1 : 1);
    else if (dy < 0) jump();
  };

  const sectorIndex = Math.min(2, Math.floor(game.elapsedMs / 18_000));
  const sectorElapsed = game.status === "complete"
    ? 18_000
    : game.elapsedMs - sectorIndex * 18_000;
  const sectorProgress = Math.min(100, (sectorElapsed / 18_000) * 100);
  const discoveryCount = [0, 1, 2].filter((index) => (game.knowledgeMask & (1 << index)) !== 0).length;
  const rank = getRunnerRank(record.totalStars);
  const rankName = RUNNER_RANK_NAMES[rank.level - 1];
  const announcement = (() => {
    if (game.status === "ready") return t("O‘yin boshlashga tayyor", "Игра готова к запуску");
    if (game.status === "paused") return t("O‘yin pauzada", "Игра на паузе");
    if (game.status === "over") return t("O‘yin tugadi. Natijangiz saqlandi.", "Игра окончена. Результат сохранён.");
    if (game.status === "complete") return t("Uch hududdan o‘tdingiz. O‘yin yakunlandi.", "Вы прошли три сектора. Игра завершена.");
    if (game.event === "discovery" && game.insightIndex !== null) {
      const discovery = DISCOVERIES[game.insightIndex];
      return t("Yangi bilim: " + discovery.uz.title + ": " + discovery.uz.fact, "Новое знание: " + discovery.ru.title + ": " + discovery.ru.fact);
    }
    if (game.event === "star") return t("Yulduz olindi", "Звезда собрана");
    if (game.event === "hit") return t("Asteroid tegdi. Jon kamaydi.", "Астероид задел вас. Жизней стало меньше.");
    if (game.event === "barrier") return t("To‘siq tegdi. Jon kamaydi.", "Столкновение с барьером. Жизней стало меньше.");
    if (game.event === "planet") return t("Sayyora topildi", "Планета найдена");
    if (game.event === "dodge") return t("Asteroid ustidan ajoyib sakradingiz", "Отличный прыжок через астероид");
    if (game.event === "sector") return t("Yangi kosmik hududga kirdingiz", "Вы вошли в новый космический сектор");
    return t(String(game.lane + 1) + "-yo‘lak", "Полоса " + String(game.lane + 1));
  })();

  const messageForEvent = () => {
    if (game.event === "star") return t("Yulduz olindi · +5", "Звезда собрана · +5");
    if (game.event === "hit") return t("Asteroid tegdi", "Астероид задел вас");
    if (game.event === "barrier") return t("To‘siq urildi", "Столкновение с барьером");
    if (game.event === "planet") return t("Sayyora topildi · +120", "Планета найдена · +120");
    if (game.event === "dodge") return t("Sakrash aniq bo‘ldi · +60", "Точный прыжок · +60");
    if (game.event === "discovery" && game.insightIndex !== null) {
      const discovery = DISCOVERIES[game.insightIndex];
      return t(discovery.uz.title, discovery.ru.title);
    }
    if (game.event === "sector") return t(SECTOR_NAMES[sectorIndex].uz, SECTOR_NAMES[sectorIndex].ru);
    return "";
  };

  return (
    <main className="game-page cosmic-game mx-auto w-full max-w-7xl px-4 py-5 sm:px-7 sm:py-8" aria-labelledby="game-title">
      <header className="cosmic-header">
        <button
          type="button"
          onClick={() => {
            suspendRunnerAudio();
            if (onBack) {
              onBack();
            } else {
              window.history.pushState(null, "", "/");
              window.dispatchEvent(new PopStateEvent("popstate"));
            }
          }}
          className="cosmic-back-link cursor-pointer border-0 bg-transparent"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("BilimYo‘lga qaytish", "Вернуться в BilimYo‘l")}
        </button>
        <span className="cosmic-brand-mark"><Orbit aria-hidden="true" className="size-4" /> BILIMYO‘L · ZIYO PARVOZI</span>
      </header>

      <section className="cosmic-intro">
        <div>
          <p className="cosmic-eyebrow"><Sparkles aria-hidden="true" className="size-3.5" /> {t("BILIMYO‘L KOSMIK SARGUZASHTI", "КОСМИЧЕСКОЕ ПРИКЛЮЧЕНИЕ BILIMYO‘L")}</p>
          <h1 id="game-title">{t("Ziyo parvozi", "Полёт знаний")}</h1>
          <p className="cosmic-description">
            {t(
              "Uch bekatda kosmosni o‘rganing: nur kristalini yig‘ing, sayyora belgisini toping va asteroid ustidan sakrang. Har bir topilma yangi bilim ochadi.",
              "Исследуйте космос на трёх станциях: соберите кристалл света, найдите планету и перепрыгните астероид. Каждая находка открывает новое знание.",
            )}
          </p>
        </div>
        <aside className="cosmic-record" aria-label={t("Shaxsiy rekord", "Личный рекорд")}>
          <span><Trophy aria-hidden="true" className="size-4" /> {t("ENG YAXSHI NATIJA", "ЛУЧШИЙ РЕЗУЛЬТАТ")}</span>
          <strong>{formatNumber(record.bestScore, language)}</strong>
          <small>{t("shu qurilmada", "на этом устройстве")}</small>
          <div className="cosmic-rank" aria-label={t("Bilim darajangiz", "Ваш уровень знаний")}>
            <span><Award aria-hidden="true" /> {t("DARAJA " + rank.level + " / 5", "УРОВЕНЬ " + rank.level + " / 5")}</span>
            <strong>{t(rankName.uz, rankName.ru)}</strong>
            <div className="cosmic-rank-track" role="progressbar" aria-label={t("Keyingi bilim darajasiga o‘sish", "Прогресс до следующего уровня")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rank.progressPercent)}>
              <span style={{ width: String(rank.progressPercent) + "%" }} />
            </div>
            <small>{rank.nextStars === null
              ? t("Eng yuqori daraja!", "Высший уровень!")
              : t("Keyingi daraja: jami " + formatNumber(rank.nextStars, language) + " yulduz", "Следующий уровень: " + formatNumber(rank.nextStars, language) + " звёзд всего")}</small>
          </div>
        </aside>
      </section>

      <section className="cosmic-machine" aria-label={t("Ziyo parvozi o‘yini", "Игра «Полёт знаний»")}>
        <div className="cosmic-hud">
          <div className="cosmic-sector-readout">
            <span>{t("HUDUD", "СЕКТОР")}</span>
            <strong>{formatNumber(sectorIndex + 1, language)} / 3 <i>·</i> {t(SECTOR_NAMES[sectorIndex].uz, SECTOR_NAMES[sectorIndex].ru)}</strong>
          </div>
          <div className="cosmic-score-readout">
            <span>{t("NATIJA", "СЧЁТ")}</span>
            <strong>{formatNumber(game.score, language)}</strong>
          </div>
          <div className="cosmic-lives" aria-label={t("Jon: " + game.lives + " / 3", "Жизни: " + game.lives + " / 3")}>
            {Array.from({ length: 3 }, (_, index) => (
              <Heart key={index} aria-hidden="true" className={index < game.lives ? "is-alive" : "is-lost"} />
            ))}
          </div>
          <button type="button" className="cosmic-pause cosmic-sound-toggle" aria-label={soundEnabled ? t("Ovozni o‘chirish", "Выключить звук") : t("Ovozni yoqish", "Включить звук")} aria-pressed={soundEnabled} title={soundEnabled ? t("Ovozni o‘chirish", "Выключить звук") : t("Ovozni yoqish", "Включить звук")} onClick={toggleSound}>
            {soundEnabled ? <Volume2 aria-hidden="true" className="size-4" /> : <VolumeX aria-hidden="true" className="size-4" />}
          </button>
          <button
            type="button"
            className="cosmic-pause"
            aria-label={game.status === "paused" ? t("O‘yinni davom ettirish", "Продолжить игру") : t("Pauza", "Пауза")}
            onClick={togglePause}
            disabled={game.status !== "running" && game.status !== "paused"}
          >
            {game.status === "paused" ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
          </button>
        </div>

        <div
          className="cosmic-stage"
          ref={stageRef}
          tabIndex={0}
          aria-label={t("O‘yin maydoni. Yo‘lak uchun chap yoki o‘ng, sakrash uchun yuqoriga yoki Space bosing.", "Игровое поле. Стрелки влево и вправо меняют полосу, вверх или Space — прыжок.")}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { pointerRef.current = null; }}
        >
          <canvas ref={canvasRef} className="cosmic-canvas" aria-hidden="true" />

          {game.event && game.eventMs > 0 && game.status === "running" && (
            <div className={"cosmic-event cosmic-event-" + game.event} aria-hidden="true">
              {game.event === "star" ? <Sparkles className="size-4" /> : game.event === "dodge" ? <Zap className="size-4" /> : null}
              {messageForEvent()}
            </div>
          )}

          {game.event === "discovery" && game.eventMs > 0 && game.insightIndex !== null && game.status === "running" && (
            <aside className="cosmic-discovery-toast" aria-hidden="true">
              <span><BookOpenCheck aria-hidden="true" /></span>
              <div>
                <small>{t("YANGI BILIM OCHILDI", "ОТКРЫТО НОВОЕ ЗНАНИЕ")}</small>
                <strong>{t(DISCOVERIES[game.insightIndex].uz.title, DISCOVERIES[game.insightIndex].ru.title)}</strong>
                <p>{t(DISCOVERIES[game.insightIndex].uz.fact, DISCOVERIES[game.insightIndex].ru.fact)}</p>
              </div>
            </aside>
          )}

          {game.status !== "running" && game.status !== "paused" && (
            <div className="cosmic-overlay">
              {game.status === "ready" ? (
                <div className="cosmic-overlay-card cosmic-ready-card">
                  <span className="cosmic-orbit-icon"><Orbit aria-hidden="true" className="size-7" /></span>
                  <p className="cosmic-overlay-kicker">{t("3 BEKAT · 3 KASHFIYOT", "3 СТАНЦИИ · 3 ОТКРЫТИЯ")}</p>
                  <h2>{t("Koinot sirlarini ochamizmi?", "Откроем тайны космоса?")}</h2>
                  <p className="cosmic-overlay-copy">{t("Yo‘lakni chap-o‘ngga suring. Kristallarni tuting, asteroidlarni sakrab o‘ting — harakat bilan bilim oching.", "Меняйте полосу влево и вправо. Ловите кристаллы, перепрыгивайте астероиды и открывайте знания в движении.")}</p>
                  <div className="cosmic-key-guide" aria-label={t("Boshqaruv", "Управление")}>
                    <span><kbd>←</kbd><kbd>→</kbd> <small>{t("yo‘lak", "полоса")}</small></span>
                    <span><kbd>SPACE</kbd> <small>{t("sakrash", "прыжок")}</small></span>
                  </div>
                  <Button size="lg" className="cosmic-start-button" onClick={start} leftIcon={<Play aria-hidden="true" className="size-4" />}>
                    {t("Parvozni boshlash", "Начать полёт")}
                  </Button>
                </div>
              ) : (
                <div className="cosmic-overlay-card cosmic-result-card">
                  <span className="cosmic-result-icon">
                    {game.status === "complete" ? <Trophy aria-hidden="true" className="size-7" /> : <Orbit aria-hidden="true" className="size-7" />}
                  </span>
                  <p className="cosmic-overlay-kicker">{game.status === "complete" ? t("MISSIYA BAJARILDI", "МИССИЯ ВЫПОЛНЕНА") : t("PARVOZ TUGADI", "ПОЛЁТ ЗАВЕРШЁН")}</p>
                  <h2>{game.status === "complete" ? t("Koinot yo‘li zabt etildi!", "Космический маршрут пройден!") : t("Yana bir parvoz qilamizmi?", "Совершим ещё один полёт?")}</h2>
                  <p className="cosmic-overlay-copy">{game.status === "complete" ? t("Harakat qildingiz, topdingiz va yangi bilimlarni ochdingiz.", "Вы двигались, находили и открывали новые знания.") : t("Yaxshi urinish! Yana parvoz qiling va kashfiyotlarni davom ettiring.", "Хорошая попытка! Полетите ещё раз и продолжите открытия.")}</p>
                  <div className="cosmic-result-stats">
                    <div><span>{t("NATIJA", "СЧЁТ")}</span><strong>{formatNumber(game.score, language)}</strong></div>
                    <div><span>{t("YULDUZ", "ЗВЁЗДЫ")}</span><strong>{formatNumber(game.stars, language)}</strong></div>
                    <div><span>{t("MASOFA", "ДИСТАНЦИЯ")}</span><strong>{(game.distanceMeters / 1000).toFixed(1)} <small>km</small></strong></div>
                  </div>
                  <p className="cosmic-result-discoveries"><BookOpenCheck aria-hidden="true" className="size-4" /> {t("Ochildi: " + discoveryCount + " / 3 kashfiyot", "Открыто: " + discoveryCount + " / 3 открытия")}</p>
                  {newRecord && game.score > 0 && (
                    <p className="cosmic-new-record"><Trophy aria-hidden="true" className="size-4" /> {t("Yangi shaxsiy rekord!", "Новый личный рекорд!")}</p>
                  )}
                  <Button size="lg" className="cosmic-start-button" onClick={start} leftIcon={<RotateCcw aria-hidden="true" className="size-4" />}>
                    {t("Yana parvoz", "Новый полёт")}
                  </Button>
                </div>
              )}
            </div>
          )}

          {game.status === "paused" && (
            <div className="cosmic-overlay">
              <div className="cosmic-overlay-card cosmic-result-card">
                <span className="cosmic-orbit-icon"><Pause aria-hidden="true" className="size-7" /></span>
                <p className="cosmic-overlay-kicker">{t("NAFAS ROSTLANG", "ПЕРЕДЫШКА")}</p>
                <h2>{t("Parvoz pauzada", "Полёт на паузе")}</h2>
                <p className="cosmic-overlay-copy">{t("Tayyor bo‘lsangiz, davom eting.", "Продолжайте, когда будете готовы.")}</p>
                <Button size="lg" className="cosmic-start-button" onClick={togglePause} leftIcon={<Play aria-hidden="true" className="size-4" />}>
                  {t("Davom etish", "Продолжить")}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="cosmic-progress-row">
          <div className="cosmic-progress-caption">
            <span>{t(SECTOR_HINTS[sectorIndex].uz, SECTOR_HINTS[sectorIndex].ru)}</span>
            <span>{formatNumber(game.stars, language)} <Sparkles aria-hidden="true" className="size-3.5" /></span>
          </div>
          <div
            className="cosmic-progress-track"
            role="progressbar"
            aria-label={t(SECTOR_NAMES[sectorIndex].uz + " bosqichi", SECTOR_NAMES[sectorIndex].ru + " — этап")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(sectorProgress)}
          >
            <span style={{ width: String(sectorProgress) + "%" }} />
          </div>
          <div className="cosmic-sector-track" aria-hidden="true">
            {SECTOR_NAMES.map((sector, index) => (
              <span key={sector.uz} className={index < sectorIndex || game.status === "complete" ? "is-complete" : index === sectorIndex ? "is-current" : ""} />
            ))}
          </div>
        </div>
      </section>

      <section className="cosmic-controls" aria-label={t("O‘yin boshqaruvi", "Управление игрой")}>
        <div className="cosmic-controls-note">
          <Gamepad2 aria-hidden="true" className="size-5" />
          <div><strong>{t("Yo‘lingizni tanlang", "Выбирайте путь")}</strong><span>{t("Klaviatura: ← → · sakrash: Space", "Клавиатура: ← → · прыжок: Space")}</span></div>
        </div>
        <div className="cosmic-touch-controls">
          <button type="button" className="cosmic-control-button" aria-label={t("Chapga o‘tish", "Сместиться влево")} onClick={() => move(-1)} disabled={game.status !== "running"}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <button type="button" className="cosmic-control-button cosmic-jump-button" aria-label={t("Sakrash", "Прыжок")} onClick={jump} disabled={game.status !== "running"}>
            <Zap aria-hidden="true" /><span>{t("SAKRASH", "ПРЫЖОК")}</span>
          </button>
          <button type="button" className="cosmic-control-button" aria-label={t("O‘ngga o‘tish", "Сместиться вправо")} onClick={() => move(1)} disabled={game.status !== "running"}>
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="cosmic-codex" aria-labelledby="cosmic-codex-title">
        <header className="cosmic-codex-header">
          <div>
            <p className="cosmic-codex-eyebrow"><BookOpenCheck aria-hidden="true" className="size-4" /> {t("PARVOZ DAFTARCHASI", "ЖУРНАЛ ПОЛЁТА")}</p>
            <h2 id="cosmic-codex-title">{t("Uch kichik kashfiyot", "Три маленьких открытия")}</h2>
            <p>{t("Har bir belgini o‘yindagi harakat bilan oching.", "Откройте каждый факт действием в игре.")}</p>
          </div>
          <strong className="cosmic-codex-count">{formatNumber(discoveryCount, language)}<span> / 3</span></strong>
        </header>
        <div className="cosmic-discovery-grid">
          {DISCOVERIES.map((discovery, index) => {
            const unlocked = (game.knowledgeMask & (1 << index)) !== 0;
            const Icon = unlocked ? discovery.icon : LockKeyhole;
            const hint = DISCOVERY_HINTS[index];
            return (
              <article key={discovery.uz.title} className={"cosmic-discovery-card" + (unlocked ? " is-unlocked" : "")} data-discovered={unlocked}>
                <span className="cosmic-discovery-icon"><Icon aria-hidden="true" className="size-5" /></span>
                <div>
                  <small>{unlocked ? t("KASHF QILINDI", "ОТКРЫТО") : t("" + formatNumber(index + 1, language) + "-BEKAT", "СТАНЦИЯ " + formatNumber(index + 1, language))}</small>
                  <h3>{unlocked ? t(discovery.uz.title, discovery.ru.title) : t("Sirli kashfiyot", "Тайна космоса")}</h3>
                  <p>{unlocked ? t(discovery.uz.fact, discovery.ru.fact) : t(hint.uz, hint.ru)}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <p className="cosmic-storage-note" aria-live="polite">
        <Heart aria-hidden="true" className="size-3.5" />
        {saved
          ? t("Rekord shu qurilmada saqlanadi · jami " + formatNumber(record.totalStars, language) + " yulduz", "Рекорд хранится на этом устройстве · всего звёзд: " + formatNumber(record.totalStars, language))
          : t("Brauzer rekordni saqlay olmadi. Joriy parvoz davom etadi.", "Браузер не сохранил рекорд. Текущий полёт продолжается.")}
      </p>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    </main>
  );
}
