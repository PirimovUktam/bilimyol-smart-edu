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

describe('W6-B1 FIX-P2-21: CI supply-chain & quality hygiene', () => {
  const ci = readRepoFile('.github/workflows/ci.yml');
  const scripts = readPackageScripts();

  it('pins every `uses:` to a 40-char commit SHA annotated with its release tag', () => {
    const uses = [...ci.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/gm)];
    expect(uses.length).toBeGreaterThan(0);
    for (const [, ref, rest] of uses) {
      expect(ref, `unpinned action reference: ${ref}`).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
      expect(rest, `missing "# vX.Y.Z" tag comment for ${ref}`).toMatch(/^\s+#\s*v\d+\.\d+\.\d+\s*$/);
    }
  });

  it('never persists the GITHUB_TOKEN into checkouts (no job pushes)', () => {
    const lines = ci.split(/\r?\n/);
    const checkoutLines = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => /uses:\s*actions\/checkout@/.test(line));
    expect(checkoutLines.length).toBeGreaterThan(0);
    for (const { index } of checkoutLines) {
      const following = lines.slice(index + 1, index + 4).join('\n');
      expect(following, `checkout at line ${index + 1} must set persist-credentials: false`).toMatch(
        /with:\s*\n\s+persist-credentials:\s*false/,
      );
    }
  });

  it('denies lint warnings with react/exhaustive-deps enabled and useAuth split out of AuthContext.tsx', () => {
    expect(scripts.lint).toBe('oxlint --deny-warnings');
    const oxlint = JSON.parse(readRepoFile('.oxlintrc.json')) as { rules: Record<string, unknown> };
    const exhaustive = oxlint.rules['react/exhaustive-deps'];
    expect(Array.isArray(exhaustive) ? exhaustive[0] : exhaustive).toMatch(/^(warn|error)$/);
    const authContext = readRepoFile('src/core/context/AuthContext.tsx');
    expect(authContext).not.toMatch(/export\s+(const|function)\s+useAuth\b/);
    expect(readRepoFile('src/core/context/useAuth.ts')).toMatch(/export const useAuth\b/);
  });

  it('exposes the content validators as npm scripts and runs them in CI', () => {
    expect(scripts['validate:english']).toBe('node scripts/validate-english-curriculum.mjs');
    expect(scripts['validate:curricula']).toBe('node scripts/validate-all-curricula.mjs');
    expect(scripts['verify:english-media']).toBe('python scripts/verify-english-media.py');
    const web = extractJobBlock(ci, 'web');
    for (const script of ['validate:english', 'validate:curricula', 'verify:english-media']) {
      expect(web, `web job must run npm run ${script}`).toContain(`npm run ${script}`);
    }
  });

  it('tracks Web coverage with an enforced floor and Flutter coverage, uploading reports', () => {
    expect(scripts['test:coverage']).toBe('vitest run --coverage');
    const pkg = JSON.parse(readRepoFile('package.json')) as {
      devDependencies: Record<string, string>;
    };
    expect(pkg.devDependencies['@vitest/coverage-v8']).toMatch(/^\d+\.\d+\.\d+$/);
    const viteConfig = readRepoFile('vite.config.ts');
    expect(viteConfig).toMatch(/provider:\s*'v8'/);
    for (const metric of ['lines', 'statements', 'functions', 'branches']) {
      expect(viteConfig).toMatch(new RegExp(`thresholds:[\\s\\S]*${metric}:\\s*\\d+`));
    }
    const web = extractJobBlock(ci, 'web');
    expect(web).toContain('npm run test:coverage');
    expect(web).toMatch(/uses:\s*actions\/upload-artifact@[0-9a-f]{40}[\s\S]*path:\s*coverage\/web/);
    const mobile = extractJobBlock(ci, 'mobile-test');
    expect(mobile).toContain('flutter test --coverage');
    expect(mobile).toMatch(/check-lcov-floor\.mjs\s+coverage\/lcov\.info\s+\d+/);
  });

  it('uploads E2E logs and screenshots only when a web job step fails', () => {
    const web = extractJobBlock(ci, 'web');
    expect(web).toContain('artifacts/e2e');
    expect(web).toMatch(/if:\s*failure\(\)\s*\n\s+uses:\s*actions\/upload-artifact@[0-9a-f]{40}/);
  });
});
