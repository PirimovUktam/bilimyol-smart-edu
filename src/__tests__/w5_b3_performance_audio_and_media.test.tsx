// @vitest-environment jsdom
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import katex from 'katex';
import { AuthProvider } from '@/core/context/AuthContext';
import { useAuth } from '@/core/context/useAuth';
import { RegisterView } from '@/features/auth/RegisterView';
import { FlashcardDeck } from '@/features/lesson/FlashcardDeck';
import { LessonMediaPlayer } from '@/features/lesson/LessonMediaPlayer';
import { DemoShowcaseView } from '@/features/pitch/DemoShowcaseView';
import { PitchShowcaseView } from '@/features/pitch/PitchShowcaseView';
import { Formula, LearningText } from '@/presentation/components/LearningText';
import { configureKatexLoaderForTests } from '@/presentation/components/katexRuntime';
import type { LessonFlashcard } from '@/domain/entities/Lesson';
import type { LessonMedia } from '@/domain/entities/LessonMedia';

const ROOT = process.cwd();

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (entry.isFile()) results.push(full);
  }
  return results;
}

describe('W5-B3 Web Performance, Audio, Re-Render & Media Hygiene Regression Suite', () => {
  describe('FIX-P1-04: Web Frictionless Demo Trial Entry & Compressed .m4a Audio Corpus', () => {
    it('exposes a 1-click frictionless Demo entry CTA on RegisterView so signup/email-confirmation never traps learners', async () => {
      const { container } = render(
        <AuthProvider>
          <RegisterView onNavigateLogin={() => {}} />
        </AuthProvider>,
      );

      // RegisterView must offer the 1-click Demo session button alongside registration
      const demoButtons = Array.from(container.querySelectorAll('button')).filter((btn) =>
        /Namuna hisobi|Демо|Demo/i.test(btn.textContent || ''),
      );
      expect(demoButtons.length).toBeGreaterThanOrEqual(1);
    });

    it('replaces all 71 uncompressed English .wav files in public/lesson-media/english with valid ISO-BMFF .m4a files (< 4.5 MiB total)', () => {
      const engMediaDir = path.resolve(ROOT, 'public/lesson-media/english');
      const files = walkFiles(engMediaDir);
      const wavFiles = files.filter((f) => f.toLowerCase().endsWith('.wav'));
      const m4aFiles = files.filter((f) => f.toLowerCase().endsWith('.m4a'));

      expect(wavFiles).toEqual([]);
      expect(m4aFiles.length).toBe(71);

      let totalAudioBytes = 0;
      for (const m4a of m4aFiles) {
        const buf = fs.readFileSync(m4a);
        expect(buf.length).toBeGreaterThan(256);
        // ISO-BMFF box header: bytes 4..8 == 'ftyp'
        expect(buf.subarray(4, 8).toString('ascii')).toBe('ftyp');
        totalAudioBytes += buf.length;
      }
      expect(totalAudioBytes).toBeLessThan(4.5 * 1024 * 1024);
    });
  });

  describe('FIX-P1-52: Web Startup Bundle Budget (<= 180 KiB gzip JS), Lazy Splits, Non-Blocking RU Boot & Zero-CLS NavbarSkeleton', () => {
    it(
      'keeps initial preloaded JS <= 180 KiB gzipped and excludes ProductTourView, framer-motion, katex, and confetti from entry preloads',
      async () => {
        const { execFileSync } = await import('node:child_process');
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimyol-w5b3-build-'));
        try {
          execFileSync(
            process.execPath,
            [path.resolve(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', tmpDir, '--emptyOutDir'],
            {
              cwd: ROOT,
              env: { ...process.env, NODE_ENV: 'production', VITEST: '' },
              stdio: 'pipe',
            },
          );

          const html = fs.readFileSync(path.join(tmpDir, 'index.html'), 'utf8');
          const initialJsHrefs = [
            ...[...html.matchAll(/<script\b[^>]*?\bsrc=["']([^"']+\.js)["']/gi)].map((m) => m[1]),
            ...[...html.matchAll(/<link\b[^>]*?\brel=["']modulepreload["'][^>]*?\bhref=["']([^"']+\.js)["']/gi)].map(
              (m) => m[1],
            ),
            ...[...html.matchAll(/<link\b[^>]*?\bhref=["']([^"']+\.js)["'][^>]*?\brel=["']modulepreload["']/gi)].map(
              (m) => m[1],
            ),
          ];
          const uniqueJsHrefs = [...new Set(initialJsHrefs)];
          expect(uniqueJsHrefs.length).toBeGreaterThan(0);

          let totalInitialJsGzip = 0;
          for (const href of uniqueJsHrefs) {
            const abs = path.join(tmpDir, href.replace(/^\//, ''));
            const raw = fs.readFileSync(abs);
            totalInitialJsGzip += gzipSync(raw, { level: 9 }).length;
            expect(href).not.toMatch(/vendor-motion|vendor-katex|ProductTourView|confetti/i);
          }

          expect(totalInitialJsGzip).toBeLessThanOrEqual(180 * 1024);
        } finally {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      },
      30000,
    );

    it('mounts createRoot without awaiting Russian locale network fetch, isolates courses/english/stem shards, and renders NavbarSkeleton + parallel profile/course boot', () => {
      const mainSrc = fs.readFileSync(path.resolve(ROOT, 'src/main.tsx'), 'utf8');
      // Must NOT block createRoot behind `await setLanguage`
      expect(mainSrc).not.toMatch(/await\s+setLanguage\([\s\S]*?createRoot/);

      const routerSrc = fs.readFileSync(path.resolve(ROOT, 'src/app/router/AppRouter.tsx'), 'utf8');
      expect(routerSrc).not.toMatch(/<Suspense\s+fallback=\{null\}\s*>\s*<LazyNavbar/);
      expect(routerSrc).toMatch(/NavbarSkeleton/);
      expect(routerSrc).toMatch(/Promise\.all\(\s*\[/);

      // SEED_COURSES must not pull 630+ kB of English A1-B1 curriculum JSON on non-English or Dashboard routes
      const coursesSrc = fs.readFileSync(path.resolve(ROOT, 'src/data/datasources/courses.ts'), 'utf8');
      expect(coursesSrc).not.toMatch(/from\s+['"]\.\/english(?:\/a1)?['"]/);

      // InMemoryCourseRepository must lazy-load PLACEMENT_QUESTIONS only on getPlacementQuestions()
      const demoCourseRepoSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/data/repositories/InMemoryCourseRepository.ts'),
        'utf8',
      );
      expect(demoCourseRepoSrc).not.toMatch(/^import\s+\{[^}]*PLACEMENT_QUESTIONS[^}]*\}\s+from/m);

      // English lesson loading must NOT pull stemLessons.ts (146 kB) just to permute options
      const demoLessonRepoSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/data/repositories/InMemoryLessonRepository.ts'),
        'utf8',
      );
      const engLoaderBlock = demoLessonRepoSrc.match(/async function ensureEngLevelLoaded[\s\S]*?^\}/m)?.[0] ?? '';
      expect(engLoaderBlock).toBeTruthy();
      expect(engLoaderBlock).not.toMatch(/stemLessons/);
    });

    it('guards preloadProductTourIfInitialEntry against transient chunk import errors so createRoot never aborts', async () => {
      vi.resetModules();
      const origHref = window.location.href;
      window.history.replaceState(null, '', '/');
      localStorage.removeItem('product_tour_completed');
      vi.doMock('@/features/tour/ProductTourView', () =>
        Promise.reject(new Error('Simulated Slow-4G tour chunk network error')),
      );
      try {
        const { preloadProductTourIfInitialEntry, getPreloadedProductTourView } = await import(
          '@/core/preferences/productTour'
        );
        await expect(preloadProductTourIfInitialEntry()).resolves.toBeUndefined();
        expect(getPreloadedProductTourView()).toBeNull();
      } finally {
        vi.doUnmock('@/features/tour/ProductTourView');
        window.history.replaceState(null, '', origHref);
        vi.resetModules();
      }
    });

    it('lazily initializes Supabase client across live services/repositories when cold guest boot deferred vendor-supabase', async () => {
      const supabaseConfigSrc = fs.readFileSync(path.resolve(ROOT, 'src/core/config/supabase.ts'), 'utf8');
      expect(supabaseConfigSrc).toMatch(/export\s+async\s+function\s+getSupabaseClient\b/);

      for (const relFile of [
        'src/data/services/GeminiAITutorService.ts',
        'src/data/repositories/SupabaseCourseRepository.ts',
        'src/data/repositories/SupabaseLearnerRepository.ts',
        'src/data/repositories/SupabaseLessonRepository.ts',
        'src/data/services/AdminContentService.ts',
      ]) {
        const src = fs.readFileSync(path.resolve(ROOT, relFile), 'utf8');
        // Live repositories/services must resolve client via getSupabaseClient / ensureSupabaseClient
        // rather than importing and dereferencing a cold-boot null `supabase` binding directly.
        expect(src).toMatch(/getSupabaseClient|ensureSupabaseClient/);
        expect(src).not.toMatch(/^import\s+\{[^}]*\bsupabase\b[^}]*\}\s+from/m);
      }

      const authSrc = fs.readFileSync(path.resolve(ROOT, 'src/core/context/AuthContext.tsx'), 'utf8');
      expect(authSrc).toMatch(/readStorageWithFallback\(RECOVERY_USER_STORAGE_KEY\)/);

      // Runtime proof: cold guest boot (supabase initially null, isSupabaseConfigured true)
      // lazily resolves getSupabaseClient() instead of throwing TypeError on null.functions
      vi.resetModules();
      const invokeSpy = vi.fn().mockResolvedValue({
        data: {
          tutorName: 'Yo‘lchi AI',
          answer: 'Lazy client initialized!',
          isAiGenerated: true,
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          status: 200,
        },
        error: null,
      });
      const lazyClient = { functions: { invoke: invokeSpy } };
      let currentClient: typeof lazyClient | null = null;
      vi.doMock('@/core/config/supabase', () => ({
        isSupabaseConfigured: true,
        get supabase() {
          return currentClient;
        },
        getSupabaseClient: vi.fn(async () => {
          currentClient = lazyClient;
          return lazyClient;
        }),
      }));
      vi.doMock('@/core/runtime/demoRuntime', () => ({
        isDemoRuntimeActive: () => false,
      }));
      try {
        const { GeminiAITutorService } = await import('@/data/services/GeminiAITutorService');
        const svc = new GeminiAITutorService();
        const res = await svc.askTutor({
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          message: 'Salom!',
          language: 'uz',
        });
        expect(res.answer).toBe('Lazy client initialized!');
        expect(invokeSpy).toHaveBeenCalledTimes(1);
      } finally {
        vi.doUnmock('@/core/config/supabase');
        vi.doUnmock('@/core/runtime/demoRuntime');
        vi.resetModules();
      }
    });

    it(
      'eliminates Wave-1 font preload contention, keeps initial preloaded JS <= 120 KiB gz without tailwind-merge/lesson-stores, removes framer-motion & eager ReinforcementModal from Roadmap/Lesson, and emits per-lesson shards',
      async () => {
        const indexHtml = fs.readFileSync(path.resolve(ROOT, 'index.html'), 'utf8');
        expect(indexHtml).not.toMatch(/rel=["']preload["'][^>]*Inter-latin\.woff2/i);
        expect(indexHtml).not.toMatch(/rel=["']preload["'][^>]*PlusJakartaSans-latin\.woff2/i);

        const indexCss = fs.readFileSync(path.resolve(ROOT, 'src/index.css'), 'utf8');
        expect(indexCss).toMatch(/Plus Jakarta Sans Fallback/);
        expect(indexCss).toMatch(/size-adjust:/);
        const learningPageBlock = indexCss.match(/\.learning-page\s*\{[^}]*\}/)?.[0] ?? '';
        expect(learningPageBlock).not.toMatch(/animation:\s*fadeUp/i);

        const roadmapSrc = fs.readFileSync(path.resolve(ROOT, 'src/features/roadmap/RoadmapView.tsx'), 'utf8');
        expect(roadmapSrc).not.toMatch(/^import\s+\{[^}]*\bReinforcementModal\b[^}]*\}\s+from/m);
        expect(roadmapSrc).not.toMatch(/^import\s+\{[^}]*\bFlashcardDeck\b[^}]*\}\s+from/m);

        const dashboardSrc = fs.readFileSync(path.resolve(ROOT, 'src/features/dashboard/DashboardView.tsx'), 'utf8');
        expect(dashboardSrc).not.toMatch(/^import\s+\{[^}]*useLessonStore[^}]*\}\s+from/m);

        const roadmapStoreSrc = fs.readFileSync(path.resolve(ROOT, 'src/app/store/useRoadmapStore.ts'), 'utf8');
        expect(roadmapStoreSrc).not.toMatch(/^import\s+\{[^}]*lessonRecoveryStorage|from\s+['"]@\/features\/lesson\/lessonRecoveryStorage['"]/m);

        const appRouterSrc = fs.readFileSync(path.resolve(ROOT, 'src/app/router/AppRouter.tsx'), 'utf8');
        expect(appRouterSrc).not.toMatch(/useState<string \| null>\(\(\)\s*=>\s*getCompletedWorkspaceBootstrapLearnerId\(\)\)/);

        // Every framer-motion entry/standalone surface must keep <MotionConfig reducedMotion="user">
        // because withMotionPreferences no longer eagerly imports framer-motion on CSS-only routes.
        const aiCardSrc = fs.readFileSync(path.resolve(ROOT, 'src/features/lesson/AILessonGeneratingCard.tsx'), 'utf8');
        expect(aiCardSrc).toMatch(/<MotionConfig\s+reducedMotion=["']user["']/);
        const tutorSrc = fs.readFileSync(path.resolve(ROOT, 'src/features/ai-tutor/YolchiAIChatView.tsx'), 'utf8');
        const tutorConvIdx = tutorSrc.indexOf('export function TutorConversation(');
        expect(tutorConvIdx).toBeGreaterThan(-1);
        expect(tutorSrc.slice(tutorConvIdx)).toMatch(/<MotionConfig\s+reducedMotion=["']user["']/);

        const lessonSrc = fs.readFileSync(path.resolve(ROOT, 'src/features/lesson/InteractiveLessonView.tsx'), 'utf8');
        expect(lessonSrc).not.toMatch(/from\s+['"]framer-motion['"]/);
        expect(lessonSrc).not.toMatch(/^import\s+\{[^}]*ReinforcementModal[^}]*\}\s+from/m);

        const graphSrc = fs.readFileSync(path.resolve(ROOT, 'src/features/lesson/MathFunctionGraph.tsx'), 'utf8');
        expect(graphSrc).not.toMatch(/from\s+['"]framer-motion['"]/);

        const buttonSrc = fs.readFileSync(path.resolve(ROOT, 'src/presentation/components/Button.tsx'), 'utf8');
        const progressSrc = fs.readFileSync(path.resolve(ROOT, 'src/presentation/components/Progress.tsx'), 'utf8');
        expect(buttonSrc).not.toMatch(/tailwind-merge/);
        expect(progressSrc).not.toMatch(/tailwind-merge/);

        const { execFileSync } = await import('node:child_process');
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimyol-w5b3-lcp-build-'));
        try {
          execFileSync(
            process.execPath,
            [path.resolve(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'preview', '--outDir', tmpDir, '--emptyOutDir'],
            {
              cwd: ROOT,
              env: { ...process.env, NODE_ENV: 'production', VITEST: '' },
              stdio: 'pipe',
            },
          );

          const html = fs.readFileSync(path.join(tmpDir, 'index.html'), 'utf8');
          const initialJsHrefs = [
            ...[...html.matchAll(/<script\b[^>]*?\bsrc=["']([^"']+\.js)["']/gi)].map((m) => m[1]),
            ...[...html.matchAll(/<link\b[^>]*?\brel=["']modulepreload["'][^>]*?\bhref=["']([^"']+\.js)["']/gi)].map((m) => m[1]),
            ...[...html.matchAll(/<link\b[^>]*?\bhref=["']([^"']+\.js)["'][^>]*?\brel=["']modulepreload["']/gi)].map((m) => m[1]),
          ];
          const uniqueJsHrefs = [...new Set(initialJsHrefs)];
          let totalInitialJsGzip = 0;
          for (const href of uniqueJsHrefs) {
            const raw = fs.readFileSync(path.join(tmpDir, href.replace(/^\//, '')));
            totalInitialJsGzip += gzipSync(raw, { level: 9 }).length;
          }
          expect(totalInitialJsGzip).toBeLessThanOrEqual(120 * 1024);

          const assetsDir = path.join(tmpDir, 'assets');
          const assetFiles = fs.readdirSync(assetsDir);
          const mathShard = assetFiles.find((f) => f.startsWith('lessons-shard-lesson_math_functions_03-'));
          const engShard = assetFiles.find((f) => f.startsWith('demo-english-shard-lesson_eng_a1_m1_greetings-'));
          expect(mathShard).toBeDefined();
          expect(engShard).toBeDefined();
          expect(gzipSync(fs.readFileSync(path.join(assetsDir, mathShard!)), { level: 9 }).length).toBeLessThan(10 * 1024);
          expect(gzipSync(fs.readFileSync(path.join(assetsDir, engShard!)), { level: 9 }).length).toBeLessThan(10 * 1024);

          // Dashboard, Roadmap, adaptive-shared, and InMemory-demo-core must NOT statically pull lesson-shared on initial load.
          const lessonSharedFile = assetFiles.find((f) => f.startsWith('lesson-shared-') && f.endsWith('.js'));
          expect(lessonSharedFile).toBeDefined();
          for (const prefix of ['DashboardView-', 'RoadmapView-', 'adaptive-shared-', 'InMemory-demo-core-']) {
            const chunkFile = assetFiles.find((f) => f.startsWith(prefix) && f.endsWith('.js'));
            expect(chunkFile, `Expected ${prefix} chunk`).toBeDefined();
            const chunkJs = fs.readFileSync(path.join(assetsDir, chunkFile!), 'utf8');
            const staticImports = [...chunkJs.matchAll(/(?:from\s*|(?:\bimport(?!\s*\()))["']\.\/([^"']+\.js)["']/g)].map((m) => m[1]);
            expect(staticImports, `${chunkFile} must not statically import ${lessonSharedFile}`).not.toContain(lessonSharedFile);
          }
        } finally {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      },
      30000,
    );
  });

  describe('FIX-P2-27: Web React Re-Render & Main-Thread Reflow Churn', () => {
    it('memoizes AuthContext provider value and callbacks across unrelated parent re-renders', () => {
      const capturedValues: Array<ReturnType<typeof useAuth>> = [];

      function ConsumerProbe() {
        const ctx = useAuth();
        capturedValues.push(ctx);
        return <div data-testid="probe">{String(ctx.isDemoMode)}</div>;
      }

      function ParentWrapper() {
        const [tick, setTick] = useState(0);
        return (
          <div>
            <button type="button" onClick={() => setTick((n) => n + 1)}>
              tick-{tick}
            </button>
            <AuthProvider>
              <ConsumerProbe />
            </AuthProvider>
          </div>
        );
      }

      const { getByText } = render(<ParentWrapper />);
      const baselineCount = capturedValues.length;
      expect(baselineCount).toBeGreaterThanOrEqual(1);
      const beforeCtx = capturedValues[capturedValues.length - 1];

      act(() => {
        fireEvent.click(getByText('tick-0'));
      });

      const afterCtx = capturedValues[capturedValues.length - 1];
      expect(Object.is(beforeCtx, afterCtx)).toBe(true);
      expect(Object.is(beforeCtx.signIn, afterCtx.signIn)).toBe(true);
      expect(Object.is(beforeCtx.signUp, afterCtx.signUp)).toBe(true);
      expect(Object.is(beforeCtx.signOut, afterCtx.signOut)).toBe(true);
      expect(Object.is(beforeCtx.setDemoUser, afterCtx.setDemoUser)).toBe(true);
    });

    it('memoizes Formula rendering so parent re-renders invoke katex.renderToString 0 extra times for identical LaTeX', () => {
      const spy = vi.spyOn(katex, 'renderToString');
      const uniqueLatex = `y = 2x - 4 + \\frac{1}{${Date.now()}}`;
      try {
        function Host({ count }: { count: number }) {
          return (
            <div data-count={count}>
              <Formula source={uniqueLatex} display />
            </div>
          );
        }

        const { container, rerender } = render(<Host count={1} />);
        const callsAfterFirstMount = spy.mock.calls.length;
        expect(callsAfterFirstMount).toBe(1);
        expect(container.querySelector('math')).not.toBeNull();

        rerender(<Host count={2} />);
        rerender(<Host count={3} />);
        expect(spy.mock.calls.length).toBe(1);
      } finally {
        spy.mockRestore();
      }
    });

    it('upgrades Formula from fallback <code> to MathML when katex resolves between render and passive effect, recovers from transient import failure, and preserves LearningText overflow/block semantics', async () => {
      // 1. LearningText preserves W2-B3 break-words + whitespace-pre-wrap and avoids invalid <span><div>...</div></span> nesting
      const { container: proseContainer } = render(
        <LearningText text={'a = 1   +   2'} />,
      );
      const blockRoot = proseContainer.firstElementChild;
      expect(blockRoot?.tagName).toBe('DIV');
      expect(blockRoot?.className).toContain('break-words');
      expect(blockRoot?.className).toContain('whitespace-pre-wrap');

      const { container: inlineCodeBlockContainer } = render(
        <LearningText inline text={'Example:\n```python\nx = 1\n```'} />,
      );
      expect(inlineCodeBlockContainer.firstElementChild?.tagName).toBe('DIV');

      // 2. Simulate cold production state (katexInstance === null) where katexLoadPromise resolves right after Formula's render body (before passive useEffect) AND transient import failure recovery
      let importerCalls = 0;
      let shouldFailImport = true;
      let resolveSecondImport: ((mod: { default: typeof katex }) => void) | null = null;
      configureKatexLoaderForTests(() => {
        importerCalls += 1;
        if (shouldFailImport) {
          shouldFailImport = false;
          return Promise.reject(new Error('Simulated Slow-4G chunk drop'));
        }
        return new Promise<{ default: typeof katex }>((resolve) => {
          resolveSecondImport = resolve;
        });
      });

      try {
        // First mount triggers transient import('katex') failure -> must not permanently poison katexLoadPromise
        const firstMount = render(<Formula source="x^2 + 1" />);
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });
        expect(importerCalls).toBe(1);
        firstMount.unmount();

        // Now mount Formula A (starts 2nd import('katex'))
        const mountA = render(<Formula source="\\frac{1}{2}" />);
        expect(mountA.container.querySelector('code')).not.toBeNull();
        expect(importerCalls).toBe(2);
        expect(resolveSecondImport).not.toBeNull();

        // Resolve katex inside a sibling component's render phase AFTER Formula B renders with katexInstance === null, BEFORE Formula B's passive useEffect runs!
        function TriggerPreEffectResolve() {
          resolveSecondImport?.({ default: katex });
          return null;
        }
        const mountB = render(
          <div>
            <Formula source="\\frac{3}{4}" />
            <TriggerPreEffectResolve />
          </div>,
        );

        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
          await new Promise((r) => setTimeout(r, 0));
        });

        expect(mountA.container.querySelector('math')).not.toBeNull();
        expect(mountB.container.querySelector('math')).not.toBeNull();
        expect(mountB.container.querySelector('code')).toBeNull();

        mountA.unmount();
        mountB.unmount();
      } finally {
        configureKatexLoaderForTests(() => Promise.resolve({ default: katex }));
        const warm = render(<Formula source="1+1" />);
        await act(async () => {
          await Promise.resolve();
        });
        warm.unmount();
      }
    });

    it('uses atomic/useShallow selectors, memoizes CMS cards, conditionally mounts modals, animates transform x instead of left, and avoids sync scrollHeight layout thrashing', () => {
      const lessonViewSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/features/lesson/InteractiveLessonView.tsx'),
        'utf8',
      );
      expect(lessonViewSrc).toMatch(/useShallow/);
      expect(lessonViewSrc).not.toMatch(/\buseCourseStore\(\s*\)/);
      expect(lessonViewSrc).not.toMatch(/\buseLearnerStore\(\s*\)/);
      expect(lessonViewSrc).not.toMatch(/\buseLessonStore\(\s*\)/);
      expect(lessonViewSrc).toMatch(/showReinforcementModal\s*&&[\s\S]{0,120}<ReinforcementModal/);

      const adminViewSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/features/admin/AdminDashboardView.tsx'),
        'utf8',
      );
      const adminMemoMatches = adminViewSrc.match(/\b(?:React\.)?memo(?:<[^>]+>)?\(/g) ?? [];
      expect(adminMemoMatches.length).toBeGreaterThanOrEqual(4);

      const aiCardSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/features/lesson/AILessonGeneratingCard.tsx'),
        'utf8',
      );
      expect(aiCardSrc).not.toMatch(/animate=\{\{\s*left:/);
      expect(aiCardSrc).toMatch(/animate=\{\{\s*x:/);

      const chatSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/features/ai-tutor/YolchiAIChatView.tsx'),
        'utf8',
      );
      expect(chatSrc).not.toMatch(/useLayoutEffect\([\s\S]{0,220}scrollHeight/);

      const demoSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/features/pitch/DemoShowcaseView.tsx'),
        'utf8',
      );
      expect(demoSrc).not.toMatch(/setCurrentSeconds\(\(prev\)\s*=>\s*\{[\s\S]*?setActiveChapterIndex\(/);
    });
  });

  describe('FIX-P2-29: Web Media & Cache Hygiene (/assets/* immutable, preload="metadata", sized <img>s, single Audio, 0 dead images)', () => {
    it('configures immutable 1-year Cache-Control for /assets/(.*) in vercel.json', () => {
      const vercel = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'vercel.json'), 'utf8')) as {
        headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      };
      const assetsRule = vercel.headers.find((h) => h.source === '/assets/(.*)');
      expect(assetsRule).toBeDefined();
      const cc = assetsRule?.headers.find((h) => h.key.toLowerCase() === 'cache-control');
      expect(cc?.value).toBe('public, max-age=31536000, immutable');
    });

    it('uses preload="metadata" on /demo video and sets width, height, loading="lazy", and decoding="async" on all 5 JSX <img> elements', () => {
      const demoRender = render(
        <DemoShowcaseView
          onNavigateCourses={() => {}}
          onNavigateDashboard={() => {}}
          onNavigateAiTutor={() => {}}
          onNavigatePitch={() => {}}
        />,
      );
      const video = demoRender.container.querySelector('video');
      expect(video).not.toBeNull();
      expect(video?.getAttribute('preload')).toBe('metadata');
      demoRender.unmount();

      const sampleMedia: LessonMedia = {
        id: 'media_test_img',
        kind: 'image',
        title: 'Test visual',
        language: 'en',
        reviewStatus: 'approved',
        source: '/lesson-media/english/a1-starter-greeting.png',
        alt: 'Greeting illustration',
      };
      const mediaRender = render(<LessonMediaPlayer media={sampleMedia} lessonId="lesson_test" />);
      const lessonImg = mediaRender.container.querySelector('img');
      expect(lessonImg).not.toBeNull();
      expect(lessonImg?.getAttribute('width')).toBeTruthy();
      expect(lessonImg?.getAttribute('height')).toBeTruthy();
      expect(lessonImg?.getAttribute('loading')).toBe('lazy');
      expect(lessonImg?.getAttribute('decoding')).toBe('async');
      mediaRender.unmount();

      const cards: LessonFlashcard[] = [
        {
          id: 'fc_1',
          front: 'Morning',
          backUz: 'Ertalab',
          backRu: 'Утро',
          example: 'Good morning!',
          exampleUz: 'Xayrli tong!',
          exampleRu: 'Доброе утро!',
          imageSrc: '/lesson-media/english/a1-starter-greeting.png',
          alt: 'Morning greeting',
        },
      ];
      const fcRender = render(<FlashcardDeck cards={cards} />);
      const fcImg = fcRender.container.querySelector('img');
      expect(fcImg).not.toBeNull();
      expect(fcImg?.getAttribute('width')).toBeTruthy();
      expect(fcImg?.getAttribute('height')).toBeTruthy();
      expect(fcImg?.getAttribute('loading')).toBe('lazy');
      expect(fcImg?.getAttribute('decoding')).toBe('async');
      fcRender.unmount();

      const pitchRender = render(
        <PitchShowcaseView onNavigateDemo={() => {}} onNavigateApp={() => {}} onNavigateAiTutor={() => {}} />,
      );
      const pitchImgs = Array.from(pitchRender.container.querySelectorAll('img'));
      expect(pitchImgs.length).toBe(3);
      for (const img of pitchImgs) {
        expect(img.getAttribute('width')).toBeTruthy();
        expect(img.getAttribute('height')).toBeTruthy();
        expect(img.getAttribute('loading')).toBe('lazy');
        expect(img.getAttribute('decoding')).toBe('async');
      }
      pitchRender.unmount();
    });

    it('reuses a single HTMLAudioElement instance across multiple FlashcardDeck pronunciation taps and cleans up on unmount', () => {
      let audioConstructions = 0;
      let pauseCalls = 0;
      let srcAssignments = 0;
      const OriginalAudio = globalThis.Audio;
      class MockAudio {
        preload = 'auto';
        private _rawAttrSrc = '';
        currentTime = 0;
        constructor(src?: string) {
          audioConstructions += 1;
          if (src) this.src = src;
        }
        get src(): string {
          return this._rawAttrSrc ? `http://localhost:3000${this._rawAttrSrc}` : '';
        }
        set src(val: string) {
          srcAssignments += 1;
          this._rawAttrSrc = val;
        }
        getAttribute(name: string): string | null {
          return name === 'src' ? (this._rawAttrSrc || null) : null;
        }
        removeAttribute(name: string): void {
          if (name === 'src') this._rawAttrSrc = '';
        }
        play() {
          return Promise.resolve();
        }
        pause() {
          pauseCalls += 1;
        }
      }
      globalThis.Audio = MockAudio as unknown as typeof Audio;
      try {
        const cards: LessonFlashcard[] = [
          {
            id: 'fc_audio_1',
            front: 'Hello',
            backUz: 'Salom',
            backRu: 'Привет',
            example: 'Hello!',
            exampleUz: 'Salom!',
            exampleRu: 'Привет!',
            audioSrc: '/lesson-media/english/a1-starter-whats-your-name.m4a',
          },
        ];
        const { container, unmount } = render(<FlashcardDeck cards={cards} />);
        const audioBtn = Array.from(container.querySelectorAll('button')).find((b) =>
          (b.getAttribute('aria-label') || '').includes('Hello'),
        );
        expect(audioBtn).toBeTruthy();
        fireEvent.click(audioBtn!);
        fireEvent.click(audioBtn!);
        fireEvent.click(audioBtn!);

        expect(audioConstructions).toBe(1);
        expect(srcAssignments).toBe(1);
        unmount();
        expect(pauseCalls).toBeGreaterThanOrEqual(1);
      } finally {
        globalThis.Audio = OriginalAudio;
      }
    });

    it('prunes all 25 dead/duplicate public/images files and compresses team avatars below 100 KiB total', () => {
      const imagesDir = path.resolve(ROOT, 'public/images');
      const allImages = walkFiles(imagesDir);
      const relPaths = allImages.map((f) => path.relative(imagesDir, f).replace(/\\/g, '/')).sort();

      expect(relPaths).toEqual([
        'bilimyol-icon-192.png',
        'bilimyol-icon-512.png',
        'team/abdurauf_normuminov.jpg',
        'team/dildora_hamdamova.jpg',
        'team/oktam_pirimov.jpg',
      ]);

      const seenHashes = new Set<string>();
      let totalBytes = 0;
      for (const f of allImages) {
        const buf = fs.readFileSync(f);
        totalBytes += buf.length;
        const hash = createHash('sha256').update(buf).digest('hex');
        expect(seenHashes.has(hash)).toBe(false);
        seenHashes.add(hash);
      }
      expect(totalBytes).toBeLessThan(100 * 1024);
    });
  });
});
