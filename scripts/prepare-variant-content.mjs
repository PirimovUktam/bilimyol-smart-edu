#!/usr/bin/env node
/**
 * BilimYo'l Smart Edu — Variant Content Compiler & Checker
 *
 * Validates:
 *   - content/variants/generator-kinds.json
 *   - content/variants/question-templates.json
 * Emits (or checks with --check):
 *   - content/variants/golden-vectors.json
 *   - supabase/migrations/20261222700100_question_variant_seed.sql
 *   - mobile/lib/data/datasources/variant_templates_data.dart
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const CHECK_MODE = process.argv.includes('--check');

const KINDS_PATH = path.join(ROOT, 'content/variants/generator-kinds.json');
const TEMPLATES_PATH = path.join(ROOT, 'content/variants/question-templates.json');
const GOLDEN_PATH = path.join(ROOT, 'content/variants/golden-vectors.json');
const SQL_SEED_PATH = path.join(ROOT, 'supabase/migrations/20261222700100_question_variant_seed.sql');
const DART_DATA_PATH = path.join(ROOT, 'mobile/lib/data/datasources/variant_templates_data.dart');

const GOLDEN_SEEDS = [1, 7, 42, 99991, 2147483000];
const AVOID_INDICES = [-1, 0];

const PERCENT_CHOICES = [10, 20, 25, 50, 75];
const RHO_TENTHS_CHOICES = [6, 8, 10, 12, 16];
const RHO_DISPLAY_MAP = { 6: '0,6', 8: '0,8', 10: '1,0', 12: '1,2', 16: '1,6' };
const MOLAR_MASS_CHOICES = [2, 16, 28, 32, 44];

function createPrng(seed) {
  let state = (((Math.trunc(seed) % 2147483646) + 2147483646) % 2147483646) + 1;
  const next = () => {
    state = (state * 48271) % 2147483647;
    return state;
  };
  const randInt = (lo, hi) => lo + (next() % (hi - lo + 1));
  return { next, randInt };
}

function normalizeContentPart(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function compareUtf8Bytes(a, b) {
  return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function computeQuestionContentHash(text, contextSnippet, options) {
  const normText = normalizeContentPart(text);
  const normCtx = normalizeContentPart(contextSnippet);
  const normOpts = (options ?? []).map(normalizeContentPart).sort(compareUtf8Bytes);
  return crypto
    .createHash('sha256')
    .update(`${normText}|${normCtx}|${normOpts.join('||')}`, 'utf8')
    .digest('hex');
}

function half(x) {
  return Number.isInteger(x) && x % 2 === 0 ? Math.trunc(x / 2) : null;
}

function div(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && y !== 0 && x % y === 0
    ? Math.trunc(x / y)
    : null;
}

function fillStep(ans) {
  return Math.max(1, Math.floor((Math.abs(ans) + 5) / 10));
}

function formatOptionValue(val, unit) {
  return unit ? `${val} ${unit}` : `${val}`;
}

function interpolate(tpl, vars) {
  return tpl.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key) =>
    vars[key] === undefined ? match : String(vars[key]),
  );
}

function generateParametricVariant(spec, seed, avoidIndex) {
  const rng = createPrng(seed);
  let params = {};
  let ans = 0;
  let mistakes = [];
  let templateVars = {};

  switch (spec.kind) {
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
    default:
      throw new Error(`Unsupported kind: ${spec.kind}`);
  }

  const distractors = [];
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

  const options = values.map((v) => formatOptionValue(v, spec.unitUz));
  const textUz = interpolate(spec.textUz, templateVars);
  const textRu = interpolate(spec.textRu, templateVars);
  const explanationUz = interpolate(spec.explanationUz, templateVars);
  const explanationRu = interpolate(spec.explanationRu, templateVars);
  const wrongFeedbackUz = interpolate(spec.wrongFeedbackUz, templateVars);
  const wrongFeedbackRu = interpolate(spec.wrongFeedbackRu, templateVars);
  const contentHash = computeQuestionContentHash(textUz, '', options);

  return {
    kind: spec.kind,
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

function sqlLiteral(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

function dartString(str) {
  return `'${String(str)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\$/g, '\\$')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')}'`;
}

function buildSeedSql(kinds, templates) {
  const lines = [
    '-- ==============================================================================',
    "-- BILIMYO'L SMART EDU — Universal Question Variant Engine Seed Data",
    '-- Migration: 20261222700100_question_variant_seed.sql',
    '-- GENERATED BY scripts/prepare-variant-content.mjs — DO NOT EDIT MANUALLY.',
    '-- ==============================================================================',
    '',
    'BEGIN;',
    "SET LOCAL lock_timeout = '10s';",
    '',
    'INSERT INTO bilimyol_private.question_generator_kinds (kind, course_id, spec)',
    'VALUES',
  ];

  const kindRows = kinds.map((k) => {
    const specJson = JSON.stringify(k);
    return `  (${sqlLiteral(k.kind)}, ${sqlLiteral(k.courseId)}, ${sqlLiteral(specJson)}::jsonb)`;
  });
  lines.push(kindRows.join(',\n'));
  lines.push(
    'ON CONFLICT (kind) DO UPDATE SET',
    '  course_id = EXCLUDED.course_id,',
    '  spec = EXCLUDED.spec;',
    '',
    'INSERT INTO bilimyol_private.question_variant_templates (question_id, course_id, kind, rationale)',
    'VALUES',
  );

  const tplRows = templates.map(
    (t) =>
      `  (${sqlLiteral(t.questionId)}, ${sqlLiteral(t.courseId)}, ${sqlLiteral(t.kind)}, ${sqlLiteral(t.rationale)})`,
  );
  lines.push(tplRows.join(',\n'));
  lines.push(
    'ON CONFLICT (question_id) DO UPDATE SET',
    '  course_id = EXCLUDED.course_id,',
    '  kind = EXCLUDED.kind,',
    '  rationale = EXCLUDED.rationale;',
    '',
    'COMMIT;',
    '',
  );

  return lines.join('\n');
}

function buildDartData(kinds, templates) {
  const lines = [
    '// GENERATED BY scripts/prepare-variant-content.mjs — DO NOT EDIT MANUALLY.',
    '',
    'class VariantGeneratorKindSpec {',
    '  final String kind;',
    '  final String courseId;',
    '  final bool allowNegative;',
    '  final String unitUz;',
    '  final String unitRu;',
    '  final String textUz;',
    '  final String textRu;',
    '  final String explanationUz;',
    '  final String explanationRu;',
    '  final String wrongFeedbackUz;',
    '  final String wrongFeedbackRu;',
    '',
    '  const VariantGeneratorKindSpec({',
    '    required this.kind,',
    '    required this.courseId,',
    '    required this.allowNegative,',
    '    required this.unitUz,',
    '    required this.unitRu,',
    '    required this.textUz,',
    '    required this.textRu,',
    '    required this.explanationUz,',
    '    required this.explanationRu,',
    '    required this.wrongFeedbackUz,',
    '    required this.wrongFeedbackRu,',
    '  });',
    '}',
    '',
    'const Map<String, VariantGeneratorKindSpec> kVariantGeneratorKindSpecs = {',
  ];

  for (const k of kinds) {
    lines.push(`  ${dartString(k.kind)}: VariantGeneratorKindSpec(`);
    lines.push(`    kind: ${dartString(k.kind)},`);
    lines.push(`    courseId: ${dartString(k.courseId)},`);
    lines.push(`    allowNegative: ${k.allowNegative ? 'true' : 'false'},`);
    lines.push(`    unitUz: ${dartString(k.unitUz)},`);
    lines.push(`    unitRu: ${dartString(k.unitRu)},`);
    lines.push(`    textUz: ${dartString(k.textUz)},`);
    lines.push(`    textRu: ${dartString(k.textRu)},`);
    lines.push(`    explanationUz: ${dartString(k.explanationUz)},`);
    lines.push(`    explanationRu: ${dartString(k.explanationRu)},`);
    lines.push(`    wrongFeedbackUz: ${dartString(k.wrongFeedbackUz)},`);
    lines.push(`    wrongFeedbackRu: ${dartString(k.wrongFeedbackRu)},`);
    lines.push('  ),');
  }
  lines.push('};', '');
  lines.push('const Map<String, String> kQuestionVariantTemplates = {');
  for (const t of templates) {
    lines.push(`  ${dartString(t.questionId)}: ${dartString(t.kind)},`);
  }
  lines.push('};', '');

  return lines.join('\n');
}

function writeOrCheck(filePath, content) {
  const normalized = content.replace(/\r\n/g, '\n');
  if (CHECK_MODE) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing generated file: ${path.relative(ROOT, filePath)}`);
    }
    const current = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
    if (current !== normalized) {
      throw new Error(`Out-of-date generated file: ${path.relative(ROOT, filePath)}. Run node scripts/prepare-variant-content.mjs`);
    }
    return;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, normalized, 'utf8');
}

function main() {
  const kinds = JSON.parse(fs.readFileSync(KINDS_PATH, 'utf8'));
  const templates = JSON.parse(fs.readFileSync(TEMPLATES_PATH, 'utf8'));

  if (!Array.isArray(kinds) || kinds.length !== 22) {
    throw new Error(`Expected 22 generator kinds, found ${Array.isArray(kinds) ? kinds.length : 'non-array'}`);
  }
  const kindMap = new Map();
  for (const k of kinds) {
    if (!k.kind || !k.courseId || !k.textUz || !k.textRu || !k.explanationUz || !k.explanationRu) {
      throw new Error(`Incomplete generator kind spec: ${JSON.stringify(k)}`);
    }
    if (kindMap.has(k.kind)) throw new Error(`Duplicate kind: ${k.kind}`);
    kindMap.set(k.kind, k);
  }

  if (!Array.isArray(templates) || templates.length < 10) {
    throw new Error(`Expected >= 10 templates, found ${Array.isArray(templates) ? templates.length : 'non-array'}`);
  }
  const seenTpl = new Set();
  for (const t of templates) {
    if (!t.questionId || !t.courseId || !t.kind || !t.baseParams || !t.rationale) {
      throw new Error(`Incomplete template entry: ${JSON.stringify(t)}`);
    }
    if (seenTpl.has(t.questionId)) throw new Error(`Duplicate template questionId: ${t.questionId}`);
    seenTpl.add(t.questionId);
    const kindSpec = kindMap.get(t.kind);
    if (!kindSpec) throw new Error(`Template ${t.questionId} references unknown kind ${t.kind}`);
    if (kindSpec.courseId !== t.courseId) {
      throw new Error(`Template ${t.questionId} course ${t.courseId} != kind course ${kindSpec.courseId}`);
    }
  }

  const hashSamples = [
    { text: '38 + 24 = ?', context: '', options: ['52', '62', '64', '72'] },
    { text: 'O‘zbekiston poytaxti qaysi shahar?', context: 'География — О‘збекистон', options: ['Toshkent', 'Samarqand', 'Buxoro', 'Xiva'] },
    { text: '  Avtomobil 54 km/soat  ', context: '  Fizika\tSI ', options: ['1800 m', '108 m', '30 m', '3600 m'] },
  ];
  const hashVectors = hashSamples.map((s) => ({
    ...s,
    expectedHash: computeQuestionContentHash(s.text, s.context, s.options),
  }));

  const vectors = [];
  for (const spec of kinds) {
    for (const seed of GOLDEN_SEEDS) {
      for (const avoidIndex of AVOID_INDICES) {
        vectors.push(generateParametricVariant(spec, seed, avoidIndex));
      }
    }
  }

  const goldenContent = `${JSON.stringify({ seeds: GOLDEN_SEEDS, avoidIndices: AVOID_INDICES, hashVectors, vectors }, null, 2)}\n`;
  const seedSql = buildSeedSql(kinds, templates);
  const dartData = buildDartData(kinds, templates);

  writeOrCheck(GOLDEN_PATH, goldenContent);
  writeOrCheck(SQL_SEED_PATH, seedSql);
  writeOrCheck(DART_DATA_PATH, dartData);

  console.log(
    CHECK_MODE
      ? `[OK] Variant artifacts match (${kinds.length} kinds, ${templates.length} templates, ${vectors.length} golden vectors).`
      : `[GENERATED] ${kinds.length} kinds, ${templates.length} templates, ${vectors.length} golden vectors -> golden-vectors.json, 20261222700100_question_variant_seed.sql, variant_templates_data.dart.`,
  );
}

main();
