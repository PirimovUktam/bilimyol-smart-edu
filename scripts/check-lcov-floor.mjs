#!/usr/bin/env node
// Enforces a minimum line-coverage floor on an LCOV report (used for Flutter
// `flutter test --coverage`, which has no built-in threshold support).
// Usage: node scripts/check-lcov-floor.mjs <path/to/lcov.info> <minLinePercent>
import { readFileSync } from 'node:fs';

const [, , lcovPath, minArg] = process.argv;
const trimmedMin = typeof minArg === 'string' ? minArg.trim() : '';
const min = trimmedMin === '' ? Number.NaN : Number(trimmedMin);
if (!lcovPath || !Number.isFinite(min) || min < 0 || min > 100) {
  console.error('Usage: node scripts/check-lcov-floor.mjs <lcov.info> <minLinePercent 0-100>');
  process.exit(2);
}

function parseCount(raw, label, lineNumber) {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    console.error(`Malformed ${label} record at line ${lineNumber} in ${lcovPath}: ${JSON.stringify(raw)}`);
    process.exit(1);
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 0) {
    console.error(`Invalid ${label} count at line ${lineNumber} in ${lcovPath}: ${trimmed}`);
    process.exit(1);
  }
  return value;
}

let found = 0;
let hit = 0;
let files = 0;
let currentFound = null;
let currentHit = null;
const lines = readFileSync(lcovPath, 'utf8').split(/\r?\n/);
for (let i = 0; i < lines.length; i += 1) {
  const line = lines[i];
  const lineNumber = i + 1;
  if (line.startsWith('SF:')) {
    files += 1;
    currentFound = null;
    currentHit = null;
  } else if (line.startsWith('LF:')) {
    currentFound = parseCount(line.slice(3), 'LF', lineNumber);
    found += currentFound;
  } else if (line.startsWith('LH:')) {
    currentHit = parseCount(line.slice(3), 'LH', lineNumber);
    hit += currentHit;
  } else if (line === 'end_of_record' && currentFound !== null && currentHit !== null && currentHit > currentFound) {
    console.error(`Corrupt LCOV record ending at line ${lineNumber} in ${lcovPath}: LH (${currentHit}) > LF (${currentFound})`);
    process.exit(1);
  }
}
if (files === 0 || found === 0 || hit > found) {
  console.error(`Invalid or empty line records in ${lcovPath} (files=${files}, hit=${hit}, found=${found}).`);
  process.exit(1);
}
const pct = (hit / found) * 100;
const summary = `Line coverage: ${pct.toFixed(2)}% (${hit}/${found} lines, ${files} files); floor ${min}%`;
if (!Number.isFinite(pct) || pct < min) {
  console.error(`FAIL ${summary}`);
  process.exit(1);
}
console.log(`PASS ${summary}`);
