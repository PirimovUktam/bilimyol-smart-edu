import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');

const args = process.argv.slice(2);
const modIdx = args.indexOf('--module');
const fileIdx = args.indexOf('--file');
const assessmentsMode = args.includes('--assessments');

if (!assessmentsMode && (modIdx < 0 || fileIdx < 0 || !args[modIdx + 1] || !args[fileIdx + 1])) {
  console.error(
    'Usage: node scripts/sync-turkish-editorial.mjs --module <moduleId> --file <mXX_yy.json> | --assessments',
  );
  process.exit(1);
}

const edPath = path.join(contentDir, 'editorial-status.json');
const csvPath = path.join(contentDir, 'review', 'expert-review-sheet.csv');

/** RFC-4180 CSV single-line parser supporting quoted commas and escaped "" quotes. */
function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function csvCell(val) {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const moduleId = assessmentsMode ? 'assessments_upgrade' : args[modIdx + 1];
const auditPath = path.join(contentDir, 'review', `ai-audit-${moduleId}.json`);
const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
const ed = JSON.parse(fs.readFileSync(edPath, 'utf8'));

if (!ed.lessons || typeof ed.lessons !== 'object') {
  ed.lessons = {};
}

const syncTargets = [];
if (assessmentsMode) {
  const assessments = JSON.parse(fs.readFileSync(path.join(contentDir, 'assessments.json'), 'utf8'));
  for (const cp of assessments.moduleCheckpoints ?? []) {
    if (audit.lessons?.[cp.id]) {
      syncTargets.push({ id: cp.id, cefrLevel: cp.cefrLevel || 'A1', title: cp.title });
    }
  }
  if (typeof audit.placementFindingsFixed === 'number') {
    ed.placementAiFindingsFixed = Math.max(ed.placementAiFindingsFixed || 0, audit.placementFindingsFixed);
  }
} else {
  const moduleFile = args[fileIdx + 1];
  const modPath = path.join(contentDir, moduleFile);
  const mod = JSON.parse(fs.readFileSync(modPath, 'utf8'));
  for (const lesson of mod.lessons ?? []) {
    syncTargets.push({
      id: lesson.id,
      cefrLevel: lesson.cefrLevel || mod.cefrLevel || 'A1',
      title: lesson.title,
    });
  }
  if (mod.mockFile) {
    const mockPath = path.join(contentDir, mod.mockFile);
    if (fs.existsSync(mockPath)) {
      const mockObj = JSON.parse(fs.readFileSync(mockPath, 'utf8'));
      syncTargets.push({
        id: mockObj.id,
        cefrLevel: mockObj.cefrLevel || 'C1',
        title: mockObj.title,
      });
    }
  }
}

for (const target of syncTargets) {
  const rec = audit.lessons?.[target.id];
  if (!rec) throw new Error(`Missing audit entry for ${target.id} in ${auditPath}`);

  const existing = ed.lessons[target.id];
  const hasRealHumanApproval =
    existing?.humanReviewStatus === 'approved' &&
    typeof existing.humanReviewer === 'string' &&
    existing.humanReviewer.trim().length > 0 &&
    typeof existing.humanReviewedAt === 'string' &&
    existing.humanReviewedAt.trim().length > 0;

  const baseFindings = assessmentsMode && existing?.aiFindingsFixed ? existing.aiFindingsFixed : 0;
  const newFindings = Number.isInteger(rec.findingsFixed) ? rec.findingsFixed : 0;

  ed.lessons[target.id] = {
    aiQaStatus: rec.aiQaStatus === 'passed' ? 'passed' : 'pending',
    aiQaVersion: audit.aiQaVersion || 'turkish-expansion-ai-qa-2026-12-20',
    aiFindingsFixed: assessmentsMode ? Math.max(baseFindings, newFindings) : newFindings,
    humanReviewStatus: hasRealHumanApproval ? 'approved' : 'pending',
    humanReviewer: hasRealHumanApproval ? existing.humanReviewer.trim() : null,
    humanReviewedAt: hasRealHumanApproval ? existing.humanReviewedAt.trim() : null,
  };
}

const allEntries = Object.values(ed.lessons);
ed.totalLessons = allEntries.length;
ed.humanApprovedCount = allEntries.filter((x) => x.humanReviewStatus === 'approved').length;
ed.humanPendingCount = allEntries.filter((x) => x.humanReviewStatus !== 'approved').length;
ed.totalAiFindingsFixed =
  allEntries.reduce((sum, x) => sum + (x.aiFindingsFixed || 0), 0) +
  (ed.placementAiFindingsFixed || 0) +
  (ed.moduleMetaAiFindingsFixed || 0);
fs.writeFileSync(edPath, `${JSON.stringify(ed, null, 2)}\n`, 'utf8');

// Idempotent RFC-4180 CSV sync: update existing rows in-place, append missing rows, preserve real human sign-offs.
const rawCsv = fs.readFileSync(csvPath, 'utf8');
const rawLines = rawCsv.trimEnd().split(/\r?\n/);
const header = rawLines[0] || 'lessonId,cefrLevel,title,aiFindingsFixed,humanReviewStatus,reviewer,reviewedAt,notes';
const rows = rawLines
  .slice(1)
  .filter((ln) => ln.trim().length > 0)
  .map((ln) => {
    const cols = parseCsvLine(ln);
    while (cols.length < 8) cols.push('');
    return cols.slice(0, 8);
  });
const rowIndexByLessonId = new Map(rows.map((cols, idx) => [cols[0], idx]));

for (const target of syncTargets) {
  const syncedEntry = ed.lessons[target.id];
  const findingsFixed = String(syncedEntry.aiFindingsFixed || 0);
  const existingIdx = rowIndexByLessonId.get(target.id);

  if (existingIdx !== undefined) {
    const existingRow = rows[existingIdx];
    const hasRealApproval =
      existingRow[4] === 'approved' &&
      existingRow[5].trim().length > 0 &&
      existingRow[6].trim().length > 0;
    rows[existingIdx] = [
      target.id,
      target.cefrLevel,
      target.title,
      findingsFixed,
      hasRealApproval ? 'approved' : 'pending',
      hasRealApproval ? existingRow[5].trim() : '',
      hasRealApproval ? existingRow[6].trim() : '',
      existingRow[7] ?? '',
    ];
  } else {
    rowIndexByLessonId.set(target.id, rows.length);
    rows.push([target.id, target.cefrLevel, target.title, findingsFixed, 'pending', '', '', '']);
  }
}

const outLines = [header, ...rows.map((cols) => cols.map(csvCell).join(','))];
fs.writeFileSync(csvPath, `${outLines.join('\n')}\n`, 'utf8');

console.log(
  JSON.stringify({
    moduleId,
    syncedCount: syncTargets.length,
    totalLessons: ed.totalLessons,
    humanApprovedCount: ed.humanApprovedCount,
    humanPendingCount: ed.humanPendingCount,
    totalAiFindingsFixed: ed.totalAiFindingsFixed,
    csvRows: rows.length,
  }),
);
