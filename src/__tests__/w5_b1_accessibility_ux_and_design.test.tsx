// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
import { App } from '@/App';
import { Badge } from '@/presentation/components/Badge';
import { Button } from '@/presentation/components/Button';
import { DashboardView } from '@/features/dashboard/DashboardView';
import { RoadmapView } from '@/features/roadmap/RoadmapView';
import { KnowledgeMapView } from '@/features/knowledge-map/KnowledgeMapView';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { ProfileView } from '@/features/profile/ProfileView';
import { FlashcardDeck } from '@/features/lesson/FlashcardDeck';
import { AuthProvider } from '@/core/context/AuthContext';
import { usePreferences } from '@/core/preferences/preferences';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_SKILLS } from '@/data/datasources/skills';
import type { Lesson } from '@/domain/entities/Lesson';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { LearningPath } from '@/domain/entities/LearningPathNode';

const ROOT = resolve(__dirname, '../..');

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function parseColor(raw: string, baseBg: [number, number, number]): [number, number, number] {
  const trimmed = raw.trim();
  if (trimmed.startsWith('#')) {
    return hexToRgb(trimmed);
  }
  const rgba = trimmed.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
  );
  if (rgba) {
    const r = Number(rgba[1]);
    const g = Number(rgba[2]);
    const b = Number(rgba[3]);
    const a = rgba[4] !== undefined ? Number(rgba[4]) : 1;
    return [
      Math.round(r * a + baseBg[0] * (1 - a)),
      Math.round(g * a + baseBg[1] * (1 - a)),
      Math.round(b * a + baseBg[2] * (1 - a)),
    ];
  }
  throw new Error(`Unsupported CSS color format: ${raw}`);
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(fg: [number, number, number], bg: [number, number, number]): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractCssVars(css: string, selectorRegex: RegExp): Record<string, string> {
  const vars: Record<string, string> = {};
  let match: RegExpExecArray | null;
  while ((match = selectorRegex.exec(css)) !== null) {
    const body = match[1];
    const declRegex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
    let d: RegExpExecArray | null;
    while ((d = declRegex.exec(body)) !== null) {
      vars[d[1].trim()] = d[2].trim();
    }
  }
  return vars;
}

function makeProfile(selectedCourseId = 'course_math_01'): LearnerProfile {
  return {
    id: 'student_w5_b1',
    name: 'Dilnoza Karimova',
    selectedCourseId,
    goal: 'mastery',
    initialLevel: 'intermediate',
    courseLevels: { [selectedCourseId]: 'intermediate' },
    scoresByCourse: {
      course_math_01: {
        skill_math_algebra: {
          skillId: 'skill_math_algebra',
          courseId: 'course_math_01',
          score: 65,
          masteryLevel: 'developing',
          attemptCount: 3,
          lastUpdated: Date.now(),
        },
      },
    },
    completedLessonIds: ['lesson_math_starter'],
    completedNodeIds: [],
    completedReinforcementIds: [],
    xp: 120,
    streakDays: 3,
    dailyMinutes: 30,
    lastActiveDate: '2026-12-01',
    createdAt: Date.now(),
  };
}

function makeMultiQuizLesson(requiresMastery = false): Lesson {
  return {
    id: 'lesson_w5_b1_multi_quiz',
    courseId: 'course_math_01',
    skillId: 'skill_math_algebra',
    title: 'Multi-Quiz Step Navigation',
    titleRu: 'Навигация по шагам с тестами',
    estimatedMinutes: 10,
    summary: 'Verify step pills and final step recovery.',
    requiresMastery,
    steps: [
      {
        id: 'step_1',
        stepNumber: 1,
        type: 'concept',
        title: 'Nazariya bosqichi',
        content: 'Boshlang‘ich tushuntirish.',
      },
      {
        id: 'step_2',
        stepNumber: 2,
        type: 'interactive_question',
        title: 'Birinchi nazorat savoli',
        content: 'Avval bu savolga javob bering.',
        interactiveQuestion: {
          id: 'q_w5_b1_step_2',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '2 + 3 nechiga teng?',
          options: ['4', '5', '6', '7'],
          correctIndex: 1,
          difficulty: 'easy',
          explanation: '2 + 3 = 5.',
        },
      },
      {
        id: 'step_3',
        stepNumber: 3,
        type: 'interactive_question',
        title: 'Yakuniy nazorat savoli',
        content: 'Yakuniy qadam savoli.',
        interactiveQuestion: {
          id: 'q_w5_b1_step_3',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '3 × 4 nechiga teng?',
          options: ['7', '10', '12', '14'],
          correctIndex: 2,
          difficulty: 'easy',
          explanation: '3 × 4 = 12.',
        },
      },
    ],
    reinforcementExercise: {
      id: 'q_w5_b1_reinf',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      text: '4 + 4 = ?',
      options: ['6', '8', '10', '12'],
      correctIndex: 1,
      difficulty: 'easy',
      explanation: '4 + 4 = 8.',
    },
  };
}

describe('W5-B1 Accessibility, Formula UX, Navigation Chrome & Design System', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    usePreferences.setState({ theme: 'light', language: 'uz' });
    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    const mathSkills = SEED_SKILLS.filter((s) => s.courseId === 'course_math_01');
    const profile = makeProfile('course_math_01');
    const roadmap: LearningPath = {
      id: 'path_math_w5_b1',
      courseId: 'course_math_01',
      title: 'Matematika yo‘l xaritasi',
      activeNodeId: 'node_math_alg',
      updatedAt: Date.now(),
      nodes: [
        {
          id: 'node_math_alg',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          title: 'Algebra asoslari',
          description: 'Kvadratni ochish',
          status: 'available',
          order: 1,
          orderIndex: 1,
          requiredScore: 70,
          isReinforcement: false,
          estimatedMinutes: 10,
          prerequisites: [],
          targetLessonId: 'lesson_math_algebra_01',
        },
      ],
    };
    useCourseStore.setState({
      courses: SEED_COURSES,
      activeCourse: mathCourse,
      activeCourseSkills: mathSkills,
      isLoading: false,
      error: null,
    });
    useLearnerStore.setState({
      profile,
      isLoading: false,
    });
    window.scrollTo = vi.fn();
    useRoadmapStore.setState({
      roadmap,
      isLoading: false,
      error: null,
    });
    useLessonStore.getState().clearSession();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('FIX-P0-19: Systemic Web Light & Dark WCAG AA Contrast', () => {
    it('defines semantic status & CTA tokens with >= 4.5:1 sRGB contrast in both Light and Dark themes', () => {
      const css =
        readFileSync(resolve(ROOT, 'src/index.css'), 'utf8') +
        '\n' +
        readFileSync(resolve(ROOT, 'src/theme.css'), 'utf8');

      const lightVars = extractCssVars(css, /:root\s*\{([^}]+)\}/g);
      const darkVars = extractCssVars(css, /:root\[data-theme="dark"\]\s*\{([^}]+)\}/g);

      const lightPaper = parseColor(lightVars['--color-paper'], [255, 255, 255]);
      const darkPaper = parseColor(darkVars['--color-paper'], [16, 20, 38]);

      expect(lightVars['--cta-primary']).toBeTruthy();
      expect(darkVars['--cta-primary'] ?? lightVars['--cta-primary']).toBeTruthy();
      const white: [number, number, number] = [255, 255, 255];

      // CTA primary button contrast with white text >= 4.5:1 in both modes
      expect(
        contrastRatio(white, parseColor(lightVars['--cta-primary'], lightPaper)),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(
          white,
          parseColor(darkVars['--cta-primary'] ?? lightVars['--cta-primary'], darkPaper),
        ),
      ).toBeGreaterThanOrEqual(4.5);

      // Core text tokens on paper >= 4.5:1 in both Light and Dark
      for (const token of [
        '--color-ink',
        '--color-graphite',
        '--color-slatefine',
        '--color-faint',
        '--color-brand',
        '--color-brand-dark',
        '--color-path',
        '--color-mint',
        '--color-amber',
        '--color-coral',
      ]) {
        expect(lightVars[token], `missing light ${token}`).toBeTruthy();
        expect(darkVars[token], `missing dark ${token}`).toBeTruthy();
        expect(
          contrastRatio(parseColor(lightVars[token], lightPaper), lightPaper),
          `light ${token} contrast`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(parseColor(darkVars[token], darkPaper), darkPaper),
          `dark ${token} contrast`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      // Semantic status badge triplets >= 4.5:1 in both Light and Dark
      for (const tone of ['emerald', 'amber', 'rose', 'teal', 'purple', 'blue']) {
        const bgKey = `--status-${tone}-bg`;
        const fgKey = `--status-${tone}-fg`;
        const borderKey = `--status-${tone}-border`;
        expect(lightVars[bgKey], `missing light ${bgKey}`).toBeTruthy();
        expect(lightVars[fgKey], `missing light ${fgKey}`).toBeTruthy();
        expect(lightVars[borderKey], `missing light ${borderKey}`).toBeTruthy();
        expect(darkVars[bgKey], `missing dark ${bgKey}`).toBeTruthy();
        expect(darkVars[fgKey], `missing dark ${fgKey}`).toBeTruthy();
        expect(darkVars[borderKey], `missing dark ${borderKey}`).toBeTruthy();

        const lightBg = parseColor(lightVars[bgKey], lightPaper);
        const lightFg = parseColor(lightVars[fgKey], lightBg);
        expect(contrastRatio(lightFg, lightBg), `light status ${tone}`).toBeGreaterThanOrEqual(4.5);

        const darkBg = parseColor(darkVars[bgKey], darkPaper);
        const darkFg = parseColor(darkVars[fgKey], darkBg);
        expect(contrastRatio(darkFg, darkBg), `dark status ${tone}`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('renders Badge, Button, DashboardView, ProfileView, and FlashcardDeck with WCAG-safe semantic classes', () => {
      const { container: badgeRoot } = render(
        <div>
          <Badge variant="emerald">Emerald</Badge>
          <Badge variant="amber">Amber</Badge>
          <Badge variant="rose">Rose</Badge>
          <Badge variant="teal">Teal</Badge>
          <Badge variant="purple">Purple</Badge>
        </div>,
      );
      const badgeHtml = badgeRoot.innerHTML;
      expect(badgeHtml).toContain('var(--status-emerald-fg)');
      expect(badgeHtml).toContain('var(--status-amber-fg)');
      expect(badgeHtml).toContain('var(--status-rose-fg)');
      expect(badgeHtml).toContain('var(--status-teal-fg)');
      expect(badgeHtml).toContain('var(--status-purple-fg)');
      for (const badHex of ['#67E8F9', '#6EE7B7', '#FCD34D', '#FDA4AF', '#C4B5FD']) {
        expect(badgeHtml).not.toContain(badHex);
      }
      cleanup();

      const { container: btnRoot } = render(
        <div>
          <Button variant="cyan">Cyan</Button>
          <Button variant="coral">Coral</Button>
          <Button variant="success">Success</Button>
        </div>,
      );
      expect(btnRoot.innerHTML).not.toContain('#22D3EE');
      expect(btnRoot.innerHTML).not.toContain('#06B6D4');
      expect(btnRoot.innerHTML).not.toContain('#EC4899');
      expect(btnRoot.innerHTML).not.toContain('#10B981');
      cleanup();

      const { container: profileRoot } = render(
        <AuthProvider>
          <ProfileView
            onSignOut={() => {}}
            onChooseSubject={() => {}}
            onOpenLearningPlan={() => {}}
          />
        </AuthProvider>,
      );
      expect(profileRoot.innerHTML).not.toContain('from-white');
      cleanup();

      const { container: deckRoot } = render(
        <FlashcardDeck
          cards={[
            {
              id: 'fc_1',
              front: 'Hello',
              backUz: 'Salom',
              backRu: 'Привет',
              example: 'Hello, Ali!',
              exampleUz: 'Salom, Ali!',
              exampleRu: 'Привет, Али!',
            },
          ]}
        />,
      );
      expect(deckRoot.innerHTML).toContain('var(--cta-primary)');
      expect(deckRoot.innerHTML).not.toMatch(/\bbg-brand\s+text-white\b/);
    });
  });

  describe('FIX-P0-20: Web Lesson Step-Pills Accuracy & Final-Step Recovery', () => {
    it('does not mark skipped quiz steps as passed and navigates via "Javobsiz savolga o‘tish" on the final step', async () => {
      const lesson = makeMultiQuizLesson(false);
      vi.spyOn(useLessonStore.getState(), 'loadLesson').mockImplementation(async () => {
        useLessonStore.setState({
          currentLesson: lesson,
          lessonSessionId: 1,
          currentStepIndex: 0,
          isLoading: false,
          error: null,
          answeredQuestionIds: [],
          lastAnswerResult: null,
        });
      });

      render(
        <AuthProvider>
          <InteractiveLessonView
            lessonId={lesson.id}
            onFinish={() => {}}
            onBackToRoadmap={() => {}}
          />
        </AuthProvider>,
      );

      const nav = await screen.findByRole('navigation', { name: 'Dars qadamlari' });
      const stepButtons = Array.from(nav.querySelectorAll('button'));
      expect(stepButtons).toHaveLength(3);

      // Jump from Step 1 straight to Final Step (Step 3), skipping Step 2 quiz!
      fireEvent.click(stepButtons[2]);

      await waitFor(() => {
        expect(useLessonStore.getState().currentStepIndex).toBe(2);
      });

      // Skipped Step 2 quiz MUST NOT be marked as passed
      const updatedButtons = Array.from(
        screen.getByRole('navigation', { name: 'Dars qadamlari' }).querySelectorAll('button'),
      );
      expect(updatedButtons[1].getAttribute('data-step-passed')).toBe('false');
      expect(updatedButtons[1].className).not.toContain('#6EE7B7');

      // Simulate answering Step 3 quiz correctly while Step 2 remains unanswered
      useLessonStore.setState({
        answeredQuestionIds: ['q_w5_b1_step_3'],
        lastAnswerResult: {
          isCorrect: true,
          selectedOption: '12',
          correctOption: '12',
          explanation: '3 × 4 = 12.',
          xpAwarded: 2,
        },
      });
      // Re-submit via option click to enter submitted state
      vi.spyOn(useLessonStore.getState(), 'submitAnswer').mockResolvedValue({
        isCorrect: true,
        selectedOption: '12',
        correctOption: '12',
        explanation: '3 × 4 = 12.',
        xpAwarded: 2,
      });
      fireEvent.click(screen.getByText('12'));
      fireEvent.click(screen.getByRole('button', { name: /TEKSHIRISH/i }));

      const goToUnansweredBtn = await screen.findByRole('button', {
        name: /Javobsiz savolga o‘tish/i,
      });
      fireEvent.click(goToUnansweredBtn);

      await waitFor(() => {
        expect(useLessonStore.getState().currentStepIndex).toBe(1);
      });
    });

    it('surfaces an inline error near the action bar if nextStep fails on final step with unanswered mastery checkpoint', async () => {
      const masteryLesson = makeMultiQuizLesson(true);
      useLessonStore.setState({
        currentLesson: masteryLesson,
        lessonSessionId: 2,
        currentStepIndex: 2,
        isLoading: false,
        error: null,
        answeredQuestionIds: [],
      });

      await useLessonStore.getState().nextStep();
      expect(useLessonStore.getState().error).toBeTruthy();

      vi.spyOn(useLessonStore.getState(), 'loadLesson').mockImplementation(async () => {});
      render(
        <AuthProvider>
          <InteractiveLessonView
            lessonId={masteryLesson.id}
            onFinish={() => {}}
            onBackToRoadmap={() => {}}
          />
        </AuthProvider>,
      );

      expect(screen.getByTestId('lesson-inline-error')).toBeTruthy();
    });
  });

  describe('FIX-P1-32: Dashboard Bilim Xaritasi Tile, Segmented Switcher, Cross-Course Switch & Single Workspace Chrome', () => {
    it('wires Dashboard "Bilim xaritasi" tile to onOpenKnowledgeMap instead of onOpenRoadmap', () => {
      const onOpenRoadmap = vi.fn();
      const onOpenKnowledgeMap = vi.fn();
      render(
        <AuthProvider>
          <DashboardView
            onContinueLesson={() => {}}
            onOpenRoadmap={onOpenRoadmap}
            onOpenKnowledgeMap={onOpenKnowledgeMap}
            onOpenCourses={() => {}}
            onOpenOnboarding={() => {}}
            onStartPlacement={() => {}}
            onOpenAITutor={() => {}}
            onOpenProgress={() => {}}
            onOpenProfile={() => {}}
          />
        </AuthProvider>,
      );

      const mapButton = screen.getByRole('button', { name: 'Bilim xaritasi' });
      fireEvent.click(mapButton);
      expect(onOpenKnowledgeMap).toHaveBeenCalledTimes(1);
      expect(onOpenRoadmap).not.toHaveBeenCalled();
    });

    it('renders Roadmap / Knowledge-Map segmented toggle on both RoadmapView and KnowledgeMapView', () => {
      const onOpenKnowledgeMap = vi.fn();
      render(
        <AuthProvider>
          <RoadmapView
            onStartLesson={() => {}}
            onOpenKnowledgeMap={onOpenKnowledgeMap}
            onChooseCourse={() => {}}
            onConfigure={() => {}}
          />
        </AuthProvider>,
      );
      const roadmapSwitcher = screen.getByRole('navigation', { name: /Ta’lim yo‘li|Bilim xaritasi/i });
      const mapTab = Array.from(roadmapSwitcher.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Bilim xaritasi'),
      );
      expect(mapTab).toBeTruthy();
      fireEvent.click(mapTab!);
      expect(onOpenKnowledgeMap).toHaveBeenCalledTimes(1);
      cleanup();

      const onProceedToRoadmap = vi.fn();
      render(
        <AuthProvider>
          <KnowledgeMapView
            onProceedToRoadmap={onProceedToRoadmap}
            onStartPlacement={() => {}}
            onChooseCourse={() => {}}
          />
        </AuthProvider>,
      );
      const mapSwitcher = screen.getByRole('navigation', { name: /Ta’lim yo‘li|Bilim xaritasi/i });
      const pathTab = Array.from(mapSwitcher.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Ta’lim yo‘li'),
      );
      expect(pathTab).toBeTruthy();
      fireEvent.click(pathTab!);
      expect(onProceedToRoadmap).toHaveBeenCalledTimes(1);
    });

    it('offers a 1-tap Switch Course & Open Lesson CTA with an h1 heading on cross-course lesson mismatch', async () => {
      const englishLesson: Lesson = {
        ...makeMultiQuizLesson(false),
        id: 'lesson_eng_starter',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'First English Words',
      };
      vi.spyOn(useLessonStore.getState(), 'loadLesson').mockImplementation(async () => {
        useLessonStore.setState({
          currentLesson: englishLesson,
          lessonSessionId: 5,
          currentStepIndex: 0,
          isLoading: false,
          error: null,
        });
      });
      const selectCourseSpy = vi
        .spyOn(useCourseStore.getState(), 'selectCourseById')
        .mockImplementation(async (courseId: string) => {
          const target = SEED_COURSES.find((c) => c.id === courseId) ?? null;
          useCourseStore.setState({ activeCourse: target });
        });

      render(
        <AuthProvider>
          <InteractiveLessonView
            lessonId="lesson_eng_starter"
            onFinish={() => {}}
            onBackToRoadmap={() => {}}
          />
        </AuthProvider>,
      );

      const h1 = await screen.findByRole('heading', { level: 1, name: /Dars noto‘g‘ri fanda/i });
      expect(h1).toBeTruthy();

      const switchBtn = screen.getByRole('button', { name: /Ingliz tili.*ochish/i });
      fireEvent.click(switchBtn);

      await waitFor(() => {
        expect(selectCourseSpy).toHaveBeenCalledWith('course_eng_01');
      });
    });

    it('folds preferences into Navbar on workspace views so global .preferences-bar is omitted while #interface-language stays unique', async () => {
      window.localStorage.setItem('bilimyol.product_tour_completed', 'true');
      window.history.replaceState(null, '', '/');

      const { container } = render(<App />);

      // On Login (non-workspace), global .preferences-bar is present with unique #interface-language
      const demoBtn = await screen.findByRole('button', { name: /Demo|Namuna/i });
      expect(container.querySelector('.preferences-bar')).toBeTruthy();
      expect(container.querySelectorAll('#interface-language')).toHaveLength(1);

      // Enter workspace via demo mode and navigate to dashboard if needed
      fireEvent.click(demoBtn);

      await waitFor(
        () => {
          expect(container.querySelector('.workspace-shell')).toBeTruthy();
          expect(container.querySelectorAll('#interface-language')).toHaveLength(1);
        },
        { timeout: 5000 },
      );

      expect(container.querySelector('.preferences-bar')).toBeNull();
      expect(container.querySelectorAll('#interface-language')).toHaveLength(1);
    });
  });

  describe('FIX-P2-16: Layered CSS Cascade, Pre-Paint theme-color & EdTech UI Dashboard Rules', () => {
    it('wraps component classes inside @layer components with -6px hover lift and removes ! hacks across all TSX components', () => {
      const indexCss = readFileSync(resolve(ROOT, 'src/index.css'), 'utf8');
      const themeCss = readFileSync(resolve(ROOT, 'src/theme.css'), 'utf8');
      const combined = indexCss + '\n' + themeCss;

      expect(combined).toContain('@layer components');
      expect(combined).toMatch(/\.cosmos-card-hover:hover[\s\S]*?translateY\(-6px\)/);
      expect(combined).not.toMatch(/\.fade-up\s*\{[^}]*\bboth\b/);

      const allTsxFiles = (readdirSync(resolve(ROOT, 'src'), { recursive: true }) as string[])
        .filter((f) => f.endsWith('.tsx') && !f.includes('__tests__'));
      expect(allTsxFiles.length).toBeGreaterThan(20);

      for (const relPath of allTsxFiles) {
        const src = readFileSync(resolve(ROOT, 'src', relPath), 'utf8');
        expect(src, `src/${relPath} should not use Tailwind ! overrides`).not.toMatch(
          /(?:^|[\s'"`])(?:!(?:p|px|py|pt|pb|pl|pr|m|mx|my|gap|bg|text|border|size|w|h|flex|grid|hidden|block|inline|rounded|shadow|opacity|top|bottom|left|right)-|(?:gap|p|px|py|pt|pb|pl|pr|m|mx|my|border|bg|text|size|w|h|rounded|shadow)-[a-z0-9./[\]-]+!)/,
        );
      }
    });

    it('syncs meta[name="theme-color"] pre-paint in index.html for both Light and Dark modes', () => {
      const indexHtml = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
      const metaPos = indexHtml.indexOf('name="theme-color"');
      const scriptMatch = indexHtml.match(/<script>([\s\S]*?)<\/script>/);
      expect(metaPos).toBeGreaterThan(-1);
      expect(scriptMatch).toBeTruthy();
      expect(metaPos).toBeLessThan(indexHtml.indexOf('<script>'));
      expect(indexHtml).toContain('content="#F5F6FC"');

      const metaEl = { content: '#F5F6FC', setAttribute: vi.fn((k: string, v: string) => { if (k === 'content') metaEl.content = v; }) };
      const rootEl = { dataset: {} as Record<string, string>, lang: '', style: {} as Record<string, string>, classList: { toggle: () => {} } };
      runInNewContext(scriptMatch![1], {
        document: {
          documentElement: rootEl,
          querySelector: (sel: string) => (sel === 'meta[name="theme-color"]' ? metaEl : null),
        },
        localStorage: { getItem: (k: string) => (k === 'bilimyol.theme' ? 'dark' : null) },
      });
      expect(metaEl.content).toBe('#101426');
    });

    it('applies .agents/rules/edtech-ui.md Rule 2 (.highlight + split heading) & Rule 3 (3-tier course cards) on DashboardView', () => {
      const { container } = render(
        <AuthProvider>
          <DashboardView
            onContinueLesson={() => {}}
            onOpenRoadmap={() => {}}
            onOpenKnowledgeMap={() => {}}
            onOpenCourses={() => {}}
            onOpenOnboarding={() => {}}
            onStartPlacement={() => {}}
            onOpenAITutor={() => {}}
            onOpenProgress={() => {}}
            onOpenProfile={() => {}}
          />
        </AuthProvider>,
      );

      // Donut track uses semantic var(--color-muted) instead of invisible white/8%
      expect(container.innerHTML).not.toContain('rgba(255,255,255,0.08)');
      expect(container.innerHTML).toContain('var(--color-muted)');

      // Rule 2: "Mening kurslarim" section has .highlight badge + .heading-accent split heading
      const coursesSection = container.querySelector('section[aria-labelledby="my-courses-heading"]');
      expect(coursesSection).toBeTruthy();
      expect(coursesSection!.querySelector('.highlight')).toBeTruthy();
      expect(coursesSection!.querySelector('#my-courses-heading .heading-accent')).toBeTruthy();

      // Rule 3: course cards include 3-tier structure (badge + description + progress + commonBtn CTA)
      const firstCard = coursesSection!.querySelector('article');
      expect(firstCard).toBeTruthy();
      expect(firstCard!.querySelector('.commonBtn')).toBeTruthy();
      expect(firstCard!.textContent).toContain('dars');
    });
  });
});
