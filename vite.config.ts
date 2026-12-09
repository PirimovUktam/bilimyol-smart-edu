import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

function resolveConfigRootDir(): string {
  try {
    if (typeof import.meta.url === 'string' && import.meta.url.startsWith('file:')) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // Vitest jsdom realm fallback
  }
  return process.cwd();
}

const ROOT_DIR = resolveConfigRootDir();
const LESSON_SHARDS_VIRTUAL_ID = 'virtual:bilimyol-lesson-shards';
const RESOLVED_LESSON_SHARDS_ID = '\0virtual:bilimyol-lesson-shards';
const LESSON_SHARD_PREFIX = 'virtual:bilimyol-lesson-shard/';
const RESOLVED_LESSON_SHARD_PREFIX = '\0virtual:bilimyol-lesson-shard/';

function bilimyolLessonShardsPlugin(): Plugin {
  const lessonMap = new Map<string, { shardKey: string; json: string }>();
  const shardKeyToEntry = new Map<string, { json: string }>();

  const loadAllLessons = () => {
    lessonMap.clear();
    shardKeyToEntry.clear();
    const sources: Array<{ file: string; isEnglish: boolean }> = [
      { file: 'content/math/curriculum.json', isEnglish: false },
      { file: 'content/it/curriculum.json', isEnglish: false },
      { file: 'content/logic/curriculum.json', isEnglish: false },
      { file: 'content/english/a1-curriculum.json', isEnglish: true },
      { file: 'content/english/a2-curriculum.json', isEnglish: true },
      { file: 'content/english/b1-curriculum.json', isEnglish: true },
    ];
    for (const src of sources) {
      const fullPath = path.resolve(ROOT_DIR, src.file);
      if (!fs.existsSync(fullPath)) continue;
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as {
        lessons?: Array<{ id: string }>;
      };
      for (const lesson of parsed.lessons ?? []) {
        if (lesson && typeof lesson.id === 'string' && lesson.id) {
          const safeId = lesson.id.replace(/[^a-zA-Z0-9_-]/g, '_');
          const chunkPrefix = src.isEnglish ? 'demo-english-shard-' : 'lessons-shard-';
          let shardKey = `${chunkPrefix}${safeId}`;
          let suffix = 1;
          while (shardKeyToEntry.has(shardKey)) {
            shardKey = `${chunkPrefix}${safeId}_${suffix++}`;
          }
          const json = JSON.stringify(lesson);
          lessonMap.set(lesson.id, { shardKey, json });
          shardKeyToEntry.set(shardKey, { json });
        }
      }
    }
  };

  return {
    name: 'bilimyol-lesson-shards',
    buildStart() {
      loadAllLessons();
    },
    resolveId(id) {
      if (id === LESSON_SHARDS_VIRTUAL_ID) return RESOLVED_LESSON_SHARDS_ID;
      if (id.startsWith(LESSON_SHARD_PREFIX)) {
        return RESOLVED_LESSON_SHARD_PREFIX + id.slice(LESSON_SHARD_PREFIX.length);
      }
      return null;
    },
    load(id) {
      if (lessonMap.size === 0) loadAllLessons();
      if (id === RESOLVED_LESSON_SHARDS_ID) {
        const cases: string[] = [];
        for (const [lessonId, meta] of lessonMap.entries()) {
          cases.push(
            `    case ${JSON.stringify(lessonId)}: return import(${JSON.stringify(`${LESSON_SHARD_PREFIX}${meta.shardKey}`)}).then((m) => m.default);`,
          );
        }
        return [
          'export async function loadDemoLessonShard(lessonId) {',
          '  switch (lessonId) {',
          ...cases,
          '    default: return null;',
          '  }',
          '}',
        ].join('\n');
      }
      if (id.startsWith(RESOLVED_LESSON_SHARD_PREFIX)) {
        const key = id.slice(RESOLVED_LESSON_SHARD_PREFIX.length);
        const entry = shardKeyToEntry.get(key);
        if (!entry) return 'export default null;';
        return `export default ${entry.json};`;
      }
      return null;
    },
  };
}

const PRODUCTION_ENV_TOKENS = new Set(['production', 'prod']);
const PRODUCTION_ENV_KEYS = ['VERCEL_ENV', 'VITE_VERCEL_ENV', 'APP_ENV', 'VITE_APP_ENV'] as const;

function isProductionEnvToken(raw: string | undefined): boolean {
  return typeof raw === 'string' && PRODUCTION_ENV_TOKENS.has(raw.trim().toLowerCase());
}

function hasExplicitProductionEnvToken(env: Record<string, string | undefined>): boolean {
  return PRODUCTION_ENV_KEYS.some((key) => isProductionEnvToken(env[key]));
}

function loadUnshadowedDotenvEnv(
  mode: string,
  rootDir: string,
  fallbackFileEnv: Record<string, string>,
): Record<string, string> {
  const prodKeySet = new Set<string>(PRODUCTION_ENV_KEYS);
  const saved = new Map<string, string | undefined>();
  for (const envKey of Object.keys(process.env)) {
    if (
      prodKeySet.has(envKey) ||
      (process.platform === 'win32' && prodKeySet.has(envKey.toUpperCase()))
    ) {
      saved.set(envKey, process.env[envKey]);
      delete process.env[envKey];
    }
  }
  if (saved.size === 0) {
    return fallbackFileEnv;
  }
  try {
    return loadEnv(mode, rootDir, '');
  } finally {
    for (const [envKey, prevVal] of saved.entries()) {
      if (prevVal === undefined) {
        delete process.env[envKey];
      } else {
        process.env[envKey] = prevVal;
      }
    }
  }
}

function resolveEnvWithProdPrecedence(
  key: (typeof PRODUCTION_ENV_KEYS)[number],
  dotenvEnv: Record<string, string | undefined>,
  fileEnv: Record<string, string | undefined>,
  procEnv: Record<string, string | undefined>,
): string {
  const procVal = procEnv[key];
  const fileVal = fileEnv[key];
  const dotenvVal = dotenvEnv[key];
  if (isProductionEnvToken(procVal)) return procVal!.trim();
  if (isProductionEnvToken(dotenvVal)) return dotenvVal!.trim();
  if (isProductionEnvToken(fileVal)) return fileVal!.trim();
  return typeof procVal === 'string' ? procVal : '';
}

function resolveAppVersion(rootDir: string): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'package.json'), 'utf8')) as {
      version?: unknown;
    };
    const raw = typeof pkg.version === 'string' ? pkg.version.trim() : '';
    if (raw && raw !== '0.0.0') return raw;
  } catch {
    // Fall back to canonical release version below.
  }
  return '1.0.0';
}

function resolveGitCommitSha(rootDir: string): string {
  for (const envSha of [process.env.VERCEL_GIT_COMMIT_SHA, process.env.GITHUB_SHA]) {
    if (typeof envSha === 'string' && /^[0-9a-f]{7,40}$/i.test(envSha.trim())) {
      return envSha.trim().slice(0, 12).toLowerCase();
    }
  }
  try {
    const out = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^[0-9a-f]{7,40}$/i.test(out)) return out.toLowerCase();
  } catch {
    // Non-git build container fallback.
  }
  return '0000000';
}

function resolveBuildTimestamp(): string {
  const override = process.env.BILIMYOL_BUILD_TIME;
  if (typeof override === 'string' && !Number.isNaN(Date.parse(override.trim()))) {
    return new Date(Date.parse(override.trim())).toISOString();
  }
  return new Date().toISOString();
}

export function buildProjectPinnedMetaCsp(options: {
  rawSupabaseUrl?: string;
  allowLoopback?: boolean;
  enforceHttpsUpgrade?: boolean;
  inlineScriptSha256: string;
}): string {
  const trimmedUrl = (options.rawSupabaseUrl ?? '').trim();
  const connectOrigins = ["'self'"];

  const hostedMatch = /^https:\/\/([a-z0-9][a-z0-9-]*\.supabase\.co)\/?$/i.exec(trimmedUrl);
  if (hostedMatch) {
    const host = hostedMatch[1].toLowerCase();
    connectOrigins.push(`https://${host}`, `wss://${host}`);
  } else if (options.allowLoopback) {
    const loopbackMatch = /^http:\/\/((?:127\.0\.0\.1|localhost):(\d{1,5}))\/?$/i.exec(trimmedUrl);
    if (loopbackMatch) {
      const port = Number(loopbackMatch[2]);
      if (Number.isInteger(port) && port >= 1 && port <= 65535) {
        const hostPort = loopbackMatch[1].toLowerCase();
        connectOrigins.push(`http://${hostPort}`, `ws://${hostPort}`);
      }
    }
  }
  connectOrigins.push('https://api.dictionaryapi.dev');

  const directives = [
    "default-src 'self'",
    `script-src 'self' '${options.inlineScriptSha256}'`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    `connect-src ${connectOrigins.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  if (options.enforceHttpsUpgrade === true && !options.allowLoopback) {
    directives.push('upgrade-insecure-requests');
  }
  return directives.join('; ');
}

export function resolveMetaCspSupabaseUrl(
  procEnv: Record<string, string | undefined>,
  fileEnv: Record<string, string | undefined>,
): string {
  return procEnv.VITE_SUPABASE_URL?.trim() || fileEnv.VITE_SUPABASE_URL?.trim() || '';
}

function bilimyolProjectPinnedCspPlugin(mode: string, rootDir = ROOT_DIR): Plugin {
  return {
    name: 'bilimyol-project-pinned-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
      if (!scriptMatch) return html;
      const inlineSha = `sha256-${createHash('sha256').update(scriptMatch[1], 'utf8').digest('base64')}`;
      const fileEnv = loadEnv(mode, rootDir, '');
      const dotenvEnv = loadUnshadowedDotenvEnv(mode, rootDir, fileEnv);
      const explicitProdEnv =
        hasExplicitProductionEnvToken(dotenvEnv) ||
        hasExplicitProductionEnvToken(fileEnv) ||
        hasExplicitProductionEnvToken(process.env);
      const allowLoopback = !explicitProdEnv && (mode === 'development' || mode === 'e2e-supabase');
      const rawSupabaseUrl = resolveMetaCspSupabaseUrl(process.env, fileEnv);
      const cspContent = buildProjectPinnedMetaCsp({
        rawSupabaseUrl,
        allowLoopback,
        enforceHttpsUpgrade: explicitProdEnv,
        inlineScriptSha256: inlineSha,
      });
      const escaped = cspContent.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      return html.replace(
        /<meta charset="UTF-8"\s*\/>/i,
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${escaped}" />`,
      );
    },
  };
}

export function resolveViteEnvDefine(mode: string, rootDir = ROOT_DIR): Record<string, string> {
  const isVitest = process.env.VITEST === 'true';
  const fileEnv = loadEnv(mode, rootDir, '');
  // Vite's loadEnv() skips .env* entries whenever process.env has the same key
  // (including empty string VERCEL_ENV="" on POSIX or VERCEL_ENV=preview). Run a
  // synchronous second loadEnv() with shadowed PRODUCTION_ENV_KEYS temporarily
  // removed (restored in finally) so Vite's own dotenv + dotenv-expand parsing
  // applies uniformly across all syntaxes and explicit production flags always win.
  const dotenvEnv = loadUnshadowedDotenvEnv(mode, rootDir, fileEnv);
  const explicitProdEnv =
    hasExplicitProductionEnvToken(dotenvEnv) ||
    hasExplicitProductionEnvToken(fileEnv) ||
    hasExplicitProductionEnvToken(process.env);

  if (!isVitest && mode === 'e2e-supabase' && explicitProdEnv) {
    throw new Error(
      'Refusing e2e-supabase loopback build while a production environment flag ' +
        '(VERCEL_ENV, VITE_VERCEL_ENV, APP_ENV, or VITE_APP_ENV) is active.',
    );
  }

  const allowLoopbackBuild =
    isVitest || (!explicitProdEnv && (mode === 'development' || mode === 'e2e-supabase'));

  const shadowedViteProdDefines: Record<string, string> = {};
  if (!isVitest) {
    for (const viteKey of ['VITE_VERCEL_ENV', 'VITE_APP_ENV'] as const) {
      const prodVal = isProductionEnvToken(dotenvEnv[viteKey])
        ? dotenvEnv[viteKey]!.trim()
        : isProductionEnvToken(fileEnv[viteKey])
          ? fileEnv[viteKey]!.trim()
          : '';
      if (prodVal && !isProductionEnvToken(process.env[viteKey])) {
        shadowedViteProdDefines[`import.meta.env.${viteKey}`] = JSON.stringify(prodVal);
      }
    }
  }

  const appVersion = resolveAppVersion(rootDir);
  const gitSha = resolveGitCommitSha(rootDir);
  const buildTime = resolveBuildTimestamp();

  return {
    __BILIMYOL_LOOPBACK_BUILD_ALLOWED__: JSON.stringify(allowLoopbackBuild),
    __BILIMYOL_APP_VERSION__: JSON.stringify(appVersion),
    __BILIMYOL_GIT_SHA__: JSON.stringify(gitSha),
    __BILIMYOL_BUILD_TIME__: JSON.stringify(buildTime),
    ...(isVitest
      ? {}
      : {
          __BILIMYOL_VERCEL_ENV__: JSON.stringify(
            resolveEnvWithProdPrecedence('VERCEL_ENV', dotenvEnv, fileEnv, process.env),
          ),
          __BILIMYOL_APP_ENV__: JSON.stringify(
            resolveEnvWithProdPrecedence('APP_ENV', dotenvEnv, fileEnv, process.env),
          ),
          ...shadowedViteProdDefines,
        }),
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  return {
    plugins: [
      bilimyolLessonShardsPlugin(),
      bilimyolProjectPinnedCspPlugin(mode, ROOT_DIR),
      tailwindcss(),
      react(),
    ],
    define: resolveViteEnvDefine(mode, ROOT_DIR),
  resolve: {
    alias: {
      '@': path.resolve(ROOT_DIR, 'src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
            { name: 'vendor-supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 15 },
            { name: 'vendor-motion', test: /node_modules[\\/]framer-motion[\\/]/, priority: 15 },
            { name: 'vendor-katex', test: /node_modules[\\/]katex[\\/]/, priority: 15 },
            { name: 'vendor-icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 14 },
            {
              name: 'questionAnswerKeys-runtime',
              test: /src[\\/]core[\\/]runtime[\\/]questionAnswerKeys\.ts/,
              priority: 20,
              includeDependenciesRecursively: false,
            },
            {
              name: 'app-shell',
              test: /(?:virtual:bilimyol-lesson-shards|src[\\/](?:core[\\/](?!.*(?:messages\.ru|questionAnswerKeys))|app[\\/](?:config|router|store[\\/]use(?:Course|Learner)Store\.ts)|domain[\\/](?:personalization[\\/](?:learningRuntime|learningStart)\.ts|entities[\\/](?:Course|Skill|Question)\.ts)|presentation[\\/]components[\\/](?:Button|BilimYolLogo|PreferencesBar|SectionState|PageHeader|Badge|Card|Progress|IconButton|Avatar|Modal|YolchiAIMascot|AppErrorBoundary|RouteErrorBoundary|withMotionPreferences)\.tsx))/,
              priority: 19,
            },
            {
              name: 'adaptive-shared',
              test: /src[\\/](?:app[\\/]store[\\/]useRoadmapStore\.ts|domain[\\/](?:entities[\\/]LearningPathNode|personalization[\\/](?:AdaptiveCycleEngine|RouteEngine|SkillScoringEngine|FlashcardSrsEngine)|usecases[\\/]GetRoadmapUseCase)\.ts|features[\\/](?:adaptive[\\/]AdaptiveCyclePanel\.tsx|reinforcement[\\/]reinforcementNodeId\.ts)|presentation[\\/]components[\\/]WeeklyActivity\.tsx)/,
              priority: 18,
            },
            {
              name: 'lesson-shared',
              test: /(?:node_modules[\\/]zustand[\\/]vanilla[\\/]shallow|src[\\/](?:app[\\/]store[\\/]useLessonStore\.ts|domain[\\/](?:entities[\\/](?:LessonMedia|Lesson)|usecases[\\/]StartLessonUseCase)\.ts|features[\\/]lesson[\\/](?:lessonRecoveryStorage|readingPosition)\.ts|features[\\/]lesson[\\/](?:LessonMediaPlayer|FlashcardDeck)\.tsx|presentation[\\/]components[\\/](?:LearningText|CodeBlock|codeDetection|katexRuntime)\.(?:ts|tsx)))/,
              priority: 18,
            },
            {
              name: 'supabase-repos',
              test: /src[\\/]data[\\/]repositories[\\/]Supabase(?:Learner|Course|Lesson)Repository\.ts/,
              priority: 17,
            },
            {
              name: 'InMemory-demo-core',
              test: /src[\\/]data[\\/](?:repositories[\\/]InMemory(?:DemoFacade|LearnerRepository|CourseRepository|LessonRepository)\.ts|datasources[\\/](?:courses|skills|roadmaps|english[\\/]roadmapNodes)\.ts)/,
              priority: 16,
              includeDependenciesRecursively: false,
            },
            { name: 'flashcards-meta', test: /src[\\/]data[\\/]datasources[\\/]english[\\/]flashcardSrsMeta\.ts/, priority: 18 },
            { name: 'flashcards-english-a1', test: /src[\\/]data[\\/]datasources[\\/]english[\\/]flashcardCatalog\.ts/, priority: 17 },
            { name: 'flashcards-english-a2b1', test: /src[\\/]data[\\/]datasources[\\/]english[\\/](flashcardCatalogA2B1|flashcards)\.ts/, priority: 16 },
            { name: 'lessons-stem', test: /(?:src[\\/]data[\\/]datasources[\\/](?:stemLessons|starterLessons)\.ts|content[\\/](?:math|it|logic)[\\/]curriculum\.json)/, priority: 16 },
            { name: 'demo-english-a1', test: /content[\\/]english[\\/]a1-curriculum\.json/, priority: 15 },
            { name: 'demo-english-a2', test: /content[\\/]english[\\/]a2-curriculum\.json/, priority: 15 },
            { name: 'demo-english-b1', test: /content[\\/]english[\\/]b1-curriculum\.json/, priority: 15 },
          ],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 15000,
    // Local snapshots and worktree copies are not part of this test suite.
    exclude: ['**/node_modules/**', '**/dist/**', 'artifacts/**', '.claude/**', '**/.claude/**', '.agents/**', '**/.agents/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/__tests__/**',
        'src/test/**',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.spec.{ts,tsx}',
        'src/**/*.d.ts',
      ],
      reporter: ['text-summary', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage/web',
      // Floor set just below the measured W6-B1 baseline (lines 80.70%,
      // statements 77.84%, functions 72.71%, branches 69.62%) so coverage can
      // only ratchet up; raise these when the baseline improves.
      thresholds: {
        lines: 80,
        statements: 77,
        functions: 72,
        branches: 69,
      },
    },
  },
  };
});
