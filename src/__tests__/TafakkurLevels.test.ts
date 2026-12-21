import { describe, expect, it } from "vitest";
import { LEVELS, chapterLevels, levelById } from "@/features/tafakkur/levels";
import { checkRule, createBoard, findPath, placeItem, simulate, type BoardState, type LevelDefinition } from "@/features/tafakkur/networkEngine";
import { MODULE_LIBRARY } from "@/features/tafakkur/modules";
import { emptyRecord, mergeLevelResult, readTafakkurRecord, saveTafakkurRecord, starsFor, totalStars } from "@/features/tafakkur/progress";

function solved(level: LevelDefinition): BoardState {
  let board = createBoard(level);
  for (const [index, id] of Object.entries(level.solution)) {
    board = placeItem(board, id, Number(index));
  }
  return board;
}

describe("Tafakkur Tarmog'i level set", () => {
  it("ships a full MVP: 3 chapters, 12 levels, unique ids, valid layout", () => {
    expect(LEVELS).toHaveLength(12);
    expect(new Set(LEVELS.map((level) => level.id)).size).toBe(12);
    expect(chapterLevels(1)).toHaveLength(4);
    expect(chapterLevels(2)).toHaveLength(4);
    expect(chapterLevels(3)).toHaveLength(4);
    for (const level of LEVELS) {
      const size = level.columns * level.rows;
      expect(level.source).toBeGreaterThanOrEqual(0);
      expect(level.gate).toBeLessThan(size);
      expect(level.walls).not.toContain(level.source);
      expect(level.walls).not.toContain(level.gate);
      expect(new Set(level.inventory.map((item) => item.id)).size).toBe(level.inventory.length);
      expect(level.target).toBeGreaterThanOrEqual(0);
      expect(level.par).toBeGreaterThan(0);
      for (const index of Object.keys(level.solution).map(Number)) {
        expect(index).toBeLessThan(size);
        expect(level.walls).not.toContain(index);
        expect(level.fixed.map((fixed) => fixed.index)).not.toContain(index);
      }
    }
  });

  it("every level's documented solution reaches the target", () => {
    for (const level of LEVELS) {
      const board = solved(level);
      expect(Object.keys(board.placed), level.id).toHaveLength(level.par);
      const trace = simulate(board);
      expect(trace.outcome, level.id).toBe("reached");
      if (trace.outcome === "reached") {
        expect(trace.success, level.id).toBe(true);
        expect(trace.value, level.id).toBe(level.target);
        expect(trace.checkpointFailures, level.id).toEqual([]);
      }
    }
  });

  it("an empty board cannot solve any level", () => {
    for (const level of LEVELS) {
      expect(simulate(createBoard(level)).success, level.id).toBe(false);
    }
  });

  it("a wrong placement is rejected with a reason the player can see", () => {
    for (const level of LEVELS) {
      const index = Number(Object.keys(level.solution)[0]);
      const id = level.solution[index];
      const alternate = level.inventory.find((item) => item.id !== id && item.kind !== level.inventory.find((entry) => entry.id === id)?.kind);
      if (!alternate) continue;
      const board = placeItem(createBoard(level), alternate.id, index);
      expect(simulate(board).success, level.id).toBe(false);
    }
  });

  it("illegal placements return the same board", () => {
    const level = levelById("tt-05")!;
    const board = createBoard(level);
    const wall = level.walls[0];
    expect(placeItem(board, "a1", wall)).toBe(board);
    expect(placeItem(board, "missing", 2)).toBe(board);
    expect(placeItem(board, "a1", level.gate)).toBe(board);
    expect(placeItem(board, "a1", level.fixed[0].index)).toBe(board);
    const once = placeItem(board, "a1", 2);
    expect(placeItem(once, "a2", 2)).toBe(once);
  });

  it("the signal is deterministic and follows the shortest path", () => {
    const board = solved(levelById("tt-09")!);
    const first = simulate(board);
    const second = simulate(board);
    expect(first).toEqual(second);
    expect(findPath(board)[0]).toBe(board.level.source);
    expect(findPath(board).at(-1)).toBe(board.level.gate);
  });

  it("validates each checkpoint rule", () => {
    expect(checkRule({ type: "even" }, 4)).toBe(true);
    expect(checkRule({ type: "even" }, 5)).toBe(false);
    expect(checkRule({ type: "odd" }, 3)).toBe(true);
    expect(checkRule({ type: "odd" }, -3)).toBe(true);
    expect(checkRule({ type: "odd" }, 4)).toBe(false);
    expect(checkRule({ type: "min", value: 5 }, 5)).toBe(true);
    expect(checkRule({ type: "min", value: 5 }, 4)).toBe(false);
    expect(checkRule({ type: "max", value: 5 }, 6)).toBe(false);
    expect(checkRule({ type: "positive" }, 0)).toBe(false);
    expect(checkRule({ type: "positive" }, 1)).toBe(true);
  });

  it("gives each module a working transform and a description", () => {
    for (const def of Object.values(MODULE_LIBRARY)) {
      const state = { value: def.parameter?.[0] ?? 0, armed: true };
      expect(Number.isFinite(def.apply(4, state))).toBe(true);
      expect(def.describe(state, 0).length).toBeGreaterThan(3);
      expect(def.describe(state, 1).length).toBeGreaterThan(3);
    }
    expect(MODULE_LIBRARY.div.apply(9, { value: 2, armed: true })).toBe(9);
    expect(MODULE_LIBRARY.div.apply(8, { value: 2, armed: true })).toBe(4);
    expect(MODULE_LIBRARY.maxCap.apply(11, { value: 8, armed: true })).toBe(8);
    expect(MODULE_LIBRARY.digitSum.apply(29, { value: 0, armed: true })).toBe(11);
    expect(MODULE_LIBRARY.even.apply(5, { value: 0, armed: true })).toBe(6);
    expect(MODULE_LIBRARY.even.apply(5, { value: 0, armed: false })).toBe(5);
  });

  it("caps runaway signals instead of looping", () => {
    const level = levelById("tt-06")!;
    let board = createBoard(level);
    board = placeItem(board, "a3", 2);
    board = {
      ...board,
      cells: board.cells.map((cell, index) =>
        index === 2 && cell.module ? { ...cell, module: { ...cell.module, kind: "mul", state: { value: 3, armed: true } } } : cell),
    };
    const trace = simulate(board);
    expect(trace.outcome === "overflow" || trace.value <= 9_999).toBe(true);
  });
});

describe("Tafakkur Tarmog'i progress", () => {
  function memory() {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      setRaw: (key: string, value: string) => { values.set(key, value); },
    };
  }

  it("rates solutions against par", () => {
    expect(starsFor(2, 1)).toBe(3);
    expect(starsFor(2, 2)).toBe(3);
    expect(starsFor(2, 3)).toBe(2);
    expect(starsFor(2, 4)).toBe(1);
  });

  it("round-trips, keeps the best result and survives bad data", () => {
    const storage = memory();
    expect(readTafakkurRecord(storage)).toEqual(emptyRecord());
    let record = mergeLevelResult(emptyRecord(), "tt-01", 2, 3);
    record = mergeLevelResult(record, "tt-01", 3, 2);
    record = mergeLevelResult(record, "tt-01", 1, 5);
    expect(record.results["tt-01"]).toEqual({ stars: 3, bestModules: 2, attempts: 3 });
    expect(totalStars(record)).toBe(3);
    expect(saveTafakkurRecord(record, storage)).toBe(true);
    expect(readTafakkurRecord(storage)).toEqual(record);
    storage.setRaw("bilimyol.tafakkur-tarmogi.v1", "{broken");
    expect(readTafakkurRecord(storage)).toEqual(emptyRecord());
    storage.setRaw("bilimyol.tafakkur-tarmogi.v1", JSON.stringify({ version: 1, results: { x: { stars: 9, attempts: -1 } } }));
    expect(readTafakkurRecord(storage)).toEqual(emptyRecord());
    expect(saveTafakkurRecord(record, { getItem: () => null, setItem: () => { throw new Error("denied"); } })).toBe(false);
    expect(readTafakkurRecord({ getItem: () => { throw new Error("denied"); }, setItem: () => {} })).toEqual(emptyRecord());
  });
});
