import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'english');
const migDir = path.join(root, 'supabase', 'migrations');
const checking = process.argv.includes('--check');

const COURSE_ID = 'course_eng_01';
const LEVEL_FILES = ['a1-curriculum.json', 'a2-curriculum.json', 'b1-curriculum.json'];
const MAX_BATCH_BYTES = 520 * 1024;
const HARD_LIMIT_BYTES = 700 * 1024;

const SKILLS = [
  {
    id: 'skill_eng_vocab',
    name: 'Lug‘at boyligi (Vocabulary)',
    nameRu: 'Словарный запас (Vocabulary)',
    code: 'ENG-VOCAB',
    description: 'Kundalik, o‘qish va ish hayotidagi A1–B1 so‘z va iboralar.',
    descriptionRu: 'Повседневная, учебная и рабочая лексика уровней A1–B1.',
    order: 1,
    iconName: 'BookOpen',
  },
  {
    id: 'skill_eng_grammar',
    name: 'Grammatika (Grammar)',
    nameRu: 'Грамматика (Grammar)',
    code: 'ENG-GRAM',
    description: 'A1–B1 zamonlar, gap tuzilishi, modallar va shart gaplar.',
    descriptionRu: 'Времена, построение предложений, модальные глаголы и условные конструкции A1–B1.',
    order: 2,
    iconName: 'Layers',
  },
  {
    id: 'skill_eng_listening',
    name: 'Tinglab tushunish (Listening)',
    nameRu: 'Аудирование (Listening)',
    code: 'ENG-LIST',
    description: 'Tabiiy dialoglar, e’lonlar va vaqt/joy ma’lumotlarini eshitib tushunish.',
    descriptionRu: 'Понимание диалогов, объявлений и ключевой информации на слух.',
    order: 3,
    iconName: 'Headphones',
  },
  {
    id: 'skill_eng_reading',
    name: 'O‘qib tushunish (Reading)',
    nameRu: 'Чтение (Reading)',
    code: 'ENG-READ',
    description: 'Qisqa xabarlar, jadval, maqola va xulosa chiqarish ko‘nikmalari.',
    descriptionRu: 'Понимание сообщений, расписаний, статей и извлечение выводов.',
    order: 4,
    iconName: 'FileText',
  },
];

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlJsonb(val) {
  if (val === null || val === undefined) return 'NULL';
  const json = JSON.stringify(val);
  if (!json.includes('$eng_json$')) {
    return `$eng_json$${json}$eng_json$::jsonb`;
  }
  return `${sqlLiteral(json)}::jsonb`;
}

const levelDocs = LEVEL_FILES.map((fname) =>
  JSON.parse(fs.readFileSync(path.join(contentDir, fname), 'utf8')),
);
const placementDoc = JSON.parse(
  fs.readFileSync(path.join(contentDir, 'placement-questions.json'), 'utf8'),
);

const allLessons = levelDocs.flatMap((doc) => doc.lessons ?? []);
const allNodes = levelDocs.flatMap((doc) => doc.roadmapNodes ?? []);
const placementQuestions = (placementDoc.questions ?? []).filter((q) =>
  ['A1', 'A2', 'B1'].includes(q.cefrLevel),
);

assert.equal(allLessons.length, 33, `Expected 33 A1-B1 lessons, got ${allLessons.length}`);
assert.equal(allNodes.length, 31, `Expected 31 A1-B1 roadmap nodes, got ${allNodes.length}`);
assert.equal(placementQuestions.length, 12, `Expected 12 placement questions, got ${placementQuestions.length}`);
assert.equal(new Set(allLessons.map((l) => l.id)).size, 33, 'Duplicate English lesson IDs');
assert.equal(new Set(allNodes.map((n) => n.id)).size, 31, 'Duplicate English roadmap node IDs');
assert.equal(new Set(placementQuestions.map((q) => q.id)).size, 12, 'Duplicate English placement IDs');

const canonicalLessonIds = allLessons.map((l) => l.id);
const canonicalNodeIds = allNodes.map((n) => n.id);
const canonicalPlacementIds = placementQuestions.map((q) => q.id);

const a1Doc = levelDocs[0];
const starterLessonId = a1Doc.starterLessonId || 'lesson_eng_starter';
const foundationLessonIds = Array.isArray(a1Doc.foundationLessonIds) && a1Doc.foundationLessonIds.length > 0
  ? a1Doc.foundationLessonIds
  : ['lesson_eng_starter', 'lesson_eng_foundation_02'];

function formatLessonRow(l) {
  return `  (\n    ${sqlLiteral(l.id)}, ${sqlLiteral(COURSE_ID)}, ${sqlLiteral(l.skillId)}, `
    + `${sqlLiteral(l.title)}, ${sqlLiteral(l.titleRu ?? null)}, `
    + `${sqlLiteral(l.summary ?? '')}, ${sqlLiteral(l.summaryRu ?? null)}, `
    + `${Number(l.estimatedMinutes) || 10}, `
    + `${sqlJsonb(l.steps ?? [])}, `
    + `${sqlJsonb(l.reinforcementExercise ?? null)}, `
    + `${sqlJsonb(l.alternateExercise ?? null)}, `
    + `${sqlLiteral(l.skillDomain ?? null)}, `
    + `${sqlLiteral(l.communicativeFocus ?? null)}, `
    + `${sqlLiteral(l.cefrLevel ?? null)}, `
    + `${sqlLiteral(l.moduleId ?? null)}, `
    + `${sqlLiteral(l.unitId ?? null)}, `
    + `${sqlLiteral(l.canDoObjective ?? null)}, `
    + `${sqlLiteral(l.canDoObjectiveRu ?? null)}, `
    + `${sqlJsonb(l.prerequisites ?? [])}, `
    + `true, false\n  )`;
}

function formatNodeRow(n) {
  return `  (${sqlLiteral(n.id)}, ${sqlLiteral(COURSE_ID)}, ${sqlLiteral(n.skillId)}, `
    + `${sqlLiteral(n.title)}, ${sqlLiteral(n.titleRu ?? null)}, `
    + `${sqlLiteral(n.description ?? '')}, ${sqlLiteral(n.descriptionRu ?? null)}, `
    + `${sqlJsonb(n.prerequisites ?? [])}, ${Number(n.requiredScore ?? 70)}, `
    + `${Boolean(n.isReinforcement)}, ${sqlLiteral(n.targetLessonId ?? null)}, `
    + `${Number(n.estimatedMinutes ?? 10)}, ${Number(n.order ?? 1)}, true, `
    + `${sqlLiteral(n.skillDomain ?? null)}, ${sqlLiteral(n.cefrLevel ?? null)}, `
    + `${sqlLiteral(n.moduleId ?? null)}, ${sqlLiteral(n.moduleTitle ?? null)}, `
    + `${sqlLiteral(n.moduleTitleRu ?? null)}, ${sqlLiteral(n.unitId ?? null)}, `
    + `${sqlLiteral(n.canDoObjective ?? null)}, ${sqlLiteral(n.canDoObjectiveRu ?? null)}, `
    + `${sqlLiteral(n.nodeKind ?? 'lesson')}, ${Boolean(n.isCheckpoint)}, `
    + `${Boolean(n.hasRichExercise)}, ${sqlLiteral(n.taskKind ?? null)})`;
}

function formatPlacementRow(q) {
  return `  (${sqlLiteral(q.id)}, ${sqlLiteral(COURSE_ID)}, ${sqlLiteral(q.skillId)}, `
    + `${sqlLiteral(q.text)}, ${sqlLiteral(q.textRu ?? null)}, ${sqlLiteral(q.contextSnippet ?? null)}, `
    + `${sqlJsonb(q.options ?? [])}, ${sqlJsonb(q.optionsRu ?? null)}, ${Number(q.correctIndex ?? 0)}, `
    + `${sqlLiteral(q.difficulty ?? 'easy')}, ${sqlLiteral(q.cefrLevel ?? 'A1')}, `
    + `${sqlLiteral(q.explanation ?? '')}, ${sqlLiteral(q.explanationRu ?? null)}, `
    + `${sqlJsonb(q.media ?? null)}, ${sqlJsonb(q.mistakeFeedbackByOption ?? null)}, `
    + `${sqlLiteral(q.media?.transcript ?? null)}, NULL, true)`;
}

// Split lessons dynamically by byte size so every migration stays strictly < 700 KB
const lessonBatches = [];
let currentBatch = [];
let currentBytes = 0;
for (const lesson of allLessons) {
  const rowBytes = Buffer.byteLength(formatLessonRow(lesson), 'utf8');
  if (currentBatch.length > 0 && currentBytes + rowBytes > MAX_BATCH_BYTES) {
    lessonBatches.push(currentBatch);
    currentBatch = [];
    currentBytes = 0;
  }
  currentBatch.push(lesson);
  currentBytes += rowBytes;
}
if (currentBatch.length > 0) lessonBatches.push(currentBatch);

const skillsSql = `INSERT INTO public.skills (id, course_id, name, name_ru, code, description, description_ru, order_index, icon_name)
VALUES
${SKILLS.map((s) => `  (${sqlLiteral(s.id)}, ${sqlLiteral(COURSE_ID)}, ${sqlLiteral(s.name)}, ${sqlLiteral(s.nameRu)}, ${sqlLiteral(s.code)}, ${sqlLiteral(s.description)}, ${sqlLiteral(s.descriptionRu)}, ${s.order}, ${sqlLiteral(s.iconName)})`).join(',\n')}
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  name_ru = EXCLUDED.name_ru,
  code = EXCLUDED.code,
  description = EXCLUDED.description,
  description_ru = EXCLUDED.description_ru,
  order_index = EXCLUDED.order_index,
  icon_name = EXCLUDED.icon_name
WHERE public.skills.course_id = ${sqlLiteral(COURSE_ID)};`;

const metadataSql = `-- Update course_eng_01 starter/foundation lesson pointers
UPDATE public.courses
SET
  starter_lesson_id = ${sqlLiteral(starterLessonId)},
  foundation_lesson_ids = ARRAY[${foundationLessonIds.map(sqlLiteral).join(', ')}]::TEXT[],
  is_active = true
WHERE id = ${sqlLiteral(COURSE_ID)};

-- Non-destructively archive any legacy non-canonical English lessons (preserving all progress/attempts FKs)
UPDATE public.lessons
SET is_published = false, is_archived = true, updated_at = now()
WHERE course_id = ${sqlLiteral(COURSE_ID)}
  AND id NOT IN (${canonicalLessonIds.map(sqlLiteral).join(', ')});

-- Upsert all 31 canonical A1-B1 roadmap nodes
INSERT INTO public.roadmap_nodes (
  id, course_id, skill_id, title, title_ru, description, description_ru,
  prerequisites, required_score, is_reinforcement, target_lesson_id,
  estimated_minutes, order_index, is_active,
  skill_domain, cefr_level, module_id, module_title, module_title_ru,
  unit_id, can_do_objective, can_do_objective_ru, node_kind, is_checkpoint,
  has_rich_exercise, task_kind
)
VALUES
${allNodes.map(formatNodeRow).join(',\n')}
ON CONFLICT (id) DO UPDATE SET
  skill_id = EXCLUDED.skill_id,
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  description = EXCLUDED.description,
  description_ru = EXCLUDED.description_ru,
  prerequisites = EXCLUDED.prerequisites,
  required_score = EXCLUDED.required_score,
  is_reinforcement = EXCLUDED.is_reinforcement,
  target_lesson_id = EXCLUDED.target_lesson_id,
  estimated_minutes = EXCLUDED.estimated_minutes,
  order_index = EXCLUDED.order_index,
  is_active = true,
  skill_domain = EXCLUDED.skill_domain,
  cefr_level = EXCLUDED.cefr_level,
  module_id = EXCLUDED.module_id,
  module_title = EXCLUDED.module_title,
  module_title_ru = EXCLUDED.module_title_ru,
  unit_id = EXCLUDED.unit_id,
  can_do_objective = EXCLUDED.can_do_objective,
  can_do_objective_ru = EXCLUDED.can_do_objective_ru,
  node_kind = EXCLUDED.node_kind,
  is_checkpoint = EXCLUDED.is_checkpoint,
  has_rich_exercise = EXCLUDED.has_rich_exercise,
  task_kind = EXCLUDED.task_kind
WHERE public.roadmap_nodes.course_id = ${sqlLiteral(COURSE_ID)};

-- Non-destructively deactivate any legacy non-canonical English roadmap nodes
UPDATE public.roadmap_nodes
SET is_active = false
WHERE course_id = ${sqlLiteral(COURSE_ID)}
  AND id NOT IN (${canonicalNodeIds.map(sqlLiteral).join(', ')});

-- Upsert all 12 calibrated A1-B1 English placement questions (with audio media & cefr_level)
INSERT INTO public.questions (
  id, course_id, skill_id, text, text_ru, context_snippet,
  options, options_ru, correct_index, difficulty, cefr_level,
  explanation, explanation_ru, media, mistake_feedback_by_option,
  audio_sim_text, audio_sim_speaker, is_placement
)
VALUES
${placementQuestions.map(formatPlacementRow).join(',\n')}
ON CONFLICT (id) DO UPDATE SET
  skill_id = EXCLUDED.skill_id,
  text = EXCLUDED.text,
  text_ru = EXCLUDED.text_ru,
  context_snippet = EXCLUDED.context_snippet,
  options = EXCLUDED.options,
  options_ru = EXCLUDED.options_ru,
  correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty,
  cefr_level = EXCLUDED.cefr_level,
  explanation = EXCLUDED.explanation,
  explanation_ru = EXCLUDED.explanation_ru,
  media = EXCLUDED.media,
  mistake_feedback_by_option = EXCLUDED.mistake_feedback_by_option,
  audio_sim_text = EXCLUDED.audio_sim_text,
  audio_sim_speaker = EXCLUDED.audio_sim_speaker,
  is_placement = true
WHERE public.questions.course_id = ${sqlLiteral(COURSE_ID)};

-- Retire all legacy English placement questions (q_eng_p1..5, q_live_eng_*) without deleting history
UPDATE public.questions
SET is_placement = false
WHERE course_id = ${sqlLiteral(COURSE_ID)}
  AND is_placement = true
  AND id NOT IN (${canonicalPlacementIds.map(sqlLiteral).join(', ')});

NOTIFY pgrst, 'reload schema';`;

function buildBatchSql(partNum, totalParts, slice, isFirst, isLast) {
  const parts = [
    `-- Generated by scripts/prepare-english-curriculum-sql.mjs (part ${partNum}/${totalParts}).`,
    '-- Additive, idempotent sync for English A1-B1 (33 lessons, 31 roadmap nodes, 12 placement items).',
    'BEGIN;',
  ];
  if (isFirst) parts.push(skillsSql);
  if (slice.length > 0) {
    parts.push(`INSERT INTO public.lessons (
  id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes,
  steps, reinforcement_exercise, alternate_exercise,
  skill_domain, communicative_focus, cefr_level, module_id, unit_id,
  can_do_objective, can_do_objective_ru, prerequisites,
  is_published, is_archived
)
VALUES
${slice.map(formatLessonRow).join(',\n')}
ON CONFLICT (id) DO UPDATE SET
  skill_id = EXCLUDED.skill_id,
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  alternate_exercise = EXCLUDED.alternate_exercise,
  skill_domain = EXCLUDED.skill_domain,
  communicative_focus = EXCLUDED.communicative_focus,
  cefr_level = EXCLUDED.cefr_level,
  module_id = EXCLUDED.module_id,
  unit_id = EXCLUDED.unit_id,
  can_do_objective = EXCLUDED.can_do_objective,
  can_do_objective_ru = EXCLUDED.can_do_objective_ru,
  prerequisites = EXCLUDED.prerequisites,
  is_published = true,
  is_archived = false,
  updated_at = now()
WHERE public.lessons.course_id = ${sqlLiteral(COURSE_ID)};`);
  }
  if (isLast) parts.push(metadataSql);
  parts.push('COMMIT;\n');
  return parts.join('\n\n');
}

// Keep metadata in a dedicated trailing batch if appending pushes the last lesson batch near 700 KB
if (lessonBatches.length > 0) {
  const probe = buildBatchSql(
    lessonBatches.length,
    lessonBatches.length,
    lessonBatches[lessonBatches.length - 1],
    lessonBatches.length === 1,
    true,
  );
  if (Buffer.byteLength(probe, 'utf8') >= 650 * 1024) {
    lessonBatches.push([]);
  }
}

const plannedFiles = lessonBatches.map((slice, idx) => {
  const partNum = idx + 1;
  const stamp = `202612222001${String(idx).padStart(2, '0')}`;
  const filename = `${stamp}_english_a1_b1_part${partNum}.sql`;
  const sql = buildBatchSql(
    partNum,
    lessonBatches.length,
    slice,
    idx === 0,
    idx === lessonBatches.length - 1,
  );
  const bytes = Buffer.byteLength(sql, 'utf8');
  assert(bytes < HARD_LIMIT_BYTES, `${filename} exceeds 700 KB (${bytes} bytes)`);
  return { filename, sql, bytes };
});

if (!checking) {
  for (const existing of fs.readdirSync(migDir)) {
    if (/^202612222001\d{2}_english_a1_b1_part\d+\.sql$/.test(existing)) {
      fs.rmSync(path.join(migDir, existing), { force: true });
    }
  }
  for (const item of plannedFiles) {
    fs.writeFileSync(path.join(migDir, item.filename), item.sql, 'utf8');
  }
} else {
  for (const item of plannedFiles) {
    const actual = fs.readFileSync(path.join(migDir, item.filename), 'utf8').replaceAll('\r\n', '\n');
    assert.equal(actual, item.sql, `${item.filename} is out of date`);
  }
}

console.log(
  `[prepare-english-curriculum-sql] ${checking ? 'Verified' : 'Generated'} ${plannedFiles.length} migration part(s) (${allLessons.length} lessons, ${allNodes.length} nodes, ${placementQuestions.length} placement items): `
    + plannedFiles.map((f) => `${f.filename} (${Math.round(f.bytes / 1024)} KB)`).join(', '),
);
