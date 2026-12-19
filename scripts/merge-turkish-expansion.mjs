import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');
const draftsRoot = path.join(contentDir, 'expansion', 'drafts');

const EXPANSION_MODULES = {
  tr_a1_b: {
    outputFile: 'm01b_a1.json',
    cefrLevel: 'A1',
    order: 2,
    expectedLessons: 8,
    title: 'A1.2 · Shaxsiy Ma’lumotlar, Buyruq Mayli, Egalik va Shahar Harakati',
    titleRu: 'A1.2 · Личные данные, повелительное наклонение, притяжательность и городской транспорт',
    description:
      'To‘liq ek-fiil va değil inkori, barcha so‘roq so‘zlari, buyruq mayli, egalik, harakat kelishiklari, kiyim va ob-havo, dorixona hamda A1 mustaqil yozuv.',
    descriptionRu:
      'Полная парадигма ek-fiil и отрицание değil, все вопросительные слова, повелительное наклонение, притяжательные аффиксы, городской транспорт, одежда и погода, аптека и самостоятельное письмо A1.',
    videoAssetId: null,
  },
};

function parseLessonOrder(lessonId) {
  const m = String(lessonId || '').match(/(\d+)$/);
  return m ? Number(m[1]) : 9999;
}

const args = process.argv.slice(2);
const modIdx = args.indexOf('--module');
const requestedModule = modIdx >= 0 ? args[modIdx + 1] : null;

const targets = requestedModule
  ? [requestedModule]
  : Object.keys(EXPANSION_MODULES).filter((id) => fs.existsSync(path.join(draftsRoot, id)));

if (targets.length === 0) {
  console.error('[merge-turkish-expansion] No expansion draft directories found.');
  process.exit(1);
}

for (const moduleId of targets) {
  const meta = EXPANSION_MODULES[moduleId];
  if (!meta) {
    console.error(`[merge-turkish-expansion] Unknown moduleId: ${moduleId}`);
    process.exit(1);
  }
  const dir = path.join(draftsRoot, moduleId);
  if (!fs.existsSync(dir)) {
    console.error(`[merge-turkish-expansion] Missing draft directory: ${dir}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort((a, b) => parseLessonOrder(a.replace(/\.json$/, '')) - parseLessonOrder(b.replace(/\.json$/, '')));

  if (files.length !== meta.expectedLessons) {
    console.error(
      `[merge-turkish-expansion] ${moduleId}: expected ${meta.expectedLessons} draft lesson files, found ${files.length} (${files.join(', ')})`,
    );
    process.exit(1);
  }

  const lessons = files.map((file) => {
    const full = path.join(dir, file);
    const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
    if (!parsed.id || `${parsed.id}.json` !== file) {
      throw new Error(`${moduleId}: filename ${file} does not match lesson.id "${parsed.id}"`);
    }
    return parsed;
  });

  lessons.sort((a, b) => parseLessonOrder(a.id) - parseLessonOrder(b.id));

  const outObj = {
    moduleId,
    cefrLevel: meta.cefrLevel,
    order: meta.order,
    title: meta.title,
    titleRu: meta.titleRu,
    description: meta.description,
    descriptionRu: meta.descriptionRu,
    videoAssetId: meta.videoAssetId,
    provenance: ['BilimYo‘l original content (AI-authored, pending native human review)'],
    lessons,
  };

  const outPath = path.join(contentDir, meta.outputFile);
  fs.writeFileSync(outPath, `${JSON.stringify(outObj, null, 2)}\n`, 'utf8');
  console.log(
    `[merge-turkish-expansion] Merged ${moduleId} -> ${meta.outputFile} (${lessons.length} lessons: ${lessons.map((l) => l.id).join(', ')})`,
  );
}
