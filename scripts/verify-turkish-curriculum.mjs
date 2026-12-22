import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');
const webMediaDir = path.join(root, 'public', 'lesson-media', 'turkish');
const flutterMediaDir = path.join(root, 'mobile', 'assets', 'lesson_media', 'turkish');
const mobileDatasourcesDir = path.join(root, 'mobile', 'lib', 'data', 'datasources');

const errors = [];
const assert = (cond, msg) => {
  if (!cond) errors.push(msg);
};

const trLower = (val) =>
  String(val || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .trim();

const countWords = (text) =>
  String(text || '')
    .trim()
    .split(/\s+/)
    .filter((tok) => /[\p{L}\p{N}]/u.test(tok)).length;

const ALL_MODULE_FILES = [
  'm01_a1.json',
  'm01b_a1.json',
  'm01c_a1.json',
  'm02_a2.json',
  'm02b_a2.json',
  'm02c_a2.json',
  'm03_b1.json',
  'm03b_b1.json',
  'm03c_b1.json',
  'm03d_b1.json',
  'm04_b2.json',
  'm04b_b2.json',
  'm04c_b2.json',
  'm04d_b2.json',
  'm05_c1.json',
  'm05b_c1.json',
  'm05c_c1.json',
  'm05d_c1.json',
  'm05e_c1.json',
  'm06_c2.json',
  'm06b_c2.json',
  'm06c_c2.json',
  'm06d_c2.json',
  'm06e_c2.json',
  'm07_tys.json',
  'm07b_tys.json',
  'm07c_tys.json',
];

const CORE_MODULE_FILES = new Set([
  'm01_a1.json',
  'm02_a2.json',
  'm03_b1.json',
  'm04_b2.json',
  'm05_c1.json',
  'm06_c2.json',
  'm07_tys.json',
]);

const EXPANSION_VOCAB_TARGETS = {
  tr_a1_b: 180,
  tr_a1_c: 220,
  tr_a2_b: 240,
  tr_a2_c: 260,
  tr_b1_b: 280,
  tr_b1_c: 320,
  tr_b1_d: 350,
  tr_b2_b: 320,
  tr_b2_c: 380,
  tr_b2_d: 350,
  tr_c1_b: 400,
  tr_c1_c: 450,
  tr_c1_d: 450,
  tr_c1_e: 500,
  tr_c2_b: 500,
  tr_c2_c: 600,
  tr_c2_d: 600,
  tr_c2_e: 800,
  tr_tys_b: 120,
  tr_tys_c: 120,
};

const LEVEL_DIALOGUE_MIN = { A1: 6, A2: 8, B1: 8, B2: 10, C1: 10, C2: 12, TYS: 10 };
const LEVEL_READING_WORDS_MIN = { A1: 80, A2: 120, B1: 200, B2: 300, C1: 450, C2: 600, TYS: 250 };
const LEVEL_FREE_WRITING_MIN_WORDS = { A1: 30, A2: 50, B1: 100, B2: 150, C1: 200, C2: 250, TYS: 125 };

const published = JSON.parse(fs.readFileSync(path.join(contentDir, 'published.json'), 'utf8'));
const learner = JSON.parse(fs.readFileSync(path.join(contentDir, 'learner.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(contentDir, 'catalog.json'), 'utf8'));
const flashcards = JSON.parse(fs.readFileSync(path.join(contentDir, 'flashcards.json'), 'utf8'));
const placement = JSON.parse(fs.readFileSync(path.join(contentDir, 'placement-questions.json'), 'utf8'));
const mediaManifest = JSON.parse(fs.readFileSync(path.join(contentDir, 'media-manifest.json'), 'utf8'));
const editorialStatus = JSON.parse(fs.readFileSync(path.join(contentDir, 'editorial-status.json'), 'utf8'));

// Collect all generated Dart curriculum files (barrel + split parts)
const dartFiles = fs
  .readdirSync(mobileDatasourcesDir)
  .filter((f) => /^turkish_curriculum(_part\d+)?\.g\.dart$/.test(f))
  .sort();
assert(dartFiles.includes('turkish_curriculum.g.dart'), 'Missing mobile/lib/data/datasources/turkish_curriculum.g.dart');
const dartGenAll = dartFiles
  .map((f) => fs.readFileSync(path.join(mobileDatasourcesDir, f), 'utf8'))
  .join('\n');

// G1: Module & lesson counts + prerequisite graph + 47692bb ID preservation
assert(published.course.id === 'course_turkish_01', 'Course ID must be course_turkish_01');
assert(Array.isArray(published.modules) && published.modules.length >= 7, `Expected >= 7 modules, got ${published.modules?.length}`);
assert(Array.isArray(published.skills) && published.skills.length === 6, `Expected 6 skills, got ${published.skills?.length}`);
assert(Array.isArray(published.lessons) && published.lessons.length >= 43, `Expected >= 43 lessons, got ${published.lessons?.length}`);
assert(Array.isArray(published.roadmap) && published.roadmap.length === published.lessons.length, `Roadmap count (${published.roadmap?.length}) !== lessons count (${published.lessons?.length})`);
assert(Array.isArray(placement) && placement.length >= 18, `Expected >= 18 placement questions, got ${placement?.length}`);
assert(Array.isArray(flashcards) && flashcards.length >= 144, `Expected >= 144 flashcards, got ${flashcards?.length}`);
assert(catalog.lessons.length === published.lessons.length, `Catalog lessons count mismatch: ${catalog.lessons.length} vs ${published.lessons.length}`);

// Preserve every ID from baseline commit 47692bb
let baselineLessonIds = new Set();
try {
  const basePub = JSON.parse(
    execFileSync('git', ['show', '47692bb:content/turkish/published.json'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    }),
  );
  const curModIds = new Set(published.modules.map((m) => m.moduleId));
  const curLessonIds = new Set(published.lessons.map((l) => l.id));
  const curNodeIds = new Set(published.roadmap.map((n) => n.id));
  const curCardIds = new Set(flashcards.map((f) => f.card.id));
  const curPlaceIds = new Set(placement.map((q) => q.id));
  const curQIds = new Set();
  for (const l of published.lessons) {
    for (const s of l.steps) if (s.interactiveQuestion?.id) curQIds.add(s.interactiveQuestion.id);
    if (l.reinforcementExercise?.id) curQIds.add(l.reinforcementExercise.id);
  }
  for (const m of basePub.modules ?? []) assert(curModIds.has(m.moduleId), `Baseline 47692bb module ID removed: ${m.moduleId}`);
  for (const l of basePub.lessons ?? []) {
    baselineLessonIds.add(l.id);
    assert(curLessonIds.has(l.id), `Baseline 47692bb lesson ID removed: ${l.id}`);
    for (const s of l.steps ?? []) {
      if (s.interactiveQuestion?.id) assert(curQIds.has(s.interactiveQuestion.id), `Baseline 47692bb question ID removed: ${s.interactiveQuestion.id}`);
    }
    if (l.reinforcementExercise?.id) assert(curQIds.has(l.reinforcementExercise.id), `Baseline 47692bb reinforcement ID removed: ${l.reinforcementExercise.id}`);
  }
  for (const n of basePub.roadmap ?? []) assert(curNodeIds.has(n.id), `Baseline 47692bb roadmap node ID removed: ${n.id}`);
  for (const fc of basePub.flashcards ?? []) assert(curCardIds.has(fc.card.id), `Baseline 47692bb flashcard ID removed: ${fc.card.id}`);
  for (const pq of basePub.placementQuestions ?? []) assert(curPlaceIds.has(pq.id), `Baseline 47692bb placement ID removed: ${pq.id}`);
} catch (err) {
  assert(false, `Could not load 47692bb baseline for ID preservation check: ${err.message}`);
}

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

assert(teachingCount >= 36, `Expected >= 36 teaching lessons, got ${teachingCount}`);
assert(assessmentCount >= 7, `Expected >= 7 assessments, got ${assessmentCount}`);
assert(richTypeCount >= 40, `Expected >= 40 rich non-MCQ interactive questions, got ${richTypeCount}`);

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
assert(!dartGenAll.includes('"provenance"'), 'turkish_curriculum*.g.dart leaked provenance');

// G8: Media asset existence, non-empty size & bundled vs remote-streamed parity
const manifestBundledByFilename = new Map();
for (const img of Object.values(mediaManifest.images ?? {})) {
  manifestBundledByFilename.set(img.filename, img.bundled !== false);
}
for (const aud of Object.values(mediaManifest.audio ?? {})) {
  manifestBundledByFilename.set(aud.filename, aud.bundled !== false);
}
for (const vid of Object.values(mediaManifest.videos ?? {})) {
  manifestBundledByFilename.set(vid.filename, vid.bundled !== false);
  if (vid.captionsFilename) manifestBundledByFilename.set(vid.captionsFilename, vid.bundled !== false);
}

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
let bundledReferencedCount = 0;
let remoteReferencedCount = 0;
for (const rel of referencedPaths) {
  const filename = rel.replace(/^\/lesson-media\/turkish\//, '');
  const webFile = path.join(webMediaDir, filename);
  const flutterFile = path.join(flutterMediaDir, filename);
  const isBundled = manifestBundledByFilename.get(filename) !== false;
  assert(fs.existsSync(webFile), `Missing web media file: ${webFile}`);
  if (fs.existsSync(webFile)) {
    const a = fs.readFileSync(webFile);
    const minBytes = filename.endsWith('.vtt') ? 80 : 1000;
    assert(a.length >= minBytes, `Media file suspiciously tiny (${a.length} bytes): ${filename}`);
    if (isBundled) {
      bundledReferencedCount += 1;
      assert(fs.existsSync(flutterFile), `Missing bundled Flutter media file: ${flutterFile}`);
      if (fs.existsSync(flutterFile)) {
        const b = fs.readFileSync(flutterFile);
        assert(a.equals(b), `Web/Flutter byte mismatch on bundled file ${filename}`);
      }
    } else {
      remoteReferencedCount += 1;
      assert(!fs.existsSync(flutterFile), `Remote-streamed expansion file must not be bundled in Flutter: ${flutterFile}`);
    }
  }
}

assert(Object.keys(mediaManifest.images || {}).length >= 14, 'media-manifest must have >= 14 scene images');
assert(Object.keys(mediaManifest.videos || {}).length >= 7, 'media-manifest must have >= 7 micro-videos');
assert(Object.keys(mediaManifest.audio || {}).length >= 250, `media-manifest must have >= 250 audio files (got ${Object.keys(mediaManifest.audio || {}).length})`);

// G9: Full 180-min TYS Mock structure gate (all mocks with turkishContent.tysExam)
const tysMockLessons = published.lessons.filter((l) => Boolean(l.turkishContent?.tysExam));
assert(tysMockLessons.length >= 1, 'Expected at least 1 TYS Mock lesson');
for (const tysMockLesson of tysMockLessons) {
  const tysMockNode = published.roadmap.find((n) => n.targetLessonId === tysMockLesson.id);
  assert(tysMockLesson.estimatedMinutes === 180, `${tysMockLesson.id} estimatedMinutes must be 180 (got ${tysMockLesson.estimatedMinutes})`);
  assert(tysMockNode?.estimatedMinutes === 180, `${tysMockNode?.id} estimatedMinutes must be 180 (got ${tysMockNode?.estimatedMinutes})`);
  assert(tysMockLesson.turkishContent?.tysExam?.officialFormatDate === '2026-11-23', `${tysMockLesson.id} missing tysExam officialFormatDate 2026-11-23`);
  const mockQs = tysMockLesson.steps.map((s) => s.interactiveQuestion).filter(Boolean);
  const rQs = mockQs.filter((q) => q.skillDomain === 'reading');
  const lQs = mockQs.filter((q) => q.skillDomain === 'listening');
  const wQs = mockQs.filter((q) => q.skillDomain === 'writing');
  const sQs = mockQs.filter((q) => q.skillDomain === 'speaking');
  assert(rQs.length === 40, `${tysMockLesson.id} must have 40 reading questions (got ${rQs.length})`);
  assert(rQs.every((q) => typeof q.contextSnippet === 'string' && q.contextSnippet.trim().length >= 150), `${tysMockLesson.id}: all 40 reading questions must include contextSnippet passage`);
  assert(lQs.length === 30, `${tysMockLesson.id} must have 30 listening questions (got ${lQs.length})`);
  assert(lQs.every((q) => q.media?.kind === 'audio' && q.media?.language === 'tr'), `${tysMockLesson.id}: all 30 listening questions must include Turkish audio media`);
  assert(wQs.length === 2, `${tysMockLesson.id} must have 2 writing tasks (got ${wQs.length})`);
  if (wQs.length === 2) {
    assert(wQs[0].minWords === 125 && wQs[0].points === 10, `${tysMockLesson.id} writing task 1 must require minWords=125 and points=10`);
    assert(wQs[1].minWords === 200 && wQs[1].points === 15, `${tysMockLesson.id} writing task 2 must require minWords=200 and points=15`);
  }
  assert(sQs.length === 8, `${tysMockLesson.id} must have 8 speaking tasks: 1 independent + 7 interactive (got ${sQs.length})`);
  if (sQs.length === 8) {
    assert(sQs[0].points === 10, `${tysMockLesson.id} independent speaking task s0 must have points=10`);
  }
}

// G10: Editorial status integrity gate (AI QA vs Human Review strictly separated)
assert(editorialStatus && typeof editorialStatus.lessons === 'object', 'editorial-status.json missing lessons map');
for (const lesson of published.lessons) {
  const ed = lesson.turkishContent?.editorial;
  assert(Boolean(ed), `${lesson.id}: missing turkishContent.editorial`);
  assert(Boolean(editorialStatus.lessons?.[lesson.id]), `editorial-status.json missing ${lesson.id}`);
  if (ed) {
    assert(ed.aiQaStatus === 'passed', `${lesson.id}: editorial.aiQaStatus must be passed`);
    assert(ed.humanReviewStatus !== 'approved', `${lesson.id}: unreviewed lesson must not be marked humanReviewStatus='approved' without real human sign-off`);
  }
}

// G11: Turkish-only orthography gate across ALL loaded modules + mocks + vocabBanks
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

// G15 & G16: Expansion per-level minimums + Global vocab uniqueness & module target sums
const coreFlashcardFronts = new Set();
const globalNewVocabKeys = new Set();
let expansionModulesLoaded = 0;
let expansionVocabTotal = 0;

for (const modFile of ALL_MODULE_FILES) {
  const full = path.join(contentDir, modFile);
  if (!fs.existsSync(full)) continue;
  const mod = JSON.parse(fs.readFileSync(full, 'utf8'));
  const isCore = CORE_MODULE_FILES.has(modFile);
  let modVocabCount = 0;
  if (!isCore) expansionModulesLoaded += 1;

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
      if (isCore) coreFlashcardFronts.add(trLower(card.front));
    }

    if (!isCore && !baselineLessonIds.has(lesson.id)) {
      const levelKey = mod.moduleId.startsWith('tr_tys') ? 'TYS' : (lesson.cefrLevel || mod.cefrLevel);
      const minDlg = LEVEL_DIALOGUE_MIN[levelKey] ?? 6;
      const minReadWords = LEVEL_READING_WORDS_MIN[levelKey] ?? 80;
      const minFreeWords = LEVEL_FREE_WRITING_MIN_WORDS[levelKey] ?? 30;

      assert(
        lesson.estimatedMinutes >= 18 && lesson.estimatedMinutes <= 40,
        `${lesson.id}: estimatedMinutes must be 18..40 (got ${lesson.estimatedMinutes})`,
      );
      assert(
        (lesson.dialogueLines?.length ?? 0) >= minDlg,
        `${lesson.id}: dialogueLines must be >= ${minDlg} for ${levelKey} (got ${lesson.dialogueLines?.length ?? 0})`,
      );
      const readWords = countWords(lesson.reading?.passageTr);
      assert(
        readWords >= minReadWords,
        `${lesson.id}: reading passage words must be >= ${minReadWords} for ${levelKey} (got ${readWords})`,
      );
      assert(
        (lesson.carousel?.length ?? 0) >= 5,
        `${lesson.id}: expansion lesson requires >= 5 carousel cards (got ${lesson.carousel?.length ?? 0})`,
      );
      assert(Boolean(lesson.listeningQuestion), `${lesson.id}: missing listeningQuestion`);
      assert(
        Array.isArray(lesson.reading?.followUpQuestions) && lesson.reading.followUpQuestions.length >= 2,
        `${lesson.id}: reading.followUpQuestions must have >= 2 MCQs`,
      );
      const fp = lesson.writing?.freePrompt;
      assert(
        fp && fp.questionType === 'writing_prompt' && fp.evaluationMode === 'self_assessed',
        `${lesson.id}: writing.freePrompt must be self_assessed writing_prompt`,
      );
      if (fp) {
        assert(
          typeof fp.minWords === 'number' && fp.minWords >= minFreeWords,
          `${lesson.id}: writing.freePrompt.minWords must be >= ${minFreeWords} (got ${fp.minWords})`,
        );
        assert(
          Array.isArray(fp.rubricCriteria) && fp.rubricCriteria.length >= 3,
          `${lesson.id}: writing.freePrompt must have >= 3 rubricCriteria`,
        );
        checkTurkishOnly(fp.sampleResponse || fp.sampleAnswer, `${lesson.id}.writing.freePrompt.sampleResponse`);
      }
      assert(
        Array.isArray(lesson.falseFriends) && lesson.falseFriends.length >= 1,
        `${lesson.id}: expansion lesson requires >= 1 falseFriends entry`,
      );
      assert(
        Array.isArray(lesson.coversAuditGaps) && lesson.coversAuditGaps.length >= 1,
        `${lesson.id}: expansion lesson requires coversAuditGaps[]`,
      );
      assert(
        Array.isArray(lesson.flashcards) && lesson.flashcards.length === 8,
        `${lesson.id}: expansion lesson must have exactly 8 flashcards (got ${lesson.flashcards?.length ?? 0})`,
      );
      assert(
        Array.isArray(lesson.vocabBank) && lesson.vocabBank.length > 0,
        `${lesson.id}: expansion lesson missing vocabBank[]`,
      );

      const lessonVocabLemmas = new Set();
      for (const item of lesson.vocabBank ?? []) {
        modVocabCount += 1;
        expansionVocabTotal += 1;
        checkTurkishOnly(item.lemma, `${lesson.id}.vocabBank.${item.id}.lemma`);
        checkTurkishOnly(item.exampleTr, `${lesson.id}.vocabBank.${item.id}.exampleTr`);
        const normLemma = trLower(item.lemma);
        const normPos = trLower(item.pos);
        lessonVocabLemmas.add(normLemma);
        assert(
          !coreFlashcardFronts.has(normLemma),
          `${lesson.id}.vocabBank.${item.id}: lemma "${item.lemma}" duplicates an existing core flashcard`,
        );
        const key = `${normLemma}::${normPos}`;
        assert(
          !globalNewVocabKeys.has(key),
          `${lesson.id}.vocabBank.${item.id}: duplicate vocab entry (${item.lemma} / ${item.pos})`,
        );
        globalNewVocabKeys.add(key);
      }
      for (const fc of lesson.flashcards ?? []) {
        assert(
          lessonVocabLemmas.has(trLower(fc.front)),
          `${lesson.id}.flashcard.${fc.id}: front "${fc.front}" must be drawn from lesson vocabBank`,
        );
      }
    }
  }

  if (!isCore && EXPANSION_VOCAB_TARGETS[mod.moduleId] !== undefined) {
    assert(
      modVocabCount === EXPANSION_VOCAB_TARGETS[mod.moduleId],
      `Module ${mod.moduleId} vocabBank sum must be ${EXPANSION_VOCAB_TARGETS[mod.moduleId]} (got ${modVocabCount})`,
    );
  }
}

if (expansionModulesLoaded === Object.keys(EXPANSION_VOCAB_TARGETS).length) {
  assert(expansionVocabTotal === 7440, `Full 20-module expansion vocab total must be 7440 (got ${expansionVocabTotal})`);
}

for (const mockFile of ['tys_mock_full.json', 'tys_mock_02.json', 'tys_mock_03.json']) {
  const full = path.join(contentDir, mockFile);
  if (!fs.existsSync(full)) continue;
  const mockSrc = JSON.parse(fs.readFileSync(full, 'utf8'));
  for (const p of mockSrc.sections?.reading?.passages ?? []) {
    checkTurkishOnly(p.titleTr, `${mockFile}.${p.id}.titleTr`);
    checkTurkishOnly(p.textTr, `${mockFile}.${p.id}.textTr`);
  }
  for (const c of mockSrc.sections?.listening?.clips ?? []) {
    const clipId = c.audioId || c.id;
    checkTurkishOnly(c.titleTr, `${mockFile}.${clipId}.titleTr`);
    for (const [idx, line] of (c.lines ?? []).entries()) {
      checkTurkishOnly(line.tr, `${mockFile}.${clipId}.lines[${idx}].tr`);
    }
  }
  for (const w of mockSrc.sections?.writing?.tasks ?? []) {
    checkTurkishOnly(w.sampleResponse || w.sampleAnswer, `${mockFile}.${w.id}.sampleResponse`);
  }
  if (mockSrc.sections?.speaking?.independent) {
    checkTurkishOnly(mockSrc.sections.speaking.independent.sampleResponse, `${mockFile}.s0.sampleResponse`);
  }
  for (const s of mockSrc.sections?.speaking?.interactive ?? []) {
    checkTurkishOnly(s.sampleResponse, `${mockFile}.${s.id}.sampleResponse`);
  }
}

// G12: Honest-claim gate in compiled learner artifacts
const compiledLearnerSurfaces = [
  ['learner.json', learnerText],
  ['catalog.json', JSON.stringify(catalog)],
  ['turkish_curriculum*.g.dart', dartGenAll],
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
for (const mockFile of ['tys_mock_full.json', 'tys_mock_02.json', 'tys_mock_03.json']) {
  const full = path.join(contentDir, mockFile);
  if (!fs.existsSync(full)) continue;
  const mockSrc = JSON.parse(fs.readFileSync(full, 'utf8'));
  for (const c of mockSrc.sections?.listening?.clips ?? []) {
    const clipId = c.audioId || c.id;
    const expected = sha256Str(
      JSON.stringify(
        (c.lines ?? []).map((l) => ({
          voice: l.voice || 'tr-TR-EmelNeural',
          rate: l.rate || '+0%',
          ...(l.pitch && l.pitch !== '+0Hz' ? { pitch: l.pitch } : {}),
          text: normalizeForTts(l.tr),
        })),
      ),
    );
    const actual = mediaManifest.audio?.[clipId]?.textSha256;
    assert(actual === expected, `Stale or missing textSha256 for TYS mock clip ${clipId}`);
  }
}

// G14: All already-applied v1 & v2 migrations must stay sha256-identical vs Production baseline 47692bb
const FROZEN_MIGRATIONS = [
  'supabase/migrations/20261219120000_turkish_schema_and_rpcs.sql',
  'supabase/migrations/20261219120100_turkish_lessons_part1.sql',
  'supabase/migrations/20261219120200_turkish_lessons_part2.sql',
  'supabase/migrations/20261219120300_turkish_lessons_part3.sql',
  'supabase/migrations/20261219140000_turkish_quality_rpcs.sql',
  'supabase/migrations/20261219140100_turkish_content_v2_part1.sql',
  'supabase/migrations/20261219140101_turkish_content_v2_part2.sql',
  'supabase/migrations/20261219140102_turkish_content_v2_part3.sql',
  'supabase/migrations/20261219140103_turkish_content_v2_part4.sql',
  'supabase/migrations/20261219140104_turkish_content_v2_part5.sql',
];
const sha256Normalized = (buf) =>
  crypto.createHash('sha256').update(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8').digest('hex');
for (const relMig of FROZEN_MIGRATIONS) {
  const fullMig = path.join(root, relMig);
  if (!fs.existsSync(fullMig)) {
    assert(false, `Frozen production migration missing: ${relMig}`);
    continue;
  }
  try {
    const baseBuf = execFileSync('git', ['show', `47692bb:${relMig}`], { cwd: root, maxBuffer: 4 * 1024 * 1024 });
    const curBuf = fs.readFileSync(fullMig);
    assert(sha256Normalized(curBuf) === sha256Normalized(baseBuf), `Frozen production migration modified: ${relMig}`);
  } catch (err) {
    assert(false, `Failed to verify frozen migration ${relMig}: ${err.message}`);
  }
}

// G17: Distractor length balance gate on TYS Mock MCQs & Placement MCQs (correctLen / meanDistractorLen <= 1.3)
const MAX_CORRECT_TO_DISTRACTOR_RATIO = 1.3;
const checkDistractorLengthBalance = (q, contextLabel) => {
  if (!Array.isArray(q?.options) || q.options.length !== 4 || !Number.isInteger(q.correctIndex)) return;
  if (q.correctIndex < 0 || q.correctIndex > 3) return;
  const correctLen = String(q.options[q.correctIndex] ?? '').trim().length;
  const distractorLens = q.options
    .filter((_, idx) => idx !== q.correctIndex)
    .map((opt) => String(opt ?? '').trim().length);
  const meanDistractorLen = distractorLens.reduce((sum, n) => sum + n, 0) / distractorLens.length;
  const ratio = meanDistractorLen > 0 ? correctLen / meanDistractorLen : Infinity;
  assert(
    ratio <= MAX_CORRECT_TO_DISTRACTOR_RATIO,
    `G17 distractor length imbalance on ${contextLabel}/${q.id}: correctLen=${correctLen}, meanDistractorLen=${meanDistractorLen.toFixed(1)}, ratio=${ratio.toFixed(3)} > ${MAX_CORRECT_TO_DISTRACTOR_RATIO}`,
  );
};

for (const tysMockLesson of tysMockLessons) {
  for (const step of tysMockLesson.steps ?? []) {
    if (step.interactiveQuestion) {
      checkDistractorLengthBalance(step.interactiveQuestion, tysMockLesson.id);
    }
  }
  if (tysMockLesson.reinforcementExercise) {
    checkDistractorLengthBalance(tysMockLesson.reinforcementExercise, `${tysMockLesson.id}:reinforcement`);
  }
}

for (const pq of placement) {
  checkDistractorLengthBalance(pq, 'placement');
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
  `[verify-turkish-curriculum] PASSED ALL 17 QA GATES: ${published.modules.length} modules, ${published.lessons.length} lessons (${teachingCount} teaching + ${assessmentCount} assessments), ${seenQIds.size} unique questions (${richTypeCount} rich interactive), ${seenCardIds.size} flashcards, ${expansionVocabTotal} new vocab items, ${placement.length} placement items, ${referencedPaths.size} media assets (${bundledReferencedCount} bundled + ${remoteReferencedCount} remote-streamed).`,
);
