import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migDir = path.join(root, 'supabase', 'migrations');
const COURSE_ID = 'course_math_01';
const MAX_BATCH_BYTES = 500 * 1024;
const HARD_LIMIT_BYTES = 700 * 1024;

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlJsonb(val) {
  if (val === null || val === undefined) return 'NULL';
  const json = JSON.stringify(val);
  if (!json.includes('$math_ru$')) {
    return `$math_ru$${json}$math_ru$::jsonb`;
  }
  return `${sqlLiteral(json)}::jsonb`;
}

// 1. Regenerate all 12 content/math/published*.json files with full *Ru + translationSource: 'ai'
// without mutating pre-existing 20261212*..20261214* migrations!
for (let m = 1; m <= 12; m += 1) {
  execFileSync(process.execPath, [
    path.join(root, 'scripts', 'prepare-math-curriculum.mjs'),
    `--module=${m}`,
    '--no-legacy-migration',
  ], { cwd: root, stdio: 'pipe' });
}

// 2. Collect all skills, 72 module lessons, and 72 roadmap nodes
const skills = [];
const lessons = [];
const roadmap = [];
for (let m = 1; m <= 12; m += 1) {
  const currFile = m === 1 ? 'content/math/curriculum.json' : `content/math/module-${String(m).padStart(2, '0')}.json`;
  const pubFile = m === 1 ? 'content/math/published.json' : `content/math/published-module-${String(m).padStart(2, '0')}.json`;
  const curr = JSON.parse(fs.readFileSync(path.join(root, currFile), 'utf8'));
  const pub = JSON.parse(fs.readFileSync(path.join(root, pubFile), 'utf8'));
  for (const s of curr.skills ?? []) skills.push(s);
  for (const l of pub.lessons ?? []) lessons.push(l);
  for (const n of pub.roadmap ?? []) roadmap.push(n);
}

assert.equal(lessons.length, 72, `Expected 72 module math lessons, got ${lessons.length}`);
assert.equal(roadmap.length, 72, `Expected 72 module math nodes, got ${roadmap.length}`);

// 3. Load 7 Math pilot lessons Russian translations
const pilotPath = path.join(root, 'content/math/pilot-lessons-ru.json');
const pilotData = JSON.parse(fs.readFileSync(pilotPath, 'utf8'));
const pilotEntries = Object.entries(pilotData);
assert.equal(pilotEntries.length, 7, `Expected 7 pilot math lessons, got ${pilotEntries.length}`);

function formatModuleLessonUpdate(l) {
  return `UPDATE public.lessons
SET
  title_ru = ${sqlLiteral(l.titleRu)},
  summary_ru = ${sqlLiteral(l.summaryRu)},
  steps = ${sqlJsonb(l.steps)},
  translation_source = ${sqlLiteral(l.translationSource || 'ai')},
  updated_at = now()
WHERE id = ${sqlLiteral(l.id)} AND course_id = ${sqlLiteral(COURSE_ID)};`;
}

function formatPilotLessonUpdate([lessonId, p]) {
  const stepsMapSql = sqlJsonb(p.stepsById ?? {});
  const reinfUpdate = p.reinforcementExerciseRu
    ? `,
  reinforcement_exercise = CASE
    WHEN public.lessons.reinforcement_exercise IS NOT NULL THEN
      public.lessons.reinforcement_exercise || ${sqlJsonb({
        textRu: p.reinforcementExerciseRu.textRu,
        optionsRu: p.reinforcementExerciseRu.optionsRu,
        explanationRu: p.reinforcementExerciseRu.explanationRu,
      })}
    ELSE NULL
  END`
    : '';
  return `UPDATE public.lessons
SET
  title_ru = ${sqlLiteral(p.titleRu)},
  summary_ru = ${sqlLiteral(p.summaryRu)},
  translation_source = ${sqlLiteral(p.translationSource || 'ai')},
  steps = COALESCE((
    SELECT jsonb_agg(
      CASE
        WHEN (${stepsMapSql} ? (step->>'id')) THEN
          step
          || jsonb_strip_nulls(jsonb_build_object(
            'titleRu', (${stepsMapSql}->(step->>'id')->>'titleRu'),
            'contentRu', (${stepsMapSql}->(step->>'id')->>'contentRu'),
            'interactiveQuestion', CASE
              WHEN (step ? 'interactiveQuestion') AND (${stepsMapSql}->(step->>'id') ? 'interactiveQuestion') THEN
                (step->'interactiveQuestion') || (${stepsMapSql}->(step->>'id')->'interactiveQuestion')
              ELSE step->'interactiveQuestion'
            END
          ))
        ELSE step
      END
      ORDER BY ordinality
    )
    FROM jsonb_array_elements(public.lessons.steps) WITH ORDINALITY AS item(step, ordinality)
  ), public.lessons.steps)${reinfUpdate},
  updated_at = now()
WHERE id = ${sqlLiteral(lessonId)} AND course_id = ${sqlLiteral(COURSE_ID)};

UPDATE public.roadmap_nodes
SET
  title_ru = ${sqlLiteral(p.nodeTitleRu)},
  description_ru = ${sqlLiteral(p.nodeDescriptionRu)}
WHERE id = ${sqlLiteral(p.nodeId)} AND course_id = ${sqlLiteral(COURSE_ID)};`;
}

const statements = [
  ...skills.map((s) => `UPDATE public.skills SET name_ru = ${sqlLiteral(s.nameRu)}, description_ru = ${sqlLiteral(s.descriptionRu)} WHERE id = ${sqlLiteral(s.id)} AND course_id = ${sqlLiteral(COURSE_ID)};`),
  ...lessons.map(formatModuleLessonUpdate),
  ...roadmap.map((n) => `UPDATE public.roadmap_nodes SET title_ru = ${sqlLiteral(n.titleRu)}, description_ru = ${sqlLiteral(n.descriptionRu)} WHERE id = ${sqlLiteral(n.id)} AND course_id = ${sqlLiteral(COURSE_ID)};`),
  ...pilotEntries.map(formatPilotLessonUpdate),
];

// Split dynamically into < 700 KB batches
const batches = [];
let cur = [];
let curBytes = 0;
for (const stmt of statements) {
  const bytes = Buffer.byteLength(stmt, 'utf8') + 2;
  if (cur.length > 0 && curBytes + bytes > MAX_BATCH_BYTES) {
    batches.push(cur);
    cur = [];
    curBytes = 0;
  }
  cur.push(stmt);
  curBytes += bytes;
}
if (cur.length > 0) batches.push(cur);

for (const existing of fs.readdirSync(migDir)) {
  if (/^202612223000\d{2}_math_ru_part\d+\.sql$/.test(existing)) {
    fs.rmSync(path.join(migDir, existing), { force: true });
  }
}

const emitted = [];
batches.forEach((slice, idx) => {
  const partNum = idx + 1;
  const isLast = idx === batches.length - 1;
  const stamp = `202612223000${String(idx).padStart(2, '0')}`;
  const filename = `${stamp}_math_ru_part${partNum}.sql`;
  const sql = [
    `-- Generated by scripts/prepare-math-ru-migrations.mjs (part ${partNum}/${batches.length}).`,
    '-- Additive, idempotent Russian translation update for all 79 Math lessons (72 module + 7 pilot).',
    'BEGIN;',
    ...slice,
    ...(isLast ? ["NOTIFY pgrst, 'reload schema';"] : []),
    'COMMIT;\n',
  ].join('\n\n');
  const bytes = Buffer.byteLength(sql, 'utf8');
  assert(bytes < HARD_LIMIT_BYTES, `${filename} exceeds 700 KB (${bytes} bytes)`);
  fs.writeFileSync(path.join(migDir, filename), sql, 'utf8');
  emitted.push(`${filename} (${Math.round(bytes / 1024)} KB)`);
});

console.log(`[prepare-math-ru-migrations] Generated ${emitted.length} migration part(s) for 79 Math lessons: ${emitted.join(', ')}`);
