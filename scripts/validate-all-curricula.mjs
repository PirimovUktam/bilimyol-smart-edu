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

  check(mathDoc.courseId === 'course_math_01' && mathDoc.lessons?.length === 7, 'Math canonical JSON must have 7 client lessons');
  check(Array.isArray(mathDoc.pilotLessons) && mathDoc.pilotLessons.length === 7, 'Math canonical JSON must record 7 SQL pilot lessons');
  check(itDoc.courseId === 'course_it' && itDoc.lessons?.length === 4, 'IT canonical JSON must have 4 lessons');
  check(logicDoc.courseId === 'course_logic' && logicDoc.lessons?.length === 4, 'Logic canonical JSON must have 4 lessons');

  const allCanonLessons = [
    ...engA1.lessons,
    ...engA2.lessons,
    ...engB1.lessons,
    ...(mathDoc.lessons ?? []),
    ...(itDoc.lessons ?? []),
    ...(logicDoc.lessons ?? []),
  ];
  check(allCanonLessons.length === 48, `Expected 48 canonical client lessons across 4 subjects, got ${allCanonLessons.length}`);

  // 2. Anti-bias check (correctIndex === 0 <= 40% per subject after deterministic permutation)
  const byCourse = new Map();
  const forbiddenTypoRe = /tuxtach|\bchumchu\b|\b62\s*=\s*36\b/i;
  const logicRuleSpoilerRe = /(har safar \d+ qo[‘']shilsa|keyingi farq \d+|ikki baravar oshadi|qonuniyat ketma-ket|farqlar har safar|kvadratlar ketma-ketligi)/i;
  const uzbekMarkerRe = /\b(va|uchun|bilan|qoida|qoidasi|dars|mashq|savol|savoli|javob|agar|hamda|yoki|bo‘yicha|qanday|to‘g‘ri|shakli|zamon|gap|mavzu|vazifa|maqsad|sinov|sinovi|bo‘lim|modul|o‘zgarish|sayohat|hikoya|qaror|tushunish|muhokama|tinglang|tinglash|o‘qing|o‘qish|tanlang|tanlash|asosiy|tushuncha|iboralarni|eslab|kun|vaqt|vaqtiga|vaqtini|salomlashish|suhbat|suhbati|suhbatni|kartochkalari|namunasini|namunasi|kundalik|hayot|misol|misoli|misolni|joylashuv|yakuni|yakuniy|yakunlash|matn|matndagi|yozma|nutq|ibora|so‘z|fe’l|olmosh|artikl|predlog|predlogi|bog‘lovchi|tartib|jadval|xona|xonadagi|narx|narxi|xarid|reja|e’lon|vokzal|aeroport|mehmonxona|muzey|jamoa|tavsiya|natija|sabab|holat|shart|kerak|mumkin|bo‘ladi|ishlatiladi|anglatadi|bildiradi|ifodalaydi|ko‘rsatadi|berilgan|tuziladi|mos|aniq|aniqlang|qadamli|tanishtiruv|formulasi|maktabdagi|odatlar|grammatika|grammatik|buyumlarni|topamiz|avtobus|xatoni|tuzatish|bilimingizni|tekshiring|qisqa|xabar|xabari|tuzilishi|uchrashuv|yozish|yozuv|tayyorgarlik|rahmat|degani|usul|usuli|soat|chorak|yarim|kechqurun|yashil|orqasida|chegirma|qabulxona|tasdiqlaydi)\b|[‘’]|o‘|g‘/i;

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

  // 3. B1 Uzbek prose check (ERR-ENG-04)
  for (const lesson of engB1.lessons) {
    check(uzbekMarkerRe.test(lesson.title ?? ''), `B1 lesson ${lesson.id} title is not localized to Uzbek: ${lesson.title}`);
    check(uzbekMarkerRe.test(lesson.summary ?? ''), `B1 lesson ${lesson.id} summary is not localized to Uzbek`);
    for (const step of lesson.steps ?? []) {
      check(uzbekMarkerRe.test(step.title ?? ''), `B1 step ${lesson.id}.${step.id} title is not localized to Uzbek: ${step.title}`);
      check(uzbekMarkerRe.test(step.content ?? ''), `B1 step ${lesson.id}.${step.id} content is not localized to Uzbek`);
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

  // 4. Verify verify-english-media.py has zero A1 spoiler-gate bypasses
  const verifyPy = fs.readFileSync(path.join(rootDir, 'scripts/verify-english-media.py'), 'utf8');
  check(!/if\s+lvl\s*!=\s*['"]a1['"]\s*:/m.test(verifyPy), 'scripts/verify-english-media.py still contains if lvl != "a1": bypass');

  // 5. Verify Mobile lessons_data.dart permutes all seedLessons (including a1LessonsData, Math, IT, Logic, starterLessons)
  const dartLessonsSrc = fs.readFileSync(path.join(rootDir, 'mobile/lib/data/datasources/lessons_data.dart'), 'utf8');
  check(
    /_rawSeedLessons\.map\(\s*\(id,\s*lesson\)\s*=>\s*MapEntry\(id,\s*_permuteLessonQuestions\(lesson\)\)/m.test(dartLessonsSrc),
    'mobile/lib/data/datasources/lessons_data.dart does not permute all _rawSeedLessons entries',
  );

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
}

if (errors.length > 0) {
  for (const err of errors) {
    console.error(`ERROR: ${err}`);
  }
  process.exit(1);
}

console.log('[OK all-curricula] 4 subjects | 48 client lessons | <=40% Option-A share | B1 Uzbek localized | 0 A1 bypasses');
