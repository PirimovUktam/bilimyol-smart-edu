import { describe, expect, it } from "vitest";
import {
  RUNNER_DURATION_MS,
  RUNNER_INVULNERABLE_MS,
  RUNNER_JUMP_MS,
  RUNNER_LIVES,
  RUNNER_PLAYER_HIT_AT,
  RUNNER_SECTOR_MS,
  advanceRunner,
  createRunnerState,
  getRunnerRank,
  initialRunnerRecord,
  jumpRunner,
  moveRunner,
  readRunnerRecord,
  saveRunnerResult,
  startRunner,
  toggleRunnerPause,
  type RunnerItem,
  type RunnerState,
} from "@/features/game/gameEngine";

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    setRaw: (key: string, value: string) => { values.set(key, value); },
  };
}

function item(kind: RunnerItem["kind"], lane: RunnerItem["lane"] = 1): RunnerItem {
  return {
    id: 1,
    kind,
    lane,
    progress: RUNNER_PLAYER_HIT_AT - 0.02,
    travelMs: 2_000,
  };
}

function withItem(
  kind: RunnerItem["kind"],
  overrides: Partial<RunnerState> = {},
  lane: RunnerItem["lane"] = 1,
) {
  return {
    ...startRunner(),
    spawnInMs: 10_000,
    items: [item(kind, lane)],
    ...overrides,
  };
}

function advanceFor(state: RunnerState, duration: number) {
  let current = state;
  for (let elapsed = 0; elapsed < duration && current.status === "running"; elapsed += 80) {
    current = advanceRunner(current, Math.min(80, duration - elapsed), () => 0.99);
  }
  return current;
}

describe("cosmic runner game rules", () => {
  it("starts with three lives and clamps lane movement at both edges", () => {
    const initial = startRunner();
    expect(initial.status).toBe("running");
    expect(initial.lives).toBe(RUNNER_LIVES);
    expect(moveRunner(initial, -1).lane).toBe(0);
    expect(moveRunner(moveRunner(initial, -1), -1).lane).toBe(0);
    expect(moveRunner(initial, 1).lane).toBe(2);
  });

  it("lets the player pause and resume without advancing a paused run", () => {
    const running = startRunner();
    const paused = toggleRunnerPause(running);
    expect(paused.status).toBe("paused");
    expect(advanceRunner(paused, 80)).toBe(paused);
    expect(toggleRunnerPause(paused).status).toBe("running");
    expect(toggleRunnerPause(createRunnerState("ready")).status).toBe("ready");
  });

  it("starts a jump once and prevents repeated key presses from extending it", () => {
    const jumping = jumpRunner(startRunner());
    expect(jumping.jumpMs).toBe(RUNNER_JUMP_MS);
    expect(jumpRunner(jumping)).toBe(jumping);
  });

  it("collects a star in the current lane and grows the score and combo", () => {
    const result = advanceRunner(withItem("star", { knowledgeMask: 1 }), 40);
    expect(result.stars).toBe(1);
    expect(result.combo).toBe(1);
    expect(result.score).toBeCloseTo(5.8, 5);
    expect(result.event).toBe("star");
    expect(result.items).toHaveLength(0);
  });

  it("keeps every star at five points even when a combo is active", () => {
    const result = advanceRunner(withItem("star", { knowledgeMask: 1, combo: 4, score: 10 }), 40);
    expect(result.combo).toBe(5);
    expect(result.score).toBeCloseTo(15.8, 5);
  });

  it("opens the star fact when the first light crystal is collected", () => {
    const result = advanceRunner(withItem("star"), 40);
    expect(result.knowledgeMask & 1).toBe(1);
    expect(result.insightIndex).toBe(0);
    expect(result.event).toBe("discovery");
    expect(result.eventSource).toBe("star");
  });

  it("opens the planet fact when its marker is reached in the second sector", () => {
    const result = advanceRunner(withItem("planet", {
      elapsedMs: RUNNER_SECTOR_MS,
    }), 40);
    expect(result.knowledgeMask & 2).toBe(2);
    expect(result.insightIndex).toBe(1);
    expect(result.event).toBe("discovery");
    expect(result.eventSource).toBe("planet");
  });

  it("opens the asteroid fact after jumping over one in the third sector", () => {
    const result = advanceRunner(withItem("asteroid", {
      elapsedMs: RUNNER_SECTOR_MS * 2,
      jumpMs: RUNNER_JUMP_MS,
    }), 40);
    expect(result.knowledgeMask & 4).toBe(4);
    expect(result.insightIndex).toBe(2);
    expect(result.event).toBe("discovery");
    expect(result.eventSource).toBe("dodge");
  });

  it("keeps planet collection and barrier collision as distinct audio events", () => {
    const planet = advanceRunner(withItem("planet", { elapsedMs: RUNNER_SECTOR_MS, knowledgeMask: 2 }), 40);
    expect(planet.event).toBe("planet");

    const barrier = advanceRunner(withItem("barrier"), 40);
    expect(barrier.event).toBe("barrier");
  });

  it("ignores stars in another lane and resets an interrupted collection combo", () => {
    const result = advanceRunner(withItem("star", { combo: 3 }, 0), 40);
    expect(result.stars).toBe(0);
    expect(result.combo).toBe(0);
  });

  it("takes one life from a collision and grants a short invulnerability window", () => {
    const result = advanceRunner(withItem("asteroid"), 40);
    expect(result.lives).toBe(RUNNER_LIVES - 1);
    expect(result.invulnerableMs).toBe(RUNNER_INVULNERABLE_MS);
    expect(result.event).toBe("hit");
    expect(result.items).toHaveLength(0);
  });

  it("rewards a timed jump over an asteroid and still blocks a barrier", () => {
    const jumping = withItem("asteroid", { jumpMs: RUNNER_JUMP_MS });
    const dodged = advanceRunner(jumping, 40);
    expect(dodged.lives).toBe(RUNNER_LIVES);
    expect(dodged.score).toBeGreaterThan(60);
    expect(dodged.event).toBe("dodge");

    const barrier = advanceRunner(withItem("barrier", { jumpMs: RUNNER_JUMP_MS }), 40);
    expect(barrier.lives).toBe(RUNNER_LIVES - 1);
  });

  it("changes sector at its boundary and completes a full three-sector run", () => {
    const boundary = advanceRunner({
      ...startRunner(),
      elapsedMs: RUNNER_SECTOR_MS - 40,
      spawnInMs: 10_000,
    }, 80);
    expect(boundary.event).toBe("sector");
    expect(boundary.elapsedMs).toBe(RUNNER_SECTOR_MS + 40);

    const noSpawn = { ...startRunner(), spawnInMs: RUNNER_DURATION_MS + 1_000 };
    const complete = advanceFor(noSpawn, RUNNER_DURATION_MS);
    expect(complete.status).toBe("complete");
    expect(complete.elapsedMs).toBe(RUNNER_DURATION_MS);
    expect(complete.distanceMeters).toBeGreaterThan(700);
  });

  it("ends when the final life is lost and caps a long frame step", () => {
    const over = advanceRunner(withItem("asteroid", { lives: 1 }), 40);
    expect(over.status).toBe("over");
    expect(over.lives).toBe(0);
    expect(advanceRunner(startRunner(), 500).elapsedMs).toBe(80);
    const running = startRunner();
    expect(advanceRunner(running, Number.NaN)).toBe(running);
  });

  it("keeps spawned lanes valid when the supplied random value reaches its endpoint", () => {
    const spawned = advanceRunner({ ...startRunner(), spawnInMs: 1 }, 2, () => 1);
    expect(spawned.items).toHaveLength(1);
    expect(spawned.items[0].lane).toBe(2);
    expect(spawned.items[0].kind).toBe("asteroid");
  });

  it("validates local records and keeps saving failures contained", () => {
    const storage = memory();
    expect(readRunnerRecord(storage)).toEqual(initialRunnerRecord());
    expect(saveRunnerResult(startRunner(), storage).saved).toBe(false);
    expect(readRunnerRecord(storage)).toEqual(initialRunnerRecord());
    const saved = saveRunnerResult({
      ...startRunner(),
      score: 321.8,
      stars: 4,
      status: "complete",
    }, storage);
    expect(saved.saved).toBe(true);
    expect(saved.newRecord).toBe(true);
    expect(saved.record).toEqual({ version: 2, bestScore: 321, totalStars: 4, runsPlayed: 1, bestCombo: 0, completedRuns: 1 });
    expect(readRunnerRecord(storage)).toEqual(saved.record);
    const tied = saveRunnerResult({ ...startRunner(), score: 321, status: "over" }, storage);
    expect(tied.newRecord).toBe(false);

    storage.setRaw("bilimyol.cosmic-runner.v1", "{invalid");
    expect(readRunnerRecord(storage)).toEqual(initialRunnerRecord());
    storage.setRaw("bilimyol.cosmic-runner.v1", JSON.stringify({
      version: 1,
      bestScore: Number.MAX_SAFE_INTEGER + 1,
      totalStars: -1,
      runsPlayed: 1,
    }));
    expect(readRunnerRecord(storage)).toEqual(initialRunnerRecord());

    const blocked = {
      getItem: () => { throw new Error("storage denied"); },
      setItem: () => { throw new Error("storage denied"); },
    };
    expect(readRunnerRecord(blocked)).toEqual(initialRunnerRecord());
    expect(saveRunnerResult(startRunner(), blocked).saved).toBe(false);
  });

  it("migrates older records and unlocks five personal star ranks", () => {
    const storage = memory();
    storage.setRaw("bilimyol.cosmic-runner.v1", JSON.stringify({
      version: 1, bestScore: 700, totalStars: 12, runsPlayed: 4,
    }));
    expect(readRunnerRecord(storage)).toEqual({
      version: 2, bestScore: 700, totalStars: 12, runsPlayed: 4, bestCombo: 0, completedRuns: 0,
    });
    expect(getRunnerRank(0)).toMatchObject({ level: 1, nextStars: 5 });
    expect(getRunnerRank(5)).toMatchObject({ level: 2, nextStars: 15 });
    expect(getRunnerRank(30)).toMatchObject({ level: 4, nextStars: 50 });
    expect(getRunnerRank(50)).toMatchObject({ level: 5, nextStars: null, progressPercent: 100 });
  });
});
