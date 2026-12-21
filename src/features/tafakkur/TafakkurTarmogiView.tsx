import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  CircuitBoard,
  Lightbulb,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trash2,
  Trophy,
  Unlock,
} from "lucide-react";
import { useTranslation } from "@/core/locales/useTranslation";
import { Button } from "@/presentation/components/Button";
import { sounds } from "@/core/utils/soundEffects";
import { CHAPTERS, LEVELS, chapterLevels } from "./levels";
import type { LevelDefinition } from "./networkEngine";
import {
  MODULE_LIBRARY,
  defaultNodeState,
  moduleLabel,
  nextParameter,
} from "./modules";
import {
  createBoard,
  cycleParameter,
  findPath,
  placeItem,
  removeAt,
  ruleLabel,
  simulate,
  toggleArmed,
  type BoardState,
  type TraceResult,
} from "./networkEngine";
import {
  mergeLevelResult,
  readTafakkurRecord,
  saveTafakkurRecord,
  starsFor,
  totalStars,
  type TafakkurRecord,
} from "./progress";

type Lang = 0 | 1;

const HELP_SEEN_KEY = "bilimyol.tafakkur-help-seen.v1";

const pair = (value: readonly [string, string], lang: Lang) => value[lang];

function Stars({ count, max = 3 }: { count: number; max?: number }) {
  return (
    <span className="tf-stars" aria-hidden="true">
      {Array.from({ length: max }, (_, index) => (
        <Star key={index} className={index < count ? "is-on" : ""} />
      ))}
    </span>
  );
}

export function TafakkurTarmogiView() {
  const { language } = useTranslation();
  const lang: Lang = language === "ru" ? 1 : 0;
  const t = (uz: string, ru: string) => (lang === 0 ? uz : ru);

  const [record, setRecord] = useState<TafakkurRecord>(readTafakkurRecord);
  const [levelIndex, setLevelIndex] = useState(0);
  const level = LEVELS[levelIndex];
  const [board, setBoard] = useState<BoardState>(() => createBoard(level));
  const [selectedInventory, setSelectedInventory] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [trace, setTrace] = useState<TraceResult | null>(null);
  const [runs, setRuns] = useState(0);
  const [showHelp, setShowHelp] = useState(() => !window.localStorage.getItem(HELP_SEEN_KEY));
  const [saved, setSaved] = useState(true);
  const [celebrated, setCelebrated] = useState<string | null>(null);

  const restart = useCallback((nextLevel: LevelDefinition, remember: boolean) => {
    setBoard(createBoard(nextLevel));
    setSelectedInventory(null);
    setSelectedCell(null);
    setTrace(null);
    setRuns(0);
    setCelebrated(null);
    if (!remember) setSaved(true);
  }, []);

  const openLevel = (index: number) => {
    setLevelIndex(index);
    restart(LEVELS[index], true);
  };

  const finish = useCallback((result: TraceResult) => {
    setTrace(result);
    setRuns((count) => count + 1);
    if (!result.success) {
      sounds.playMistake();
      return;
    }
    sounds.playSuccess();
    const stars = starsFor(level.par, Object.keys(board.placed).length);
    const next = mergeLevelResult(readTafakkurRecord(), level.id, stars, Object.keys(board.placed).length);
    setRecord(next);
    setSaved(saveTafakkurRecord(next));
    setCelebrated(level.id);
  }, [board, level]);

  const runSignal = () => finish(simulate(board));

  const toggleHelp = () => setShowHelp(!showHelp);

  useEffect(() => {
    if (!showHelp) return;
    try { window.localStorage.setItem(HELP_SEEN_KEY, "1"); } catch { /* storage may be blocked */ }
  }, [showHelp]);

  // One line that always says what to do next, so a first-time player never has to guess.
  const nextStep = (() => {
    if (trace?.success) return levelIndex < LEVELS.length - 1
      ? t("Yechildi! «Keyingi daraja» tugmasini bosing.", "Решено! Нажмите «Следующий уровень».")
      : t("Barcha darajalar yechildi. Ajoyib!", "Все уровни решены. Отлично!");
    if (selectedInventory) return t("Endi tarmoqdagi yorqin katakni bosing.", "Теперь нажмите подсвеченную клетку в сети.");
    if (board.inventory.length) return t("1. Modulni tanlang. 2. Uni bo‘sh katakka qo‘ying. 3. Signalni ishga tushiring.", "1. Выберите модуль. 2. Поставьте его в пустую клетку. 3. Запустите сигнал.");
    if (trace) return t("Qiymat mos kelmadi: modulni bosib qiymatini o‘zgartiring yoki joyini almashtiring.", "Значение не совпало: нажмите на модуль, чтобы изменить значение или место.");
    return t("Hammasi joyida. Endi «Signalni ishga tushirish» tugmasini bosing.", "Всё готово. Теперь нажмите «Запустить сигнал».");
  })();

  const place = (index: number) => {
    const cell = board.cells[index];
    if (cell.module) {
      setSelectedCell(selectedCell === index ? null : index);
      setSelectedInventory(null);
      return;
    }
    if (selectedInventory) {
      const next = placeItem(board, selectedInventory, index);
      if (next !== board) {
        setBoard(next);
        setSelectedInventory(null);
        setTrace(null);
        sounds.playUnlock();
      }
    }
  };

  const removeSelected = () => {
    if (selectedCell === null) return;
    const next = removeAt(board, selectedCell);
    if (next !== board) {
      setBoard(next);
      setSelectedCell(null);
      setTrace(null);
      sounds.playMistake();
    }
  };

  const adjustParameter = () => {
    if (selectedCell === null) return;
    const cell = board.cells[selectedCell];
    if (!cell?.module || cell.fixed) return;
    setBoard(MODULE_LIBRARY[cell.module.kind].togglable ? toggleArmed(board, selectedCell) : cycleParameter(board, selectedCell));
    setTrace(null);
  };

  const path = useMemo(() => findPath(board), [board]);
  const pathSet = useMemo(() => new Set(path), [path]);
  const checkpointAt = useMemo(() => new Map(level.checkpoints.map((checkpoint) => [checkpoint.index, checkpoint])), [level]);
  const selectedCellModule = selectedCell !== null ? board.cells[selectedCell]?.module ?? null : null;
  const solvedStars = record.results[level.id]?.stars ?? 0;
  const completed = Object.values(record.results).filter((result) => result.stars > 0).length;

  const stepValues = useMemo(() => {
    const map = new Map<number, number>();
    trace?.steps.forEach((step) => map.set(step.index, step.output));
    return map;
  }, [trace]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, button, a, [contenteditable]")) return;
      if (event.key === "Enter" && !event.repeat) {
        event.preventDefault();
        runSignal();
      } else if (event.key === "Backspace" && !event.repeat) {
        event.preventDefault();
        removeSelected();
      } else if (event.key === "Escape") {
        setSelectedInventory(null);
        setSelectedCell(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <main className="game-page tf-page mx-auto w-full max-w-7xl px-4 py-5 sm:px-7 sm:py-8" aria-labelledby="tf-title">
      <header className="tf-header">
        <a href="/" className="tf-back-link">
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("BilimYo‘lga qaytish", "Вернуться в BilimYo‘l")}
        </a>
        <span className="tf-brand-mark"><CircuitBoard aria-hidden="true" className="size-4" /> BILIMYO‘L · TAFAKKUR TARMOG‘I</span>
      </header>

      <section className="tf-intro">
        <div>
          <p className="tf-eyebrow"><Sparkles aria-hidden="true" className="size-3.5" /> {t("BILIMYO‘L TAFAKKUR O‘YINI", "ИГРА НА МЫШЛЕНИЕ BILIMYO‘L")}</p>
          <h1 id="tf-title">{t("Tafakkur tarmog‘i", "Сеть мышления")}</h1>
          <p className="tf-description">
            {t(
              "Uzilgan tarmoqni tiklang: modullarni yo‘lga joylashtiring, signalni ishga tushiring va manzilga aniq qiymat bilan yetib boring.",
              "Восстановите разорванную сеть: расставьте модули на пути, запустите сигнал и приведите точное значение к цели.",
            )}
          </p>
        </div>
        <aside className="tf-record" aria-label={t("Natijalar", "Результаты")}>
          <span><Trophy aria-hidden="true" className="size-4" /> {t("YULDUZLAR", "ЗВЁЗДЫ")}</span>
          <strong>{totalStars(record)}<small> / {LEVELS.length * 3}</small></strong>
          <small>{t(`${completed} / ${LEVELS.length} daraja yechilgan`, `${completed} / ${LEVELS.length} уровней решено`)}</small>
        </aside>
      </section>

      <section className="tf-machine" aria-label={t("Tafakkur tarmog‘i o‘yini", "Игра «Сеть мышления»")}>
        <div className="tf-hud">
          <div className="tf-hud-level">
            <span>{t("DAROJA", "УРОВЕНЬ")} {levelIndex + 1} / {LEVELS.length}</span>
            <strong>{pair(level.name, lang)}</strong>
          </div>
          <div className="tf-hud-chapter">
            <span>{pair(CHAPTERS[level.chapter - 1].name, lang)}</span>
            <small>{t("Qiyinlik", "Сложность")} {"●".repeat(level.difficulty)}{"○".repeat(3 - level.difficulty)}</small>
          </div>
          <div className="tf-hud-score">
            <span>{t("URINISH", "ПОПЫТКИ")}</span>
            <strong>{runs}</strong>
          </div>
          <div className="tf-hud-score">
            <span>{t("DAROJA YULDUZI", "ЗВЁЗДЫ УРОВНЯ")}</span>
            <Stars count={solvedStars} />
          </div>
          <button type="button" className="tf-icon-button" aria-label={t("Qoida va yordam", "Правила и помощь")} aria-expanded={showHelp} onClick={toggleHelp}>
            <CircleHelp aria-hidden="true" className="size-4" />
          </button>
        </div>

        {showHelp && (
          <div className="tf-help" role="note">
            <strong>{t("Qanday o‘ynaladi", "Как играть")}</strong>
            <ol>
              <li>{t("Modulni tanlang, keyin tarmoqdagi bo‘sh katakni bosing.", "Выберите модуль, затем пустую клетку сети.")}</li>
              <li>{t("Signal chizilgan yo‘l bo‘ylab harakatlanadi; modullar qiymatni o‘zgartiradi.", "Сигнал идёт по нарисованному пути; модули меняют значение.")}</li>
              <li>{t("Manzil aniq qiymatni talab qiladi. Nazorat nuqtalari va darvoza shartlarini ham qanoatlantiring.", "Цель требует точное значение. Учтите условия контрольных точек и ворот.")}</li>
              <li>{t("Enter: signalni ishga tushirish · Backspace: modulni olib tashlash", "Enter: запустить сигнал · Backspace: убрать модуль")}</li>
            </ol>
            {level.tutorial && <p className="tf-help-note"><Lightbulb aria-hidden="true" className="size-4" /> {pair(level.tutorial, lang)}</p>}
          </div>
        )}

        <div className="tf-brief">
          <div><span>{t("VAZIFA", "ЗАДАЧА")}</span><p>{pair(level.description, lang)}</p></div>
          <div className="tf-goal">
            <span>{t("MANZIL", "ЦЕЛЬ")}</span>
            <strong>= {level.target}</strong>
            {level.gateRule && <small>{ruleLabel(level.gateRule, lang)}</small>}
          </div>
          <div className="tf-goal">
            <span>{t("KO‘NIKMA", "НАВЫК")}</span>
            <p>{pair(level.objective, lang)}</p>
          </div>
        </div>

        <p className="tf-next-step" aria-live="polite">
          <Lightbulb aria-hidden="true" className="size-4" />
          {nextStep}
        </p>

        <div className="tf-workspace">
          <div
            className="tf-board"
            style={{ gridTemplateColumns: `repeat(${level.columns}, minmax(0, 1fr))` }}
            role="group"
            aria-label={t("O‘yin tarmog‘i", "Игровая сеть")}
          >
            {board.cells.map((cell, index) => {
              const onPath = pathSet.has(index);
              const checkpoint = checkpointAt.get(index);
              const value = stepValues.get(index);
              const isSelected = selectedCell === index;
              const canPlace = cell.kind === "empty" && !cell.fixed && !cell.module && selectedInventory;
              const label = cell.kind === "source"
                ? t("Manba", "Источник")
                : cell.kind === "gate"
                  ? t("Manzil", "Цель")
                  : cell.kind === "wall"
                    ? t("To‘siq", "Стена")
                    : cell.module
                      ? `Modul: ${MODULE_LIBRARY[cell.module.kind].name[lang]} ${moduleLabel(cell.module.kind, cell.module.state)}`
                      : t("Bo‘sh katak", "Пустая клетка");
              return (
                <button
                  key={index}
                  type="button"
                  className={[
                    "tf-cell",
                    `tf-cell-${cell.kind}`,
                    onPath ? "is-on-path" : "",
                    isSelected ? "is-selected" : "",
                    canPlace ? "is-targetable" : "",
                    checkpoint ? "has-checkpoint" : "",
                    cell.fixed ? "is-fixed" : "",
                  ].join(" ")}
                  aria-label={label + (checkpoint ? ` · ${ruleLabel(checkpoint.rule, lang)}` : "")}
                  aria-pressed={cell.module ? isSelected : undefined}
                  disabled={cell.kind === "wall"}
                  onClick={() => place(index)}
                  data-index={index}
                >
                  {cell.kind === "source" && (
                    <>
                      <span className="tf-source-badge"><Play aria-hidden="true" /></span>
                      <small>{t("MANBA", "ИСТОК")}</small>
                      <strong>{level.startValue}</strong>
                    </>
                  )}
                  {cell.kind === "gate" && (
                    <>
                      <span className="tf-gate-badge"><Target aria-hidden="true" /></span>
                      <small>{t("MANZIL", "ЦЕЛЬ")}</small>
                      <strong>{level.target}</strong>
                    </>
                  )}
                  {checkpoint && (
                    <span className="tf-checkpoint" title={ruleLabel(checkpoint.rule, lang)}>
                      {checkpoint.rule.type === "even" ? "2" : checkpoint.rule.type === "odd" ? "1" : checkpoint.rule.type === "positive" ? "+" : checkpoint.rule.type === "min" ? `≥${checkpoint.rule.value}` : `≤${checkpoint.rule.value}`}
                    </span>
                  )}
                  {cell.module && (
                    <>
                      <span className="tf-module-glyph">{moduleLabel(cell.module.kind, cell.module.state)}</span>
                      <small>{MODULE_LIBRARY[cell.module.kind].name[lang]}</small>
                      {value !== undefined && <em className="tf-cell-value">{value}</em>}
                      {cell.fixed && <Lock aria-hidden="true" className="tf-fixed-lock" />}
                    </>
                  )}
                  {!cell.module && cell.kind === "empty" && onPath && <span className="tf-path-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <aside className="tf-side">
            <div className="tf-tray" aria-label={t("Modullar", "Модули")}>
              <div className="tf-tray-header">
                <span><CircuitBoard aria-hidden="true" className="size-4" /> {t("MODULLAR", "МОДУЛИ")}</span>
                <small>{board.inventory.length}</small>
              </div>
              <div className="tf-tray-list">
                {board.inventory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={"tf-tray-item" + (selectedInventory === item.id ? " is-selected" : "")}
                    aria-pressed={selectedInventory === item.id}
                    onClick={() => {
                      setSelectedInventory(selectedInventory === item.id ? null : item.id);
                      setSelectedCell(null);
                    }}
                  >
                    <span className="tf-tray-glyph">{moduleLabel(item.kind, item.state ?? defaultNodeState(item.kind))}</span>
                    <span>
                      <strong>{MODULE_LIBRARY[item.kind].name[lang]}</strong>
                      <small>{MODULE_LIBRARY[item.kind].describe(item.state ?? defaultNodeState(item.kind), lang)}</small>
                    </span>
                  </button>
                ))}
                {board.inventory.length === 0 && <p className="tf-tray-empty">{t("Barcha modullar joylashtirildi.", "Все модули расставлены.")}</p>}
              </div>
            </div>

            <div className="tf-inspector" aria-live="polite">
              {selectedCellModule ? (
                <>
                  <span>{t("TANLANGAN MODUL", "ВЫБРАННЫЙ МОДУЛЬ")}</span>
                  <strong>{MODULE_LIBRARY[selectedCellModule.kind].name[lang]} {moduleLabel(selectedCellModule.kind, selectedCellModule.state)}</strong>
                  <p>{MODULE_LIBRARY[selectedCellModule.kind].describe(selectedCellModule.state, lang)}</p>
                  {board.cells[selectedCell!].fixed ? (
                    <p className="tf-inspector-locked"><Lock aria-hidden="true" className="size-3" /> {t("Bu modul daraja bilan berilgan, uni ko‘chirib bo‘lmaydi.", "Этот модуль задан уровнем, его нельзя переместить.")}</p>
                  ) : (
                    <div className="tf-inspector-actions">
                      {MODULE_LIBRARY[selectedCellModule.kind].togglable && (
                        <button type="button" onClick={adjustParameter}>
                          {selectedCellModule.state.armed ? <Unlock aria-hidden="true" /> : <Lock aria-hidden="true" />}
                          {selectedCellModule.state.armed ? t("O‘chirish", "Отключить") : t("Yoqish", "Включить")}
                        </button>
                      )}
                      {MODULE_LIBRARY[selectedCellModule.kind].parameter && (
                        <button type="button" onClick={adjustParameter}>
                          <ChevronUp aria-hidden="true" />
                          {t(`Keyingi qiymat: ${nextParameter(selectedCellModule.kind, selectedCellModule.state.value)}`, `Следующее: ${nextParameter(selectedCellModule.kind, selectedCellModule.state.value)}`)}
                        </button>
                      )}
                      <button type="button" className="is-danger" onClick={removeSelected}>
                        <Trash2 aria-hidden="true" /> {t("Olib tashlash", "Убрать")}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <span>{t("TEKSHIRUV", "ПРОВЕРКА")}</span>
                  <p>{t("Modulni tanlang yoki joylashtirilgan modulni bosing: uning qiymatini o‘zgartirish mumkin.", "Выберите модуль или нажмите на расставленный: его значение можно изменить.")}</p>
                </>
              )}
            </div>

            <div className={"tf-trace" + (trace ? (trace.success ? " is-success" : " is-fail") : "")} aria-live="polite" aria-atomic="true">
              <span>{t("SIGNAL NATIJASI", "РЕЗУЛЬТАТ СИГНАЛА")}</span>
              {trace ? (
                <>
                  <strong>
                    {trace.outcome === "disconnected"
                      ? t("Yo‘l uzilgan", "Путь разорван")
                      : trace.outcome === "overflow"
                        ? t("Chegaradan oshdi", "Выход за предел")
                        : t(`Manzildagi qiymat: ${trace.value}`, `Значение у цели: ${trace.value}`)}
                  </strong>
                  <p>
                    {trace.success
                      ? t("Barcha shartlar bajarildi. Ajoyib yechim!", "Все условия выполнены. Отличное решение!")
                      : trace.outcome === "disconnected"
                        ? t("Manbadan manzilga uzluksiz yo‘l bo‘lishi kerak.", "От истока к цели должен идти непрерывный путь.")
                        : trace.checkpointFailures.length
                          ? t(`Nazorat nuqtasi ${ruleLabel(trace.checkpointFailures[0].rule, lang)} talab qiladi.`, `Контрольная точка требует ${ruleLabel(trace.checkpointFailures[0].rule, lang)}.`)
                          : !trace.gateRuleOk && level.gateRule
                            ? t(`Manzil ${ruleLabel(level.gateRule, lang)} talab qiladi.`, `Цель требует ${ruleLabel(level.gateRule, lang)}.`)
                            : t(`Manzil ${level.target} ni kutadi, signal ${trace.value} keldi.`, `Цель ждёт ${level.target}, сигнал принёс ${trace.value}.`)}
                  </p>
                  {trace.steps.length > 1 && (
                    <div className="tf-trace-steps" aria-hidden="true">
                      {trace.steps.map((step) => (
                        <span key={step.index + "-" + step.label}>
                          <b>{step.label}</b>
                          {step.input} → {step.output}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p>{t("Modullarni joylashtirib, «Signalni ishga tushirish» tugmasini bosing.", "Расставьте модули и нажмите «Запустить сигнал».")}</p>
              )}
            </div>
          </aside>
        </div>

        <div className="tf-actions">
          <button type="button" className="tf-ghost" onClick={() => restart(level, false)}>
            <RotateCcw aria-hidden="true" /> {t("Qayta boshlash", "Сбросить")}
          </button>
          <Button
            size="lg"
            className="tf-run-button"
            onClick={runSignal}
            leftIcon={<Play aria-hidden="true" className="size-4" />}
          >
            {t("Signalni ishga tushirish", "Запустить сигнал")}
          </Button>
          <button
            type="button"
            className="tf-ghost"
            disabled={levelIndex === 0}
            onClick={() => openLevel(levelIndex - 1)}
          >
            <ChevronUp aria-hidden="true" /> {t("Oldingi", "Предыдущий")}
          </button>
          <button
            type="button"
            className="tf-ghost"
            disabled={levelIndex === LEVELS.length - 1}
            onClick={() => openLevel(levelIndex + 1)}
          >
            <ChevronDown aria-hidden="true" /> {t("Keyingi", "Следующий")}
          </button>
        </div>

        {trace?.success && celebrated === level.id && (
          <div className="tf-win" role="status">
            <span className="tf-win-icon"><Trophy aria-hidden="true" /></span>
            <div>
              <strong>{t("Darvoza ochildi!", "Ворота открыты!")}</strong>
              <p>{t("Tarmoq tiklandi. Keyingi daraja yangi qoida kiritadi.", "Сеть восстановлена. Следующий уровень добавит новое правило.")}</p>
            </div>
            <Stars count={record.results[level.id]?.stars ?? 0} />
            {levelIndex < LEVELS.length - 1 && (
              <Button size="sm" onClick={() => openLevel(levelIndex + 1)} rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>
                {t("Keyingi daraja", "Следующий уровень")}
              </Button>
            )}
          </div>
        )}

        {!saved && (
          <p className="tf-storage-note">{t("Brauzer natijani saqlay olmadi. O‘yin davom etadi.", "Браузер не смог сохранить результат. Игра продолжается.")}</p>
        )}
      </section>

      <section className="tf-levels" aria-labelledby="tf-levels-title">
        <header>
          <h2 id="tf-levels-title">{t("Darajalar xaritasi", "Карта уровней")}</h2>
          <p>{t("Har bir bob yangi fikrlash qoidasini ochadi. Yulduzlar yechim samaradorligini ko‘rsatadi.", "Каждая глава открывает новое правило. Звёзды показывают эффективность решения.")}</p>
        </header>
        {CHAPTERS.map((chapter, chapterIndex) => (
          <div key={chapter.id} className="tf-chapter">
            <div className="tf-chapter-heading">
              <span>{String(chapterIndex + 1).padStart(2, "0")}</span>
              <div>
                <strong>{pair(chapter.name, lang)}</strong>
                <small>{pair(chapter.subtitle, lang)}</small>
              </div>
            </div>
            <div className="tf-level-grid">
              {chapterLevels((chapterIndex + 1) as 1 | 2 | 3).map((entry) => {
                const index = LEVELS.indexOf(entry);
                const result = record.results[entry.id];
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={"tf-level-card" + (index === levelIndex ? " is-current" : "")}
                    aria-current={index === levelIndex}
                    onClick={() => openLevel(index)}
                  >
                    <span className="tf-level-card-top">
                      <b>{String(index + 1).padStart(2, "0")}</b>
                      {result?.stars ? <Stars count={result.stars} /> : <span className="tf-level-new">{t("YANGI", "НОВОЕ")}</span>}
                    </span>
                    <strong>{pair(entry.name, lang)}</strong>
                    <small>{t("Yulduz", "Звёзды")}: {result?.stars ?? 0} / 3 · {t("urinish", "попыток")}: {result?.attempts ?? 0}</small>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <footer className="tf-footer">
        <p>{t("Natijalar shu qurilmada saqlanadi. Har bir daraja qo‘lda loyihalangan va test bilan tekshirilgan.", "Результаты хранятся на этом устройстве. Каждый уровень спроектирован вручную и проверен тестами.")}</p>
        <a href="/">{t("Bosh sahifa", "Главная")}</a>
      </footer>

    </main>
  );
}
