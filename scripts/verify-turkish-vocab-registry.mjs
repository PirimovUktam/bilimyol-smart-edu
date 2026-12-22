import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');
const vocabDir = path.join(contentDir, 'expansion', 'vocab');

const CORE_MODULE_FILES = [
  'm01_a1.json',
  'm02_a2.json',
  'm03_b1.json',
  'm04_b2.json',
  'm05_c1.json',
  'm06_c2.json',
  'm07_tys.json',
];

const EXPANSION_VOCAB_SPECS = {
  tr_a1_b: { cefr: 'A1', total: 180, lessons: 8 },
  tr_a1_c: { cefr: 'A1', total: 220, lessons: 8 },
  tr_a2_b: { cefr: 'A2', total: 240, lessons: 8 },
  tr_a2_c: { cefr: 'A2', total: 260, lessons: 8 },
  tr_b1_b: { cefr: 'B1', total: 280, lessons: 8 },
  tr_b1_c: { cefr: 'B1', total: 320, lessons: 8 },
  tr_b1_d: { cefr: 'B1', total: 350, lessons: 6 },
  tr_b2_b: { cefr: 'B2', total: 320, lessons: 8 },
  tr_b2_c: { cefr: 'B2', total: 380, lessons: 8 },
  tr_b2_d: { cefr: 'B2', total: 350, lessons: 6 },
  tr_c1_b: { cefr: 'C1', total: 400, lessons: 8 },
  tr_c1_c: { cefr: 'C1', total: 450, lessons: 8 },
  tr_c1_d: { cefr: 'C1', total: 450, lessons: 8 },
  tr_c1_e: { cefr: 'C1', total: 500, lessons: 6 },
  tr_c2_b: { cefr: 'C2', total: 500, lessons: 8 },
  tr_c2_c: { cefr: 'C2', total: 600, lessons: 8 },
  tr_c2_d: { cefr: 'C2', total: 600, lessons: 8 },
  tr_c2_e: { cefr: 'C2', total: 800, lessons: 6 },
  tr_tys_b: { cefr: 'C1', total: 120, lessons: 4 },
  tr_tys_c: { cefr: 'C1', total: 120, lessons: 4 },
};

const TURKISH_LOANWORD_ALLOWLIST = /\b(WhatsApp|Wi-Fi|QR|WebVTT|PowerPoint|Excel|Word|PDF|URL|HTTP|HTTPS|API|TYS|CEFR|YEE|TDK|CV|SUV|e-mail|podcast|online|offline|check-in|check-out|selfie|link|app|chat|laptop|software|hardware|feedback|deadline|workshop|freelance|startup|sprint|pitch|marketing|branding|networking|coworking|vlog|blog|hashtag|podcast'i|podcast'ler|QR'lı|Wi-Fi'ye|WhatsApp'tan|WhatsApp'ta|WhatsApp'a|X'te|YouTube|Twitter|Instagram|TikTok|Google|Zoom|Teams|Slack|LinkedIn|Netflix|Spotify|iPhone|Android|Windows|MacBook|iPad|taxi|taksi|faks|ekstra|ekspres|kompleks|maksimum|minimum|oksidasyon|oksijen|röntgen|kilowatt|watt|newtons?)\b/gi;
const FORBIDDEN_TR_CHARS = /[qxwQXWʻ‘’]/;

const trLower = (val) =>
  String(val || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .trim();

const args = process.argv.slice(2);
const modIdx = args.indexOf('--module');
const requestedModule = modIdx >= 0 ? args[modIdx + 1] : null;
const exportIdx = args.indexOf('--export-used');
const exportPath = exportIdx >= 0 ? args[exportIdx + 1] : null;
const strictLemmaOnly = !args.includes('--allow-cross-pos');

const errors = [];
const assert = (cond, msg) => {
  if (!cond) errors.push(msg);
};

// 1. Collect all 139 unique core flashcards
const coreLemmas = new Set();
for (const file of CORE_MODULE_FILES) {
  const full = path.join(contentDir, file);
  if (!fs.existsSync(full)) continue;
  const mod = JSON.parse(fs.readFileSync(full, 'utf8'));
  for (const lesson of mod.lessons ?? []) {
    for (const card of lesson.flashcards ?? []) {
      coreLemmas.add(trLower(card.front));
    }
  }
}

// 2. Scan expansion vocab files in canonical order
const seenIds = new Set();
const seenLemmaPos = new Map();
const seenLemma = new Map();
const moduleStats = {};
let expansionTotal = 0;

for (const moduleId of Object.keys(EXPANSION_VOCAB_SPECS)) {
  const spec = EXPANSION_VOCAB_SPECS[moduleId];
  const filePath = path.join(vocabDir, `${moduleId}.json`);
  if (!fs.existsSync(filePath)) {
    if (requestedModule === moduleId) {
      assert(false, `Missing vocab file for requested module: ${filePath}`);
    }
    continue;
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  assert(raw.moduleId === moduleId, `${moduleId}.json: moduleId mismatch (${raw.moduleId})`);
  const lessonMap = raw.lessons && typeof raw.lessons === 'object' ? raw.lessons : {};
  const lessonIds = Object.keys(lessonMap);
  assert(
    lessonIds.length === spec.lessons,
    `${moduleId}.json: expected ${spec.lessons} lessons, got ${lessonIds.length}`,
  );

  let modCount = 0;
  for (const lessonId of lessonIds) {
    const items = Array.isArray(lessonMap[lessonId]) ? lessonMap[lessonId] : [];
    assert(items.length >= 8, `${moduleId}/${lessonId}: needs >= 8 vocab items (got ${items.length})`);
    for (const item of items) {
      modCount += 1;
      expansionTotal += 1;
      for (const reqKey of ['id', 'lemma', 'pos', 'uz', 'ru', 'exampleTr', 'exampleUz', 'exampleRu', 'topic', 'cefrLevel']) {
        assert(
          typeof item?.[reqKey] === 'string' && item[reqKey].trim().length > 0,
          `${moduleId}/${lessonId}/${item?.id || '?'}: missing or empty "${reqKey}"`,
        );
      }
      if (!item?.id || !item?.lemma || !item?.pos) continue;

      assert(!seenIds.has(item.id), `${moduleId}/${lessonId}: duplicate vocab id "${item.id}"`);
      seenIds.add(item.id);

      const cleanLemma = String(item.lemma).replace(TURKISH_LOANWORD_ALLOWLIST, '');
      const badLemma = cleanLemma.match(FORBIDDEN_TR_CHARS);
      assert(!badLemma, `${moduleId}/${lessonId}/${item.id}: forbidden char "${badLemma?.[0]}" in lemma "${item.lemma}"`);

      const cleanEx = String(item.exampleTr || '').replace(TURKISH_LOANWORD_ALLOWLIST, '');
      const badEx = cleanEx.match(FORBIDDEN_TR_CHARS);
      assert(!badEx, `${moduleId}/${lessonId}/${item.id}: forbidden char "${badEx?.[0]}" in exampleTr "${item.exampleTr}"`);

      const normLemma = trLower(item.lemma);
      const normPos = trLower(item.pos);
      const key = `${normLemma}::${normPos}`;
      const loc = `${moduleId}/${lessonId}/${item.id}`;

      assert(
        !coreLemmas.has(normLemma),
        `${loc}: lemma "${item.lemma}" collides with core flashcard`,
      );
      if (seenLemmaPos.has(key)) {
        assert(false, `${loc}: duplicate (lemma, pos) "${item.lemma}" (${item.pos}) already in ${seenLemmaPos.get(key)}`);
      } else {
        seenLemmaPos.set(key, loc);
      }
      if (strictLemmaOnly && seenLemma.has(normLemma)) {
        assert(false, `${loc}: duplicate lemma "${item.lemma}" already in ${seenLemma.get(normLemma)}`);
      } else if (!seenLemma.has(normLemma)) {
        seenLemma.set(normLemma, loc);
      }
    }
  }

  assert(
    modCount === spec.total,
    `${moduleId}.json: total vocab must be ${spec.total} (got ${modCount})`,
  );
  moduleStats[moduleId] = modCount;
}

if (exportPath) {
  const allUsedLemmas = [...new Set([...coreLemmas, ...seenLemma.keys()])].sort();
  const payload = {
    coreCount: coreLemmas.size,
    expansionCount: expansionTotal,
    loadedModules: Object.keys(moduleStats),
    totalUniqueUsedLemmas: allUsedLemmas.length,
    usedLemmas: allUsedLemmas,
  };
  const resolvedOut = path.isAbsolute(exportPath) ? exportPath : path.join(root, exportPath);
  fs.writeFileSync(resolvedOut, `${JSON.stringify(payload)}\n`, 'utf8');
  console.log(
    `[verify-turkish-vocab-registry] Exported ${allUsedLemmas.length} used lemmas (${coreLemmas.size} core + ${expansionTotal} expansion) -> ${resolvedOut}`,
  );
}

if (errors.length > 0) {
  console.error(`[verify-turkish-vocab-registry] FAILED with ${errors.length} error(s):`);
  for (const err of errors.slice(0, 40)) console.error(`  - ${err}`);
  if (errors.length > 40) console.error(`  ... and ${errors.length - 40} more`);
  process.exit(1);
}

console.log(
  `[verify-turkish-vocab-registry] PASSED: ${Object.keys(moduleStats).length} expansion module(s), ${expansionTotal} expansion vocab items (+ ${coreLemmas.size} core = ${coreLemmas.size + expansionTotal} unique lemmas), 0 collisions.`,
);
