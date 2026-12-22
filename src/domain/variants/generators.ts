import generatorKindsRaw from '../../../content/variants/generator-kinds.json';
import { createPrng } from './prng';
import { computeQuestionContentHash } from './contentHash';

export type ParametricKindId =
  | 'math_add_2digit'
  | 'math_sub_2digit'
  | 'math_mul_table'
  | 'math_div_exact'
  | 'math_linear_eq'
  | 'math_linear_fn_value'
  | 'math_percent_of'
  | 'math_order_of_ops'
  | 'phys_distance_si_kmh'
  | 'phys_density_si_liter'
  | 'phys_uniform_accel_distance'
  | 'phys_stopping_time'
  | 'phys_free_fall_time'
  | 'phys_net_force_accel'
  | 'phys_elevator_weight'
  | 'phys_work_delta_ke'
  | 'phys_centripetal_accel'
  | 'phys_hydraulic_press'
  | 'phys_hydrostatic_pressure'
  | 'phys_celsius_kelvin'
  | 'phys_moles_mass'
  | 'phys_uniform_field_voltage';

export interface GeneratorKindSpec {
  kind: ParametricKindId;
  courseId: string;
  allowNegative: boolean;
  unitUz: string;
  unitRu: string;
  textUz: string;
  textRu: string;
  explanationUz: string;
  explanationRu: string;
  wrongFeedbackUz: string;
  wrongFeedbackRu: string;
}

export interface GeneratedParametricOutput {
  kind: ParametricKindId;
  courseId: string;
  seed: number;
  avoidIndex: number;
  params: Record<string, number>;
  answerValue: number;
  textUz: string;
  textRu: string;
  options: string[];
  correctIndex: number;
  explanationUz: string;
  explanationRu: string;
  wrongFeedbackUz: string;
  wrongFeedbackRu: string;
  contentHash: string;
}

export const GENERATOR_KINDS: readonly GeneratorKindSpec[] =
  generatorKindsRaw as GeneratorKindSpec[];

const KIND_SPEC_MAP = new Map<ParametricKindId, GeneratorKindSpec>(
  GENERATOR_KINDS.map((spec) => [spec.kind, spec]),
);

const PERCENT_CHOICES = [10, 20, 25, 50, 75] as const;
const RHO_TENTHS_CHOICES = [6, 8, 10, 12, 16] as const;
const RHO_DISPLAY_MAP: Record<number, string> = {
  6: '0,6',
  8: '0,8',
  10: '1,0',
  12: '1,2',
  16: '1,6',
};
const MOLAR_MASS_CHOICES = [2, 16, 28, 32, 44] as const;

export function getGeneratorKindSpec(kind: ParametricKindId): GeneratorKindSpec {
  const spec = KIND_SPEC_MAP.get(kind);
  if (!spec) {
    throw new Error(`Unknown parametric generator kind: ${kind}`);
  }
  return spec;
}

function half(x: number): number | null {
  return Number.isInteger(x) && x % 2 === 0 ? Math.trunc(x / 2) : null;
}

function div(x: number, y: number): number | null {
  return Number.isInteger(x) && Number.isInteger(y) && y !== 0 && x % y === 0
    ? Math.trunc(x / y)
    : null;
}

function fillStep(ans: number): number {
  return Math.max(1, Math.floor((Math.abs(ans) + 5) / 10));
}

export function formatOptionValue(value: number, unit: string): string {
  return unit ? `${value} ${unit}` : `${value}`;
}

function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key: string) => {
    const val = vars[key];
    return val === undefined ? match : String(val);
  });
}

/**
 * Independent deterministic solver for all 22 kinds.
 * Used both to validate generated variants and to verify baseParams in question-templates.json.
 */
export function solveParametricKind(kind: ParametricKindId, params: Record<string, number>): number {
  switch (kind) {
    case 'math_add_2digit':
      return params.a + params.b;
    case 'math_sub_2digit':
      return params.a - params.b;
    case 'math_mul_table':
      return params.a * params.b;
    case 'math_div_exact': {
      const q = div(params.a, params.b);
      if (q === null) throw new Error(`Non-exact division for ${kind}`);
      return q;
    }
    case 'math_linear_eq': {
      const x = div(params.c - params.b, params.a);
      if (x === null) throw new Error(`Non-integer linear equation root for ${kind}`);
      return x;
    }
    case 'math_linear_fn_value':
      return params.k * params.x0 + params.m;
    case 'math_percent_of': {
      const res = div(params.n * params.p, 100);
      if (res === null) throw new Error(`Non-integer percent for ${kind}`);
      return res;
    }
    case 'math_order_of_ops':
      return params.a + params.b * params.c;
    case 'phys_distance_si_kmh': {
      const unitV = div(params.v, 18);
      if (unitV === null) throw new Error(`v must be multiple of 18 for ${kind}`);
      return 300 * unitV * params.t;
    }
    case 'phys_density_si_liter': {
      const res = div(params.r * params.V, 10);
      if (res === null) throw new Error(`r*V must be multiple of 10 for ${kind}`);
      return res;
    }
    case 'phys_uniform_accel_distance': {
      const res = div(params.a * params.t * params.t, 2);
      if (res === null) throw new Error(`Non-integer distance for ${kind}`);
      return res;
    }
    case 'phys_stopping_time': {
      const t = div(params.v0, params.a);
      if (t === null) throw new Error(`Non-integer stopping time for ${kind}`);
      return t;
    }
    case 'phys_free_fall_time': {
      const tSq = div(params.h, 5);
      if (tSq === null || tSq < 0) throw new Error(`Invalid h for ${kind}`);
      const t = Math.round(Math.sqrt(tSq));
      if (t * t !== tSq) throw new Error(`Non-square h/5 for ${kind}`);
      return t;
    }
    case 'phys_net_force_accel': {
      const a = div(params.F1 - params.F2, params.m);
      if (a === null) throw new Error(`Non-integer acceleration for ${kind}`);
      return a;
    }
    case 'phys_elevator_weight':
      return params.m * (10 - params.a);
    case 'phys_work_delta_ke': {
      const res = div(params.m * (params.v2 * params.v2 - params.v1 * params.v1), 2);
      if (res === null) throw new Error(`Non-integer work for ${kind}`);
      return res;
    }
    case 'phys_centripetal_accel': {
      const res = div(params.v * params.v, params.R);
      if (res === null) throw new Error(`Non-integer centripetal accel for ${kind}`);
      return res;
    }
    case 'phys_hydraulic_press': {
      const ratio = div(params.S2, params.S1);
      if (ratio === null) throw new Error(`Non-integer press area ratio for ${kind}`);
      return params.F1 * ratio;
    }
    case 'phys_hydrostatic_pressure':
      return 10 * params.h;
    case 'phys_celsius_kelvin':
      return params.t + 273;
    case 'phys_moles_mass': {
      const nu = div(params.m, params.M);
      if (nu === null) throw new Error(`Non-integer moles for ${kind}`);
      return nu;
    }
    case 'phys_uniform_field_voltage': {
      const res = div(params.E * params.d, 100);
      if (res === null) throw new Error(`Non-integer voltage for ${kind}`);
      return res;
    }
  }
}

export function generateParametricVariant(
  kind: ParametricKindId,
  seed: number,
  avoidIndex = -1,
): GeneratedParametricOutput {
  const spec = getGeneratorKindSpec(kind);
  const rng = createPrng(seed);

  let params: Record<string, number> = {};
  let ans = 0;
  let mistakes: Array<number | null> = [];
  let templateVars: Record<string, string | number> = {};

  switch (kind) {
    case 'math_add_2digit': {
      const a = rng.randInt(21, 89);
      const b = rng.randInt(12, 79);
      ans = a + b;
      params = { a, b };
      mistakes = [ans - 10, ans + 10, ans + 1, ans - 1];
      templateVars = { a, b, ans };
      break;
    }
    case 'math_sub_2digit': {
      const a = rng.randInt(41, 99);
      const b = rng.randInt(12, 39);
      ans = a - b;
      params = { a, b };
      mistakes = [ans + 10, ans - 10, ans + 2, a + b];
      templateVars = { a, b, ans };
      break;
    }
    case 'math_mul_table': {
      const a = rng.randInt(3, 9);
      const b = rng.randInt(4, 9);
      ans = a * b;
      params = { a, b };
      mistakes = [ans + a, ans - a, ans + 10, a + b];
      templateVars = { a, b, ans };
      break;
    }
    case 'math_div_exact': {
      const b = rng.randInt(3, 9);
      const q = rng.randInt(3, 9);
      const a = b * q;
      ans = q;
      params = { a, b, q };
      mistakes = [q + 1, q - 1, q + 2, b];
      templateVars = { a, b, ans };
      break;
    }
    case 'math_linear_eq': {
      const a = rng.randInt(2, 9);
      const x = rng.randInt(2, 12);
      const b = rng.randInt(1, 20);
      const c = a * x + b;
      ans = x;
      params = { a, b, c, x };
      mistakes = [x + 1, x - 1, x + 2, c - b];
      templateVars = { a, b, c, ans };
      break;
    }
    case 'math_linear_fn_value': {
      const k = rng.randInt(2, 9);
      const mAbs = rng.randInt(1, 9);
      const mSign = rng.randInt(0, 1) === 1 ? 1 : -1;
      const m = mAbs * mSign;
      const x0 = rng.randInt(2, 9);
      ans = k * x0 + m;
      params = { k, m, x0 };
      mistakes = [ans + k, ans - k, k * x0, k + x0 + m];
      const mExpr = m >= 0 ? `+ ${m}` : `− ${Math.abs(m)}`;
      templateVars = { k, m, x0, mExpr, ans };
      break;
    }
    case 'math_percent_of': {
      const p = PERCENT_CHOICES[rng.randInt(0, 4)];
      const n = 20 * rng.randInt(2, 20);
      ans = Math.trunc((n * p) / 100);
      params = { p, n };
      mistakes = [ans * 2, half(ans), n - ans, p];
      templateVars = { p, n, ans };
      break;
    }
    case 'math_order_of_ops': {
      const a = rng.randInt(2, 20);
      const b = rng.randInt(2, 9);
      const c = rng.randInt(2, 9);
      const bc = b * c;
      ans = a + bc;
      params = { a, b, c };
      mistakes = [(a + b) * c, ans + 1, ans - 1, a * b + c];
      templateVars = { a, b, c, bc, ans };
      break;
    }
    case 'phys_distance_si_kmh': {
      const k = rng.randInt(1, 6);
      const v = 18 * k;
      const t = rng.randInt(1, 5);
      ans = 300 * k * t;
      params = { v, t };
      mistakes = [v * t, v * t * 60, 5 * k * t, ans * 2];
      templateVars = { v, t, vMs: 5 * k, tSec: t * 60, ans };
      break;
    }
    case 'phys_density_si_liter': {
      const r = RHO_TENTHS_CHOICES[rng.randInt(0, 4)];
      const V = 5 * rng.randInt(2, 10);
      ans = Math.trunc((r * V) / 10);
      params = { r, V };
      mistakes = [ans * 10, div(ans, 10), div(V * 10, r), ans + V];
      templateVars = { r, V, rhoDisplay: RHO_DISPLAY_MAP[r], ans };
      break;
    }
    case 'phys_uniform_accel_distance': {
      const a = 2 * rng.randInt(1, 4);
      const t = rng.randInt(2, 10);
      ans = Math.trunc((a * t * t) / 2);
      params = { a, t };
      mistakes = [a * t, a * t * t, a * t * 2, ans + a];
      templateVars = { a, t, ans };
      break;
    }
    case 'phys_stopping_time': {
      const a = rng.randInt(2, 8);
      const t = rng.randInt(2, 10);
      const v0 = a * t;
      ans = t;
      params = { a, t, v0 };
      mistakes = [v0 * a, a, v0 - a, t + 1];
      templateVars = { a, v0, ans };
      break;
    }
    case 'phys_free_fall_time': {
      const t = rng.randInt(2, 9);
      const h = 5 * t * t;
      ans = t;
      params = { t, h };
      mistakes = [t * 2, t * t, t + 1, div(h, 10)];
      templateVars = { h, ans };
      break;
    }
    case 'phys_net_force_accel': {
      const m = rng.randInt(2, 12);
      const a = rng.randInt(2, 8);
      const F2 = rng.randInt(6, 30);
      const F1 = F2 + m * a;
      ans = a;
      params = { m, a, F2, F1 };
      mistakes = [div(F1 + F2, m), div(F1, m), a + 1, a * 2];
      templateVars = { m, F1, F2, ans };
      break;
    }
    case 'phys_elevator_weight': {
      const m = 10 * rng.randInt(3, 9);
      const a = rng.randInt(1, 5);
      ans = m * (10 - a);
      params = { m, a };
      mistakes = [m * (10 + a), m * 10, m * a, ans + m];
      templateVars = { m, a, ans };
      break;
    }
    case 'phys_work_delta_ke': {
      const m = 2 * rng.randInt(1, 8);
      const v1 = rng.randInt(2, 6);
      const v2 = v1 + rng.randInt(2, 8);
      ans = Math.trunc((m * (v2 * v2 - v1 * v1)) / 2);
      params = { m, v1, v2 };
      mistakes = [
        Math.trunc((m * (v2 - v1) * (v2 - v1)) / 2),
        m * (v2 * v2 - v1 * v1),
        Math.trunc((m * v2 * v2) / 2),
        m * (v2 - v1),
      ];
      templateVars = { m, v1, v2, ans };
      break;
    }
    case 'phys_centripetal_accel': {
      const R = rng.randInt(2, 8);
      const k = rng.randInt(2, 6);
      const v = R * k;
      ans = R * k * k;
      params = { R, k, v };
      mistakes = [v * R, k, v * v, ans * 2];
      templateVars = { R, v, ans };
      break;
    }
    case 'phys_hydraulic_press': {
      const S1 = rng.randInt(2, 10);
      const k = rng.randInt(10, 50);
      const S2 = S1 * k;
      const F1 = 10 * rng.randInt(5, 30);
      ans = F1 * k;
      params = { S1, k, S2, F1 };
      mistakes = [half(ans), F1 * S1, F1 + S2, ans * 2];
      templateVars = { S1, S2, F1, ans };
      break;
    }
    case 'phys_hydrostatic_pressure': {
      const h = rng.randInt(4, 40);
      ans = 10 * h;
      params = { h };
      mistakes = [h, h * 100, ans + 10, ans * 2];
      templateVars = { h, ans };
      break;
    }
    case 'phys_celsius_kelvin': {
      const t = rng.randInt(7, 127);
      ans = t + 273;
      params = { t };
      mistakes = [273 - t, t, t + 300, ans + 100];
      templateVars = { t, ans };
      break;
    }
    case 'phys_moles_mass': {
      const M = MOLAR_MASS_CHOICES[rng.randInt(0, 4)];
      const nu = rng.randInt(2, 12);
      const m = M * nu;
      ans = nu;
      params = { M, nu, m };
      mistakes = [M, m, nu * 2, nu + 1];
      templateVars = { M, m, ans };
      break;
    }
    case 'phys_uniform_field_voltage': {
      const E = 500 * rng.randInt(2, 10);
      const d = 2 * rng.randInt(1, 10);
      ans = Math.trunc((E * d) / 100);
      params = { E, d };
      mistakes = [E * d, div(E, d), Math.trunc((E * d) / 10), ans * 2];
      templateVars = { E, d, ans };
      break;
    }
  }

  // Build 3 unique valid distractors
  const distractors: number[] = [];
  for (const cand of mistakes) {
    if (cand === null || !Number.isInteger(cand)) continue;
    if (cand === ans) continue;
    if (!spec.allowNegative && cand <= 0) continue;
    if (distractors.includes(cand)) continue;
    distractors.push(cand);
    if (distractors.length === 3) break;
  }

  const step = fillStep(ans);
  let kFill = 2;
  while (distractors.length < 3) {
    const cand = ans + kFill * step;
    if (cand !== ans && (spec.allowNegative || cand > 0) && !distractors.includes(cand)) {
      distractors.push(cand);
    }
    kFill++;
  }

  const values = [ans, distractors[0], distractors[1], distractors[2]];
  let correctIndex = 0;
  for (let i = 3; i >= 1; i--) {
    const j = rng.randInt(0, i);
    const tmp = values[i];
    values[i] = values[j];
    values[j] = tmp;
    if (correctIndex === i) correctIndex = j;
    else if (correctIndex === j) correctIndex = i;
  }

  if (avoidIndex >= 0 && avoidIndex <= 3 && correctIndex === avoidIndex) {
    const swapWith = (correctIndex + 1) % 4;
    const tmp = values[correctIndex];
    values[correctIndex] = values[swapWith];
    values[swapWith] = tmp;
    correctIndex = swapWith;
  }

  const options = values.map((val) => formatOptionValue(val, spec.unitUz));
  const textUz = interpolate(spec.textUz, templateVars);
  const textRu = interpolate(spec.textRu, templateVars);
  const explanationUz = interpolate(spec.explanationUz, templateVars);
  const explanationRu = interpolate(spec.explanationRu, templateVars);
  const wrongFeedbackUz = interpolate(spec.wrongFeedbackUz, templateVars);
  const wrongFeedbackRu = interpolate(spec.wrongFeedbackRu, templateVars);
  const contentHash = computeQuestionContentHash(textUz, '', options);

  return {
    kind,
    courseId: spec.courseId,
    seed,
    avoidIndex,
    params,
    answerValue: ans,
    textUz,
    textRu,
    options,
    correctIndex,
    explanationUz,
    explanationRu,
    wrongFeedbackUz,
    wrongFeedbackRu,
    contentHash,
  };
}

function checkParamRanges(kind: ParametricKindId, p: Record<string, number>): boolean {
  const inRange = (val: number | undefined, lo: number, hi: number) =>
    typeof val === 'number' && Number.isInteger(val) && val >= lo && val <= hi;

  switch (kind) {
    case 'math_add_2digit':
      return inRange(p.a, 21, 89) && inRange(p.b, 12, 79);
    case 'math_sub_2digit':
      return inRange(p.a, 41, 99) && inRange(p.b, 12, 39);
    case 'math_mul_table':
      return inRange(p.a, 3, 9) && inRange(p.b, 4, 9);
    case 'math_div_exact':
      return inRange(p.b, 3, 9) && inRange(p.q, 3, 9) && p.a === p.b * p.q;
    case 'math_linear_eq':
      return inRange(p.a, 2, 9) && inRange(p.x, 2, 12) && inRange(p.b, 1, 20) && p.c === p.a * p.x + p.b;
    case 'math_linear_fn_value':
      return (
        inRange(p.k, 2, 9) &&
        inRange(p.x0, 2, 9) &&
        typeof p.m === 'number' &&
        Number.isInteger(p.m) &&
        Math.abs(p.m) >= 1 &&
        Math.abs(p.m) <= 9
      );
    case 'math_percent_of':
      return (
        (PERCENT_CHOICES as readonly number[]).includes(p.p) &&
        inRange(p.n, 40, 400) &&
        p.n % 20 === 0
      );
    case 'math_order_of_ops':
      return inRange(p.a, 2, 20) && inRange(p.b, 2, 9) && inRange(p.c, 2, 9);
    case 'phys_distance_si_kmh':
      return inRange(p.v, 18, 108) && p.v % 18 === 0 && inRange(p.t, 1, 5);
    case 'phys_density_si_liter':
      return (
        (RHO_TENTHS_CHOICES as readonly number[]).includes(p.r) &&
        inRange(p.V, 10, 50) &&
        p.V % 5 === 0
      );
    case 'phys_uniform_accel_distance':
      return inRange(p.a, 2, 8) && p.a % 2 === 0 && inRange(p.t, 2, 10);
    case 'phys_stopping_time':
      return inRange(p.a, 2, 8) && inRange(p.t, 2, 10) && p.v0 === p.a * p.t;
    case 'phys_free_fall_time':
      return inRange(p.t, 2, 9) && p.h === 5 * p.t * p.t;
    case 'phys_net_force_accel':
      return (
        inRange(p.m, 2, 12) &&
        inRange(p.a, 2, 8) &&
        inRange(p.F2, 6, 30) &&
        p.F1 === p.F2 + p.m * p.a
      );
    case 'phys_elevator_weight':
      return inRange(p.m, 30, 90) && p.m % 10 === 0 && inRange(p.a, 1, 5);
    case 'phys_work_delta_ke':
      return (
        inRange(p.m, 2, 16) &&
        p.m % 2 === 0 &&
        inRange(p.v1, 2, 6) &&
        inRange(p.v2, p.v1 + 2, p.v1 + 8)
      );
    case 'phys_centripetal_accel':
      return inRange(p.R, 2, 8) && inRange(p.k, 2, 6) && p.v === p.R * p.k;
    case 'phys_hydraulic_press':
      return (
        inRange(p.S1, 2, 10) &&
        inRange(p.k, 10, 50) &&
        p.S2 === p.S1 * p.k &&
        inRange(p.F1, 50, 300) &&
        p.F1 % 10 === 0
      );
    case 'phys_hydrostatic_pressure':
      return inRange(p.h, 4, 40);
    case 'phys_celsius_kelvin':
      return inRange(p.t, 7, 127);
    case 'phys_moles_mass':
      return (
        (MOLAR_MASS_CHOICES as readonly number[]).includes(p.M) &&
        inRange(p.nu, 2, 12) &&
        p.m === p.M * p.nu
      );
    case 'phys_uniform_field_voltage':
      return (
        inRange(p.E, 1000, 5000) &&
        p.E % 500 === 0 &&
        inRange(p.d, 2, 20) &&
        p.d % 2 === 0
      );
  }
}

export function validateParametricVariant(
  kind: ParametricKindId,
  output: GeneratedParametricOutput,
): boolean {
  const spec = getGeneratorKindSpec(kind);
  if (!checkParamRanges(kind, output.params)) return false;

  let solved: number;
  try {
    solved = solveParametricKind(kind, output.params);
  } catch {
    return false;
  }
  if (!Number.isInteger(solved) || solved !== output.answerValue) return false;
  if (!spec.allowNegative && solved <= 0) return false;
  if (!Array.isArray(output.options) || output.options.length !== 4) return false;
  if (new Set(output.options).size !== 4) return false;
  if (output.correctIndex < 0 || output.correctIndex > 3) return false;

  const formattedAns = formatOptionValue(solved, spec.unitUz);
  const matches = output.options.filter((opt) => opt === formattedAns);
  if (matches.length !== 1) return false;
  if (output.options[output.correctIndex] !== formattedAns) return false;

  // Sign check for all numeric options
  for (const opt of output.options) {
    const rawNum = spec.unitUz && opt.endsWith(` ${spec.unitUz}`)
      ? opt.slice(0, -(spec.unitUz.length + 1))
      : opt;
    const parsed = Number(rawNum);
    if (!Number.isInteger(parsed)) return false;
    if (!spec.allowNegative && parsed <= 0) return false;
  }

  return true;
}
