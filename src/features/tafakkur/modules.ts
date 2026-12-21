/**
 * Module library for Tafakkur Tarmog'i.
 * Every module is a pure function of the signal value and a per-node state.
 */

export type ModuleKind =
  | "add"
  | "sub"
  | "mul"
  | "div"
  | "mod"
  | "even"
  | "odd"
  | "digitSum"
  | "maxCap"
  | "mirror";

export type NodeState = {
  /** Numeric parameter preset for this node (operand, divisor, cap...). */
  value: number;
  /** Logical modules can be toggled between pass-through and active. */
  armed: boolean;
};

export type ModuleDef = {
  kind: ModuleKind;
  /** Short glyph shown on the node. */
  glyph: string;
  /** Uz/Ru names for the palette and the tooltip. */
  name: [string, string];
  /** Whether the node exposes a numeric parameter the player can cycle. */
  parameter?: readonly number[];
  /** Whether the node can be armed/disarmed. */
  togglable?: boolean;
  /** Transform one signal. */
  apply: (input: number, state: NodeState) => number;
  /** One human sentence describing what this node did (or would do). */
  describe: (state: NodeState, lang: 0 | 1) => string;
};

const operand = (state: NodeState) => state.value;

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${Math.abs(value)}`);

export const MODULE_LIBRARY: Record<ModuleKind, ModuleDef> = {
  add: {
    kind: "add",
    glyph: "+",
    name: ["Qo‘shish", "Сложение"],
    parameter: [1, 2, 3, 4, 5],
    apply: (input, state) => input + operand(state),
    describe: (state, lang) =>
      lang === 0 ? `qiymatga ${state.value} qo‘shadi` : `прибавляет ${state.value} к значению`,
  },
  sub: {
    kind: "sub",
    glyph: "−",
    name: ["Ayirish", "Вычитание"],
    parameter: [1, 2, 3, 4],
    apply: (input, state) => input - operand(state),
    describe: (state, lang) =>
      lang === 0 ? `qiymatdan ${state.value} ayiradi` : `вычитает ${state.value} из значения`,
  },
  mul: {
    kind: "mul",
    glyph: "×",
    name: ["Ko‘paytirish", "Умножение"],
    parameter: [2, 3],
    apply: (input, state) => input * operand(state),
    describe: (state, lang) =>
      lang === 0 ? `qiymatni ${state.value} ga ko‘paytiradi` : `умножает значение на ${state.value}`,
  },
  div: {
    kind: "div",
    glyph: "÷",
    name: ["Bo‘lish", "Деление"],
    parameter: [2, 3],
    apply: (input, state) =>
      input % operand(state) === 0 ? input / operand(state) : input,
    describe: (state, lang) =>
      lang === 0
        ? `qiymatni ${state.value} ga bo‘ladi (faqat bo‘linsa)`
        : `делит значение на ${state.value} (только если делится)`,
  },
  mod: {
    kind: "mod",
    glyph: "%",
    name: ["Qoldiq", "Остаток"],
    parameter: [2, 3, 5],
    apply: (input, state) => input % operand(state),
    describe: (state, lang) =>
      lang === 0 ? `${state.value} ga bo‘lishdan qoldiqni oladi` : `берёт остаток от деления на ${state.value}`,
  },
  even: {
    kind: "even",
    glyph: "2",
    name: ["Juft filtr", "Фильтр чётности"],
    togglable: true,
    apply: (input, state) => (state.armed && input % 2 !== 0 ? input + 1 : input),
    describe: (state, lang) => {
      if (!state.armed) return lang === 0 ? `o‘chiq: signal o‘zgarmaydi` : `выключен: сигнал не меняется`;
      return lang === 0 ? `toq qiymatni keyingi juft songa keltiradi` : `делает нечётное значение чётным (+1)`;
    },
  },
  odd: {
    kind: "odd",
    glyph: "1",
    name: ["Toq filtr", "Фильтр нечётности"],
    togglable: true,
    apply: (input, state) => (state.armed && input % 2 === 0 ? input + 1 : input),
    describe: (state, lang) => {
      if (!state.armed) return lang === 0 ? `o‘chiq: signal o‘zgarmaydi` : `выключен: сигнал не меняется`;
      return lang === 0 ? `juft qiymatni toq songa aylantiradi` : `делает чётное значение нечётным (+1)`;
    },
  },
  digitSum: {
    kind: "digitSum",
    glyph: "Σ",
    name: ["Raqamlar yig‘indisi", "Сумма цифр"],
    apply: (input) => String(Math.abs(input)).split("").reduce((sum, digit) => sum + Number(digit), 0),
    describe: (_state, lang) =>
      lang === 0 ? `raqamlari yig‘indisini hisoblaydi` : `считает сумму цифр числа`,
  },
  maxCap: {
    kind: "maxCap",
    glyph: "≤",
    name: ["Yuqori chegara", "Верхний предел"],
    parameter: [6, 8, 10, 12],
    apply: (input, state) => Math.min(input, operand(state)),
    describe: (state, lang) =>
      lang === 0 ? `qiymatni ${state.value} dan oshirmaydi` : `не даёт значению превысить ${state.value}`,
  },
  mirror: {
    kind: "mirror",
    glyph: "⇄",
    name: ["Teskarilash", "Зеркало"],
    togglable: true,
    apply: (input, state) => (state.armed ? -input : input),
    describe: (state, lang) => {
      if (!state.armed) return lang === 0 ? `o‘chiq: signal o‘zgarmaydi` : `выключен: сигнал не меняется`;
      return lang === 0 ? `ishorani teskari qiladi` : `меняет знак значения`;
    },
  },
};

export const MODULE_ORDER: readonly ModuleKind[] = [
  "add",
  "sub",
  "mul",
  "div",
  "mod",
  "even",
  "odd",
  "digitSum",
  "maxCap",
  "mirror",
];

export const defaultNodeState = (kind: ModuleKind): NodeState => {
  const def = MODULE_LIBRARY[kind];
  return {
    value: def.parameter?.[0] ?? 0,
    armed: Boolean(def.togglable),
  };
};

export const nextParameter = (kind: ModuleKind, current: number): number => {
  const options = MODULE_LIBRARY[kind].parameter;
  if (!options?.length) return current;
  const index = options.indexOf(current);
  return options[(index + 1) % options.length];
};

/** Human readable label such as "+3", "×2", "≤8". */
export const moduleLabel = (kind: ModuleKind, state: NodeState): string => {
  const def = MODULE_LIBRARY[kind];
  if (def.togglable) return `${def.glyph}${state.armed ? "" : "·off"}`;
  if (def.parameter) return `${def.glyph}${state.value}`;
  return def.glyph;
};

export { signed };
