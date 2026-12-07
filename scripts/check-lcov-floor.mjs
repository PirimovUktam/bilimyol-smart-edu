#!/usr/bin/env node
// Enforces a minimum line-coverage floor on an LCOV report (used for Flutter
// `flutter test --coverage`, which has no built-in threshold support).
// Usage: node scripts/check-lcov-floor.mjs <path/to/lcov.info> <minLinePercent>
import { readFileSync } from 'node:fs';

const [, , lcovPath, minArg] = process.argv;
const min = Number(minArg);
if (!lcovPath || !Number.isFinite(min) || min < 0 || min > 100) {
  console.error('Usage: node scripts/check-lcov-floor.mjs <lcov.info> <minLinePercent 0-100>');
  process.exit(2);
}

let found = 0;
let hit = 0;
let files = 0;
for (const line of readFileSync(lcovPath, 'utf8').split(/\r?\n/)) {
  if (line.startsWith('SF:')) files += 1;
  else if (line.startsWith('LF:')) found += Number(line.slice(3));
  else if (line.startsWith('LH:')) hit += Number(line.slice(3));
}
if (files === 0 || found === 0) {
  console.error(`No line records found in ${lcovPath}; refusing to report 0% as a pass.`);
  process.exit(1);
}
const pct = (hit / found) * 100;
const summary = `Line coverage: ${pct.toFixed(2)}% (${hit}/${found} lines, ${files} files); floor ${min}%`;
if (pct < min) {
  console.error(`FAIL ${summary}`);
  process.exit(1);
}
console.log(`PASS ${summary}`);
