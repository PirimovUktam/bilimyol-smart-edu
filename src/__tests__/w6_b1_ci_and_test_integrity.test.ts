import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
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

  // NOTE: Do NOT add upload-artifact to mobile-test; W0B4ReleasePipelineAndSecurity.test.ts:62
  // intentionally forbids upload-artifact in the secret-free mobile-test job.
  it('enforces Web coverage floor (uploading Web reports) and Flutter LCOV floor (without mobile-test artifact upload)', () => {
    expect(scripts['test:coverage']).toBe('vitest run --coverage');
    const pkg = JSON.parse(readRepoFile('package.json')) as {
      devDependencies: Record<string, string>;
    };
    expect(pkg.devDependencies['@vitest/coverage-v8']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.devDependencies.vitest).toBe(pkg.devDependencies['@vitest/coverage-v8']);
    const viteConfig = readRepoFile('vite.config.ts');
    expect(viteConfig).toMatch(/provider:\s*'v8'/);
    expect(viteConfig).toContain("'src/**/*.spec.{ts,tsx}'");
    for (const metric of ['lines', 'statements', 'functions', 'branches']) {
      expect(viteConfig).toMatch(new RegExp(`thresholds:[\\s\\S]*${metric}:\\s*\\d+`));
    }
    const web = extractJobBlock(ci, 'web');
    expect(web).toContain('npm run test:coverage');
    expect(web).toMatch(/uses:\s*actions\/upload-artifact@[0-9a-f]{40}[\s\S]*path:\s*coverage\/web/);
    const mobile = extractJobBlock(ci, 'mobile-test');
    expect(mobile).toContain('flutter test --coverage');
    expect(mobile).toMatch(/check-lcov-floor\.mjs\s+coverage\/lcov\.info\s+\d+/);
    expect(mobile).not.toContain('upload-artifact');
  });

  it('runs a fast workflow-lint CI job with SHA-256-verified actionlint v1.7.12', () => {
    const lintJob = extractJobBlock(ci, 'workflow-lint');
    expect(lintJob, 'ci.yml must define a workflow-lint job').not.toBe('');
    expect(lintJob).toMatch(/timeout-minutes:\s*5\b/);
    expect(lintJob).toContain('1.7.12');
    expect(lintJob).toContain('8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8');
    expect(lintJob).toContain('sha256sum -c');
    expect(lintJob).toContain('./actionlint .github/workflows/ci.yml');
  });

  it('uploads E2E logs and screenshots only when a web job step fails', () => {
    const web = extractJobBlock(ci, 'web');
    expect(web).toContain('artifacts/e2e');
    expect(web).toMatch(/if:\s*failure\(\)\s*\n\s+uses:\s*actions\/upload-artifact@[0-9a-f]{40}/);
  });
});

describe('W6-B1 FIX-P1-43: Test & CI blind-spot elimination', () => {
  const ci = readRepoFile('.github/workflows/ci.yml');
  const scripts = readPackageScripts();

  it('includes all src/__tests__, src/**/*.test.{ts,tsx}, and src/**/*.spec.{ts,tsx} files in tsconfig.test.json with empty exclude', () => {
    const tsconfig = JSON.parse(readRepoFile('tsconfig.test.json')) as {
      include?: string[];
      exclude?: string[];
    };
    expect(tsconfig.include).toEqual(
      expect.arrayContaining([
        'src/__tests__/**/*.ts',
        'src/__tests__/**/*.tsx',
        'src/**/*.test.ts',
        'src/**/*.test.tsx',
        'src/**/*.spec.ts',
        'src/**/*.spec.tsx',
      ]),
    );
    expect(tsconfig.exclude ?? []).toEqual([]);
  });

  it('wires previously orphaned Playwright E2E scripts into package.json and CI web job', () => {
    const expectedScripts = [
      'tests/e2e/english-starter.mjs',
      'tests/e2e/run-auth-form-regression.mjs',
      'tests/e2e/english-suite/run.mjs',
      'tests/e2e/w5-b3-demo-production-isolation.mjs',
    ];
    const allScriptText = Object.values(scripts).join('\n');
    for (const file of expectedScripts) {
      expect(allScriptText, `${file} must be wired into package.json`).toContain(file);
    }
    const web = extractJobBlock(ci, 'web');
    expect(web).toContain('npm run test:e2e');
    for (const npmCmd of [
      'test:e2e:english-starter',
      'test:e2e:auth-forms',
      'test:e2e:english-suite',
      'test:e2e:demo-isolation',
    ]) {
      expect(scripts[npmCmd], `missing npm script ${npmCmd}`).toBeDefined();
      expect(web, `web job must run ${npmCmd}`).toContain(npmCmd);
    }
  });

  it('hardens supabase-journey with vite build + direct preview, loopback guards, masked admin creds, failure uploads, and required Flutter integration test', () => {
    const job = extractJobBlock(ci, 'supabase-journey');
    expect(job).not.toContain('npm run dev');
    expect(job).toContain('npm run build');
    expect(job).toContain('./node_modules/.bin/vite preview');
    expect(job).toContain('wait "$app_pid"');
    expect(job).not.toMatch(/export\s+E2E_\w+="\$\(/);
    expect(job).toContain('::add-mask::$admin_password');
    expect(job).toContain('--data-binary @-');
    expect(job).not.toContain('export E2E_ADMIN_PASSWORD=');
    expect(job).not.toContain('export E2E_ADMIN_EMAIL=');
    expect(job).toContain('promote_user_to_admin');
    expect(job).toContain('E2E_ADMIN_EMAIL');
    expect(job).toContain('E2E_ADMIN_PASSWORD');
    expect(job).toContain('E2E_REQUIRE_ADMIN=true');
    expect(job).toContain('BILIMYOL_REQUIRE_LOCAL_INTEGRATION=true');
    expect(job).toContain('local_supabase_test.dart');
    expect(job).toMatch(/if:\s*failure\(\)\s*\n\s+uses:\s*actions\/upload-artifact@[0-9a-f]{40}/);

    const supabaseE2e = readRepoFile('tests/e2e/supabase.mjs');
    expect(supabaseE2e).toContain('CEFR daraja:');
    expect(supabaseE2e).toContain('q_lesson_eng_starter_quiz');
    expect(supabaseE2e).toContain('unexpectedFailedRequests');
    expect(supabaseE2e).toContain('E2E_REQUIRE_ADMIN');
    expect(supabaseE2e).toContain("response.request().method() === 'POST'");
    expect(supabaseE2e).toContain('status === 503');
    expect(supabaseE2e).toContain('sb_secret_');
    expect(supabaseE2e).toContain('service_role');
    expect(supabaseE2e).toContain("click('Darslar', main)");
    expect(supabaseE2e).toContain("click('Test Savollari', main)");
    expect(supabaseE2e).not.toContain('Darsliklar (');
    expect(supabaseE2e).not.toContain('Test Banki (');
    expect(job).toContain('hostaddr');
    expect(job).toContain('${E2E_SUPABASE_URL%/}/auth/v1/signup');
    expect(supabaseE2e).toContain('Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.');
    expect(supabaseE2e).not.toContain("getByText('To‘g‘ri javob: 7'");
    expect(supabaseE2e).toContain('#<redacted>');
    expect(supabaseE2e).toContain('$1<redacted>@');

    const badKeyProbe = spawnSync(process.execPath, [path.join(repoRoot, 'tests/e2e/supabase.mjs')], {
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH,
        E2E_APP_URL: 'http://127.0.0.1:3000',
        E2E_SUPABASE_URL: 'http://127.0.0.1:54321',
        E2E_MAIL_URL: 'http://127.0.0.1:54324',
        E2E_SUPABASE_ANON_KEY: 'sb_service_role_key',
      },
    });
    expect(badKeyProbe.status).toBe(1);
    expect(badKeyProbe.stderr).toContain('service_role');
  });

  it('replaces tautological cases in the three Stage 8 audit test files', () => {
    const geminiAudit = readRepoFile('src/__tests__/ProductionGeminiEdgeFunctionAudit.test.ts');
    expect(geminiAudit).not.toContain("const defaultModel = 'gemini-3.6-flash'");
    expect(geminiAudit).not.toContain('Client Sanitization Simulation');
    expect(geminiAudit).toContain('stripAnswerKeys');
    expect(readRepoFile('supabase/functions/yolchi-tutor/w6_b1_audit_real_invocations_test.ts')).toContain(
      'handleTutorRequest',
    );
    const authAudit = readRepoFile('src/__tests__/ProductionAuthEnvRegression.test.ts');
    expect(authAudit).toContain('AppRouter');
    expect(authAudit).toContain('AuthProvider');
  });

  it('never passes psql :variable interpolation inside -c/--command strings in ci.yml', () => {
    const job = extractJobBlock(ci, 'supabase-journey').replace(/\\\r?\n\s*/g, ' ');
    // PostgreSQL psql does not interpolate :'var' inside -c "..." strings; SQL must be fed via stdin.
    const psqlLines = job.split(/\r?\n/).filter((line) => /\bpsql\b/.test(line));
    expect(psqlLines.length).toBeGreaterThan(0);
    for (const line of psqlLines) {
      if (/(?:^|\s)(?:-[A-Za-z]*c\b|--command\b)/.test(line)) {
        expect(line, `psql -c does not interpolate :var: ${line}`).not.toMatch(/:'[A-Za-z_]\w*'/);
      }
    }
    expect(job).toMatch(/\bpsql\b[^\n]*(?:<<<|<<-?'?\w+'?)/);
  });

  it('guards supabase.mjs against lazy ProductTour hydration and async retry-response races', () => {
    const supabaseE2e = readRepoFile('tests/e2e/supabase.mjs');
    // signup() must wait for either the tour skip button or the register button before inspecting visibility.
    expect(supabaseE2e).toMatch(/Promise\.race\(\[[\s\S]*skipTourBtn[\s\S]*\]\)/);
    // Retrying yolchi-tutor inside allowExpectedBackendFailure must await the HTTP response before exiting the scope.
    expect(supabaseE2e).toMatch(/allowExpectedBackendFailure[\s\S]*waitForResponse[\s\S]*Qayta urinish/);
    // Switching to admin must clear both localStorage and sessionStorage.
    expect(supabaseE2e).toContain('sessionStorage.clear()');
  });
});

describe('W6-B1 FIX-P2-21: scripts/check-lcov-floor.mjs fails closed on invalid inputs', () => {
  const scriptPath = path.join(repoRoot, 'scripts/check-lcov-floor.mjs');

  function runFloor(lcovContent: string, minArg: string) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimyol-lcov-'));
    const file = path.join(dir, 'lcov.info');
    fs.writeFileSync(file, lcovContent, 'utf8');
    try {
      return spawnSync(process.execPath, [scriptPath, file, minArg], { encoding: 'utf8' });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  function makeRecord(file: string, totalLines: number, hitLines: number, includeSummary = true): string {
    const da = Array.from({ length: totalLines }, (_, idx) => `DA:${idx + 1},${idx < hitLines ? 1 : 0}`);
    const summary = includeSummary ? [`LF:${totalLines}`, `LH:${hitLines}`] : [];
    return [`SF:${file}`, ...da, ...summary, 'end_of_record', ''].join('\n');
  }

  it('passes valid matching DA+LF/LH, DA-only, DA+checksum, identical deduplicated DA, empty LF:0/LH:0, and exact decimal boundaries', () => {
    expect(runFloor(makeRecord('a.dart', 100, 87), '87').status).toBe(0);
    expect(runFloor(makeRecord('a.dart', 100, 86), '87').status).toBe(1);
    // Exact BigInt comparison avoids IEEE-754 false failures such as (29 / 100) * 100 === 28.999999999999996.
    expect(runFloor(makeRecord('a.dart', 100, 29), '29').status).toBe(0);
    expect(runFloor(makeRecord('a.dart', 100, 57), '57').status).toBe(0);
    expect(runFloor(makeRecord('a.dart', 100, 58), '58').status).toBe(0);
    expect(runFloor(makeRecord('a.dart', 100, 28), '29').status).toBe(1);
    expect(runFloor('TN:suite\nSF:empty.dart\nLF:0\nLH:0\nend_of_record\n' + makeRecord('a.dart', 4, 4), '100').status).toBe(0);
    expect(runFloor('SF:a.dart\nDA:1,2\nDA:2,0\nDA:3,1\nDA:4,5,deadbeef\nend_of_record\n', '75').status).toBe(0);
    expect(runFloor('SF:a.dart\nDA:1,2\nDA:2,0\nDA:3,1\nDA:4,5\nend_of_record\n', '75.1').status).toBe(1);
    expect(runFloor('SF:a.dart\nDA:1,1\nDA:2,0\nLF:2\nLH:1\nend_of_record\n', '50').status).toBe(0);
    expect(runFloor('SF:a.dart\nDA:1,1\nDA:1,1\nLF:1\nLH:1\nend_of_record\n', '100').status).toBe(0);
  });

  it('rejects bad argv arity, non-decimal floor args, and missing/unreadable files cleanly without stack traces', () => {
    expect(spawnSync(process.execPath, [scriptPath], { encoding: 'utf8' }).status).toBe(2);
    expect(spawnSync(process.execPath, [scriptPath, 'a.info'], { encoding: 'utf8' }).status).toBe(2);
    expect(spawnSync(process.execPath, [scriptPath, 'a.info', '87', 'extra'], { encoding: 'utf8' }).status).toBe(2);

    for (const badFloor of [
      '',
      '   ',
      '0x50',
      '1e1',
      '+87',
      '-1',
      '101',
      '100.00000000000000001',
      'NaN',
      'Infinity',
      '87.',
      '.5',
      ' 87',
    ]) {
      expect(
        runFloor(makeRecord('a.dart', 1, 1), badFloor).status,
        `expected exit 2 for floor ${JSON.stringify(badFloor)}`,
      ).toBe(2);
    }

    const missingPath = path.join(os.tmpdir(), `bilimyol-missing-${Date.now()}.info`);
    const missing = spawnSync(process.execPath, [scriptPath, missingPath, '87'], { encoding: 'utf8' });
    expect(missing.status).toBe(1);
    expect(missing.stderr).not.toContain('at Object.');
    expect(missing.stderr).not.toContain('node:fs');
  });

  it('fails closed on all malformed and bypass LCOV record structures', () => {
    const cases: Array<[string, string]> = [
      ['empty file', ''],
      ['ghost LF/LH without DA lines inflating 0% file', 'SF:real.dart\nDA:1,0\nDA:2,0\nLF:2\nLH:0\nend_of_record\nSF:ghost.dart\nLF:100\nLH:100\nend_of_record\n'],
      ['LF/LH without DA lines standalone', 'SF:a.dart\nLF:100\nLH:100\nend_of_record\n'],
      ['NaN LF', 'SF:a.dart\nDA:1,1\nLF:abc\nLH:1\nend_of_record\n'],
      ['NaN LH', 'SF:a.dart\nDA:1,1\nLF:1\nLH:xyz\nend_of_record\n'],
      ['negative counts', 'SF:a.dart\nLF:-10\nLH:-10\nend_of_record\n'],
      ['decimal LF', 'SF:a.dart\nDA:1,1\nLF:1.5\nLH:1\nend_of_record\n'],
      ['space after LF colon', 'SF:a.dart\nDA:1,1\nLF: 1\nLH:1\nend_of_record\n'],
      ['unsafe integer LF', 'SF:a.dart\nLF:9007199254740992\nLH:1\nend_of_record\n'],
      ['per-record LH > LF', 'SF:a.dart\nDA:1,1\nLF:1\nLH:2\nend_of_record\n'],
      ['per-record LH > LF hidden by second file', 'SF:a.dart\nDA:1,1\nLF:1\nLH:2\nend_of_record\n' + makeRecord('b.dart', 10, 10)],
      ['leading whitespace hiding LF/LH/end_of_record', 'SF:a.dart\n  DA:1,0  \n  LF:1  \n  LH:0  \n  end_of_record  \n'],
      ['leading whitespace hiding LH > LF', 'SF:a.dart\nDA:1,1\nLF:1\n  LH:2  \n  end_of_record  \n'],
      ['empty SF path', 'SF:\nDA:1,1\nLF:1\nLH:1\nend_of_record\n'],
      ['whitespace SF path', 'SF:   \nDA:1,1\nLF:1\nLH:1\nend_of_record\n'],
      ['dot SF path', 'SF:./\nDA:1,1\nLF:1\nLH:1\nend_of_record\n'],
      ['bare dot SF path', 'SF:.\nDA:1,1\nLF:1\nLH:1\nend_of_record\n'],
      ['directory SF path', 'SF:lib/\nDA:1,1\nLF:1\nLH:1\nend_of_record\n'],
      ['duplicate SF path', makeRecord('a.dart', 1, 1) + makeRecord('a.dart', 1, 1)],
      ['duplicate SF slash variant', makeRecord('lib/a.dart', 1, 1) + makeRecord('lib\\a.dart', 1, 1)],
      ['duplicate SF via ./ prefix', makeRecord('lib/a.dart', 1, 1) + makeRecord('./lib/a.dart', 1, 1)],
      ['duplicate SF via double slash //', makeRecord('lib/a.dart', 1, 1) + makeRecord('lib//a.dart', 1, 1)],
      ['duplicate SF via dot-dot x/../', makeRecord('lib/a.dart', 1, 1) + makeRecord('lib/x/../a.dart', 1, 1)],
      ['standalone CR smuggling DA inside TN', 'SF:lib/a.dart\nTN:foo\rDA:2,0\nDA:1,1\nLF:1\nLH:1\nend_of_record\n'],
      ['TN inside open SF record', 'SF:lib/a.dart\nTN:bad\nDA:1,1\nLF:1\nLH:1\nend_of_record\n'],
      ['spaced directive DA :2,0', 'SF:lib/a.dart\nDA:1,1\nDA :2,0\nLF:1\nLH:1\nend_of_record\n'],
      ['orphan FN outside record', 'FN:1,main\n' + makeRecord('a.dart', 1, 1)],
      ['unrecognized trailing directive', 'SF:a.dart\nDA:1,1\nLF:1\nLH:1\nend_of_record trailing\n'],
      ['nested SF before end_of_record', 'SF:a.dart\nDA:1,1\nLF:1\nLH:1\n' + makeRecord('b.dart', 1, 1)],
      ['unclosed trailing record', 'SF:a.dart\nDA:1,1\nLF:1\nLH:1\n'],
      ['orphan LF outside record', 'LF:1\nLH:1\n' + makeRecord('a.dart', 1, 1)],
      ['orphan LH outside record', 'LH:1\n' + makeRecord('a.dart', 1, 1)],
      ['orphan DA outside record', 'DA:1,1\n' + makeRecord('a.dart', 1, 1)],
      ['orphan end_of_record', 'end_of_record\n' + makeRecord('a.dart', 1, 1)],
      ['duplicate LF inside record', 'SF:a.dart\nDA:1,1\nLF:1\nLF:1\nLH:1\nend_of_record\n'],
      ['duplicate LH inside record', 'SF:a.dart\nDA:1,1\nLF:1\nLH:1\nLH:1\nend_of_record\n'],
      ['unpaired LF without LH', 'SF:a.dart\nDA:1,1\nLF:1\nend_of_record\n'],
      ['unpaired LH without LF', 'SF:a.dart\nDA:1,1\nLH:1\nend_of_record\n'],
      ['cumulative overflow past MAX_SAFE_INTEGER', 'SF:a.dart\nLF:9007199254740991\nLH:9007199254740991\nend_of_record\nSF:b.dart\nLF:1\nLH:1\nend_of_record\n'],
      ['malformed DA missing hits', 'SF:a.dart\nDA:1\nend_of_record\n'],
      ['malformed DA trailing comma', 'SF:a.dart\nDA:1,1,\nend_of_record\n'],
      ['negative DA line', 'SF:a.dart\nDA:-1,1\nend_of_record\n'],
      ['negative DA hits', 'SF:a.dart\nDA:1,-1\nend_of_record\n'],
      ['unsafe DA hits', 'SF:a.dart\nDA:1,9007199254740992\nend_of_record\n'],
      ['inconsistent duplicate DA', 'SF:a.dart\nDA:1,0\nDA:1,1\nend_of_record\n'],
      ['padded duplicate DA mismatching LF/LH', 'SF:a.dart\nDA:1,1\nDA:1,1\nLF:2\nLH:2\nend_of_record\n'],
      ['DA vs LF/LH hit mismatch', 'SF:a.dart\nDA:1,0\nDA:2,0\nLF:2\nLH:2\nend_of_record\n'],
      ['DA vs LF/LH found mismatch', 'SF:a.dart\nDA:1,1\nLF:10\nLH:10\nend_of_record\n'],
      ['DA present with zeroed LF/LH', 'SF:a.dart\nDA:1,1\nLF:0\nLH:0\nend_of_record\n'],
    ];
    for (const [label, content] of cases) {
      expect(runFloor(content, '87').status, `expected exit 1 for ${label}`).toBe(1);
    }
  });
});
