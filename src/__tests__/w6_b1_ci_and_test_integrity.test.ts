import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(import.meta.dirname, '../..');

function readRepoFile(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

function readPackageScripts(): Record<string, string> {
  const pkg = JSON.parse(readRepoFile('package.json')) as { scripts?: Record<string, string> };
  return pkg.scripts ?? {};
}

/** Returns the YAML block of a top-level job (2-space indented key under `jobs:`). */
function extractJobBlock(ciSource: string, jobName: string): string {
  const lines = ciSource.split(/\r?\n/);
  const start = lines.findIndex((line) => line === `  ${jobName}:`);
  if (start === -1) return '';
  const collected = [lines[start]];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(lines[i]) || /^\S/.test(lines[i])) break;
    collected.push(lines[i]);
  }
  return collected.join('\n');
}

function listEdgeEntryModules(): string[] {
  const dir = path.join(repoRoot, 'supabase/functions/yolchi-tutor');
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.ts') && !name.endsWith('_test.ts'))
    .sort();
}

describe('W6-B1 FIX-P2-06: Edge Function deno check + deno test gate', () => {
  const ci = readRepoFile('.github/workflows/ci.yml');
  const scripts = readPackageScripts();

  it('exposes local npm scripts that run deno check over every non-test yolchi-tutor module and deno test over the folder', () => {
    expect(scripts['check:edge']).toBeDefined();
    expect(scripts['test:edge']).toBeDefined();
    expect(scripts['check:edge']).toMatch(/^deno check\b/);
    for (const entry of listEdgeEntryModules()) {
      expect(scripts['check:edge'], `check:edge must type-check ${entry}`).toContain(
        `supabase/functions/yolchi-tutor/${entry}`,
      );
    }
    expect(scripts['test:edge']).toMatch(/^deno test\b/);
    expect(scripts['test:edge']).toContain('--allow-env');
    expect(scripts['test:edge']).toContain('--allow-read');
    expect(scripts['test:edge']).toContain('supabase/functions/yolchi-tutor/');
  });

  it('runs an edge-functions CI job with a SHA-pinned setup-deno, pinned Deno 2.x, and both npm scripts', () => {
    const job = extractJobBlock(ci, 'edge-functions');
    expect(job, 'ci.yml must define an edge-functions job').not.toBe('');
    expect(job).toMatch(/timeout-minutes:\s*\d+/);
    expect(job).toMatch(/uses:\s*denoland\/setup-deno@[0-9a-f]{40}\s+#\s*v2\.\d+\.\d+/);
    expect(job).toMatch(/deno-version:\s*['"]?2\.\d+\.\d+['"]?/);
    expect(job).toContain('npm run check:edge');
    expect(job).toContain('npm run test:edge');
  });
});
