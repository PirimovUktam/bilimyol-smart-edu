#!/usr/bin/env node
// Enforces a minimum line-coverage floor on an LCOV report (used for Flutter
// `flutter test --coverage`, which has no built-in threshold support).
// Usage: node scripts/check-lcov-floor.mjs <path/to/lcov.info> <minLinePercent>
import { readFileSync } from 'node:fs';
import path from 'node:path';

function usageError() {
  console.error('Usage: node scripts/check-lcov-floor.mjs <lcov.info> <minLinePercent 0-100>');
  process.exit(2);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (process.argv.length !== 4) {
  usageError();
}

const [, , lcovPath, minArg] = process.argv;
if (typeof lcovPath !== 'string' || lcovPath.trim() === '' || typeof minArg !== 'string') {
  usageError();
}
if (!/^\d+(?:\.\d+)?$/.test(minArg)) {
  usageError();
}
const [minIntPart, minFracPart = ''] = minArg.split('.');
const minFracScale = 10n ** BigInt(minFracPart.length);
const minScaled = BigInt(minIntPart) * minFracScale + BigInt(minFracPart || '0');
const min = Number(minArg);
if (!Number.isFinite(min) || minScaled < 0n || minScaled > 100n * minFracScale) {
  usageError();
}

const KNOWN_IN_RECORD_PREFIXES = [
  'VER:',
  'FN:',
  'FNL:',
  'FNA:',
  'FNDA:',
  'FNF:',
  'FNH:',
  'BRDA:',
  'BRF:',
  'BRH:',
];

function parseCount(raw, label, lineNumber) {
  if (!/^\d+$/.test(raw)) {
    fail(`Malformed ${label} record at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(raw)}`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) {
    fail(`Invalid ${label} count at line ${lineNumber} in ${lcovPath}: ${raw}`);
  }
  return value;
}

let rawContent;
try {
  rawContent = readFileSync(lcovPath, 'utf8');
} catch (err) {
  const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
  const detail = err instanceof Error ? err.message : String(err);
  fail(`Unable to read LCOV file ${lcovPath}${code ? ` (${code})` : ''}: ${detail}`);
}

const seenFiles = new Set();
let found = 0;
let hit = 0;
let files = 0;
let inRecord = false;
let currentFile = null;
let currentFound = null;
let currentHit = null;
let currentDaLines = new Map();

const lines = rawContent.split(/\r\n|\n|\r/);
for (let i = 0; i < lines.length; i += 1) {
  const line = lines[i].trim();
  if (line === '') continue;
  const lineNumber = i + 1;

  if (line.startsWith('TN:')) {
    if (inRecord) {
      fail(`Unexpected TN: record inside open SF:..end_of_record at line ${lineNumber} in ${lcovPath} (open file: ${currentFile}).`);
    }
  } else if (line.startsWith('SF:')) {
    if (inRecord) {
      fail(`Nested SF: record before end_of_record at line ${lineNumber} in ${lcovPath} (open file: ${currentFile}).`);
    }
    const rawSfPath = lines[i].trimStart().slice(3);
    const sfPath = line.slice(3).trim();
    if (sfPath === '') {
      fail(`Empty SF: path at line ${lineNumber} in ${lcovPath}.`);
    }
    const posixRawPath = sfPath.replace(/\\/g, '/');
    let hasControlChar = false;
    for (let idx = 0; idx < rawSfPath.length; idx += 1) {
      const code = rawSfPath.charCodeAt(idx);
      if (code <= 0x1f || code === 0x7f) {
        hasControlChar = true;
        break;
      }
    }
    const driveMatch = /^[A-Za-z]:/.exec(posixRawPath);
    const drivePrefix = driveMatch ? driveMatch[0].toUpperCase() : '';
    const pathBody = driveMatch ? posixRawPath.slice(2) : posixRawPath;
    if (hasControlChar || pathBody === '' || /(?:^|\/)\.\.?$/.test(pathBody)) {
      fail(
        `Invalid SF: path at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(hasControlChar ? rawSfPath : sfPath)}`,
      );
    }
    const isRooted = pathBody.startsWith('/');
    const normalizedBody = path.posix.normalize(isRooted ? pathBody.replace(/^\/+/, '') : pathBody);
    if (
      normalizedBody === '' ||
      normalizedBody === '.' ||
      normalizedBody === '..' ||
      normalizedBody.startsWith('../') ||
      normalizedBody.endsWith('/')
    ) {
      fail(`Invalid SF: path at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(sfPath)}`);
    }
    const normalizedPath = `${drivePrefix}${isRooted ? '/' : ''}${normalizedBody}`;
    if (seenFiles.has(normalizedPath)) {
      fail(`Duplicate SF: record for ${sfPath} at line ${lineNumber} in ${lcovPath}.`);
    }
    seenFiles.add(normalizedPath);
    inRecord = true;
    currentFile = sfPath;
    currentFound = null;
    currentHit = null;
    currentDaLines = new Map();
  } else if (line.startsWith('DA:')) {
    if (!inRecord) {
      fail(`Orphan DA: record outside SF:..end_of_record at line ${lineNumber} in ${lcovPath}.`);
    }
    const parts = line.slice(3).split(',');
    if (parts.length !== 2 && parts.length !== 3) {
      fail(`Malformed DA: record at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(line)}`);
    }
    if (parts.length === 3 && parts[2].trim() === '') {
      fail(`Malformed DA: checksum at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(line)}`);
    }
    const daLine = parseCount(parts[0], 'DA line', lineNumber);
    if (daLine < 1) {
      fail(`Invalid DA line number at line ${lineNumber} in ${lcovPath}: ${daLine} (expected >= 1).`);
    }
    const daHits = parseCount(parts[1], 'DA hits', lineNumber);
    if (currentDaLines.has(daLine)) {
      const prevHits = currentDaLines.get(daLine);
      if (prevHits !== daHits) {
        fail(
          `Inconsistent duplicate DA: record for line ${daLine} in ${currentFile} at line ${lineNumber} (${prevHits} vs ${daHits}).`,
        );
      }
    } else {
      currentDaLines.set(daLine, daHits);
    }
  } else if (line.startsWith('LF:')) {
    if (!inRecord) {
      fail(`Orphan LF: record outside SF:..end_of_record at line ${lineNumber} in ${lcovPath}.`);
    }
    if (currentFound !== null) {
      fail(`Duplicate LF: record in ${currentFile} at line ${lineNumber} in ${lcovPath}.`);
    }
    currentFound = parseCount(line.slice(3), 'LF', lineNumber);
  } else if (line.startsWith('LH:')) {
    if (!inRecord) {
      fail(`Orphan LH: record outside SF:..end_of_record at line ${lineNumber} in ${lcovPath}.`);
    }
    if (currentHit !== null) {
      fail(`Duplicate LH: record in ${currentFile} at line ${lineNumber} in ${lcovPath}.`);
    }
    currentHit = parseCount(line.slice(3), 'LH', lineNumber);
  } else if (line === 'end_of_record') {
    if (!inRecord) {
      fail(`Orphan end_of_record outside SF:..end_of_record at line ${lineNumber} in ${lcovPath}.`);
    }
    if ((currentFound === null) !== (currentHit === null)) {
      fail(
        `Unpaired LF:/LH: record in ${currentFile} ending at line ${lineNumber} in ${lcovPath} (LF=${currentFound}, LH=${currentHit}).`,
      );
    }
    const daFound = currentDaLines.size;
    let daHit = 0;
    for (const count of currentDaLines.values()) {
      if (count > 0) daHit += 1;
    }

    let recordFound;
    let recordHit;
    if (currentFound !== null && currentHit !== null) {
      if (currentHit > currentFound) {
        fail(
          `Corrupt LCOV record for ${currentFile} ending at line ${lineNumber} in ${lcovPath}: LH (${currentHit}) > LF (${currentFound}).`,
        );
      }
      if (currentFound !== daFound || currentHit !== daHit) {
        fail(
          `Mismatched LF/LH vs DA counts for ${currentFile} ending at line ${lineNumber} in ${lcovPath}: LF=${currentFound}/LH=${currentHit} vs DA found=${daFound}/hit=${daHit}.`,
        );
      }
      recordFound = currentFound;
      recordHit = currentHit;
    } else {
      recordFound = daFound;
      recordHit = daHit;
    }

    const nextFound = found + recordFound;
    const nextHit = hit + recordHit;
    if (!Number.isSafeInteger(nextFound) || !Number.isSafeInteger(nextHit)) {
      fail(`Cumulative line count overflow at ${currentFile} (line ${lineNumber}) in ${lcovPath}.`);
    }
    found = nextFound;
    hit = nextHit;
    files += 1;
    inRecord = false;
    currentFile = null;
    currentFound = null;
    currentHit = null;
    currentDaLines = new Map();
  } else if (KNOWN_IN_RECORD_PREFIXES.some((prefix) => line.startsWith(prefix))) {
    if (!inRecord) {
      fail(`Orphan LCOV record outside SF:..end_of_record at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(line)}`);
    }
  } else {
    fail(`Unrecognized LCOV record at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(line)}`);
  }
}

if (inRecord) {
  fail(`Unclosed LCOV record for ${currentFile} at end of file in ${lcovPath}.`);
}
if (files === 0 || found === 0 || hit > found) {
  fail(`Invalid or empty line records in ${lcovPath} (files=${files}, hit=${hit}, found=${found}).`);
}

const pct = (hit / found) * 100;
const meetsFloor = BigInt(hit) * 100n * minFracScale >= minScaled * BigInt(found);
const summary = `Line coverage: ${pct.toFixed(2)}% (${hit}/${found} lines, ${files} files); floor ${minArg}%`;
if (!Number.isFinite(pct) || !meetsFloor) {
  fail(`FAIL ${summary}`);
}
console.log(`PASS ${summary}`);
