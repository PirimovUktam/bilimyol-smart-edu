/**
 * Tafakkur Tarmog'i: a signal-routing puzzle.
 *
 * The board is a grid. One cell holds the source, one the target gate.
 * Some cells are fixed (locked components, walls). The player places module
 * tiles from a limited inventory onto open cells, then runs the signal:
 * it enters at the source with a starting value, travels through connected
 * modules (4-way neighbours, shortest path), applies each one, and must reach
 * the gate with the exact required value while every checkpoint it passes
 * accepts the value it carries.
 *
 * Everything here is pure and deterministic: same board + same inventory
 * always produces the same trace.
 */

import { MODULE_LIBRARY, defaultNodeState, type ModuleKind, type NodeState } from "./modules";

export type CellKind = "empty" | "wall" | "source" | "gate";

export type PlacedModule = {
  kind: ModuleKind;
  state: NodeState;
};

/** Fixed component that ships with the level and cannot be moved. */
export type FixedModule = {
  index: number;
  kind: ModuleKind;
  state: NodeState;
};

export type InventoryItem = {
  id: string;
  kind: ModuleKind;
  /** Optional preset state (operand etc). */
  state?: NodeState;
};

export type CheckpointRule =
  | { type: "even" }
  | { type: "odd" }
  | { type: "min"; value: number }
  | { type: "max"; value: number }
  | { type: "positive" };

export type Checkpoint = {
  index: number;
  rule: CheckpointRule;
};

export type LevelDefinition = {
  id: string;
  chapter: 1 | 2 | 3;
  name: [string, string];
  description: [string, string];
  difficulty: 1 | 2 | 3;
  /** What this level trains, in player words. */
  objective: [string, string];
  /** Teaching note shown before the first play, optional. */
  tutorial?: [string, string];
  columns: number;
  rows: number;
  /** Value the signal enters with. */
  startValue: number;
  source: number;
  gate: number;
  target: number;
  /** Optional extra condition checked at the gate. */
  gateRule?: CheckpointRule;
  walls: number[];
  fixed: FixedModule[];
  inventory: InventoryItem[];
  checkpoints: Checkpoint[];
  /** Fewest modules needed to solve it; drives the star rating. */
  par: number;
  /** A known-good placement, one inventory id per cell index (cell -> id). */
  solution: Record<number, string>;
};

export type CellState = {
  kind: CellKind;
  module: PlacedModule | null;
  fixed: boolean;
};

export type BoardState = {
  level: LevelDefinition;
  cells: CellState[];
  /** Remaining inventory, in the level's original order. */
  inventory: InventoryItem[];
  /** cell index -> inventory id. */
  placed: Record<number, string>;
};

export type TraceStep = {
  index: number;
  input: number;
  output: number;
  kind: ModuleKind | "source";
  label: string;
};

export type TraceResult =
  | {
      outcome: "reached";
      value: number;
      steps: TraceStep[];
      path: number[];
      checkpointFailures: Checkpoint[];
      gateRuleOk: boolean;
      success: boolean;
    }
  | {
      outcome: "disconnected" | "overflow";
      value: number;
      steps: TraceStep[];
      path: number[];
      checkpointFailures: Checkpoint[];
      gateRuleOk: boolean;
      success: false;
      failedAt: number;
    };

export const MAX_ABS_VALUE = 9_999;
export const MAX_STEPS = 128;

export const createBoard = (level: LevelDefinition): BoardState => {
  const cells: CellState[] = Array.from({ length: level.columns * level.rows }, (_, index) => {
    if (level.walls.includes(index)) return { kind: "wall", module: null, fixed: false };
    if (index === level.source) return { kind: "source", module: null, fixed: true };
    if (index === level.gate) return { kind: "gate", module: null, fixed: true };
    return { kind: "empty", module: null, fixed: false };
  });
  for (const fixed of level.fixed) {
    cells[fixed.index] = {
      kind: "empty",
      fixed: true,
      module: { kind: fixed.kind, state: { ...fixed.state } },
    };
  }
  return {
    level,
    cells,
    inventory: level.inventory.map((item) => ({ ...item })),
    placed: {},
  };
};

/** Place an inventory item on an empty, non-fixed cell. Returns the same board if illegal. */
export const placeItem = (board: BoardState, inventoryId: string, index: number): BoardState => {
  const item = board.inventory.find((entry) => entry.id === inventoryId);
  const cell = board.cells[index];
  if (!item || !cell || cell.kind !== "empty" || cell.fixed || board.placed[index]) return board;
  const cells = board.cells.slice();
  cells[index] = { ...cell, module: { kind: item.kind, state: { ...(item.state ?? defaultNodeState(item.kind)) } } };
  return {
    ...board,
    cells,
    inventory: board.inventory.filter((entry) => entry.id !== inventoryId),
    placed: { ...board.placed, [index]: inventoryId },
  };
};

/** Remove the module at a cell back to the inventory, keeping the level's order. */
export const removeAt = (board: BoardState, index: number): BoardState => {
  const inventoryId = board.placed[index];
  const cell = board.cells[index];
  if (!inventoryId || !cell?.module) return board;
  const cells = board.cells.slice();
  cells[index] = { ...cell, module: null };
  const placed = { ...board.placed };
  delete placed[index];
  const returned: InventoryItem = { id: inventoryId, kind: cell.module.kind, state: { ...cell.module.state } };
  const inventory = [...board.inventory, returned].sort(
    (a, b) => board.level.inventory.findIndex((item) => item.id === a.id) - board.level.inventory.findIndex((item) => item.id === b.id),
  );
  return { ...board, cells, inventory, placed };
};

/** Cycle a numeric parameter (operand, cap, divisor) on a placed or fixed module. */
export const cycleParameter = (board: BoardState, index: number): BoardState => {
  const cell = board.cells[index];
  if (!cell?.module) return board;
  const options = MODULE_LIBRARY[cell.module.kind].parameter;
  if (!options?.length) return board;
  const next = options[(options.indexOf(cell.module.state.value) + 1) % options.length];
  const cells = board.cells.slice();
  cells[index] = { ...cell, module: { ...cell.module, state: { ...cell.module.state, value: next } } };
  return { ...board, cells };
};

/** Toggle a logical module between pass-through and active. */
export const toggleArmed = (board: BoardState, index: number): BoardState => {
  const cell = board.cells[index];
  if (!cell?.module || !MODULE_LIBRARY[cell.module.kind].togglable) return board;
  const cells = board.cells.slice();
  cells[index] = {
    ...cell,
    module: { ...cell.module, state: { ...cell.module.state, armed: !cell.module.state.armed } },
  };
  return { ...board, cells };
};

const neighbours = (board: BoardState, index: number): number[] => {
  const { columns, rows } = board.level;
  const x = index % columns;
  const y = Math.floor(index / columns);
  const result: number[] = [];
  // Fixed order (right, down, left, up) makes the shortest path deterministic.
  if (x + 1 < columns) result.push(index + 1);
  if (y + 1 < rows) result.push(index + columns);
  if (x > 0) result.push(index - 1);
  if (y > 0) result.push(index - columns);
  return result.filter((candidate) => board.cells[candidate].kind !== "wall");
};

const connected = (board: BoardState, index: number): boolean => {
  const cell = board.cells[index];
  return cell.kind === "source" || cell.kind === "gate" || Boolean(cell.module);
};

/** Breadth-first shortest path from source to gate through occupied cells. */
export const findPath = (board: BoardState): number[] => {
  const start = board.level.source;
  const goal = board.level.gate;
  const previous = new Map<number, number>();
  const queue = [start];
  const seen = new Set([start]);
  while (queue.length) {
    const current = queue.shift()!;
    if (current === goal) {
      const path = [goal];
      let cursor = goal;
      while (cursor !== start) {
        cursor = previous.get(cursor)!;
        path.unshift(cursor);
      }
      return path;
    }
    for (const next of neighbours(board, current)) {
      if (seen.has(next) || !connected(board, next)) continue;
      seen.add(next);
      previous.set(next, current);
      queue.push(next);
    }
  }
  return [];
};

export const checkRule = (rule: CheckpointRule, value: number): boolean => {
  switch (rule.type) {
    case "even": return value % 2 === 0;
    case "odd": return Math.abs(value) % 2 === 1;
    case "min": return value >= rule.value;
    case "max": return value <= rule.value;
    case "positive": return value > 0;
  }
};

export const ruleLabel = (rule: CheckpointRule, lang: 0 | 1 = 0): string => {
  switch (rule.type) {
    case "even": return lang === 0 ? "juft son" : "чётное число";
    case "odd": return lang === 0 ? "toq son" : "нечётное число";
    case "min": return lang === 0 ? `kamida ${rule.value}` : `не меньше ${rule.value}`;
    case "max": return lang === 0 ? `ko‘pi bilan ${rule.value}` : `не больше ${rule.value}`;
    case "positive": return lang === 0 ? "musbat son" : "положительное число";
  }
};

/**
 * Run the signal along the shortest source->gate path and report everything
 * that happened, success or not. Checkpoints sit on route cells and validate
 * the value entering them (before that cell's own module runs).
 */
export const simulate = (board: BoardState): TraceResult => {
  const path = findPath(board);
  const steps: TraceStep[] = [];
  const checkpointFailures: Checkpoint[] = [];
  if (path.length === 0) {
    return {
      outcome: "disconnected",
      value: board.level.startValue,
      steps,
      path,
      checkpointFailures,
      gateRuleOk: false,
      success: false,
      failedAt: board.level.source,
    };
  }
  const checkpointByIndex = new Map(board.level.checkpoints.map((checkpoint) => [checkpoint.index, checkpoint]));
  let value = board.level.startValue;
  steps.push({ index: board.level.source, input: value, output: value, kind: "source", label: "S" });
  for (const index of path.slice(1)) {
    const checkpoint = checkpointByIndex.get(index);
    if (checkpoint && !checkRule(checkpoint.rule, value)) checkpointFailures.push(checkpoint);
    const cell = board.cells[index];
    if (cell.kind === "gate") break;
    if (!cell.module) continue;
    const input = value;
    value = MODULE_LIBRARY[cell.module.kind].apply(value, cell.module.state);
    steps.push({
      index,
      input,
      output: value,
      kind: cell.module.kind,
      label: MODULE_LIBRARY[cell.module.kind].glyph,
    });
    if (Math.abs(value) > MAX_ABS_VALUE || steps.length > MAX_STEPS) {
      return {
        outcome: "overflow",
        value,
        steps,
        path,
        checkpointFailures,
        gateRuleOk: false,
        success: false,
        failedAt: index,
      };
    }
  }
  const gateReached = path[path.length - 1] === board.level.gate;
  const gateRuleOk = gateReached && (!board.level.gateRule || checkRule(board.level.gateRule, value));
  const success = gateReached && value === board.level.target && gateRuleOk && checkpointFailures.length === 0;
  return { outcome: "reached", value, steps, path, checkpointFailures, gateRuleOk, success };
};

export const placedCount = (board: BoardState): number => Object.keys(board.placed).length;
