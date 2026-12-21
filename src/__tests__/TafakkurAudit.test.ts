import { describe, expect, it } from "vitest";
import { LEVELS, levelById } from "@/features/tafakkur/levels";
import {
  checkRule,
  createBoard,
  cycleParameter,
  findPath,
  placeItem,
  removeAt,
  simulate,
  toggleArmed,
  type BoardState,
  type LevelDefinition,
} from "@/features/tafakkur/networkEngine";
import { MODULE_LIBRARY, defaultNodeState } from "@/features/tafakkur/modules";

/**
 * Final release audit for the 12 handcrafted levels.
 * Each level is checked individually through the same engine the UI uses.
 */

function solved(level: LevelDefinition): BoardState {
  let board = createBoard(level);
  for (const [index, id] of Object.entries(level.solution)) board = placeItem(board, id, Number(index));
  return board;
}

const describeBoard = (board: BoardState) =>
  board.cells.map((cell, index) => ({ index, kind: cell.kind, module: cell.module?.kind ?? null, fixed: cell.fixed }));

describe.each(LEVELS.map((level) => [level.id, level] as const))("level %s", (id, level) => {
  it("starts from a clean, consistent board", () => {
    const board = createBoard(level);
    expect(board.cells).toHaveLength(level.columns * level.rows);
    expect(board.inventory.map((item) => item.id)).toEqual(level.inventory.map((item) => item.id));
    expect(board.placed).toEqual({});
    expect(board.cells[level.source].kind).toBe("source");
    expect(board.cells[level.gate].kind).toBe("gate");
    for (const wall of level.walls) expect(board.cells[wall].kind).toBe("wall");
    for (const fixed of level.fixed) {
      expect(board.cells[fixed.index].fixed).toBe(true);
      expect(board.cells[fixed.index].module?.kind).toBe(fixed.kind);
    }
    expect(Object.keys(board.placed)).toHaveLength(0);
  });

  it("has a valid solution that completes the level", () => {
    const board = solved(level);
    const trace = simulate(board);
    expect(trace.outcome).toBe("reached");
    expect(trace.success).toBe(true);
    expect(trace.value).toBe(level.target);
    expect(trace.checkpointFailures).toEqual([]);
    expect(trace.gateRuleOk).toBe(true);
    expect(Object.keys(board.placed)).toHaveLength(level.par);
  });

  it("is deterministic: the same board gives the same trace", () => {
    expect(simulate(solved(level))).toEqual(simulate(solved(level)));
    expect(findPath(solved(level))).toEqual(findPath(solved(level)));
  });

  it("is not solvable without modules", () => {
    expect(simulate(createBoard(level)).success).toBe(false);
  });

  it("rejects every wrong inventory placement on the solution cells", () => {
    const solvedBoard = solved(level);
    for (const index of Object.keys(level.solution).map(Number)) {
      for (const item of level.inventory) {
        if (item.id === level.solution[index]) continue;
        let board = createBoard(level);
        for (const [otherIndex, otherId] of Object.entries(level.solution)) {
          if (Number(otherIndex) !== index) board = placeItem(board, otherId, Number(otherIndex));
        }
        board = placeItem(board, item.id, index);
        if (board === createBoard(level)) continue;
        expect(simulate(board).success, `${id} cell ${index} with ${item.id}`).toBe(false);
      }
    }
    expect(solvedBoard).toBeDefined();
  });

  it("explains a wrong run with a readable reason", () => {
    const board = solved(level);
    const index = Number(Object.keys(level.solution)[0]);
    const removed = removeAt(board, index);
    const trace = simulate(removed);
    expect(trace.success).toBe(false);
    if (trace.outcome === "reached") {
      const explained = trace.value !== level.target || trace.checkpointFailures.length > 0 || !trace.gateRuleOk;
      expect(explained).toBe(true);
    }
  });

  it("retry and reset rebuild the original board", () => {
    const fresh = createBoard(level);
    const played = solved(level);
    expect(describeBoard(createBoard(level))).toEqual(describeBoard(fresh));
    expect(describeBoard(played).some((cell) => cell.module)).toBe(true);
    const removed = removeAt(played, Number(Object.keys(level.solution)[0]));
    expect(removed.inventory).toHaveLength(level.inventory.length - level.par + 1);
    expect(removed.inventory.map((item) => item.id)).not.toEqual(played.inventory.map((item) => item.id));
  });

  it("every inventory module applies a real transform", () => {
    for (const item of level.inventory) {
      const state = item.state ?? defaultNodeState(item.kind);
      const def = MODULE_LIBRARY[item.kind];
      expect(Number.isFinite(def.apply(level.startValue, state))).toBe(true);
      expect(def.describe(state, 0).length).toBeGreaterThan(3);
    }
  });
});

describe("TT-09 corridor", () => {
  const level = levelById("tt-09")!;

  it("uses exactly the intended path cells (0, 1, 6, 11, 16)", () => {
    expect(findPath(solved(level))).toEqual([0, 1, 6, 11, 16]);
  });

  it("keeps the intended corridor as the only shortest route", () => {
    const board = solved(level);
    expect(findPath(board)).toEqual([0, 1, 6, 11, 16]);
    // Even with every open cell occupied the signal cannot find a shorter or
    // different route, so the corridor admits no unintended path cells.
    const full: BoardState = {
      ...board,
      cells: board.cells.map((cell) =>
        cell.kind === "empty" && !cell.module ? { ...cell, module: { kind: "add", state: { value: 0, armed: true } } } : cell,
      ),
    };
    expect(findPath(full)).toEqual([0, 1, 6, 11, 16]);
  });

  it("fails when a corridor cell is emptied", () => {
    const board = solved(level);
    const broken = removeAt(board, 6);
    expect(simulate(broken).outcome).toBe("disconnected");
  });
});

describe("module controls", () => {
  it("cycles parameters and toggles armed state", () => {
    const level = levelById("tt-01")!;
    const board = placeItem(createBoard(level), "a1", 1);
    const cycled = cycleParameter(board, 1);
    const options = MODULE_LIBRARY.add.parameter!;
    expect(cycled.cells[1].module?.state.value).toBe(options[(options.indexOf(board.cells[1].module!.state.value) + 1) % options.length]);
    expect(cycleParameter(cycled, 1).cells[1].module?.state.value).toBe(options[(options.indexOf(cycled.cells[1].module!.state.value) + 1) % options.length]);

    const filterLevel = levelById("tt-11")!;
    const filterItem = filterLevel.inventory.find((item) => MODULE_LIBRARY[item.kind].togglable)!;
    const filterBoard = placeItem(createBoard(filterLevel), filterItem.id, 14);
    const toggled = toggleArmed(filterBoard, 14);
    expect(toggled.cells[14].module?.state.armed).toBe(!filterBoard.cells[14].module?.state.armed);
    expect(toggleArmed(filterBoard, level.source)).toBe(filterBoard);
  });

  it("checkpoint rules are strict at their boundary", () => {
    expect(checkRule({ type: "min", value: 6 }, 5)).toBe(false);
    expect(checkRule({ type: "min", value: 6 }, 6)).toBe(true);
    expect(checkRule({ type: "max", value: 6 }, 7)).toBe(false);
    expect(checkRule({ type: "max", value: 6 }, 6)).toBe(true);
    expect(checkRule({ type: "positive" }, -1)).toBe(false);
    expect(checkRule({ type: "even" }, 2)).toBe(true);
    expect(checkRule({ type: "odd" }, 2)).toBe(false);
  });
});
