import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'url';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const LESSON_SHARDS_VIRTUAL_ID = 'virtual:bilimyol-lesson-shards';
const RESOLVED_LESSON_SHARDS_ID = '\0virtual:bilimyol-lesson-shards';
const LESSON_SHARD_PREFIX = 'virtual:bilimyol-lesson-shard/';
const RESOLVED_LESSON_SHARD_PREFIX = '\0virtual:bilimyol-lesson-shard/';

function bilimyolLessonShardsPlugin(): Plugin {
  const lessonMap = new Map<string, { isEnglish: boolean; json: string }>();

  const loadAllLessons = () => {
    lessonMap.clear();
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
          lessonMap.set(lesson.id, {
            isEnglish: src.isEnglish,
            json: JSON.stringify(lesson),
          });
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
          const safeId = lessonId.replace(/[^a-zA-Z0-9_-]/g, '_');
          const chunkPrefix = meta.isEnglish ? 'demo-english-shard-' : 'lessons-shard-';
          cases.push(
            `    case ${JSON.stringify(lessonId)}: return import(${JSON.stringify(`${LESSON_SHARD_PREFIX}${chunkPrefix}${safeId}`)}).then((m) => m.default);`,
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
        const lessonId = key.replace(/^(?:demo-english-shard-|lessons-shard-)/, '');
        const entry = lessonMap.get(lessonId);
        if (!entry) return 'export default null;';
        return `export default ${entry.json};`;
      }
      return null;
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    bilimyolLessonShardsPlugin(),
    tailwindcss(),
    react(),
  ],
  define: {
    __BILIMYOL_VERCEL_ENV__: JSON.stringify(process.env.VERCEL_ENV ?? ''),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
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
              test: /(?:virtual:bilimyol-lesson-shards|src[\\/](?:core[\\/](?!.*(?:messages\.ru|questionAnswerKeys))|app[\\/](?:config|router|store[\\/]use(?:Course|Learner)Store\.ts)|domain[\\/](?:personalization[\\/](?:learningRuntime|learningStart)\.ts|entities[\\/](?:Course|Skill)\.ts)|presentation[\\/]components[\\/](?:Button|BilimYolLogo|PreferencesBar|SectionState|PageHeader|Badge|Card|Progress|IconButton|Avatar|Modal|YolchiAIMascot|AppErrorBoundary|RouteErrorBoundary|withMotionPreferences)\.tsx))/,
              priority: 19,
            },
            {
              name: 'adaptive-shared',
              test: /src[\\/](?:app[\\/]store[\\/]useRoadmapStore\.ts|domain[\\/](?:personalization[\\/](?:AdaptiveCycleEngine|RouteEngine|SkillScoringEngine|FlashcardSrsEngine)|usecases[\\/]GetRoadmapUseCase)\.ts|features[\\/]adaptive[\\/]AdaptiveCyclePanel\.tsx|presentation[\\/]components[\\/]WeeklyActivity\.tsx)/,
              priority: 18,
            },
            {
              name: 'lesson-shared',
              test: /(?:node_modules[\\/]zustand[\\/]vanilla[\\/]shallow|src[\\/](?:app[\\/]store[\\/]useLessonStore\.ts|domain[\\/](?:entities[\\/](?:Question|LessonMedia|Lesson|LearningPathNode)|usecases[\\/]StartLessonUseCase)\.ts|features[\\/]lesson[\\/](?:lessonRecoveryStorage|readingPosition)\.ts|features[\\/]lesson[\\/](?:LessonMediaPlayer|FlashcardDeck)\.tsx|presentation[\\/]components[\\/](?:LearningText|CodeBlock|codeDetection|katexRuntime)\.(?:ts|tsx)))/,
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
  },
});
