import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');
const webMediaDir = path.join(root, 'public', 'lesson-media', 'turkish');
const flutterMediaDir = path.join(root, 'mobile', 'assets', 'lesson_media', 'turkish');

const errors = [];
const assert = (cond, msg) => {
  if (!cond) errors.push(msg);
};

const published = JSON.parse(fs.readFileSync(path.join(contentDir, 'published.json'), 'utf8'));
const learner = JSON.parse(fs.readFileSync(path.join(contentDir, 'learner.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(contentDir, 'catalog.json'), 'utf8'));
const flashcards = JSON.parse(fs.readFileSync(path.join(contentDir, 'flashcards.json'), 'utf8'));
const placement = JSON.parse(fs.readFileSync(path.join(contentDir, 'placement-questions.json'), 'utf8'));
const mediaManifest = JSON.parse(fs.readFileSync(path.join(contentDir, 'media-manifest.json'), 'utf8'));
const editorialStatus = JSON.parse(fs.readFileSync(path.join(contentDir, 'editorial-status.json'), 'utf8'));
const dartGen = fs.readFileSync(
  path.join(root, 'mobile', 'lib', 'data', 'datasources', 'turkish_curriculum.g.dart'),
  'utf8',
);

// G1: Module & lesson counts + prerequisite graph
assert(published.course.id === 'course_turkish_01', 'Course ID must be course_turkish_01');
assert(Array.isArray(published.modules) && published.modules.length === 7, `Expected 7 modules, got ${published.modules?.length}`);
assert(Array.isArray(published.skills) && published.skills.length === 6, `Expected 6 skills, got ${published.skills?.length}`);
assert(Array.isArray(published.lessons) && published.lessons.length === 43, `Expected 43 lessons, got ${published.lessons?.length}`);
assert(Array.isArray(published.roadmap) && published.roadmap.length === 43, `Expected 43 roadmap nodes, got ${published.roadmap?.length}`);
assert(Array.isArray(placement) && placement.length === 18, `Expected 18 placement questions, got ${placement?.length}`);
assert(Array.isArray(flashcards) && flashcards.length >= 144, `Expected >= 144 flashcards, got ${flashcards?.length}`);
assert(catalog.lessons.length === 43, `Catalog lessons count mismatch: ${catalog.lessons.length}`);

const validNodeIds = new Set(published.roadmap.map((n) => n.id));
for (const node of published.roadmap) {
  for (const prereq of node.prerequisites || []) {
    assert(validNodeIds.has(prereq), `Dangling prerequisite ${prereq} on ${node.id}`);
  }
}

// G2 & G3 & G4 & G7: 9-stage structure, Turkish diacritics, question/skill integrity, non-duplication
const validSkillIds = new Set(published.skills.map((s) => s.id));
const seenQIds = new Set();
const seenPrompts = new Set();
const seenCardIds = new Set();
const turkishCharsRegex = /[çğıİöşüÇĞÖŞÜ]/;
const spoilerRegex = /to['‘`]?g['‘`]?ri\s*javob|noto['‘`]?g['‘`]?ri\s*variant|correct\s*answer/i;
let teachingCount = 0;
let assessmentCount = 0;
let richTypeCount = 0;

function checkQuestion(q, expectedSkillId, contextLabel) {
  assert(q && typeof q.id === 'string' && q.id.length >= 4, `${contextLabel}: missing question id`);
  assert(!seenQIds.has(q.id), `${contextLabel}: duplicate question id ${q.id}`);
  seenQIds.add(q.id);
  const promptKey = `${q.questionType || 'multiple_choice'}:${String(q.text || '').trim().toLowerCase()}:${String(q.sentenceWithError || q.blankTemplate || '').trim().toLowerCase()}`;
  assert(!seenPrompts.has(promptKey), `${contextLabel}: duplicate question prompt on ${q.id}`);
  seenPrompts.add(promptKey);
  assert(validSkillIds.has(q.skillId), `${contextLabel}/${q.id}: invalid skillId ${q.skillId}`);
  if (expectedSkillId) {
    assert(q.skillId === expectedSkillId, `${contextLabel}/${q.id}: skillId ${q.skillId} !== lesson.skillId ${expectedSkillId}`);
  }
  const qType = q.questionType || 'multiple_choice';
  if (qType === 'multiple_choice' || qType === 'error_correction' || qType === 'conversation_completion') {
    assert(Array.isArray(q.options) && q.options.length === 4, `${q.id}: MCQ must have 4 options`);
    assert(new Set(q.options.map((o) => o.trim())).size === 4, `${q.id}: duplicate MCQ options`);
    assert(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3, `${q.id}: invalid correctIndex`);
    for (const opt of q.options) {
      assert(!spoilerRegex.test(opt), `${q.id}: spoiler text in option "${opt}"`);
    }
  } else {
    richTypeCount += 1;
    if (qType === 'fill_blank' || qType === 'text_input') {
      assert(Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length >= 1, `${q.id}: fill_blank/text_input missing acceptedAnswers`);
    } else if (qType === 'word_match') {
      assert(Array.isArray(q.matchPairs) && q.matchPairs.length >= 3, `${q.id}: word_match missing >=3 matchPairs`);
    } else if (qType === 'sentence_order') {
      assert(Array.isArray(q.orderedTokens) && q.orderedTokens.length >= 3, `${q.id}: sentence_order missing >=3 orderedTokens`);
    } else if (qType === 'speaking_prompt' || qType === 'writing_prompt') {
      assert(typeof q.sampleResponse === 'string' && q.sampleResponse.trim().length >= 10, `${q.id}: self-assessed missing sampleResponse`);
    }
  }
  assert(typeof q.explanation === 'string' && q.explanation.trim().length >= 8, `${q.id}: explanation too short`);
}

for (const lesson of published.lessons) {
  assert(validSkillIds.has(lesson.skillId), `${lesson.id}: invalid lesson skillId`);
  const isAssessment = lesson.id.endsWith('_99') || lesson.id.includes('tys_mock');
  if (isAssessment) {
    assessmentCount += 1;
    assert(
      lesson.steps.some((s) => s.media?.kind === 'audio' && s.media?.language === 'tr') ||
      lesson.steps.some((s) => s.interactiveQuestion?.media?.kind === 'audio' && s.interactiveQuestion?.media?.language === 'tr'),
      `${lesson.id}: assessment missing Turkish audio`,
    );
  } else {
    teachingCount += 1;
    assert(lesson.steps.length >= 11, `${lesson.id}: teaching lesson must have >= 11 steps (got ${lesson.steps.length})`);
    const hasCarousel = lesson.steps.some((s) => Array.isArray(s.turkishCarousel) && s.turkishCarousel.length >= 4);
    const hasGrammarLab = lesson.steps.some((s) => Boolean(s.turkishGrammarLab?.chain?.length));
    const hasSpeaking = lesson.steps.some((s) => Boolean(s.turkishSpeaking?.roleplayPromptTr));
    const hasFlashcards = lesson.steps.some((s) => Array.isArray(s.flashcards) && s.flashcards.length >= 4);
    const hasAudio = lesson.steps.some((s) => s.media?.kind === 'audio' && s.media?.language === 'tr');
    assert(hasCarousel, `${lesson.id}: missing turkishCarousel (>=4 slides)`);
    assert(hasGrammarLab, `${lesson.id}: missing turkishGrammarLab`);
    assert(hasSpeaking, `${lesson.id}: missing turkishSpeaking`);
    assert(hasFlashcards, `${lesson.id}: missing flashcards (>=4 cards)`);
    assert(hasAudio, `${lesson.id}: missing Turkish audio step`);
    assert(turkishCharsRegex.test(JSON.stringify(lesson.steps)), `${lesson.id}: missing authentic Turkish diacritics`);
    assert(typeof lesson.titleRu === 'string' && lesson.titleRu.length > 2, `${lesson.id}: missing titleRu`);
    assert(typeof lesson.summaryRu === 'string' && lesson.summaryRu.length > 5, `${lesson.id}: missing summaryRu`);
    assert(lesson.turkishContent?.reviewStatus === 'published', `${lesson.id}: reviewStatus must be published`);
    for (const step of lesson.steps) {
      if (Array.isArray(step.flashcards)) {
        for (const fc of step.flashcards) {
          assert(!seenCardIds.has(fc.id), `Duplicate flashcard id ${fc.id}`);
          seenCardIds.add(fc.id);
          assert(typeof fc.audioSrc === 'string' && fc.audioSrc.startsWith('/lesson-media/turkish/'), `${fc.id}: missing flashcard audioSrc`);
        }
      }
    }
  }
  for (const step of lesson.steps) {
    if (step.interactiveQuestion) {
      checkQuestion(step.interactiveQuestion, lesson.skillId, lesson.id);
    }
  }
  assert(Boolean(lesson.reinforcementExercise), `${lesson.id}: missing reinforcementExercise`);
  if (lesson.reinforcementExercise) {
    checkQuestion(lesson.reinforcementExercise, lesson.skillId, `${lesson.id}:reinforcement`);
  }
}

assert(teachingCount === 36, `Expected 36 teaching lessons, got ${teachingCount}`);
assert(assessmentCount === 7, `Expected 7 assessments (6 exits + 1 TYS Mock), got ${assessmentCount}`);
assert(richTypeCount >= 40, `Expected >= 40 rich non-MCQ interactive questions across Turkish lessons, got ${richTypeCount}`);

const placementSkills = new Set();
for (const pq of placement) {
  checkQuestion(pq, null, 'placement');
  placementSkills.add(pq.skillId);
}
assert(placementSkills.size === 6, `Placement must cover all 6 Turkish skills (got ${placementSkills.size})`);

// G5: Anti-spoiler & provenance sanitization
const learnerText = JSON.stringify(learner);
for (const forbiddenKey of ['"correctIndex"', '"acceptedAnswers"', '"mistakeFeedbackByOption"', '"provenance"']) {
  assert(!learnerText.includes(forbiddenKey), `learner.json leaked forbidden key ${forbiddenKey}`);
}
assert(!dartGen.includes('"provenance"'), 'turkish_curriculum.g.dart leaked provenance');

// G8: Media asset existence, non-empty size & Web/Flutter byte parity
const referencedPaths = new Set();
const collectPaths = (obj) => {
  if (!obj) return;
  if (typeof obj === 'string') {
    if (obj.startsWith('/lesson-media/turkish/')) referencedPaths.add(obj);
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach(collectPaths);
    return;
  }
  if (typeof obj === 'object') {
    Object.values(obj).forEach(collectPaths);
  }
};
collectPaths(published);

assert(referencedPaths.size >= 200, `Expected >= 200 referenced Turkish media files, got ${referencedPaths.size}`);
for (const rel of referencedPaths) {
  const filename = rel.replace(/^\/lesson-media\/turkish\//, '');
  const webFile = path.join(webMediaDir, filename);
  const flutterFile = path.join(flutterMediaDir, filename);
  assert(fs.existsSync(webFile), `Missing web media file: ${webFile}`);
  assert(fs.existsSync(flutterFile), `Missing Flutter media file: ${flutterFile}`);
  if (fs.existsSync(webFile) && fs.existsSync(flutterFile)) {
    const a = fs.readFileSync(webFile);
    const b = fs.readFileSync(flutterFile);
    const minBytes = filename.endsWith('.vtt') ? 80 : 1000;
    assert(a.length >= minBytes, `Media file suspiciously tiny (${a.length} bytes): ${filename}`);
    assert(a.equals(b), `Web/Flutter byte mismatch on ${filename}`);
  }
}

assert(Object.keys(mediaManifest.images || {}).length >= 14, 'media-manifest must have >= 14 scene images');
assert(Object.keys(mediaManifest.videos || {}).length >= 7, 'media-manifest must have >= 7 micro-videos');
assert(Object.keys(mediaManifest.audio || {}).length >= 250, `media-manifest must have >= 250 audio files (got ${Object.keys(mediaManifest.audio || {}).length})`);

// G9: Full 180-min TYS Mock structure gate (2026-11-23 YEE rules)
const tysMockLesson = published.lessons.find((l) => l.id === 'lesson_tr_tys_99');
const tysMockNode = published.roadmap.find((n) => n.targetLessonId === 'lesson_tr_tys_99');
assert(Boolean(tysMockLesson), 'Missing lesson_tr_tys_99');
if (tysMockLesson) {
  assert(tysMockLesson.estimatedMinutes === 180, `lesson_tr_tys_99 estimatedMinutes must be 180 (got ${tysMockLesson.estimatedMinutes})`);
  assert(tysMockNode?.estimatedMinutes === 180, `node_tr_tys_99 estimatedMinutes must be 180 (got ${tysMockNode?.estimatedMinutes})`);
  assert(tysMockLesson.turkishContent?.tysExam?.officialFormatDate === '2026-11-23', 'lesson_tr_tys_99 missing tysExam officialFormatDate 2026-11-23');
  const mockQs = tysMockLesson.steps.map((s) => s.interactiveQuestion).filter(Boolean);
  const rQs = mockQs.filter((q) => q.skillDomain === 'reading');
  const lQs = mockQs.filter((q) => q.skillDomain === 'listening');
  const wQs = mockQs.filter((q) => q.skillDomain === 'writing');
  const sQs = mockQs.filter((q) => q.skillDomain === 'speaking');
  assert(rQs.length === 40, `TYS Mock must have 40 reading questions (got ${rQs.length})`);
  assert(rQs.every((q) => typeof q.contextSnippet === 'string' && q.contextSnippet.trim().length >= 150), 'All 40 TYS Mock reading questions must include contextSnippet passage');
  assert(lQs.length === 30, `TYS Mock must have 30 listening questions (got ${lQs.length})`);
  assert(lQs.every((q) => q.media?.kind === 'audio' && q.media?.language === 'tr'), 'All 30 TYS Mock listening questions must include Turkish audio media');
  assert(wQs.length === 2, `TYS Mock must have 2 writing tasks (got ${wQs.length})`);
  if (wQs.length === 2) {
    assert(wQs[0].minWords === 125 && wQs[0].points === 10, `TYS Mock writing task 1 must require minWords=125 and points=10 (got ${wQs[0].minWords}, ${wQs[0].points})`);
    assert(wQs[1].minWords === 200 && wQs[1].points === 15, `TYS Mock writing task 2 must require minWords=200 and points=15 (got ${wQs[1].minWords}, ${wQs[1].points})`);
  }
  assert(sQs.length === 8, `TYS Mock must have 8 speaking tasks: 1 independent + 7 interactive (got ${sQs.length})`);
  if (sQs.length === 8) {
    assert(sQs[0].points === 10, `TYS Mock independent speaking task s0 must have points=10 (got ${sQs[0].points})`);
  }
}

// G10: Editorial status integrity gate (AI QA vs Human Review separated)
assert(editorialStatus && typeof editorialStatus.lessons === 'object', 'editorial-status.json missing lessons map');
for (const lesson of published.lessons) {
  const ed = lesson.turkishContent?.editorial;
  assert(Boolean(ed), `${lesson.id}: missing turkishContent.editorial`);
  assert(Boolean(editorialStatus.lessons?.[lesson.id]), `editorial-status.json missing ${lesson.id}`);
  if (ed) {
    assert(ed.aiQaStatus === 'passed', `${lesson.id}: editorial.aiQaStatus must be passed`);
    if (ed.humanReviewStatus === 'approved') {
      assert(
        typeof ed.humanReviewer === 'string' && ed.humanReviewer.trim().length > 0 &&
        typeof ed.humanReviewedAt === 'string' && ed.humanReviewedAt.trim().length > 0,
        `${lesson.id}: humanReviewStatus='approved' without humanReviewer + humanReviewedAt`,
      );
    }
  }
}

// G11: Turkish-only orthography gate (no q/x/w/ʻ/‘/’ in pure Turkish strings except explicit loanwords)
const TURKISH_LOANWORD_ALLOWLIST = /\b(WhatsApp|Wi-Fi|QR|WebVTT|PowerPoint|Excel|Word|PDF|URL|HTTP|HTTPS|API|TYS|CEFR|YEE|TDK|CV|SUV|e-mail|podcast|online|offline|check-in|check-out|selfie|link|app|chat|laptop|software|hardware|feedback|deadline|workshop|freelance|startup|sprint|pitch|marketing|branding|networking|coworking|vlog|blog|hashtag|podcast'i|podcast'ler|QR'lı|Wi-Fi'ye|WhatsApp'tan|WhatsApp'ta|WhatsApp'a|X'te|YouTube|Twitter|Instagram|TikTok|Google|Zoom|Teams|Slack|LinkedIn|Netflix|Spotify|iPhone|Android|Windows|MacBook|iPad|taxi|taksi|faks|ekstra|ekspres|kompleks|maksimum|minimum|oksidasyon|oksijen|röntgen|kilowatt|watt|newtons?)\b/gi;
const FORBIDDEN_TR_CHARS = /[qxwQXWʻ‘’]/;
const checkTurkishOnly = (text, label) => {
  if (typeof text !== 'string' || !text.trim()) return;
  const cleaned = text.replace(TURKISH_LOANWORD_ALLOWLIST, '');
  const match = cleaned.match(FORBIDDEN_TR_CHARS);
  if (match) {
    assert(false, `Turkish orthography violation (${match[0]}) in ${label}: "${text.slice(0, 120)}"`);
  }
};

for (const modFile of ['m01_a1.json', 'm02_a2.json', 'm03_b1.json', 'm04_b2.json', 'm05_c1.json', 'm06_c2.json', 'm07_tys.json']) {
  const mod = JSON.parse(fs.readFileSync(path.join(contentDir, modFile), 'utf8'));
  for (const lesson of mod.lessons ?? []) {
    for (const [idx, line] of (lesson.dialogueLines ?? []).entries()) {
      checkTurkishOnly(line.tr, `${lesson.id}.dialogueLines[${idx}].tr`);
    }
    for (const [idx, slide] of (lesson.carousel ?? []).entries()) {
      checkTurkishOnly(slide.turkishText, `${lesson.id}.carousel[${idx}].turkishText`);
      checkTurkishOnly(slide.naturalTurkish, `${lesson.id}.carousel[${idx}].naturalTurkish`);
    }
    checkTurkishOnly(lesson.speaking?.targetPhrase, `${lesson.id}.speaking.targetPhrase`);
    checkTurkishOnly(lesson.speaking?.roleplayPromptTr, `${lesson.id}.speaking.roleplayPromptTr`);
    for (const [idx, rep] of (lesson.speaking?.modelReplies ?? []).entries()) {
      checkTurkishOnly(rep, `${lesson.id}.speaking.modelReplies[${idx}]`);
    }
    checkTurkishOnly(lesson.reading?.passageTr, `${lesson.id}.reading.passageTr`);
    for (const card of lesson.flashcards ?? []) {
      checkTurkishOnly(card.front, `${lesson.id}.flashcard.${card.id}.front`);
      checkTurkishOnly(card.example, `${lesson.id}.flashcard.${card.id}.example`);
    }
  }
}
const tysMockSrc = JSON.parse(fs.readFileSync(path.join(contentDir, 'tys_mock_full.json'), 'utf8'));
for (const p of tysMockSrc.sections?.reading?.passages ?? []) {
  checkTurkishOnly(p.titleTr, `tys_mock.${p.id}.titleTr`);
  checkTurkishOnly(p.textTr, `tys_mock.${p.id}.textTr`);
}
for (const c of tysMockSrc.sections?.listening?.clips ?? []) {
  const clipId = c.audioId || c.id;
  checkTurkishOnly(c.titleTr, `tys_mock.${clipId}.titleTr`);
  for (const [idx, line] of (c.lines ?? []).entries()) {
    checkTurkishOnly(line.tr, `tys_mock.${clipId}.lines[${idx}].tr`);
  }
}
for (const w of tysMockSrc.sections?.writing?.tasks ?? []) {
  checkTurkishOnly(w.sampleResponse, `tys_mock.${w.id}.sampleResponse`);
}
if (tysMockSrc.sections?.speaking?.independent) {
  checkTurkishOnly(tysMockSrc.sections.speaking.independent.sampleResponse, 'tys_mock.s0.sampleResponse');
}
for (const s of tysMockSrc.sections?.speaking?.interactive ?? []) {
  checkTurkishOnly(s.sampleResponse, `tys_mock.${s.id}.sampleResponse`);
}

// G12: Honest-claim gate in compiled learner artifacts
const compiledLearnerSurfaces = [
  ['learner.json', learnerText],
  ['catalog.json', JSON.stringify(catalog)],
  ['turkish_curriculum.g.dart', dartGen],
];
const FORBIDDEN_CLAIMS = [
  /to['‘’`]?liq\s+c2/i,
  /полный\s+c2/i,
  /\bcalibrated\b/i,
  /kalibrlangan/i,
];
for (const [name, body] of compiledLearnerSurfaces) {
  for (const pat of FORBIDDEN_CLAIMS) {
    assert(!pat.test(body), `Honest-claim violation (${pat}) in ${name}`);
  }
}

// G13: Manifest audio textSha256 freshness gate
const normalizeForTts = (raw) =>
  String(raw || '')
    .replace(/\(([^)]+)\)/g, '$1')
    .replace(/\s*\/\s*/g, ', ')
    .replace(/[-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Türkçe';
const sha256Str = (val) => crypto.createHash('sha256').update(String(val), 'utf8').digest('hex');
for (const [audioId, meta] of Object.entries(mediaManifest.audio ?? {})) {
  assert(typeof meta.textSha256 === 'string' && meta.textSha256.length === 64, `Audio ${audioId} missing 64-char textSha256 in media-manifest.json`);
}
for (const c of tysMockSrc.sections?.listening?.clips ?? []) {
  const clipId = c.audioId || c.id;
  const expected = sha256Str(
    JSON.stringify(
      (c.lines ?? []).map((l) => ({
        voice: l.voice || 'tr-TR-EmelNeural',
        rate: l.rate || '+0%',
        text: normalizeForTts(l.tr),
      })),
    ),
  );
  const actual = mediaManifest.audio?.[clipId]?.textSha256;
  assert(actual === expected, `Stale or missing textSha256 for TYS mock clip ${clipId}`);
}

// G14: Already-applied v1 migrations must stay byte-identical vs base commit ffe63a9
const IMMUTABLE_V1_MIGRATIONS = [
  'supabase/migrations/20261219120000_turkish_schema_and_rpcs.sql',
  'supabase/migrations/20261219120100_turkish_lessons_part1.sql',
  'supabase/migrations/20261219120200_turkish_lessons_part2.sql',
  'supabase/migrations/20261219120300_turkish_lessons_part3.sql',
];
try {
  execFileSync('git', ['diff', '--quiet', 'ffe63a9', '--', ...IMMUTABLE_V1_MIGRATIONS], { cwd: root });
} catch {
  assert(false, 'Immutable already-applied Turkish v1 migrations (20261219120000..120300) were modified!');
}

if (errors.length > 0) {
  console.error(`[verify-turkish-curriculum] FAILED with ${errors.length} error(s):`);
  for (const err of errors.slice(0, 40)) {
    console.error(`  - ${err}`);
  }
  if (errors.length > 40) console.error(`  ... and ${errors.length - 40} more`);
  process.exit(1);
}

console.log(
  `[verify-turkish-curriculum] PASSED ALL 14 QA GATES: 7 modules, ${published.lessons.length} lessons (${teachingCount} teaching + ${assessmentCount} assessments), ${seenQIds.size} unique questions (${richTypeCount} rich interactive), ${seenCardIds.size} flashcards, ${placement.length} placement items, ${referencedPaths.size} byte-identical Web/Flutter media assets.`,
);
