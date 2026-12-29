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
  { uz: "Yoruğlik bekati", ru: "Станция света", en: "Light Station" },
  { uz: "Sayyoralar yöli", ru: "Путь планет", en: "Planet Path" },
  { uz: "Kashfiyotlar kamari", ru: "Пояс открытий", en: "Discovery Belt" },
] as const;

const SECTOR_HINTS = [
  {
    uz: "Yoruğlik kristalini tuting — yulduzlar özidan nur taratadi",
    ru: "Поймайте кристалл света — звёзды излучают его сами",
    en: "Catch the light crystal — stars emit their own light",
  },
  {
    uz: "Sayyora belgisini toping — u yulduz nurini qaytaradi",
    ru: "Найдите планету — она отражает свет звезды",
    en: "Find the planet marker — planets reflect starlight",
  },
  {
    uz: "Asteroid ustidan sakrang — u kiçik toşli osmon jismi",
    ru: "Перепрыгните астероид — это небольшое каменное тело",
    en: "Jump over the asteroid — a small rocky celestial body",
  },
] as const;

const DISCOVERIES = [
  {
    icon: Sun,
    uz: { title: "Yulduzlar özidan nur çiqaradi", fact: "Yulduzlar, jumladan Quyoş, özidan yoruğlik va issiqlik çiqaradi." },
    ru: { title: "Звёзды светят сами", fact: "Звёзды, в том числе Солнце, сами излучают свет и тепло." },
    en: { title: "Stars emit their own light", fact: "Stars, including the Sun, produce their own light and heat." },
  },
  {
    icon: Orbit,
    uz: { title: "Sayyoralar yulduz nurini qaytaradi", fact: "Sayyoralar yulduzlar kabi körinadigan yoruğlik çiqarmaydi; biz ularni köpinça yulduz nurini qaytargani uçun köramiz." },
    ru: { title: "Планеты отражают свет звезды", fact: "Планеты не излучают видимый свет, как звёзды; чаще всего мы видим их благодаря отражённому звёздному свету." },
    en: { title: "Planets reflect starlight", fact: "Planets do not emit visible light like stars; we see them mostly because they reflect light from a star." },
  },
  {
    icon: CircleDot,
    uz: { title: "Asteroidlar — tosh jismlar", fact: "Asteroidlar — Quyoş atrofida aylanadigan kiçik toş va metall jismlar." },
    ru: { title: "Астероиды — каменные тела", fact: "Астероиды — небольшие каменные и металлические тела, которые вращаются вокруг Солнца." },
    en: { title: "Asteroids are rocky bodies", fact: "Asteroids are small rocky and metallic objects that orbit the Sun." },
  },
] as const;

const DISCOVERY_HINTS = [
  { uz: "Birinçi bekatda yoruğlik kristalini tuting.", ru: "Поймайте кристалл света на первой станции.", en: "Catch the light crystal at the first station." },
  { uz: "Ikkinçi bekatda sayyora bilan uçraşing.", ru: "Встретьте планету на второй станции.", en: "Encounter a planet at the second station." },
  { uz: "Uçinçi bekatda asteroid ustidan sakrang.", ru: "Перепрыгните астероид на третьей станции.", en: "Jump over an asteroid at the third station." },
] as const;

const RUNNER_RANK_NAMES = [
  { uz: "Koinot sayyohi", ru: "Космический путешественник", en: "Space Traveler" },
  { uz: "Yulduz izlovchi", ru: "Искатель звёзд", en: "Star Seeker" },
  { uz: "Orbita tadqiqotchisi", ru: "Исследователь орбит", en: "Orbit Explorer" },
  { uz: "Galaktika bilimdoni", ru: "Знаток галактики", en: "Galaxy Scholar" },
  { uz: "Ziyo sardori", ru: "Мастер знаний", en: "Master of Knowledge" },
] as const;

const formatNumber = (value: number, language: string) =>
  new Intl.NumberFormat(language === "ru" ? "ru-RU" : language === "en" ? "en-US" : "uz-UZ", {
    maximumFractionDigits: 0,
  }).format(Math.floor(value));

export function CosmicRunnerView({ onBack }: { onBack?: () => void } = {}) {
  const { language } = useTranslation();
  const t = (uz: string, russian: string, english: string) =>
    language === "ru" ? russian : language === "en" ? english : uz;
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
    if (game.status === "ready") return t("Öyin boşlaşga tayyor", "Игра готова к запуску", "Game ready to start");
    if (game.status === "paused") return t("Öyin pauzada", "Игра на паузе", "Game paused");
    if (game.status === "over") return t("Öyin tugadi. Natijangiz saqlandi.", "Игра окончена. Результат сохранён.", "Game over. Your score was saved.");
    if (game.status === "complete") return t("Uç hududdan ötdingiz. Öyin yakunlandi.", "Вы прошли три сектора. Игра завершена.", "You cleared all three sectors. Mission complete.");
    if (game.event === "discovery" && game.insightIndex !== null) {
      const discovery = DISCOVERIES[game.insightIndex];
      return t(
        "Yangi bilim: " + discovery.uz.title + ": " + discovery.uz.fact,
        "Новое знание: " + discovery.ru.title + ": " + discovery.ru.fact,
        "New discovery: " + discovery.en.title + ": " + discovery.en.fact,
      );
    }
    if (game.event === "star") return t("Yulduz olindi", "Звезда собрана", "Star collected");
    if (game.event === "hit") return t("Asteroid tegdi. Jon kamaydi.", "Астероид задел вас. Жизней стало меньше.", "Asteroid hit. One life lost.");
    if (game.event === "barrier") return t("Tösiq tegdi. Jon kamaydi.", "Столкновение с барьером. Жизней стало меньше.", "Barrier hit. One life lost.");
    if (game.event === "planet") return t("Sayyora topildi", "Планета найдена", "Planet discovered");
    if (game.event === "dodge") return t("Asteroid ustidan ajoyib sakradingiz", "Отличный прыжок через астероид", "Great jump over the asteroid");
    if (game.event === "sector") return t("Yangi kosmik hududga kirdingiz", "Вы вошли в новый космический сектор", "Entered a new space sector");
    return t(String(game.lane + 1) + "-yölak", "Полоса " + String(game.lane + 1), "Lane " + String(game.lane + 1));
  })();

  const messageForEvent = () => {
    if (game.event === "star") return t("Yulduz olindi · +5", "Звезда собрана · +5", "Star collected · +5");
    if (game.event === "hit") return t("Asteroid tegdi", "Астероид задел вас", "Asteroid hit");
    if (game.event === "barrier") return t("Tösiq urildi", "Столкновение с барьером", "Barrier hit");
    if (game.event === "planet") return t("Sayyora topildi · +120", "Планета найдена · +120", "Planet found · +120");
    if (game.event === "dodge") return t("Sakraş aniq böldi · +60", "Точный прыжок · +60", "Clean jump · +60");
    if (game.event === "discovery" && game.insightIndex !== null) {
      const discovery = DISCOVERIES[game.insightIndex];
      return t(discovery.uz.title, discovery.ru.title, discovery.en.title);
    }
    if (game.event === "sector") return t(SECTOR_NAMES[sectorIndex].uz, SECTOR_NAMES[sectorIndex].ru, SECTOR_NAMES[sectorIndex].en);
    return "";
  };

  return (
    <div role="region" className="game-page cosmic-game mx-auto w-full max-w-7xl px-4 py-5 sm:px-7 sm:py-8" aria-labelledby="game-title">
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
          {t("BilimYölga qaytiş", "Вернуться в BilimYöl", "Back to BilimYöl")}
        </button>
        <span className="cosmic-brand-mark">
          <Orbit aria-hidden="true" className="size-4" />{" "}
          {t("BILIMYÖL · ZIYO PARVOZI", "BILIMYÖL · ПОЛЁТ ЗНАНИЙ", "BILIMYÖL · LIGHT FLIGHT")}
        </span>
      </header>

      <section className="cosmic-intro">
        <div>
          <p className="cosmic-eyebrow">
            <Sparkles aria-hidden="true" className="size-3.5" />{" "}
            {t("BILIMYÖL KOSMIK SARGUZAŞTI", "КОСМИЧЕСКОЕ ПРИКЛЮЧЕНИЕ BILIMYÖL", "BILIMYÖL SPACE ADVENTURE")}
          </p>
          <h1 id="game-title">{t("Ziyo parvozi", "Полёт знаний", "Light Flight")}</h1>
          <p className="cosmic-description">
            {t(
              "Uç bekatda kosmosni örganing: nur kristalini yiğing, sayyora belgisini toping va asteroid ustidan sakrang. Har bir topilma yangi bilim oçadi.",
              "Исследуйте космос на трёх станциях: соберите кристалл света, найдите планету и перепрыгните астероид. Каждая находка открывает новое знание.",
              "Explore space across three stations: collect the light crystal, spot a planet, and jump over an asteroid. Every discovery unlocks a new science fact.",
            )}
          </p>
        </div>
        <aside className="cosmic-record" aria-label={t("Şaxsiy rekord", "Личный рекорд", "Personal record")}>
          <span><Trophy aria-hidden="true" className="size-4" /> {t("ENG YAXŞI NATIJA", "ЛУЧШИЙ РЕЗУЛЬТАТ", "BEST SCORE")}</span>
          <strong>{formatNumber(record.bestScore, language)}</strong>
          <small>{t("şu qurilmada", "на этом устройстве", "on this device")}</small>
          <div className="cosmic-rank" aria-label={t("Bilim darajangiz", "Ваш уровень знаний", "Your knowledge rank")}>
            <span><Award aria-hidden="true" /> {t("DARAJA " + rank.level + " / 5", "УРОВЕНЬ " + rank.level + " / 5", "RANK " + rank.level + " / 5")}</span>
            <strong>{t(rankName.uz, rankName.ru, rankName.en)}</strong>
            <div className="cosmic-rank-track" role="progressbar" aria-label={t("Keyingi bilim darajasiga ösiş", "Прогресс до следующего уровня", "Progress to next rank")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rank.progressPercent)}>
              <span style={{ width: String(rank.progressPercent) + "%" }} />
            </div>
            <small>{rank.nextStars === null
              ? t("Eng yuqori daraja!", "Высший уровень!", "Top rank reached!")
              : t(
                  "Keyingi daraja: jami " + formatNumber(rank.nextStars, language) + " yulduz",
                  "Следующий уровень: " + formatNumber(rank.nextStars, language) + " звёзд всего",
                  "Next rank: " + formatNumber(rank.nextStars, language) + " total stars",
                )}</small>
          </div>
        </aside>
      </section>

      <section className="cosmic-machine" aria-label={t("Ziyo parvozi öyini", "Игра «Полёт знаний»", "Light Flight game")}>
        <div className="cosmic-hud">
          <div className="cosmic-sector-readout">
            <span>{t("HUDUD", "СЕКТОР", "SECTOR")}</span>
            <strong>{formatNumber(sectorIndex + 1, language)} / 3 <i>·</i> {t(SECTOR_NAMES[sectorIndex].uz, SECTOR_NAMES[sectorIndex].ru, SECTOR_NAMES[sectorIndex].en)}</strong>
          </div>
          <div className="cosmic-score-readout">
            <span>{t("NATIJA", "СЧЁТ", "SCORE")}</span>
            <strong>{formatNumber(game.score, language)}</strong>
          </div>
          <div className="cosmic-lives" aria-label={t("Jon: " + game.lives + " / 3", "Жизни: " + game.lives + " / 3", "Lives: " + game.lives + " / 3")}>
            {Array.from({ length: 3 }, (_, index) => (
              <Heart key={index} aria-hidden="true" className={index < game.lives ? "is-alive" : "is-lost"} />
            ))}
          </div>
          <button
            type="button"
            className="cosmic-pause cosmic-sound-toggle"
            aria-label={soundEnabled ? t("Ovozni öçiriş", "Выключить звук", "Mute sound") : t("Ovozni yoqish", "Включить звук", "Enable sound")}
            aria-pressed={soundEnabled}
            title={soundEnabled ? t("Ovozni öçiriş", "Выключить звук", "Mute sound") : t("Ovozni yoqish", "Включить звук", "Enable sound")}
            onClick={toggleSound}
          >
            {soundEnabled ? <Volume2 aria-hidden="true" className="size-4" /> : <VolumeX aria-hidden="true" className="size-4" />}
          </button>
          <button
            type="button"
            className="cosmic-pause"
            aria-label={game.status === "paused" ? t("Öyinni davom ettiriş", "Продолжить игру", "Resume game") : t("Pauza", "Пауза", "Pause")}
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
          aria-label={t(
            "Öyin maydoni. Yölak uçun çap yoki öng, sakraş uçun yuqoriga yoki Space bosing.",
            "Игровое поле. Стрелки влево и вправо меняют полосу, вверх или Space — прыжок.",
            "Game stage. Use Left and Right arrows to change lanes, Up or Space to jump.",
          )}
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
                <small>{t("YANGI BILIM OÇILDI", "ОТКРЫТО НОВОЕ ЗНАНИЕ", "NEW DISCOVERY UNLOCKED")}</small>
                <strong>{t(DISCOVERIES[game.insightIndex].uz.title, DISCOVERIES[game.insightIndex].ru.title, DISCOVERIES[game.insightIndex].en.title)}</strong>
                <p>{t(DISCOVERIES[game.insightIndex].uz.fact, DISCOVERIES[game.insightIndex].ru.fact, DISCOVERIES[game.insightIndex].en.fact)}</p>
              </div>
            </aside>
          )}

          {game.status !== "running" && game.status !== "paused" && (
            <div className="cosmic-overlay">
              {game.status === "ready" ? (
                <div className="cosmic-overlay-card cosmic-ready-card">
                  <span className="cosmic-orbit-icon"><Orbit aria-hidden="true" className="size-7" /></span>
                  <p className="cosmic-overlay-kicker">{t("3 BEKAT · 3 KASHFIYOT", "3 СТАНЦИИ · 3 ОТКРЫТИЯ", "3 STATIONS · 3 DISCOVERIES")}</p>
                  <h2>{t("Koinot sirlarini ochamizmi?", "Откроем тайны космоса?", "Ready to explore space?")}</h2>
                  <p className="cosmic-overlay-copy">{t(
                    "Yölakni çap-öngga suring. Kristallarni tuting, asteroidlarni sakrab öting — harakat bilan bilim oçing.",
                    "Меняйте полосу влево и вправо. Ловите кристаллы, перепрыгивайте астероиды и открывайте знания в движении.",
                    "Switch lanes left and right. Catch crystals, leap over asteroids, and unlock science facts in motion.",
                  )}</p>
                  <div className="cosmic-key-guide" aria-label={t("Boşqaruv", "Управление", "Controls")}>
                    <span><kbd>←</kbd><kbd>→</kbd> <small>{t("yölak", "полоса", "lane")}</small></span>
                    <span><kbd>SPACE</kbd> <small>{t("sakrash", "прыжок", "jump")}</small></span>
                  </div>
                  <Button size="lg" className="cosmic-start-button" onClick={start} leftIcon={<Play aria-hidden="true" className="size-4" />}>
                    {t("Parvozni boşlaş", "Начать полёт", "Start flight")}
                  </Button>
                </div>
              ) : (
                <div className="cosmic-overlay-card cosmic-result-card">
                  <span className="cosmic-result-icon">
                    {game.status === "complete" ? <Trophy aria-hidden="true" className="size-7" /> : <Orbit aria-hidden="true" className="size-7" />}
                  </span>
                  <p className="cosmic-overlay-kicker">{game.status === "complete" ? t("MISSIYA BAJARILDI", "МИССИЯ ВЫПОЛНЕНА", "MISSION COMPLETE") : t("PARVOZ TUGADI", "ПОЛЁТ ЗАВЕРШЁН", "FLIGHT ENDED")}</p>
                  <h2>{game.status === "complete" ? t("Koinot yöli zabt etildi!", "Космический маршрут пройден!", "Space route conquered!") : t("Yana bir parvoz qilamizmi?", "Совершим ещё один полёт?", "Ready for another flight?")}</h2>
                  <p className="cosmic-overlay-copy">{game.status === "complete"
                    ? t("Harakat qildingiz, topdingiz va yangi bilimlarni oçdingiz.", "Вы двигались, находили и открывали новые знания.", "You navigated every sector and unlocked new discoveries.")
                    : t("Yaxşi uriniş! Yana parvoz qiling va kaşfiyotlarni davom ettiring.", "Хорошая попытка! Полетите ещё раз и продолжите открытия.", "Nice run! Fly again to unlock all discoveries.")}</p>
                  <div className="cosmic-result-stats">
                    <div><span>{t("NATIJA", "СЧЁТ", "SCORE")}</span><strong>{formatNumber(game.score, language)}</strong></div>
                    <div><span>{t("YULDUZ", "ЗВЁЗДЫ", "STARS")}</span><strong>{formatNumber(game.stars, language)}</strong></div>
                    <div><span>{t("MASOFA", "ДИСТАНЦИЯ", "DISTANCE")}</span><strong>{(game.distanceMeters / 1000).toFixed(1)} <small>km</small></strong></div>
                  </div>
                  <p className="cosmic-result-discoveries"><BookOpenCheck aria-hidden="true" className="size-4" /> {t("Ochildi: " + discoveryCount + " / 3 kashfiyot", "Открыто: " + discoveryCount + " / 3 открытия", "Unlocked: " + discoveryCount + " / 3 discoveries")}</p>
                  {newRecord && game.score > 0 && (
                    <p className="cosmic-new-record"><Trophy aria-hidden="true" className="size-4" /> {t("Yangi şaxsiy rekord!", "Новый личный рекорд!", "New personal best!")}</p>
                  )}
                  <Button size="lg" className="cosmic-start-button" onClick={start} leftIcon={<RotateCcw aria-hidden="true" className="size-4" />}>
                    {t("Yana parvoz", "Новый полёт", "Fly again")}
                  </Button>
                </div>
              )}
            </div>
          )}

          {game.status === "paused" && (
            <div className="cosmic-overlay">
              <div className="cosmic-overlay-card cosmic-result-card">
                <span className="cosmic-orbit-icon"><Pause aria-hidden="true" className="size-7" /></span>
                <p className="cosmic-overlay-kicker">{t("NAFAS ROSTLANG", "ПЕРЕДЫШКА", "SHORT BREAK")}</p>
                <h2>{t("Parvoz pauzada", "Полёт на паузе", "Flight paused")}</h2>
                <p className="cosmic-overlay-copy">{t("Tayyor bölsangiz, davom eting.", "Продолжайте, когда будете готовы.", "Resume whenever you are ready.")}</p>
                <Button size="lg" className="cosmic-start-button" onClick={togglePause} leftIcon={<Play aria-hidden="true" className="size-4" />}>
                  {t("Davom etish", "Продолжить", "Resume")}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="cosmic-progress-row">
          <div className="cosmic-progress-caption">
            <span>{t(SECTOR_HINTS[sectorIndex].uz, SECTOR_HINTS[sectorIndex].ru, SECTOR_HINTS[sectorIndex].en)}</span>
            <span>{formatNumber(game.stars, language)} <Sparkles aria-hidden="true" className="size-3.5" /></span>
          </div>
          <div
            className="cosmic-progress-track"
            role="progressbar"
            aria-label={t(SECTOR_NAMES[sectorIndex].uz + " bosqiçi", SECTOR_NAMES[sectorIndex].ru + " — этап", SECTOR_NAMES[sectorIndex].en + " stage")}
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

      <section className="cosmic-controls" aria-label={t("Öyin boşqaruvi", "Управление игрой", "Game controls")}>
        <div className="cosmic-controls-note">
          <Gamepad2 aria-hidden="true" className="size-5" />
          <div><strong>{t("Yölingizni tanlang", "Выбирайте путь", "Choose your lane")}</strong><span>{t("Klaviatura: ← → · sakrash: Space", "Клавиатура: ← → · прыжок: Space", "Keyboard: ← → · jump: Space")}</span></div>
        </div>
        <div className="cosmic-touch-controls">
          <button type="button" className="cosmic-control-button" aria-label={t("Çapga ötiş", "Сместиться влево", "Move left")} onClick={() => move(-1)} disabled={game.status !== "running"}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <button type="button" className="cosmic-control-button cosmic-jump-button" aria-label={t("Sakrash", "Прыжок", "Jump")} onClick={jump} disabled={game.status !== "running"}>
            <Zap aria-hidden="true" /><span>{t("SAKRASH", "ПРЫЖОК", "JUMP")}</span>
          </button>
          <button type="button" className="cosmic-control-button" aria-label={t("Öngga ötiş", "Сместиться вправо", "Move right")} onClick={() => move(1)} disabled={game.status !== "running"}>
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="cosmic-codex" aria-labelledby="cosmic-codex-title">
        <header className="cosmic-codex-header">
          <div>
            <p className="cosmic-codex-eyebrow"><BookOpenCheck aria-hidden="true" className="size-4" /> {t("PARVOZ DAFTARCHASI", "ЖУРНАЛ ПОЛЁТА", "FLIGHT LOG")}</p>
            <h2 id="cosmic-codex-title">{t("Uç kiçik kaşfiyot", "Три маленьких открытия", "Three quick discoveries")}</h2>
            <p>{t("Har bir belgini öyindagi harakat bilan oçing.", "Откройте каждый факт действием в игре.", "Unlock each science fact by playing.")}</p>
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
                  <small>{unlocked ? t("KASHF QILINDI", "ОТКРЫТО", "DISCOVERED") : t("" + formatNumber(index + 1, language) + "-BEKAT", "СТАНЦИЯ " + formatNumber(index + 1, language), "STATION " + formatNumber(index + 1, language))}</small>
                  <h3>{unlocked ? t(discovery.uz.title, discovery.ru.title, discovery.en.title) : t("Sirli kashfiyot", "Тайна космоса", "Mystery discovery")}</h3>
                  <p>{unlocked ? t(discovery.uz.fact, discovery.ru.fact, discovery.en.fact) : t(hint.uz, hint.ru, hint.en)}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <p className="cosmic-storage-note" aria-live="polite">
        <Heart aria-hidden="true" className="size-3.5" />
        {saved
          ? t(
              "Rekord şu qurilmada saqlanadi · jami " + formatNumber(record.totalStars, language) + " yulduz",
              "Рекорд хранится на этом устройстве · всего звёзд: " + formatNumber(record.totalStars, language),
              "Best score is saved on this device · " + formatNumber(record.totalStars, language) + " total stars",
            )
          : t(
              "Brauzer rekordni saqlay olmadi. Joriy parvoz davom etadi.",
              "Браузер не сохранил рекорд. Текущий полёт продолжается.",
              "Browser could not save your best score. Your current flight continues.",
            )}
      </p>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    </div>
  );
}
