export const RUNNER_SECTOR_MS = 18_000;
export const RUNNER_SECTOR_COUNT = 3;
export const RUNNER_DURATION_MS = RUNNER_SECTOR_MS * RUNNER_SECTOR_COUNT;
export const RUNNER_LIVES = 3;
export const RUNNER_JUMP_MS = 650;
export const RUNNER_INVULNERABLE_MS = 1_050;
export const RUNNER_PLAYER_HIT_AT = 0.66;

export type RunnerStatus = "ready" | "running" | "paused" | "complete" | "over";
export type RunnerLane = 0 | 1 | 2;
export type RunnerItemKind = "star" | "planet" | "asteroid" | "barrier";
export type RunnerEvent = "star" | "planet" | "hit" | "barrier" | "dodge" | "discovery" | "sector" | null;
export type RunnerEventSource = "star" | "planet" | "asteroid" | "barrier" | "dodge" | "sector" | null;

export type RunnerItem = {
  id: number;
  kind: RunnerItemKind;
  lane: RunnerLane;
  progress: number;
  travelMs: number;
};

export type RunnerState = {
  status: RunnerStatus;
  elapsedMs: number;
  distanceMeters: number;
  lane: RunnerLane;
  jumpMs: number;
  invulnerableMs: number;
  lives: number;
  score: number;
  stars: number;
  combo: number;
  items: RunnerItem[];
  knowledgeMask: number;
  insightIndex: 0 | 1 | 2 | null;
  insightMs: number;
  spawnInMs: number;
  nextItemId: number;
  event: RunnerEvent;
  eventSource: RunnerEventSource;
  eventSequence: number;
  eventMs: number;
};

export type RunnerRecord = {
  version: 2;
  bestScore: number;
  totalStars: number;
  runsPlayed: number;
  bestCombo: number;
  completedRuns: number;
};

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const STORAGE_KEY = "bilimyol.cosmic-runner.v1";
const MAX_FRAME_MS = 80;
const ITEM_REMOVE_AT = 1.08;
const STAR_SCORE = 85;
const DODGE_SCORE = 60;
const MAX_RECORD_VALUE = 1_000_000_000;

export const initialRunnerRecord = (): RunnerRecord => ({
  version: 2,
  bestScore: 0,
  totalStars: 0,
  runsPlayed: 0,
  bestCombo: 0,
  completedRuns: 0,
});

export type RunnerRank = {
  level: number;
  title: string;
  nextStars: number | null;
  progressPercent: number;
};

const RUNNER_RANKS = [
  { title: "Koinot sayyohi", stars: 0 },
  { title: "Yulduz izlovchi", stars: 5 },
  { title: "Orbita tadqiqotchisi", stars: 15 },
  { title: "Galaktika bilimdoni", stars: 30 },
  { title: "Ziyo sardori", stars: 50 },
] as const;

export function getRunnerRank(totalStars: number): RunnerRank {
  let current: (typeof RUNNER_RANKS)[number] = RUNNER_RANKS[0];
  let level = 1;
  for (const [index, rank] of RUNNER_RANKS.entries()) {
    if (totalStars >= rank.stars) {
      current = rank;
      level = index + 1;
    }
  }
  const next = RUNNER_RANKS.find((rank) => rank.stars > totalStars);
  const progressPercent = next
    ? Math.min(100, ((totalStars - current.stars) / (next.stars - current.stars)) * 100)
    : 100;
  return { level, title: current.title, nextStars: next?.stars ?? null, progressPercent };
}

export const createRunnerState = (status: RunnerStatus = "ready"): RunnerState => ({
  status,
  elapsedMs: 0,
  distanceMeters: 0,
  lane: 1,
  jumpMs: 0,
  invulnerableMs: 0,
  lives: RUNNER_LIVES,
  score: 0,
  stars: 0,
  combo: 0,
  items: [],
  knowledgeMask: 0,
  insightIndex: null,
  insightMs: 0,
  spawnInMs: 720,
  nextItemId: 1,
  event: null,
  eventSource: null,
  eventSequence: 0,
  eventMs: 0,
});

export const startRunner = (): RunnerState => createRunnerState("running");

export function moveRunner(state: RunnerState, direction: -1 | 1): RunnerState {
  if (state.status !== "running") return state;
  const lane = Math.max(0, Math.min(2, state.lane + direction)) as RunnerLane;
  return lane === state.lane ? state : { ...state, lane };
}

export function jumpRunner(state: RunnerState): RunnerState {
  if (state.status !== "running" || state.jumpMs > 80) return state;
  return { ...state, jumpMs: RUNNER_JUMP_MS };
}

export function toggleRunnerPause(state: RunnerState): RunnerState {
  if (state.status === "running") return { ...state, status: "paused" };
  if (state.status === "paused") return { ...state, status: "running" };
  return state;
}

function sectorAt(elapsedMs: number): number {
  return Math.min(RUNNER_SECTOR_COUNT - 1, Math.floor(elapsedMs / RUNNER_SECTOR_MS));
}

function safeRandom(random: () => number): number {
  return Math.max(0, Math.min(0.9999999999999999, random()));
}

function createItem(
  state: RunnerState,
  sector: number,
  random: () => number,
): RunnerItem {
  const roll = safeRandom(random);
  let kind: RunnerItemKind;
  if (sector === 0) kind = roll < 0.72 ? "star" : "asteroid";
  else if (sector === 1) {
    kind = roll < 0.38 ? "star" : roll < 0.58 ? "asteroid" : roll < 0.72 ? "barrier" : "planet";
  } else kind = roll < 0.44 ? "star" : roll < 0.78 ? "asteroid" : "barrier";

  let lane = Math.floor(safeRandom(random) * 3) as RunnerLane;
  const lastRock = [...state.items].reverse().find(
    (item) => (item.kind === "asteroid" || item.kind === "barrier") && item.progress < 0.62,
  );
  if ((kind === "asteroid" || kind === "barrier") && lastRock?.lane === lane) {
    lane = ((lane + 1 + Math.floor(safeRandom(random) * 2)) % 3) as RunnerLane;
  }

  return {
    id: state.nextItemId,
    kind,
    lane,
    progress: 0,
    travelMs: 2_150 - sector * 130,
  };
}

export function advanceRunner(
  state: RunnerState,
  deltaMs: number,
  random: () => number = Math.random,
): RunnerState {
  if (state.status !== "running" || !Number.isFinite(deltaMs) || deltaMs <= 0) return state;

  const dt = Math.min(deltaMs, MAX_FRAME_MS);
  const previousSector = sectorAt(state.elapsedMs);
  const elapsedMs = Math.min(RUNNER_DURATION_MS, state.elapsedMs + dt);
  const sector = sectorAt(elapsedMs);
  let jumpMs = Math.max(0, state.jumpMs - dt);
  let invulnerableMs = Math.max(0, state.invulnerableMs - dt);
  let lives = state.lives;
  let score = state.score + dt * 0.02;
  let stars = state.stars;
  let combo = state.combo;
  let knowledgeMask = state.knowledgeMask;
  let insightIndex = state.insightMs > dt ? state.insightIndex : null;
  let insightMs = Math.max(0, state.insightMs - dt);
  let event = state.eventMs > dt ? state.event : null;
  let eventSource = state.eventMs > dt ? state.eventSource : null;
  let eventSequence = state.eventSequence;
  let eventMs = Math.max(0, state.eventMs - dt);
  let spawnInMs = state.spawnInMs - dt;
  let nextItemId = state.nextItemId;
  let items = state.items.map((item) => ({
    ...item,
    progress: item.progress + dt / item.travelMs,
  }));

  if (previousSector !== sector) {
    event = "sector";
    eventSource = "sector";
    eventSequence += 1;
    eventMs = 1_900;
  }

  if (spawnInMs <= 0 && elapsedMs < RUNNER_DURATION_MS) {
    const spawned = createItem(state, sector, random);
    items = [...items, spawned];
    nextItemId += 1;
    const intervalBase = 1_080 - sector * 100;
    spawnInMs += intervalBase + safeRandom(random) * 240;
  }

  const remaining: RunnerItem[] = [];
  for (const item of items) {
    const crossedHitPoint = item.progress >= RUNNER_PLAYER_HIT_AT &&
      item.progress - dt / item.travelMs < RUNNER_PLAYER_HIT_AT;

    if (crossedHitPoint) {
      if (item.kind === "star" && item.lane === state.lane) {
        stars += 1;
        combo += 1;
        score += STAR_SCORE + Math.min(combo - 1, 8) * 12;
        event = "star";
        eventSource = "star";
        eventSequence += 1;
        eventMs = 900;
        if (sector === 0 && (knowledgeMask & 1) === 0) {
          knowledgeMask |= 1;
          insightIndex = 0;
          insightMs = 5_500;
          event = "discovery";
          eventSequence += 1;
          eventMs = 5_500;
        }
      } else if (item.kind === "planet" && item.lane === state.lane && sector === 1) {
        score += 120;
        combo += 1;
        event = "planet";
        eventSource = "planet";
        eventSequence += 1;
        eventMs = 900;
        if ((knowledgeMask & 2) === 0) {
          knowledgeMask |= 2;
          insightIndex = 1;
          insightMs = 5_500;
          event = "discovery";
          eventSequence += 1;
          eventMs = 5_500;
        }
      } else if ((item.kind === "asteroid" || item.kind === "barrier") && item.lane === state.lane) {
        if (item.kind === "asteroid" && jumpMs > 0) {
          score += DODGE_SCORE;
          event = "dodge";
          eventSource = "dodge";
          eventSequence += 1;
          eventMs = 850;
          if (sector === 2 && (knowledgeMask & 4) === 0) {
            knowledgeMask |= 4;
            insightIndex = 2;
            insightMs = 5_500;
            event = "discovery";
            eventSequence += 1;
            eventMs = 5_500;
          }
        } else if (invulnerableMs <= 0) {
          lives = Math.max(0, lives - 1);
          invulnerableMs = RUNNER_INVULNERABLE_MS;
          combo = 0;
          event = item.kind === "asteroid" ? "hit" : "barrier";
          eventSource = item.kind;
          eventSequence += 1;
          eventMs = 1_150;
        }
      } else if (item.kind === "star") {
        combo = 0;
      }
    }

    if (!crossedHitPoint && item.progress < ITEM_REMOVE_AT) remaining.push(item);
  }

  const status: RunnerStatus = lives === 0
    ? "over"
    : elapsedMs >= RUNNER_DURATION_MS
      ? "complete"
      : "running";
  if (status === "over" || status === "complete") jumpMs = 0;

  return {
    ...state,
    status,
    elapsedMs,
    distanceMeters: state.distanceMeters + dt * 0.014,
    jumpMs,
    invulnerableMs,
    lives,
    score,
    stars,
    combo,
    items: remaining,
    knowledgeMask,
    insightIndex,
    insightMs,
    spawnInMs,
    nextItemId,
    event,
    eventSource,
    eventSequence,
    eventMs,
  };
}

export function readRunnerRecord(storage?: StorageLike): RunnerRecord {
  try {
    const store = storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
    if (!store) return initialRunnerRecord();
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return initialRunnerRecord();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return initialRunnerRecord();
    const value = parsed as {
      version?: unknown;
      bestScore?: unknown;
      totalStars?: unknown;
      runsPlayed?: unknown;
      bestCombo?: unknown;
      completedRuns?: unknown;
    };
    const safeInteger = (candidate: unknown) => Number.isSafeInteger(candidate) &&
      Number(candidate) >= 0 && Number(candidate) <= MAX_RECORD_VALUE;
    if (value.version === 1 && safeInteger(value.bestScore) && safeInteger(value.totalStars) && safeInteger(value.runsPlayed)) {
      return {
        version: 2,
        bestScore: Number(value.bestScore),
        totalStars: Number(value.totalStars),
        runsPlayed: Number(value.runsPlayed),
        bestCombo: 0,
        completedRuns: 0,
      };
    }
    if (
      value.version !== 2 ||
      !safeInteger(value.bestScore) ||
      !safeInteger(value.totalStars) ||
      !safeInteger(value.runsPlayed) ||
      !safeInteger(value.bestCombo) ||
      !safeInteger(value.completedRuns)
    ) return initialRunnerRecord();
    return {
      version: 2,
      bestScore: Number(value.bestScore),
      totalStars: Number(value.totalStars),
      runsPlayed: Number(value.runsPlayed),
      bestCombo: Number(value.bestCombo),
      completedRuns: Number(value.completedRuns),
    };
  } catch {
    return initialRunnerRecord();
  }
}

export function saveRunnerResult(
  state: RunnerState,
  storage?: StorageLike,
): { record: RunnerRecord; saved: boolean; newRecord: boolean } {
  const previous = readRunnerRecord(storage);
  if (state.status !== "over" && state.status !== "complete") {
    return { record: previous, saved: false, newRecord: false };
  }
  const newRecord = Math.floor(state.score) > previous.bestScore;
  const record: RunnerRecord = {
    version: 2,
    bestScore: Math.max(previous.bestScore, Math.floor(state.score)),
    totalStars: Math.min(MAX_RECORD_VALUE, previous.totalStars + state.stars),
    runsPlayed: Math.min(MAX_RECORD_VALUE, previous.runsPlayed + 1),
    bestCombo: Math.max(previous.bestCombo, state.combo),
    completedRuns: Math.min(MAX_RECORD_VALUE, previous.completedRuns + (state.status === "complete" ? 1 : 0)),
  };
  try {
    const store = storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
    if (!store) return { record: previous, saved: false, newRecord };
    store.setItem(STORAGE_KEY, JSON.stringify(record));
    return { record, saved: true, newRecord };
  } catch {
    return { record: previous, saved: false, newRecord };
  }
}
