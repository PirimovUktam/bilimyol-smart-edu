import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const errors = [];

function check(cond, msg) {
  if (!cond) errors.push(msg);
}

const UNPERMUTED_IDS = new Set([
  'q_eng_a1_u1_cp_main',
  'q_lesson_it_starter_quiz',
]);

function stableHash(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function permuteOptions(id, options, correctIndex) {
  if (UNPERMUTED_IDS.has(id)) {
    return { options: [...options], correctIndex };
  }
  if (!Array.isArray(options) || options.length < 2) {
    return { options: [...(options ?? [])], correctIndex };
  }
  if (typeof correctIndex !== 'number' || correctIndex < 0 || correctIndex >= options.length) {
    return { options: [...options], correctIndex };
  }
  const n = options.length;
  const targetIndex = stableHash(id) % n;
  if (targetIndex === correctIndex) {
    return { options: [...options], correctIndex };
  }
  const remaining = options.filter((_, idx) => idx !== correctIndex);
  remaining.splice(targetIndex, 0, options[correctIndex]);
  return { options: remaining, correctIndex: targetIndex };
}

// 1. Verify canonical JSON files exist for all 4 subjects
const requiredJsonPaths = [
  'content/english/a1-curriculum.json',
  'content/english/a2-curriculum.json',
  'content/english/b1-curriculum.json',
  'content/math/curriculum.json',
  'content/it/curriculum.json',
  'content/logic/curriculum.json',
];

for (const rel of requiredJsonPaths) {
  check(fs.existsSync(path.join(rootDir, rel)), `Missing canonical curriculum manifest: ${rel}`);
}

if (errors.length === 0) {
  const engA1 = JSON.parse(fs.readFileSync(path.join(rootDir, 'content/english/a1-curriculum.json'), 'utf8'));
  const engA2 = JSON.parse(fs.readFileSync(path.join(rootDir, 'content/english/a2-curriculum.json'), 'utf8'));
  const engB1 = JSON.parse(fs.readFileSync(path.join(rootDir, 'content/english/b1-curriculum.json'), 'utf8'));
  const mathDoc = JSON.parse(fs.readFileSync(path.join(rootDir, 'content/math/curriculum.json'), 'utf8'));
  const itDoc = JSON.parse(fs.readFileSync(path.join(rootDir, 'content/it/curriculum.json'), 'utf8'));
  const logicDoc = JSON.parse(fs.readFileSync(path.join(rootDir, 'content/logic/curriculum.json'), 'utf8'));

  check(mathDoc.courseId === 'course_math_01' && mathDoc.lessons?.length === 10, `Math canonical JSON must have 10 client lessons (got ${mathDoc.lessons?.length})`);
  check(Array.isArray(mathDoc.pilotLessons) && mathDoc.pilotLessons.length === 7, 'Math canonical JSON must record 7 SQL pilot lessons');
  check(itDoc.courseId === 'course_it' && itDoc.lessons?.length === 8, `IT canonical JSON must have 8 lessons (got ${itDoc.lessons?.length})`);
  check(logicDoc.courseId === 'course_logic' && logicDoc.lessons?.length === 7, `Logic canonical JSON must have 7 lessons (got ${logicDoc.lessons?.length})`);

  const allCanonLessons = [
    ...engA1.lessons,
    ...engA2.lessons,
    ...engB1.lessons,
    ...(mathDoc.lessons ?? []),
    ...(itDoc.lessons ?? []),
    ...(logicDoc.lessons ?? []),
  ];
  check(allCanonLessons.length === 58, `Expected 58 canonical client lessons across 4 subjects, got ${allCanonLessons.length}`);

  // 2. Anti-bias check (correctIndex === 0 <= 40% per subject after deterministic permutation)
  const byCourse = new Map();
  const forbiddenTypoRe = /tuxtach|\bchumchu\b|\b62\s*=\s*36\b/i;
  const logicRuleSpoilerRe = /(har safar \d+ qo[‘']shilsa|keyingi farq \d+|ikki baravar oshadi|qonuniyat ketma-ket|farqlar har safar|kvadratlar ketma-ketligi)/i;
  const uzbekMarkerRe = /\b(va|uchun|bilan|qoida|qoidasi|dars|mashq|savol|savoli|javob|agar|hamda|yoki|bo‘yicha|qanday|to‘g‘ri|shakli|zamon|gap|mavzu|vazifa|maqsad|sinov|sinovi|bo‘lim|modul|o‘zgarish|sayohat|hikoya|qaror|tushunish|muhokama|tinglang|tinglash|o‘qing|o‘qish|tanlang|tanlash|asosiy|tushuncha|iboralarni|eslab|kun|vaqt|vaqtiga|vaqtini|salomlashish|suhbat|suhbati|suhbatni|kartochkalari|namunasini|namunasi|kundalik|hayot|misol|misoli|misolni|joylashuv|yakuni|yakuniy|yakunlash|matn|matndagi|yozma|nutq|ibora|so‘z|fe’l|olmosh|artikl|predlog|predlogi|bog‘lovchi|tartib|jadval|xona|xonadagi|narx|narxi|xarid|reja|e’lon|vokzal|aeroport|mehmonxona|muzey|jamoa|tavsiya|natija|sabab|holat|shart|kerak|mumkin|bo‘ladi|ishlatiladi|anglatadi|bildiradi|ifodalaydi|ko‘rsatadi|berilgan|tuziladi|mos|aniq|aniqlang|qadamli|tanishtiruv|formulasi|maktabdagi|odatlar|grammatika|grammatik|buyumlarni|topamiz|avtobus|xatoni|tuzatish|bilimingizni|tekshiring|qisqa|xabar|xabari|tuzilishi|uchrashuv|yozish|yozuv|tayyorgarlik|rahmat|degani|usul|usuli|soat|chorak|yarim|kechqurun|yashil|orqasida|chegirma|qabulxona|tasdiqlaydi|davomiy|uzilish|maslahat|tinglovchi|qismi)\b|[‘’]|o‘|g‘/i;

  for (const lesson of allCanonLessons) {
    const lessonBlob = JSON.stringify(lesson);
    check(!forbiddenTypoRe.test(lessonBlob), `Lesson ${lesson.id} contains forbidden typo/math corruption`);

    if (lesson.courseId === 'course_eng_01') {
      check(!lessonBlob.includes('"audio_wave"'), `English lesson ${lesson.id} still uses legacy audio_wave step simulator`);
    }

    const qs = [
      ...(lesson.steps ?? []).map((s) => s.interactiveQuestion).filter(Boolean),
      lesson.reinforcementExercise,
      lesson.alternateExercise,
    ].filter(Boolean);

    for (const q of qs) {
      const qType = q.questionType ?? 'multiple_choice';
      if (['multiple_choice', 'error_correction', 'conversation_completion'].includes(qType)) {
        const perm = permuteOptions(q.id, q.options, q.correctIndex ?? 0);
        const list = byCourse.get(lesson.courseId) ?? [];
        list.push(perm.correctIndex);
        byCourse.set(lesson.courseId, list);
      }

      if (q.skillId === 'skill_logic_patterns') {
        check(!logicRuleSpoilerRe.test(q.text ?? ''), `Question ${q.id} leaks pattern rule in stem: ${q.text}`);
      }

      if (qType === 'sentence_order') {
        for (const tok of q.orderedTokens ?? []) {
          check(!/[.!?,]$/.test(tok), `sentence_order ${q.id} token '${tok}' ends with punctuation spoiler`);
        }
      }
    }
  }

  for (const [courseId, indices] of byCourse.entries()) {
    const zeroCount = indices.filter((idx) => idx === 0).length;
    const ratio = indices.length > 0 ? zeroCount / indices.length : 0;
    check(
      ratio <= 0.4,
      `Course ${courseId} has Option-A bias ${(ratio * 100).toFixed(1)}% (${zeroCount}/${indices.length}) > 40%`,
    );
  }

  // 3. B1 Uzbek prose check (ERR-ENG-04) — including step.highlightNotes
  for (const lesson of engB1.lessons) {
    check(uzbekMarkerRe.test(lesson.title ?? ''), `B1 lesson ${lesson.id} title is not localized to Uzbek: ${lesson.title}`);
    check(uzbekMarkerRe.test(lesson.summary ?? ''), `B1 lesson ${lesson.id} summary is not localized to Uzbek`);
    for (const step of lesson.steps ?? []) {
      check(uzbekMarkerRe.test(step.title ?? ''), `B1 step ${lesson.id}.${step.id} title is not localized to Uzbek: ${step.title}`);
      check(uzbekMarkerRe.test(step.content ?? ''), `B1 step ${lesson.id}.${step.id} content is not localized to Uzbek`);
      for (const note of step.highlightNotes ?? []) {
        const prefix = note.split(':')[0] ?? note;
        check(
          uzbekMarkerRe.test(prefix),
          `B1 step ${lesson.id}.${step.id} highlightNote label is not localized to Uzbek: ${note}`,
        );
      }
      if (step.interactiveQuestion) {
        check(
          uzbekMarkerRe.test(step.interactiveQuestion.explanation ?? ''),
          `B1 question ${step.interactiveQuestion.id} explanation is not localized to Uzbek`,
        );
      }
    }
    for (const ex of [lesson.reinforcementExercise, lesson.alternateExercise].filter(Boolean)) {
      check(uzbekMarkerRe.test(ex.explanation ?? ''), `B1 question ${ex.id} explanation is not localized to Uzbek`);
    }
  }

  // 3b. Cross-step anti-spoiler checks on A1 lessons (ERR-ENG-06)
  for (const lesson of engA1.lessons) {
    const notesText = (lesson.steps ?? [])
      .flatMap((s) => s.highlightNotes ?? [])
      .join(' ')
      .toLowerCase();
    const transcriptsText = (lesson.steps ?? [])
      .map((s) => s.media?.transcript ?? '')
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const allQs = [
      ...(lesson.steps ?? []).map((s) => s.interactiveQuestion).filter(Boolean),
      lesson.reinforcementExercise,
      lesson.alternateExercise,
    ].filter(Boolean);
    for (const q of allQs) {
      if (q.questionType === 'sentence_order' && Array.isArray(q.orderedTokens) && q.orderedTokens.length >= 4) {
        const contentTokens = q.orderedTokens
          .map((t) => t.toLowerCase().replace(/[^a-z']/g, ''))
          .filter((t) => t.length >= 4);
        const hits = contentTokens.filter((t) => notesText.includes(t));
        check(
          hits.length < contentTokens.length,
          `A1 lesson ${lesson.id} highlightNotes leak all content tokens (${hits.join(', ')}) of ${q.id}`,
        );
      }
      if (q.questionType === 'conversation_completion' && transcriptsText.length > 0) {
        const correctOpt = (q.options?.[q.correctIndex ?? 0] ?? '').toLowerCase();
        check(
          !correctOpt.includes('green tea') || !transcriptsText.includes('green tea'),
          `A1 lesson ${lesson.id} (${q.id}) echoes Step 1 green-tea audio transcript in conversation_completion`,
        );
      }
    }
  }

  // 4. Verify verify-english-media.py has zero A1 spoiler-gate bypasses
  const verifyPy = fs.readFileSync(path.join(rootDir, 'scripts/verify-english-media.py'), 'utf8');
  check(!/if\s+lvl\s*!=\s*['"]a1['"]\s*:/m.test(verifyPy), 'scripts/verify-english-media.py still contains if lvl != "a1": bypass');

  // 5. Verify Mobile lessons_data.dart + starter_lessons_data.dart permute all seedLessons, preserve pedagogy17,
  //    and contain all Math/IT/Logic canonical titles & question stems
  const dartLessonsSrc = fs.readFileSync(path.join(rootDir, 'mobile/lib/data/datasources/lessons_data.dart'), 'utf8');
  const dartStarterSrc = fs.readFileSync(path.join(rootDir, 'mobile/lib/data/datasources/starter_lessons_data.dart'), 'utf8');
  const combinedDartNonEng = `${dartLessonsSrc}\n${dartStarterSrc}`;
  check(
    /_rawSeedLessons\.map\(\s*\(id,\s*lesson\)\s*=>\s*MapEntry\(id,\s*_permuteLessonQuestions\(lesson\)\)/m.test(dartLessonsSrc),
    'mobile/lib/data/datasources/lessons_data.dart does not permute all _rawSeedLessons entries',
  );
  check(
    /pedagogy17:\s*lesson\.pedagogy17/.test(dartLessonsSrc),
    'mobile/lib/data/datasources/lessons_data.dart _permuteLessonQuestions drops pedagogy17',
  );
  const dartNorm = combinedDartNonEng.replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\"/g, '"');
  for (const doc of [mathDoc, itDoc, logicDoc]) {
    for (const lesson of doc.lessons ?? []) {
      check(
        combinedDartNonEng.includes(`'${lesson.id}'`) || combinedDartNonEng.includes(`"${lesson.id}"`),
        `Mobile Dart missing canonical lesson '${lesson.id}'`,
      );
      check(
        combinedDartNonEng.includes(lesson.title),
        `Mobile Dart title drift on lesson '${lesson.id}'`,
      );
      const lQs = [
        ...(lesson.steps ?? []).map((s) => s.interactiveQuestion).filter(Boolean),
        lesson.reinforcementExercise,
        lesson.alternateExercise,
      ].filter(Boolean);
      for (const q of lQs) {
        check(
          combinedDartNonEng.includes(`'${q.id}'`) || combinedDartNonEng.includes(`"${q.id}"`),
          `Mobile Dart missing canonical question '${q.id}' in '${lesson.id}'`,
        );
        check(
          dartNorm.includes(q.text),
          `Mobile Dart question text drift on '${q.id}' in '${lesson.id}'`,
        );
      }
    }
  }

  // 5b. Verify W2-B1/W2-B2/W2-B3 SQL migrations match FNV-1a-permuted Canonical JSONs 1:1 (51 lessons)
  const w2b1Sql = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/20261130000100_w2_b1_curriculum_sync_and_english_integrity.sql'),
    'utf8',
  );
  const w2b2Sql = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/20261201000100_w2_b2_math_graph_spoilers_pilot_and_placement_parity.sql'),
    'utf8',
  );
  const w2b3Sql = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/20261202000100_w2_b3_it_logic_rendering_and_content.sql'),
    'utf8',
  );
  const mathBridgeIds = new Set([
    'lesson_math_prealgebra_bridge',
    'lesson_math_equations_bridge',
    'lesson_math_axes_bridge',
    'lesson_math_functions_02',
  ]);
  const w2b3SyncedLessons = new Set([
    ...(itDoc.lessons ?? []).map((l) => l.id),
    ...(logicDoc.lessons ?? []).map((l) => l.id),
    ...mathBridgeIds,
  ]);
  const sqlCanonicalLessons = [
    ...engA1.lessons,
    ...engA2.lessons,
    ...engB1.lessons,
    ...(itDoc.lessons ?? []),
    ...(logicDoc.lessons ?? []),
    ...(mathDoc.lessons ?? []).filter((l) => mathBridgeIds.has(l.id)),
  ];
  check(sqlCanonicalLessons.length === 52, `Expected 52 SQL-synced canonical lessons, got ${sqlCanonicalLessons.length}`);
  for (const lesson of sqlCanonicalLessons) {
    const targetSql = w2b3SyncedLessons.has(lesson.id) ? w2b3Sql : w2b1Sql;
    const permutedSteps = (lesson.steps ?? []).map((s) => {
      if (!s.interactiveQuestion) return s;
      const q = s.interactiveQuestion;
      const perm = permuteOptions(q.id, q.options, q.correctIndex);
      return Array.isArray(q.options) && q.options.length >= 2 && typeof q.correctIndex === 'number'
        ? { ...s, interactiveQuestion: { ...q, options: perm.options, correctIndex: perm.correctIndex } }
        : s;
    });
    const reinf = lesson.reinforcementExercise;
    const permReinf =
      reinf && Array.isArray(reinf.options) && reinf.options.length >= 2 && typeof reinf.correctIndex === 'number'
        ? { ...reinf, ...permuteOptions(reinf.id, reinf.options, reinf.correctIndex) }
        : reinf;
    const expectedStepsSql = `'${JSON.stringify(permutedSteps).replace(/'/g, "''")}'::jsonb`;
    const expectedReinfSql = `'${JSON.stringify(permReinf).replace(/'/g, "''")}'::jsonb`;
    check(
      targetSql.includes(`('${lesson.id}', '${lesson.courseId}', '${lesson.skillId}'`),
      `SQL migration missing lesson row '${lesson.id}'`,
    );
    check(
      targetSql.includes(expectedStepsSql),
      `SQL migration steps JSONB drift from FNV-1a-permuted canonical JSON on '${lesson.id}'`,
    );
    check(
      targetSql.includes(expectedReinfSql),
      `SQL migration reinforcement_exercise JSONB drift from FNV-1a-permuted canonical JSON on '${lesson.id}'`,
    );
  }

  // 6. Verify supabase/seed/seed.sql has zero Audio context inline listening mocks and <=40% Option-A share
  const seedSql = fs.readFileSync(path.join(rootDir, 'supabase/seed/seed.sql'), 'utf8');
  check(!/Audio context:/i.test(seedSql), 'supabase/seed/seed.sql still contains inline Audio context listening mock');
  check(!forbiddenTypoRe.test(seedSql), 'supabase/seed/seed.sql contains forbidden typo');
  const seedIdxMatches = [...seedSql.matchAll(/\]'::jsonb,\s*(\d+),\s*'(?:easy|medium|hard)'/g)].map((m) => Number(m[1]));
  const seedZeros = seedIdxMatches.filter((n) => n === 0).length;
  check(
    seedIdxMatches.length >= 20 && seedZeros / seedIdxMatches.length <= 0.4,
    `supabase/seed/seed.sql Option-A share ${seedZeros}/${seedIdxMatches.length} exceeds 40%`,
  );

  // 7. W2-B2 Anti-Spoiler Gate (FIX-P0-05): zero worked substitutions, arrows, or answer-form giveaways in formulaLatex
  const spoilerLatexRe = /\\implies|\\Rightarrow|=>|->|→|=\s*\?|\bD\s*=\s*b\^2|\bx_0\s*=\s*-\\frac\{b\}\{2a\}|\b[fg]\(\s*-?\d+\s*\)\s*=|\b[fg]\(x\)\s*=\s*[^=]+=\s*-?\d+|^\s*0\s*=\s*[-+]?\d*x|^\s*2x\s*\+\s*1\s*=\s*-x|a\^2\s*\+\s*b\^2\s*=\s*\(a\s*\+\s*b\)\^2/i;
  for (const lesson of allCanonLessons) {
    const qs = [
      ...(lesson.steps ?? []).map((s) => s.interactiveQuestion).filter(Boolean),
      lesson.reinforcementExercise,
      lesson.alternateExercise,
    ].filter(Boolean);
    for (const q of qs) {
      if (q.formulaLatex) {
        check(!spoilerLatexRe.test(q.formulaLatex), `Canonical question ${q.id} leaks spoiler in formulaLatex: ${q.formulaLatex}`);
      }
    }
  }

  for (const relFile of [
    'src/data/datasources/questions.ts',
    'mobile/lib/data/datasources/questions_data.dart',
    'src/data/services/DemoAITutorService.ts',
    'supabase/functions/yolchi-tutor/index.ts',
    'supabase/functions/yolchi-tutor/fallbacks.ts',
  ]) {
    const srcText = fs.readFileSync(path.join(rootDir, relFile), 'utf8');
    const latexValues = [...srcText.matchAll(/formulaLatex:\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const ltx of latexValues) {
      check(!spoilerLatexRe.test(ltx), `${relFile} leaks spoiler in formulaLatex: "${ltx}"`);
    }
  }

  // Scan SQL migration #34 JSONB formulaLatex and word-problem setup spoilers
  const sqlJsonbLatexValues = [...w2b2Sql.matchAll(/"formulaLatex"\s*:\s*"([^"]+)"/g)].map((m) => m[1]);
  for (const ltx of sqlJsonbLatexValues) {
    check(!spoilerLatexRe.test(ltx), `w2_b2 migration leaks spoiler in JSONB formulaLatex: "${ltx}"`);
  }
  check(
    !/'6\s*\\times\s*5\s*-\s*8'|'24\s*\+\s*18\s*-\s*15'/.test(w2b2Sql),
    'w2_b2 migration leaks word-problem arithmetic setup in formula_latex',
  );

  // 8. W2-B2 Constructive Recall & Placement Parity Gate (FIX-P1-10 & FIX-P1-15)
  for (const [docName, doc] of [['math', mathDoc], ['it', itDoc], ['logic', logicDoc]]) {
    const hasTextInput = (doc.lessons ?? []).some((l) =>
      [...(l.steps ?? []).map((s) => s.interactiveQuestion), l.reinforcementExercise]
        .filter(Boolean)
        .some((q) => q.questionType === 'text_input' && ['numeric', 'code_exact'].includes(q.evaluationMode)),
    );
    check(hasTextInput, `Canonical ${docName} curriculum must contain >= 1 numeric/code_exact text_input exercise`);
  }

  const webQuestionsSrc = fs.readFileSync(path.join(rootDir, 'src/data/datasources/questions.ts'), 'utf8');
  const dartQuestionsSrc = fs.readFileSync(path.join(rootDir, 'mobile/lib/data/datasources/questions_data.dart'), 'utf8');
  const webIds = [...webQuestionsSrc.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
  const dartIds = [...dartQuestionsSrc.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
  check(
    JSON.stringify(webIds) === JSON.stringify(dartIds),
    `Web vs Mobile placement ID drift: web(${webIds.length}) vs mobile(${dartIds.length})`,
  );
  check(
    webIds.includes('q_live_it_python_filter') && webIds.includes('q_live_it_web_label'),
    'Placement banks missing hard IT items q_live_it_python_filter / q_live_it_web_label',
  );

  // 9. W2-B3 IT Code Rendering, Logic Uniqueness, Spelling & Curriculum Coverage Gates
  for (const lesson of itDoc.lessons ?? []) {
    for (const step of lesson.steps ?? []) {
      check(!step.formulaData, `IT lesson ${lesson.id}.${step.id} must not use formulaData`);
      const fenceCount = (String(step.content ?? '').match(/```/g) ?? []).length;
      check(fenceCount % 2 === 0, `IT lesson ${lesson.id}.${step.id} has unbalanced code fences`);
    }
  }
  const itWeb01 = (itDoc.lessons ?? []).find((l) => l.id === 'lesson_it_web_01');
  const itPy01 = (itDoc.lessons ?? []).find((l) => l.id === 'lesson_it_python_01');
  check(JSON.stringify(itWeb01).includes('```html'), 'lesson_it_web_01 must include fenced ```html example');
  check(JSON.stringify(itPy01).includes('```python'), 'lesson_it_python_01 must include fenced ```python example');

  for (const relFile of [
    'content/it/curriculum.json',
    'src/data/datasources/questions.ts',
    'mobile/lib/data/datasources/questions_data.dart',
    'supabase/seed/seed.sql',
  ]) {
    const body = fs.readFileSync(path.join(rootDir, relFile), 'utf8');
    check(!/\bteqlar\b/i.test(body), `${relFile} contains forbidden typo "Teqlar"`);
    check(!/\bteg[’'`]i\b/i.test(body), `${relFile} contains forbidden typo "teg’i"`);
  }

  check(
    webQuestionsSrc.includes('Ali eng oxirida ham emas') &&
      !webQuestionsSrc.includes('Vali eng oxirida ham emas') &&
      dartQuestionsSrc.includes('Ali eng oxirida ham emas') &&
      !dartQuestionsSrc.includes('Vali eng oxirida ham emas') &&
      seedSql.includes('Ali eng oxirida ham emas') &&
      !seedSql.includes('Vali eng oxirida ham emas'),
    'q_logic_puz_04 Clue 2 fix ("Ali eng oxirida ham emas") must be synced across Web, Mobile, and seed.sql',
  );

  // Coverage gate: every skill in SEED_SKILLS must have >= 2 mapped lessons
  const skillsSrc = fs.readFileSync(path.join(rootDir, 'src/data/datasources/skills.ts'), 'utf8');
  const skillIds = [...skillsSrc.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
  const lessonsPerSkill = new Map();
  for (const lesson of allCanonLessons) {
    lessonsPerSkill.set(lesson.skillId, (lessonsPerSkill.get(lesson.skillId) ?? 0) + 1);
  }
  for (const sid of skillIds) {
    const cnt = lessonsPerSkill.get(sid) ?? 0;
    check(cnt >= 2, `SEED_SKILLS coverage gate failed: ${sid} has ${cnt} mapped lessons (< 2)`);
  }

  // Math foundationLessonIds canonical parity (Web, Mobile, Canonical JSON, SQL migration #35)
  const expectedMathFoundation = [
    'lesson_math_starter',
    'lesson_math_foundation_02',
    'lesson_math_prealgebra_bridge',
    'lesson_math_equations_bridge',
    'lesson_math_axes_bridge',
  ];
  check(
    JSON.stringify(mathDoc.foundationLessonIds) === JSON.stringify(expectedMathFoundation),
    'content/math/curriculum.json foundationLessonIds must include all 5 starter + pre-algebra bridge lessons',
  );
  check(
    w2b3Sql.includes("SET foundation_lesson_ids = ARRAY[\n  'lesson_math_starter'"),
    'w2_b3 migration must sync public.courses.foundation_lesson_ids for course_math_01',
  );

  // Rational denominator domain exclusion lint (FIX-P1-22 / ERR-MATH-01)
  const varDenomRe = /\\frac\{[^}]+\}\{[^}]*[a-zA-Z][^}]*\}|\/\s*\([^)]*[a-zA-Z][^)]*\)/;
  const domainExclusionRe = /≠|\\neq|!=/;
  for (const lesson of mathDoc.lessons ?? []) {
    const qs = [
      ...(lesson.steps ?? []).map((s) => s.interactiveQuestion).filter(Boolean),
      lesson.reinforcementExercise,
      lesson.alternateExercise,
    ].filter(Boolean);
    for (const q of qs) {
      const exprBlob = `${q.text ?? ''} ${q.formulaLatex ?? ''}`;
      if (varDenomRe.test(exprBlob)) {
        const correctOpt = q.options?.[q.correctIndex ?? -1] ?? '';
        check(
          domainExclusionRe.test(`${q.text ?? ''} ${correctOpt}`),
          `Math lesson question ${q.id} has variable denominator without domain exclusion (x ≠ c)`,
        );
      }
    }
  }
}

if (errors.length > 0) {
  for (const err of errors) {
    console.error(`ERROR: ${err}`);
  }
  process.exit(1);
}

console.log('[OK all-curricula] 4 subjects | 58 client lessons | <=40% Option-A share | 0 spoilers | >=2 lessons/skill | 1:1 Web/Mobile/SQL parity');
