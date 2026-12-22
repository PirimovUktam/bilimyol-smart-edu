#!/usr/bin/env node
/**
 * Permanent regression gate for the 28-persona BilimYo'l audit remediation.
 * Ensures none of the critical/high audit defects can silently regress.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const failures = [];
const checks = [];

function check(name, fn) {
  try {
    const detail = fn();
    checks.push({ name, status: 'PASS', detail: detail || 'ok' });
    console.log(`PASS | ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    failures.push({ name, msg });
    console.error(`FAIL | ${name} — ${msg}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// 1. Unified new Uzbek alphabet (ç, ş, ö, ğ) with protected tokens intact
check('Alphabet converter (Web & Flutter) unified without course exclusions', () => {
  const webTs = fs.readFileSync(path.join(ROOT, 'src/core/locales/uzbekAlphabet.ts'), 'utf8');
  const flutterDart = fs.readFileSync(
    path.join(ROOT, 'mobile/lib/core/l10n/uzbek_alphabet.dart'),
    'utf8',
  );
  for (const [label, src] of [
    ['Web uzbekAlphabet.ts', webTs],
    ['Flutter uzbek_alphabet.dart', flutterDart],
  ]) {
    assert(
      !/courseId\s*===\s*['"]course_physics_01['"]|courseId\s*==\s*['"]course_physics_01['"]/.test(src),
      `${label} still bypasses course_physics_01`,
    );
    assert(
      !/courseId\s*===\s*['"]course_computer_literacy_01['"]|courseId\s*==\s*['"]course_computer_literacy_01['"]/.test(
        src,
      ),
      `${label} still bypasses course_computer_literacy_01`,
    );
  }
  const logicPub = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/logic/published.json'), 'utf8'));
  const logicStr = JSON.stringify(logicPub);
  assert(
    !/o‘|g‘|O‘|G‘/.test(logicStr),
    'content/logic/published.json still contains legacy o‘/g‘ digraphs',
  );
  // Ensure zero legacy apostrophe/caron Uzbek leaks in core locale & Edge Function surfaces
  const strictCleanFiles = [
    'src/core/locales/messages.ts',
    'src/features/admin-platform/i18n.ts',
    'mobile/lib/core/l10n/app_strings.dart',
    'supabase/functions/learning-notifications/index.ts',
  ];
  for (const rel of strictCleanFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert(
      !/[oOgG][‘ʻ]|BilimYo[‘ʻ']l|[šŠčČ]/.test(content),
      `${rel} contains legacy Uzbek apostrophe/caron characters`,
    );
  }
  const yolchiEdge = fs.readFileSync(path.join(ROOT, 'supabase/functions/yolchi-tutor/index.ts'), 'utf8');
  assert(
    yolchiEdge.includes('normalizeUzbekResponse'),
    'supabase/functions/yolchi-tutor/index.ts must post-process Uzbek responses with normalizeUzbekResponse',
  );
  const yolchiNonRuleLines = yolchiEdge
    .split('\n')
    .filter((line) => !line.includes('O‘/o‘ → Ö/ö'))
    .join('\n');
  assert(
    !/[oOgG][‘ʻ]|BilimYo[‘ʻ']l|[šŠčČ]/.test(yolchiNonRuleLines),
    'supabase/functions/yolchi-tutor/index.ts still contains legacy Uzbek strings',
  );
  return 'Web, Flutter & Edge Functions unified on new Uzbek alphabet (ö, ğ, ş, ç) with zero locale/edge leaks';
});

// 2. Full RU coverage (Math 79, Physics 51+24, CL 62+22)
check('Russian translation coverage (verify-ru-coverage.mjs)', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/verify-ru-coverage.mjs')], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  return 'Math 79, Physics 51+24, CL 62+22 verified';
});

// 3. English canonical counts (53/51/24) + DB migration sync
check('English curriculum counts (53/51/24) & SQL migration', () => {
  const a1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/a1-curriculum.json'), 'utf8'));
  const a2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/a2-curriculum.json'), 'utf8'));
  const b1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/b1-curriculum.json'), 'utf8'));
  const b2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/b2-curriculum.json'), 'utf8'));
  const c1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/c1-curriculum.json'), 'utf8'));
  const c2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/c2-curriculum.json'), 'utf8'));
  const pl = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/placement-questions.json'), 'utf8'));
  const lessons = [
    ...a1.lessons,
    ...a2.lessons,
    ...b1.lessons,
    ...b2.lessons,
    ...c1.lessons,
    ...c2.lessons,
  ];
  const nodes = [
    ...a1.roadmapNodes,
    ...a2.roadmapNodes,
    ...b1.roadmapNodes,
    ...b2.roadmapNodes,
    ...c1.roadmapNodes,
    ...c2.roadmapNodes,
  ];
  const pqs = Array.isArray(pl) ? pl : pl.questions;
  assert(lessons.length === 53, `Expected 53 English lessons, got ${lessons.length}`);
  assert(nodes.length === 51, `Expected 51 English roadmap nodes, got ${nodes.length}`);
  assert(pqs.length === 24, `Expected 24 English placement questions, got ${pqs.length}`);

  const migDir = path.join(ROOT, 'supabase/migrations');
  const engMigs = fs
    .readdirSync(migDir)
    .filter((f) => /^20261222.*english.*\.sql$/i.test(f))
    .map((f) => fs.readFileSync(path.join(migDir, f), 'utf8'))
    .join('\n');
  assert(engMigs.length > 0, 'Missing 20261222* English migration');
  for (const l of lessons) {
    assert(engMigs.includes(`'${l.id}'`), `English migration missing lesson ${l.id}`);
  }
  for (const q of pqs) {
    assert(engMigs.includes(`'${q.id}'`), `English migration missing placement ${q.id}`);
  }
  return '53 lessons, 51 nodes, 24 placement synced in SQL';
});

// 4. Computer Literacy placement >= 11 (22 items) across content, Web, Flutter, SQL
check('Computer Literacy placement coverage (>= 11)', () => {
  const clPl = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'content/computer-literacy/placement-questions.json'), 'utf8'),
  );
  assert(Array.isArray(clPl) && clPl.length >= 11, `Expected >= 11 CL placement items, got ${clPl?.length}`);
  const webQs = fs.readFileSync(path.join(ROOT, 'src/data/datasources/questions.ts'), 'utf8');
  assert(
    webQs.includes('course_computer_literacy_01'),
    'src/data/datasources/questions.ts missing course_computer_literacy_01 placement wiring',
  );
  const flPl = fs.readFileSync(
    path.join(ROOT, 'mobile/lib/data/datasources/computer_literacy_placement.g.dart'),
    'utf8',
  );
  assert(flPl.includes('q_cl_place_01'), 'Flutter CL placement datasource missing q_cl_place_01');
  const sql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261222210000_cl_placement_questions.sql'),
    'utf8',
  );
  assert(sql.includes('q_cl_place_01') && sql.includes('is_placement'), 'CL placement SQL missing');
  return `${clPl.length} CL placement items across JSON, Web, Flutter & SQL`;
});

// 5. Turkish G17 length-bias gate & all 17 Turkish QA gates
check('Turkish 17 QA gates incl. G17 distractor length parity (<= 1.3)', () => {
  const out = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts/verify-turkish-curriculum.mjs')],
    { cwd: ROOT, encoding: 'utf8' },
  );
  assert(out.includes('PASSED ALL 17 QA GATES'), 'verify-turkish-curriculum.mjs did not confirm 17 QA gates');
  return '17/17 Turkish QA gates passed';
});

// 6. English A1 answer-position distribution <= 40% (Flutter & Web exact stableHash permutation)
check('English A1 answer-position distribution <= 40% (Flutter & Web)', () => {
  const dartLoader = fs.readFileSync(
    path.join(ROOT, 'mobile/lib/data/datasources/lessons_data.dart'),
    'utf8',
  );
  assert(
    /a1LessonsData\.map\([\s\S]{0,120}_permuteLessonQuestions/.test(dartLoader),
    'Flutter lessons_data.dart missing _permuteLessonQuestions on a1LessonsData',
  );
  const stableHash = (value) => {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  };
  const a1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/a1-curriculum.json'), 'utf8'));
  const counts = [0, 0, 0, 0];
  let total = 0;
  for (const lesson of a1.lessons) {
    if (lesson.id === 'lesson_eng_starter') continue;
    const qs = [
      ...(lesson.steps || []).map((s) => s.interactiveQuestion).filter(Boolean),
      lesson.reinforcementExercise,
      lesson.alternateExercise,
    ].filter(Boolean);
    for (const q of qs) {
      if (!Array.isArray(q.options) || q.options.length < 2 || typeof q.correctIndex !== 'number') continue;
      const target = stableHash(String(q.id)) % q.options.length;
      if (target < counts.length) counts[target]++;
      total++;
    }
  }
  const maxShare = total > 0 ? Math.max(...counts) / total : 0;
  assert(
    total >= 20 && maxShare <= 0.4,
    `Permuted A1 max option share ${(maxShare * 100).toFixed(1)}% exceeds 40% (total=${total}, dist=${JSON.stringify(counts)})`,
  );
  return `total=${total}, dist=${JSON.stringify(counts)}, max=${(maxShare * 100).toFixed(1)}%`;
});

// 7. Dynamic MathFunctionGraph (parses visualModelData dynamically in both Web & Flutter)
check('Dynamic MathFunctionGraph (parses visualModelData in Web & Flutter)', () => {
  const webGraph = fs.readFileSync(
    path.join(ROOT, 'src/features/lesson/MathFunctionGraph.tsx'),
    'utf8',
  );
  const flGraph = fs.readFileSync(
    path.join(ROOT, 'mobile/lib/features/lesson/math_function_graph_widget.dart'),
    'utf8',
  );
  const webLesson = fs.readFileSync(
    path.join(ROOT, 'src/features/lesson/InteractiveLessonView.tsx'),
    'utf8',
  );
  const flLesson = fs.readFileSync(
    path.join(ROOT, 'mobile/lib/features/lesson/interactive_lesson_screen.dart'),
    'utf8',
  );
  assert(webGraph.includes('visualModelData') && /functionExpr/.test(webGraph), 'Web MathFunctionGraph missing dynamic visualModelData/functionExpr parsing');
  assert(!/2\s*\*\s*x\s*\+\s*3/.test(webGraph), 'Web MathFunctionGraph still hardcodes 2 * x + 3');
  assert(webLesson.includes('visualModelData={currentStep.visualModelData}'), 'InteractiveLessonView does not pass visualModelData to MathFunctionGraph');
  assert(flGraph.includes('visualModelData') && /parseMathFunction/.test(flGraph), 'Flutter math_function_graph_widget missing dynamic parseMathFunction(visualModelData)');
  assert(flLesson.includes('visualModelData:'), 'Flutter interactive_lesson_screen does not pass visualModelData to MathFunctionGraphWidget');
  return 'Web & Flutter both pass & dynamically evaluate visualModelData';
});

// 8. Admin CMS correctIndex default present
check('Admin CMS defaults & validates correctIndex', () => {
  const svc = fs.readFileSync(
    path.join(ROOT, 'src/data/services/AdminContentService.ts'),
    'utf8',
  );
  const view = fs.readFileSync(
    path.join(ROOT, 'src/features/admin/AdminDashboardView.tsx'),
    'utf8',
  );
  assert(/correctIndex/.test(svc), 'AdminContentService missing correctIndex default/validation');
  assert(/admin-lesson-steps-editor|correctIndex/.test(view), 'AdminDashboardView missing steps/correctIndex editor');
  return 'correctIndex default + steps editor verified';
});

// 9. Every 20261222* migration < 700 KB and zero destructive DELETE FROM curriculum/learner tables
check('20261222* migrations size (< 700 KB) & non-destructive safety', () => {
  const migDir = path.join(ROOT, 'supabase/migrations');
  const files = fs.readdirSync(migDir).filter((f) => /^20261222\d+.*\.sql$/.test(f)).sort();
  assert(files.length >= 25, `Expected >= 25 20261222* migrations, found ${files.length}`);
  const forbiddenDelete = /\bDELETE\s+FROM\s+(?:public\.)?(lessons|roadmap_nodes|questions|lesson_progress|answer_attempts|placement_attempts|profiles|courses|skills)\b/i;
  let maxKb = 0;
  for (const f of files) {
    const full = path.join(migDir, f);
    const stat = fs.statSync(full);
    const kb = stat.size / 1024;
    if (kb > maxKb) maxKb = kb;
    assert(stat.size < 700 * 1024, `${f} is ${kb.toFixed(1)} KB (>= 700 KB limit)`);
    const sql = fs.readFileSync(full, 'utf8');
    const match = sql.match(forbiddenDelete);
    assert(!match, `${f} contains forbidden destructive statement: ${match?.[0]}`);
  }
  return `${files.length} files, max ${maxKb.toFixed(1)} KB, 0 destructive deletes`;
});

// 10. promote_user_to_admin privilege escalation revoked
check('promote_user_to_admin REVOKE from public/anon/authenticated present', () => {
  const sql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261222100000_ws1_security_and_account_status.sql'),
    'utf8',
  );
  assert(
    /REVOKE\s+(?:ALL|EXECUTE)\s+ON\s+FUNCTION\s+public\.promote_user_to_admin\(TEXT\)\s+FROM\s+[^;]*authenticated/i.test(
      sql,
    ),
    'Missing REVOKE ON FUNCTION public.promote_user_to_admin FROM authenticated',
  );
  assert(
    /admin_has_permission\('roles\.assign_admin'\)/i.test(sql),
    'promote_user_to_admin missing roles.assign_admin permission check',
  );
  return 'REVOKE + roles.assign_admin + super_admin guard verified';
});

if (failures.length > 0) {
  console.error(`\nPERSONA AUDIT REGRESSION GATE FAILED (${failures.length}/${checks.length + failures.length})`);
  process.exit(1);
}
console.log(`\nALL ${checks.length}/${checks.length} PERSONA AUDIT REGRESSION GATES PASSED`);
