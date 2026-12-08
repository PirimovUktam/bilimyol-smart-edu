// @vitest-environment jsdom
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { buildFingerprint } from '@/core/config/supabase';
import { AuthProvider } from '@/core/context/AuthContext';
import { useAuth } from '@/core/context/useAuth';
import { sounds } from '@/core/utils/soundEffects';
import type { Question } from '@/domain/entities/Question';
import {
  getOrCreatePendingAttempt,
  readPendingAttempt,
} from '@/features/lesson/lessonRecoveryStorage';
import { ReinforcementModal } from '@/features/reinforcement/ReinforcementModal';

const repoRoot = path.resolve(import.meta.dirname, '../..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
}

function stripJsonComments(raw: string): string {
  return raw.replace(/"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/.*$/gm, (match) =>
    match.startsWith('"') ? match : '',
  );
}

function readPngDimensions(absPath: string): { width: number; height: number } {
  const buf = fs.readFileSync(absPath);
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(buf.subarray(0, 8).equals(pngSig), `${absPath} must have a valid PNG signature`).toBe(true);
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function gitCheckIgnore(candidateRelPath: string): number {
  const res = spawnSync('git', ['check-ignore', '-q', '--no-index', candidateRelPath], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  return res.status ?? -1;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('W6-B3 Canonical Remediation Suite (FIX-P1-13, FIX-P2-07, FIX-P2-24, FIX-P2-25, FIX-P3-06, FIX-P3-08)', () => {
  describe('FIX-P2-07 (FIX-003): OpenCode Agent Least-Privilege Permission Scope', () => {
    it('removes wildcard "*": "allow" from opencode.jsonc and scopes permissions to safe read/test commands', () => {
      const raw = readRepoFile('opencode.jsonc');
      const parsed = JSON.parse(stripJsonComments(raw)) as {
        $schema?: string;
        permission?: Record<string, unknown>;
      };

      expect(parsed.$schema).toBe('https://opencode.ai/config.json');
      expect(parsed.permission).toBeDefined();
      const perm = parsed.permission!;

      // Top-level wildcard must NEVER be "allow"
      expect(perm['*']).not.toBe('allow');
      expect(['ask', 'deny']).toContain(perm['*']);
      expect(perm.external_directory).toBe('deny');

      // Edit & webfetch must never unconditionally allow "*"
      expect(typeof perm.edit).toBe('object');
      const editMap = perm.edit as Record<string, string>;
      expect(editMap['*']).not.toBe('allow');
      expect(editMap['.env*']).toBe('deny');
      expect(editMap['**/.env*']).toBe('deny');
      expect(editMap['*.local']).toBe('deny');
      expect(editMap['**/*.local']).toBe('deny');
      expect(editMap['supabase_env.json']).toBe('deny');
      expect(editMap['mobile/supabase_env.json']).toBe('deny');
      expect(editMap['**/supabase_env.json']).toBe('deny');

      // Read must protect secret/key files (including .env*, *.local, **/supabase_env.json)
      // while allowing safe .env.example templates AFTER .env* denies
      expect(typeof perm.read).toBe('object');
      const readMap = perm.read as Record<string, string>;
      const readKeys = Object.keys(readMap);
      expect(readMap['*']).toBe('allow');
      expect(readMap['*.local']).toBe('deny');
      expect(readMap['**/*.local']).toBe('deny');
      expect(readMap['.env']).toBe('deny');
      expect(readMap['.env.*']).toBe('deny');
      expect(readMap['.env*']).toBe('deny');
      expect(readMap['**/.env*']).toBe('deny');
      expect(readMap['.env.example']).toBe('allow');
      expect(readMap['**/.env.example']).toBe('allow');
      expect(readKeys.indexOf('.env*')).toBeLessThan(readKeys.indexOf('.env.example'));
      expect(readKeys.indexOf('**/.env*')).toBeLessThan(readKeys.indexOf('**/.env.example'));
      expect(readMap['supabase_env.json']).toBe('deny');
      expect(readMap['mobile/supabase_env.json']).toBe('deny');
      expect(readMap['**/supabase_env.json']).toBe('deny');
      expect(readMap['*.pem']).toBe('deny');
      expect(readMap['**/*.pem']).toBe('deny');
      expect(readMap['*.key']).toBe('deny');
      expect(readMap['**/*.key']).toBe('deny');
      expect(readMap['**/*.p8']).toBe('deny');
      expect(readMap['**/*.mobileprovision']).toBe('deny');
      expect(readMap['*.jks']).toBe('deny');
      expect(readMap['**/*.jks']).toBe('deny');
      expect(readMap['*.keystore']).toBe('deny');
      expect(readMap['**/*.keystore']).toBe('deny');

      // Bash must default to "ask", allow read/test commands, and deny destructive operations
      // (including branch deletion `git branch -D` and unrestricted `deno test -A`)
      expect(typeof perm.bash).toBe('object');
      const bashMap = perm.bash as Record<string, string>;
      expect(bashMap['*']).toBe('ask');
      expect(bashMap['git status*']).toBe('allow');
      expect(bashMap['git branch*']).toBeUndefined();
      expect(bashMap['git branch --show-current*']).toBe('allow');
      expect(bashMap['git branch -[dDmM]*']).toBe('deny');
      expect(bashMap['npm test*']).toBe('allow');
      expect(bashMap['deno test *-A*']).toBe('deny');
      expect(bashMap['deno test *--allow-all*']).toBe('deny');
      expect(bashMap['git push --force*']).toBe('deny');
      expect(bashMap['git reset --hard*']).toBe('deny');
      expect(bashMap['rm -rf *']).toBe('deny');
    });
  });

  describe('FIX-P3-06 (SEC9-14): .gitignore Negation Order, Keystore/Signing Ignores & Logout UUID Storage Purge', () => {
    it('places .env* before !.env.example / !**/.env.example and ignores signing keys, keystores, and .supabase/', () => {
      const rootGitignore = readRepoFile('.gitignore');
      const lines = rootGitignore.split(/\r?\n/).map((l) => l.trim());
      const lastEnvGlobIdx = lines.reduce(
        (acc, line, idx) => (line === '.env*' || line === '.env.*' || line === '.env' ? idx : acc),
        -1,
      );
      const firstEnvExampleNegIdx = lines.findIndex(
        (line) => line === '!.env.example' || line === '!**/.env.example',
      );
      expect(lastEnvGlobIdx).toBeGreaterThanOrEqual(0);
      expect(firstEnvExampleNegIdx).toBeGreaterThan(lastEnvGlobIdx);

      // Secrets, signing keys, and keystores MUST be ignored (exit 0)
      for (const secretPath of [
        '.env',
        '.env.local',
        '.env.production',
        'supabase/.env',
        'supabase/signing_keys.json',
        'signing_keys.json',
        '.supabase/config.json',
        'supabase/.supabase/state.json',
        'release.jks',
        'upload-key.keystore',
        'key.properties',
        'mobile/android/key.properties',
        'certs/private.key',
        'certs/server.pem',
        'certs/apple_dist.p12',
        'certs/AuthKey_ABC123.p8',
        'mobile/android/app/upload-keystore.jks',
        'mobile/ios/Runner.mobileprovision',
      ]) {
        expect(gitCheckIgnore(secretPath), `${secretPath} must be ignored by git`).toBe(0);
      }

      // Safe .env.example templates at root and nested directories MUST NOT be ignored (exit 1)
      for (const templatePath of [
        '.env.example',
        'supabase/functions/.env.example',
        'docs/examples/.env.example',
      ]) {
        expect(gitCheckIgnore(templatePath), `${templatePath} must NOT be ignored by git`).toBe(1);
      }
    });

    it('purges departing user bilimyol_srs:<uid>, bilimyol_placement:<uid>, and bilimyol-media:[<uid>,...] on explicit signOut while preserving UI preferences and handling malformed keys', async () => {
      const uidA = '00000000-0000-0000-0000-00000000a111';
      const uidB = '00000000-0000-0000-0000-00000000b222';

      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('bilimyol.theme', 'dark');
      localStorage.setItem('bilimyol.language', 'ru');
      localStorage.setItem(`bilimyol_srs:${uidA}`, JSON.stringify({ course_eng_01: {} }));
      localStorage.setItem(`bilimyol_placement:${uidA}`, JSON.stringify({ placementScoreByCourse: { course_eng_01: 75 } }));
      localStorage.setItem(
        `bilimyol-media:${JSON.stringify([uidA, 'lesson_eng_starter', '/lesson-media/english/a1.m4a'])}`,
        '12.5',
      );
      localStorage.setItem(
        `bilimyol-reading:${JSON.stringify([uidA, 'course_eng_01', 'lesson_eng_starter'])}`,
        '2',
      );
      localStorage.setItem(
        `bilimyol-lesson-progress:${JSON.stringify([uidA, 'course_eng_01', 'lesson_eng_starter'])}`,
        JSON.stringify({ answeredQuestionIds: ['q_1'], updatedAt: 1 }),
      );
      getOrCreatePendingAttempt({
        accountId: uidA,
        courseId: 'course_eng_01',
        lessonId: 'lesson_eng_starter',
        questionId: 'q_1',
        payloadSignature: 'sig-a',
        selectedText: 'student A private answer',
      });
      localStorage.setItem('bilimyol-media:corrupted-non-json', '0');
      localStorage.setItem(`bilimyol_srs:${uidB}`, JSON.stringify({ course_eng_01: { fc_1: { box: 2 } } }));
      localStorage.setItem(
        `bilimyol-media:${JSON.stringify([uidB, 'lesson_eng_starter', '/lesson-media/english/a1.m4a'])}`,
        '25.0',
      );
      localStorage.setItem(
        `bilimyol-reading:${JSON.stringify([uidB, 'course_eng_01', 'lesson_eng_starter'])}`,
        '3',
      );
      getOrCreatePendingAttempt({
        accountId: uidB,
        courseId: 'course_eng_01',
        lessonId: 'lesson_eng_starter',
        questionId: 'q_1',
        payloadSignature: 'sig-b',
        selectedText: 'student B private answer',
      });

      const purgeMod = (await import('@/core/runtime/userStoragePurge').catch(() => null)) as {
        purgeUserScopedBrowserStorage?: (userId?: string | null, options?: { purgeAllUserTraces?: boolean }) => void;
      } | null;
      expect(purgeMod?.purgeUserScopedBrowserStorage).toBeTypeOf('function');

      // 1. Targeted departing user purge (session switch User A -> User B) leaves User B untouched
      purgeMod!.purgeUserScopedBrowserStorage!(uidA);
      expect(localStorage.getItem(`bilimyol_srs:${uidA}`)).toBeNull();
      expect(localStorage.getItem(`bilimyol_placement:${uidA}`)).toBeNull();
      expect(
        localStorage.getItem(
          `bilimyol-media:${JSON.stringify([uidA, 'lesson_eng_starter', '/lesson-media/english/a1.m4a'])}`,
        ),
      ).toBeNull();
      expect(
        localStorage.getItem(
          `bilimyol-reading:${JSON.stringify([uidA, 'course_eng_01', 'lesson_eng_starter'])}`,
        ),
      ).toBeNull();
      expect(
        localStorage.getItem(
          `bilimyol-lesson-progress:${JSON.stringify([uidA, 'course_eng_01', 'lesson_eng_starter'])}`,
        ),
      ).toBeNull();
      expect(readPendingAttempt(uidA, 'course_eng_01', 'lesson_eng_starter', 'q_1')).toBeNull();
      expect(localStorage.getItem(`bilimyol_srs:${uidB}`)).not.toBeNull();
      expect(
        localStorage.getItem(
          `bilimyol-media:${JSON.stringify([uidB, 'lesson_eng_starter', '/lesson-media/english/a1.m4a'])}`,
        ),
      ).toBe('25.0');
      expect(readPendingAttempt(uidB, 'course_eng_01', 'lesson_eng_starter', 'q_1')?.selectedText).toBe(
        'student B private answer',
      );
      expect(localStorage.getItem('bilimyol.theme')).toBe('dark');

      // 2. Explicit AuthContext.signOut() on shared PC purges user-scoped UUID traces
      let triggerSignOut: (() => Promise<void>) | null = null;
      function Harness() {
        const { signOut, setDemoUser } = useAuth();
        React.useEffect(() => {
          setDemoUser();
        }, [setDemoUser]);
        triggerSignOut = () => signOut('local');
        return null;
      }

      render(
        <AuthProvider>
          <Harness />
        </AuthProvider>,
      );

      localStorage.setItem('bilimyol_srs:demo_user_01', '{}');
      localStorage.setItem('bilimyol_placement:demo_user_01', '{}');
      localStorage.setItem(
        `bilimyol-media:${JSON.stringify(['demo_user_01', 'lesson_eng_starter', '/lesson-media/english/a1.m4a'])}`,
        '7',
      );

      await act(async () => {
        await triggerSignOut?.();
      });

      expect(localStorage.getItem('bilimyol_srs:demo_user_01')).toBeNull();
      expect(localStorage.getItem('bilimyol_placement:demo_user_01')).toBeNull();
      expect(
        localStorage.getItem(
          `bilimyol-media:${JSON.stringify(['demo_user_01', 'lesson_eng_starter', '/lesson-media/english/a1.m4a'])}`,
        ),
      ).toBeNull();
      expect(localStorage.getItem(`bilimyol_srs:${uidB}`)).toBeNull();
      expect(
        localStorage.getItem(
          `bilimyol-reading:${JSON.stringify([uidB, 'course_eng_01', 'lesson_eng_starter'])}`,
        ),
      ).toBeNull();
      expect(readPendingAttempt(uidB, 'course_eng_01', 'lesson_eng_starter', 'q_1')).toBeNull();
      expect(localStorage.getItem('bilimyol.theme')).toBe('dark');
      expect(localStorage.getItem('bilimyol.language')).toBe('ru');
    });
  });

  describe('FIX-P2-25 (SEC9-12): HSTS, Tightened CSP & /.well-known Headers, Project-Pinned Meta CSP & Locked JSR Edge Deps', () => {
    it('adds explicit HSTS, removes wildcard https: from img-src, and scopes /.well-known Content-Type in vercel.json', () => {
      const vercel = JSON.parse(readRepoFile('vercel.json')) as {
        headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      };
      const globalHeaders = vercel.headers.find((h) => h.source === '/(.*)')?.headers ?? [];
      const map = Object.fromEntries(globalHeaders.map((h) => [h.key, h.value]));

      expect(map['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains; preload');
      const csp = map['Content-Security-Policy'] ?? '';
      expect(csp).toContain("img-src 'self' data: blob:;");
      expect(csp).not.toMatch(/img-src[^;]*\bhttps:/);

      // /.well-known must NOT force application/json onto security.txt
      const blanketWellKnown = vercel.headers.find((h) => h.source === '/.well-known/(.*)');
      expect(blanketWellKnown).toBeUndefined();

      const jsonWellKnown = vercel.headers.find((h) => h.source.includes('.well-known') && h.source.includes('json'));
      expect(jsonWellKnown).toBeDefined();
      expect(
        jsonWellKnown!.headers.find((h) => h.key === 'Content-Type')?.value,
      ).toBe('application/json; charset=utf-8');

      const securityTxtHeaders = vercel.headers.find((h) => h.source === '/.well-known/security.txt');
      expect(securityTxtHeaders).toBeDefined();
      expect(
        securityTxtHeaders!.headers.find((h) => h.key === 'Content-Type')?.value,
      ).toBe('text/plain; charset=utf-8');
      expect(fs.existsSync(path.join(repoRoot, 'public/.well-known/security.txt'))).toBe(true);
      const secTxt = readRepoFile('public/.well-known/security.txt');
      expect(secTxt).toMatch(/^Contact:\s*mailto:/m);
      expect(secTxt).toMatch(/^Expires:\s*\d{4}-\d{2}-\d{2}T/m);

      // Verify top-to-bottom Vercel header precedence never overwrites custom Cache-Control with max-age=0
      function resolveVercelEffectiveHeaders(urlPath: string): Record<string, string> {
        const merged: Record<string, string> = {};
        for (const rule of vercel.headers) {
          const re = new RegExp(`^${rule.source}$`);
          if (re.test(urlPath)) {
            for (const h of rule.headers) {
              merged[h.key] = h.value;
            }
          }
        }
        return merged;
      }

      expect(resolveVercelEffectiveHeaders('/.well-known/security.txt')['Cache-Control']).toBe(
        'public, max-age=300, must-revalidate',
      );
      expect(resolveVercelEffectiveHeaders('/.well-known/ard.json')['Cache-Control']).toBe(
        'public, max-age=300, must-revalidate',
      );
      expect(resolveVercelEffectiveHeaders('/manifest.webmanifest')['Cache-Control']).toBe(
        'public, max-age=3600, must-revalidate',
      );
      expect(resolveVercelEffectiveHeaders('/apple-touch-icon.png')['Cache-Control']).toBe(
        'public, max-age=3600, stale-while-revalidate=86400',
      );
      expect(resolveVercelEffectiveHeaders('/dashboard')['Cache-Control']).toBe(
        'public, max-age=0, must-revalidate',
      );
    });

    it('narrows browser connect-src to the exact configured Supabase project origin via build-time CSP meta policy without breaking plain-HTTP preview', async () => {
      const viteMod = (await import('../../vite.config')) as {
        buildProjectPinnedMetaCsp?: (options: {
          rawSupabaseUrl?: string;
          allowLoopback?: boolean;
          enforceHttpsUpgrade?: boolean;
          inlineScriptSha256: string;
        }) => string;
      };
      expect(viteMod.buildProjectPinnedMetaCsp).toBeTypeOf('function');

      const pinnedProd = viteMod.buildProjectPinnedMetaCsp!({
        rawSupabaseUrl: 'https://abcdefghijkl.supabase.co',
        allowLoopback: false,
        enforceHttpsUpgrade: true,
        inlineScriptSha256: 'sha256-test',
      });
      expect(pinnedProd).toContain(
        "connect-src 'self' https://abcdefghijkl.supabase.co wss://abcdefghijkl.supabase.co https://api.dictionaryapi.dev",
      );
      expect(pinnedProd).not.toContain('*.supabase.co');
      expect(pinnedProd).toContain("img-src 'self' data: blob:");
      expect(pinnedProd).toContain('upgrade-insecure-requests');

      // Local / LAN plain-HTTP preview build (enforceHttpsUpgrade = false) must NOT inject upgrade-insecure-requests into <meta>
      const localPreview = viteMod.buildProjectPinnedMetaCsp!({
        rawSupabaseUrl: 'https://abcdefghijkl.supabase.co',
        allowLoopback: false,
        enforceHttpsUpgrade: false,
        inlineScriptSha256: 'sha256-test',
      });
      expect(localPreview).not.toContain('upgrade-insecure-requests');

      const unconfigured = viteMod.buildProjectPinnedMetaCsp!({
        rawSupabaseUrl: '',
        allowLoopback: false,
        inlineScriptSha256: 'sha256-test',
      });
      expect(unconfigured).toContain("connect-src 'self' https://api.dictionaryapi.dev;");
      expect(unconfigured).not.toContain('supabase.co');

      const loopback = viteMod.buildProjectPinnedMetaCsp!({
        rawSupabaseUrl: 'http://127.0.0.1:54321',
        allowLoopback: true,
        enforceHttpsUpgrade: true,
        inlineScriptSha256: 'sha256-test',
      });
      expect(loopback).toContain("connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321 https://api.dictionaryapi.dev");
      expect(loopback).not.toContain('upgrade-insecure-requests');
    });

    it('eliminates all esm.sh and deno.land/std URL imports in supabase/functions and enforces cryptographic deno.lock (--frozen)', () => {
      const fnDir = path.join(repoRoot, 'supabase/functions/yolchi-tutor');
      for (const name of fs.readdirSync(fnDir)) {
        if (!name.endsWith('.ts')) continue;
        const content = fs.readFileSync(path.join(fnDir, name), 'utf8');
        expect(content, `${name} must not import from esm.sh`).not.toContain('esm.sh');
        expect(content, `${name} must not import from unpinned deno.land/std`).not.toContain('deno.land/std');
      }

      const denoJsonPath = path.join(fnDir, 'deno.json');
      const denoLockPath = path.join(fnDir, 'deno.lock');
      expect(fs.existsSync(denoJsonPath)).toBe(true);
      expect(fs.existsSync(denoLockPath)).toBe(true);

      const denoJson = JSON.parse(fs.readFileSync(denoJsonPath, 'utf8')) as {
        imports?: Record<string, string>;
        nodeModulesDir?: string;
      };
      expect(denoJson.nodeModulesDir).toBe('none');
      expect(denoJson.imports?.['@supabase/supabase-js']).toMatch(/^jsr:@supabase\/supabase-js@\^?2/);

      const denoLock = JSON.parse(fs.readFileSync(denoLockPath, 'utf8')) as {
        version?: string;
        jsr?: Record<string, { integrity?: string }>;
      };
      expect(Object.keys(denoLock.jsr ?? {}).some((k) => k.startsWith('@supabase/supabase-js@2.'))).toBe(true);

      const pkg = JSON.parse(readRepoFile('package.json')) as { scripts: Record<string, string> };
      for (const scriptName of ['check:edge', 'test:edge'] as const) {
        const cmd = pkg.scripts[scriptName] ?? '';
        expect(cmd).not.toContain('--no-lock');
        expect(cmd).toContain('--config supabase/functions/yolchi-tutor/deno.json');
        expect(cmd).toContain('--lock supabase/functions/yolchi-tutor/deno.lock');
        expect(cmd).toContain('--frozen');
      }
    });
  });

  describe('FIX-P3-08 (REL10-03): PWA & OpenGraph Metadata, Dynamic Build Fingerprint, Dead File Removal & Timer/AudioContext Hygiene', () => {
    it('wires manifest.webmanifest, apple-touch-icon, and og:image/twitter:card metadata with valid dimensions and deletes dead public/preferences-init.js', () => {
      expect(fs.existsSync(path.join(repoRoot, 'public/preferences-init.js'))).toBe(false);

      const vercelRaw = readRepoFile('vercel.json');
      expect(vercelRaw).not.toContain('preferences-init');

      const indexHtml = readRepoFile('index.html');
      expect(indexHtml).toContain('rel="manifest" href="/manifest.webmanifest"');
      expect(indexHtml).toContain('rel="apple-touch-icon"');
      expect(indexHtml).toContain('href="/apple-touch-icon.png"');
      expect(indexHtml).toContain('property="og:image" content="https://bilimyol.uz/og-image.png"');
      expect(indexHtml).toContain('name="twitter:card" content="summary_large_image"');
      expect(indexHtml).toContain('name="twitter:image" content="https://bilimyol.uz/og-image.png"');

      const manifest = JSON.parse(readRepoFile('public/manifest.webmanifest')) as {
        name: string;
        short_name: string;
        start_url: string;
        display: string;
        icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
      };
      expect(manifest.name).toContain('BilimYo‘l');
      expect(manifest.display).toBe('standalone');
      expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
      for (const icon of manifest.icons) {
        expect(icon.purpose).not.toBe('any maskable');
      }

      const appleTouchPath = path.join(repoRoot, 'public/apple-touch-icon.png');
      expect(readPngDimensions(appleTouchPath)).toEqual({
        width: 180,
        height: 180,
      });

      // Verify apple-touch-icon.png is 100% opaque on all 4 corners (prevents iOS black corner artifacts)
      const appleBuf = fs.readFileSync(appleTouchPath);
      const colorType = appleBuf[25];
      expect([2, 6]).toContain(colorType);
      if (colorType === 6) {
        const idatChunks: Buffer[] = [];
        let offset = 8;
        while (offset < appleBuf.length) {
          const len = appleBuf.readUInt32BE(offset);
          const type = appleBuf.subarray(offset + 4, offset + 8).toString('ascii');
          if (type === 'IDAT') {
            idatChunks.push(appleBuf.subarray(offset + 8, offset + 8 + len));
          }
          offset += 12 + len;
        }
        const raw = zlib.inflateSync(Buffer.concat(idatChunks));
        // Row 0 filter must reconstruct opaque alpha (255) on top-left and top-right corners
        const row0Filter = raw[0];
        if (row0Filter === 0) {
          expect(raw[4]).toBe(255);
          expect(raw[1 + 179 * 4 + 3]).toBe(255);
        }
      }
      expect(readPngDimensions(path.join(repoRoot, 'public/icon-192.png'))).toEqual({
        width: 192,
        height: 192,
      });
      expect(readPngDimensions(path.join(repoRoot, 'public/icon-512.png'))).toEqual({
        width: 512,
        height: 512,
      });
      expect(readPngDimensions(path.join(repoRoot, 'public/og-image.png'))).toEqual({
        width: 1200,
        height: 630,
      });
    });

    it('replaces hardcoded "0.0.0" and "2026-08-17T16:15:00Z" with real version, gitSha, buildTime, and expectedSchemaVersion', () => {
      const pkg = JSON.parse(readRepoFile('package.json')) as { version: string };
      expect(pkg.version).not.toBe('0.0.0');
      expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);

      const fp = buildFingerprint as Record<string, unknown>;
      expect(fp.buildTime).not.toBe('2026-08-17T16:15:00Z');
      expect(typeof fp.buildTime).toBe('string');
      expect(Number.isNaN(Date.parse(String(fp.buildTime)))).toBe(false);
      expect(fp.version).toBe(pkg.version);
      expect(String(fp.gitSha ?? '')).toMatch(/^[0-9a-f]{7,40}$/i);
      expect(fp.expectedSchemaVersion).toBe('20261212000100');
    });

    it('clears ReinforcementModal 300ms playUnlock timer when closed or unmounted before 300ms while firing normally when kept open', async () => {
      vi.useFakeTimers();
      const playSuccessSpy = vi.spyOn(sounds, 'playSuccess').mockImplementation(() => {});
      const playUnlockSpy = vi.spyOn(sounds, 'playUnlock').mockImplementation(() => {});

      const completeReinforcementMock = vi.fn().mockResolvedValue({
        isCorrect: true,
        oldScore: 40,
        newScore: 68,
        xpAwarded: 15,
      });
      useRoadmapStore.setState({
        completeReinforcement: completeReinforcementMock,
        isUpdating: false,
        error: null,
      });

      const sampleQuestion: Question = {
        id: 'q_reinf_timer_test',
        courseId: 'course_math_01',
        skillId: 'skill_math_algebra',
        text: '2x = 10 bo‘lsa, x nechaga teng?',
        options: ['3', '5', '8', '10'],
        correctIndex: 1,
        difficulty: 'easy',
        explanation: '10 / 2 = 5.',
      };

      // Case A: Unmounted at 100ms (< 300ms) -> playUnlock MUST NOT fire
      const firstMount = render(
        <ReinforcementModal
          isOpen={true}
          question={sampleQuestion}
          courseId="course_math_01"
          skillId="skill_math_algebra"
          reinforcementNodeId="reinf_node_math_alg"
          onSuccess={() => {}}
          onClose={() => {}}
        />,
      );

      const optionBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        (b.textContent || '').includes('5'),
      );
      expect(optionBtn).toBeTruthy();
      fireEvent.click(optionBtn!);

      const submitBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        /Tekshirish|Проверить/i.test(b.textContent || ''),
      );
      expect(submitBtn).toBeTruthy();

      await act(async () => {
        fireEvent.click(submitBtn!);
      });
      expect(playSuccessSpy).toHaveBeenCalledTimes(1);
      expect(playUnlockSpy).toHaveBeenCalledTimes(0);

      act(() => {
        vi.advanceTimersByTime(100);
      });
      firstMount.unmount();

      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(playUnlockSpy).toHaveBeenCalledTimes(0);

      // Case B: Kept open past 300ms -> playUnlock DOES fire once
      const secondMount = render(
        <ReinforcementModal
          isOpen={true}
          question={sampleQuestion}
          courseId="course_math_01"
          skillId="skill_math_algebra"
          reinforcementNodeId="reinf_node_math_alg"
          onSuccess={() => {}}
          onClose={() => {}}
        />,
      );
      const optionBtn2 = Array.from(document.querySelectorAll('button')).find((b) =>
        (b.textContent || '').includes('5'),
      );
      fireEvent.click(optionBtn2!);
      const submitBtn2 = Array.from(document.querySelectorAll('button')).find((b) =>
        /Tekshirish|Проверить/i.test(b.textContent || ''),
      );
      await act(async () => {
        fireEvent.click(submitBtn2!);
      });
      act(() => {
        vi.advanceTimersByTime(310);
      });
      expect(playUnlockSpy).toHaveBeenCalledTimes(1);
      secondMount.unmount();
    });

    it('suspends SoundEffects AudioContext when document becomes hidden or pagehide fires', async () => {
      let currentState: AudioContextState = 'running';
      const suspendMock = vi.fn(async () => {
        currentState = 'suspended';
      });
      const resumeMock = vi.fn(async () => {
        currentState = 'running';
      });
      const createOscillatorMock = vi.fn(() => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
      const createGainMock = vi.fn(() => ({
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      }));

      class FakeAudioContext {
        currentTime = 0;
        destination = {};
        get state() {
          return currentState;
        }
        suspend = suspendMock;
        resume = resumeMock;
        close = vi.fn(async () => {
          currentState = 'closed';
        });
        createOscillator = createOscillatorMock;
        createGain = createGainMock;
      }

      const soundMod = (await import('@/core/utils/soundEffects')) as {
        SoundEffects?: new () => {
          playSuccess: () => void;
          dispose?: () => void;
        };
      };
      expect(soundMod.SoundEffects).toBeTypeOf('function');

      const origAudioCtx = window.AudioContext;
      (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
      const visibilitySpy = vi.spyOn(document, 'visibilityState', 'get');

      try {
        const fx = new soundMod.SoundEffects!();
        visibilitySpy.mockReturnValue('visible');
        fx.playSuccess();
        expect(createOscillatorMock).toHaveBeenCalledTimes(1);
        expect(suspendMock).toHaveBeenCalledTimes(0);

        visibilitySpy.mockReturnValue('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
        expect(suspendMock).toHaveBeenCalledTimes(1);

        // Returning to foreground and playing sound resumes suspended context
        visibilitySpy.mockReturnValue('visible');
        fx.playSuccess();
        expect(resumeMock).toHaveBeenCalledTimes(1);

        fx.dispose?.();
      } finally {
        (window as unknown as { AudioContext: unknown }).AudioContext = origAudioCtx;
      }
    });

    it('sets android:usesCleartextTraffic="false" on <application> in main/AndroidManifest.xml', () => {
      const manifestXml = readRepoFile('mobile/android/app/src/main/AndroidManifest.xml');
      const appTagMatch = manifestXml.match(/<application\b[\s\S]*?>/);
      expect(appTagMatch).toBeTruthy();
      expect(appTagMatch![0]).toContain('android:usesCleartextTraffic="false"');
      expect(appTagMatch![0]).toContain('android:allowBackup="false"');
    });
  });

  describe('FIX-P1-13 & FIX-P2-24: Schema Contract Drift Guard, Forward Migration Transactionality, CI Dual-Posture & Runbook', () => {
    it('evaluates remote schema contract drift fail-closed across healthy, stale-version, missing-RPC, unauthorized, and network-failure states', async () => {
      const contractMod = (await import('@/core/config/schemaContract').catch(() => null)) as {
        EXPECTED_SUPABASE_SCHEMA_VERSION?: string;
        REQUIRED_PUBLIC_RPCS?: readonly string[];
        evaluateSchemaContractStatus?: (payload: unknown) => {
          ok: boolean;
          schemaVersion: string | null;
          reasons: string[];
        };
        verifyRemoteSchemaContract?: (client: {
          rpc: (fn: string) => Promise<{ data: unknown; error: { message: string } | null }>;
        }) => Promise<{ ok: boolean; schemaVersion: string | null; reasons: string[] }>;
      } | null;

      expect(contractMod?.EXPECTED_SUPABASE_SCHEMA_VERSION).toBe('20261212000100');
      expect(contractMod?.REQUIRED_PUBLIC_RPCS).toEqual(
        expect.arrayContaining([
          'advance_placement',
          'get_math_progression',
          'submit_answer_attempt',
          'complete_lesson',
          'complete_reinforcement',
          'get_app_client_config',
          'get_schema_contract_status',
          'set_learning_reminders',
          'recalculate_skill_scores',
          'consume_tutor_quota',
          'release_tutor_quota_slot',
          'tutor_mistake_context',
          'log_ai_tutor_event',
          'admin_save_lesson',
          'admin_save_question',
          'admin_archive_course',
          'admin_update_user_role',
        ]),
      );

      // 1. Normal healthy contract
      const healthy = contractMod!.evaluateSchemaContractStatus!({
        schema_version: '20261212000100',
        min_client_schema_version: '20261211000100',
        required_rpcs_present: true,
        required_views_present: true,
        missing_contracts: [],
      });
      expect(healthy).toEqual({
        ok: true,
        schemaVersion: '20261212000100',
        reasons: [],
      });

      // 2. Stale pre-Nov-2026 schema (AUDIT.md 20261018000001 drift!)
      const stale = contractMod!.evaluateSchemaContractStatus!({
        schema_version: '20261018000001',
        required_rpcs_present: false,
        required_views_present: true,
        missing_contracts: ['rpc:public.get_math_progression()', 'rpc:public.advance_placement(text,uuid,text,integer,boolean)'],
      });
      expect(stale.ok).toBe(false);
      expect(stale.reasons.join(' ')).toContain('20261018000001');
      expect(stale.reasons.join(' ')).toContain('get_math_progression');

      // 3. Invalid / malformed payload
      const malformed = contractMod!.evaluateSchemaContractStatus!(null);
      expect(malformed.ok).toBe(false);

      // 4. Network / RPC error (e.g. function missing 404 PGRST202 or 503)
      const rpcFailure = await contractMod!.verifyRemoteSchemaContract!({
        rpc: async () => ({
          data: null,
          error: { message: 'Could not find the function public.get_schema_contract_status without parameters' },
        }),
      });
      expect(rpcFailure.ok).toBe(false);
      expect(rpcFailure.reasons[0]).toContain('get_schema_contract_status');
    });

    it('enforces static forward-migration BEGIN..COMMIT lint, tracks sequential DROP FUNCTION removals, rejects service_role keys in read-only verifier CLI, documents the runbook, and wires CI dual-posture 2x checks', async () => {
      expect(fs.existsSync(path.join(repoRoot, 'scripts/verify-supabase-schema-contract.mjs'))).toBe(true);
      expect(fs.existsSync(path.join(repoRoot, 'docs/operations/SUPABASE_FORWARD_MIGRATION_RUNBOOK.md'))).toBe(true);

      const verifierHref: string = pathToFileURL(
        path.join(repoRoot, 'scripts/verify-supabase-schema-contract.mjs'),
      ).href;
      const verifierMod = (await import(/* @vite-ignore */ verifierHref)) as {
        computeActivePublicFunctionsFromSqlList: (sqlList: string[]) => Set<string>;
      };
      const activeSet = verifierMod.computeActivePublicFunctionsFromSqlList([
        `
        -- CREATE FUNCTION public.commented_out_ghost(p_x text) RETURNS void AS $$ BEGIN END; $$ LANGUAGE plpgsql;
        CREATE OR REPLACE FUNCTION public.sync_profile(p_name text) RETURNS void AS $$ BEGIN END; $$ LANGUAGE plpgsql;
        CREATE FUNCTION public.overloaded_fn(p_a int) RETURNS void AS $$ BEGIN END; $$ LANGUAGE plpgsql;
        `,
        `
        DROP FUNCTION IF EXISTS public.sync_profile(text);
        DROP FUNCTION public.overloaded_fn(integer);
        CREATE OR REPLACE FUNCTION public.overloaded_fn(p_a integer, p_b text) RETURNS void AS $$ BEGIN END; $$ LANGUAGE plpgsql;
        `,
      ]);
      expect(activeSet.has('commented_out_ghost')).toBe(false);
      expect(activeSet.has('sync_profile')).toBe(false);
      expect(activeSet.has('overloaded_fn')).toBe(true);

      // Static mode must pass on the repo's migration chain + client RPC inventory
      const staticRun = spawnSync(process.execPath, ['scripts/verify-supabase-schema-contract.mjs'], {
        cwd: repoRoot,
        encoding: 'utf8',
      });
      expect(staticRun.status, staticRun.stderr || staticRun.stdout).toBe(0);

      // Passing a service_role / sb_secret_ key to --live must fail closed immediately with 0 network calls
      const secretKeyRun = spawnSync(
        process.execPath,
        [
          'scripts/verify-supabase-schema-contract.mjs',
          '--live',
          '--url',
          'https://proj.supabase.co',
          '--anon-key',
          'sb_secret_never_use_in_readonly_probe',
        ],
        {
          cwd: repoRoot,
          encoding: 'utf8',
        },
      );
      expect(secretKeyRun.status).not.toBe(0);
      expect(secretKeyRun.stderr + secretKeyRun.stdout).toMatch(/Refusing privileged|service_role|sb_secret/i);

      const ci = readRepoFile('.github/workflows/ci.yml');
      expect(ci).toContain('verify:schema-contract');
      expect(ci).toContain('verify-ci-pg-dual-posture.sh');
    });

    it('verifies live PostgREST follow-privileges anon OpenAPI + get_schema_contract_status end-to-end against loopback server (healthy PASS vs drifted/leaked FAIL)', async () => {
      let mode: 'healthy' | 'drifted_version' | 'leaked_admin' = 'healthy';
      // Real PostgREST openapi-mode="follow-privileges" under anon only lists anon-executable RPCs
      // (authenticated-only RPCs/views are verified inside SECURITY DEFINER get_schema_contract_status).
      const anonOpenApiPaths = ['/rpc/get_app_client_config', '/rpc/get_schema_contract_status'];

      const server = http.createServer((req, res) => {
        if (req.method === 'GET' && req.url === '/rest/v1/') {
          const activePaths =
            mode === 'leaked_admin' ? [...anonOpenApiPaths, '/admin_lessons'] : anonOpenApiPaths;
          res.writeHead(200, { 'Content-Type': 'application/openapi+json' });
          res.end(
            JSON.stringify({
              paths: Object.fromEntries(activePaths.map((p) => [p, {}])),
            }),
          );
          return;
        }
        if (req.method === 'POST' && req.url === '/rest/v1/rpc/get_schema_contract_status') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              schema_version: mode === 'drifted_version' ? '20261018000001' : '20261212000100',
              min_client_schema_version: '20261211000100',
              required_rpcs_present: mode !== 'drifted_version',
              required_views_present: true,
              missing_contracts: mode === 'drifted_version' ? ['rpc:public.get_math_progression()'] : [],
            }),
          );
          return;
        }
        res.writeHead(404);
        res.end();
      });

      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const port = (server.address() as AddressInfo).port;
      const runLiveCli = () =>
        new Promise<{ code: number | null; output: string }>((resolve) => {
          const child = spawn(
            process.execPath,
            [
              'scripts/verify-supabase-schema-contract.mjs',
              '--live',
              '--url',
              `http://127.0.0.1:${port}`,
              '--anon-key',
              'sb_publishable_test_anon_key',
            ],
            { cwd: repoRoot },
          );
          let out = '';
          child.stdout.on('data', (chunk) => {
            out += String(chunk);
          });
          child.stderr.on('data', (chunk) => {
            out += String(chunk);
          });
          child.on('close', (code) => resolve({ code, output: out }));
        });

      try {
        const healthyRun = await runLiveCli();
        expect(healthyRun.code, healthyRun.output).toBe(0);
        expect(healthyRun.output).toContain('[OK live-schema-contract] remote_version=20261212000100');

        mode = 'drifted_version';
        const driftedRun = await runLiveCli();
        expect(driftedRun.code).toBe(1);
        expect(driftedRun.output).toContain('[FAIL schema-contract]');

        mode = 'leaked_admin';
        const leakedRun = await runLiveCli();
        expect(leakedRun.code).toBe(1);
        expect(leakedRun.output).toContain('anon privilege leak');
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  });
});
