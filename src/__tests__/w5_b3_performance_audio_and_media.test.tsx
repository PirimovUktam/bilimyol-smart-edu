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
import { AuthProvider, useAuth, type AuthContextType } from '@/core/context/AuthContext';
import { RegisterView } from '@/features/auth/RegisterView';
import { FlashcardDeck } from '@/features/lesson/FlashcardDeck';
import { LessonMediaPlayer } from '@/features/lesson/LessonMediaPlayer';
import { DemoShowcaseView } from '@/features/pitch/DemoShowcaseView';
import { PitchShowcaseView } from '@/features/pitch/PitchShowcaseView';
import { Formula } from '@/presentation/components/LearningText';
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

    it('mounts createRoot without awaiting Russian locale network fetch and renders NavbarSkeleton + parallel profile/course boot', () => {
      const mainSrc = fs.readFileSync(path.resolve(ROOT, 'src/main.tsx'), 'utf8');
      // Must NOT block createRoot behind `await setLanguage`
      expect(mainSrc).not.toMatch(/await\s+setLanguage\([\s\S]*?createRoot/);

      const routerSrc = fs.readFileSync(path.resolve(ROOT, 'src/app/router/AppRouter.tsx'), 'utf8');
      expect(routerSrc).not.toMatch(/<Suspense\s+fallback=\{null\}\s*>\s*<LazyNavbar/);
      expect(routerSrc).toMatch(/NavbarSkeleton/);
      expect(routerSrc).toMatch(/Promise\.all\(\s*\[/);
    });
  });

  describe('FIX-P2-27: Web React Re-Render & Main-Thread Reflow Churn', () => {
    it('memoizes AuthContext provider value and callbacks across unrelated parent re-renders', () => {
      const capturedValues: AuthContextType[] = [];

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
      try {
        function Host({ count }: { count: number }) {
          return (
            <div data-count={count}>
              <Formula source="y = 2x - 4 + \frac{1}{2}" display />
            </div>
          );
        }

        const { rerender } = render(<Host count={1} />);
        const callsAfterFirstMount = spy.mock.calls.length;
        expect(callsAfterFirstMount).toBeLessThanOrEqual(1);

        rerender(<Host count={2} />);
        rerender(<Host count={3} />);
        expect(spy.mock.calls.length).toBe(callsAfterFirstMount);
      } finally {
        spy.mockRestore();
      }
    });

    it('uses atomic/useShallow selectors, conditionally mounts modals, animates transform x instead of left, and avoids sync scrollHeight layout thrashing', () => {
      const lessonViewSrc = fs.readFileSync(
        path.resolve(ROOT, 'src/features/lesson/InteractiveLessonView.tsx'),
        'utf8',
      );
      expect(lessonViewSrc).toMatch(/useShallow/);
      expect(lessonViewSrc).not.toMatch(/\buseCourseStore\(\s*\)/);
      expect(lessonViewSrc).not.toMatch(/\buseLearnerStore\(\s*\)/);
      expect(lessonViewSrc).not.toMatch(/\buseLessonStore\(\s*\)/);
      expect(lessonViewSrc).toMatch(/showReinforcementModal\s*&&[\s\S]{0,120}<ReinforcementModal/);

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
      const demoRender = render(<DemoShowcaseView onNavigatePitch={() => {}} onNavigateApp={() => {}} />);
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
      const OriginalAudio = globalThis.Audio;
      class MockAudio {
        preload = 'auto';
        src = '';
        currentTime = 0;
        constructor(src?: string) {
          audioConstructions += 1;
          if (src) this.src = src;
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
