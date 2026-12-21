import { describe, expect, it } from "vitest";
import { getRunnerEventSounds, getRunnerFrameSounds, getRunnerResultSounds } from "@/features/game/gameAudio";
import { startRunner, type RunnerState } from "@/features/game/gameEngine";

describe("cosmic runner audio feedback", () => {
  it("gives rocks and barriers different impact cues, including the final collision", () => {
    const before = startRunner();
    const after: RunnerState = { ...before, status: "over", event: "hit", eventSource: "asteroid", eventSequence: 1 };
    expect(getRunnerFrameSounds(before, after)).toContain("asteroidHit");
    expect(getRunnerEventSounds("barrier", "barrier")).toEqual(["barrierHit"]);
    expect(getRunnerResultSounds("over", false)).toEqual(["over"]);
  });

  it("plays collection or dodge before the discovery celebration", () => {
    expect(getRunnerEventSounds("discovery", "star")).toEqual(["star", "discovery"]);
    expect(getRunnerEventSounds("discovery", "planet")).toEqual(["planet", "discovery"]);
    expect(getRunnerEventSounds("discovery", "dodge")).toEqual(["dodge", "discovery"]);
  });

  it("plays every new collision once, independently of the HUD update timer", () => {
    const before = { ...startRunner(), event: "hit" as const, eventSequence: 1, eventMs: 500 };
    const repeat = { ...before, eventSequence: 2, eventMs: 500 };
    expect(getRunnerFrameSounds(before, repeat)).toEqual(["asteroidHit"]);
    expect(getRunnerFrameSounds(repeat, { ...repeat, eventMs: 480 })).toEqual([]);
    expect(getRunnerFrameSounds(repeat, { ...repeat, status: "running" })).toEqual([]);
  });

  it("separates landing, sector progress, and a final personal best", () => {
    const before = { ...startRunner(), jumpMs: 10 };
    expect(getRunnerFrameSounds(before, { ...before, jumpMs: 0 })).toEqual(["land"]);
    expect(getRunnerFrameSounds(startRunner(), { ...startRunner(), elapsedMs: 18_000 })).toContain("sector");
    expect(getRunnerResultSounds("complete", true)).toEqual(["complete", "newRecord"]);
    expect(getRunnerResultSounds("over", true)).toEqual(["over", "newRecord"]);
  });
});
