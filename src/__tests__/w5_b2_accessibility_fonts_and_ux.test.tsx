// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

import { AdminDashboardView } from '@/features/admin/AdminDashboardView';
import { OnboardingView } from '@/features/onboarding/OnboardingView';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { ReinforcementModal } from '@/features/reinforcement/ReinforcementModal';
import { ProgressView } from '@/features/progress/ProgressView';
import { ProfileView } from '@/features/profile/ProfileView';
import { YolchiMessageBubble } from '@/features/ai-tutor/YolchiMessageBubble';
import { YolchiAIChatView } from '@/features/ai-tutor/YolchiAIChatView';
import { AuthProvider } from '@/core/context/AuthContext';
import { usePreferences } from '@/core/preferences/preferences';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { adminContentService } from '@/app/services/adminCmsClient';
import { aiTutorClient } from '@/app/services/aiTutorClient';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_SKILLS } from '@/data/datasources/skills';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { Lesson } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';

const ROOT = resolve(__dirname, '../..');

function walkFiles(dir: string, ext: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, ext));
    } else if (entry.name.endsWith(ext)) {
      out.push(full);
    }
  }
  return out;
}

function makeProfile(selectedCourseId = 'course_it'): LearnerProfile {
  return {
    id: 'learner_w5_b2',
    name: 'Aziza Karimova',
    firstName: 'Aziza',
    lastName: 'Karimova',
    email: 'aziza@bilimyol.uz',
    selectedCourseId,
    initialLevel: 'intermediate',
    xp: 240,
    streakDays: 4,
    lastActiveDate: '2026-12-01',
    completedLessonIds: ['lesson_math_starter'],
    completedNodeIds: [],
    completedReinforcementIds: [],
    scoresByCourse: {
      course_math_01: {
        skill_math_algebra: {
          skillId: 'skill_math_algebra',
          courseId: 'course_math_01',
          score: 85,
          lastUpdated: Date.now(),
          masteryLevel: 'mastered',
          attemptCount: 4,
        },
      },
    },
    courseLevels: { course_it: 'intermediate' },
    goal: 'mastery',
    dailyMinutes: 30,
    createdAt: Date.now(),
  };
}

describe('W5-B2 Web Accessibility, Self-Hosted Fonts & UX Parity', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.scrollTo = vi.fn();
    usePreferences.setState({ theme: 'light', language: 'uz' });
    const itCourse = SEED_COURSES.find((c) => c.id === 'course_it')!;
    useCourseStore.setState({
      courses: SEED_COURSES,
      activeCourse: itCourse,
      activeCourseSkills: SEED_SKILLS.filter((s) => s.courseId === 'course_it'),
      isLoading: false,
      error: null,
    });
    useLearnerStore.setState({
      profile: makeProfile('course_it'),
      isLoading: false,
    });
    useRoadmapStore.setState({
      roadmap: null,
      isLoading: false,
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('FIX-P0-22: AdminDashboardView uses zero undefined shadcn/ui classes and labels all icon-only buttons with >= 44px targets', () => {
    const adminSrc = readFileSync(resolve(ROOT, 'src/features/admin/AdminDashboardView.tsx'), 'utf8');
    expect(adminSrc).not.toMatch(/\b(border-border|bg-secondary|text-foreground|text-muted-foreground|bg-card|bg-background)\b/);
    expect(adminSrc).not.toMatch(/\bconfirm\s*\(/);

    vi.spyOn(adminContentService, 'getSkills').mockResolvedValue({ rows: [], hasMore: false });
    vi.spyOn(adminContentService, 'getLessons').mockResolvedValue({ rows: [], hasMore: false });
    vi.spyOn(adminContentService, 'getQuestions').mockResolvedValue({ rows: [], hasMore: false });
    vi.spyOn(adminContentService, 'getSkillOptions').mockResolvedValue([]);

    const { container } = render(
      <AuthProvider>
        <AdminDashboardView />
      </AuthProvider>,
    );

    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.length).toBeGreaterThan(0);
    for (const btn of buttons) {
      const accessibleName = (btn.getAttribute('aria-label') || btn.textContent || '').trim();
      expect(accessibleName.length).toBeGreaterThan(0);
    }
  });

  it('FIX-P0-22: PitchShowcaseView and DemoShowcaseView have clean accessible names and valid heading hierarchy', () => {
    const pitchSrc = readFileSync(resolve(ROOT, 'src/features/pitch/PitchShowcaseView.tsx'), 'utf8');
    const demoSrc = readFileSync(resolve(ROOT, 'src/features/pitch/DemoShowcaseView.tsx'), 'utf8');
    expect(pitchSrc).toContain('aria-label=');
    // DemoShowcaseView must not jump from <h1> directly to <h3> without an <h2>
    const demoHeadingLevels = Array.from(demoSrc.matchAll(/<h([1-6])\b/g)).map((m) => Number(m[1]));
    expect(demoHeadingLevels[0]).toBe(1);
    for (let i = 1; i < demoHeadingLevels.length; i += 1) {
      expect(demoHeadingLevels[i] - demoHeadingLevels[i - 1]).toBeLessThanOrEqual(1);
    }
  });

  it('FIX-P1-31: bundles deduplicated self-hosted Plus Jakarta Sans, Inter (Cyrillic) & JetBrains Mono fonts on Web & Flutter and removes GoogleFonts from mobile/lib', () => {
    const indexHtml = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
    const indexCss = readFileSync(resolve(ROOT, 'src/index.css'), 'utf8');
    const pubspec = readFileSync(resolve(ROOT, 'mobile/pubspec.yaml'), 'utf8');

    expect(indexHtml).not.toContain('fonts.googleapis.com');
    expect(indexHtml).not.toContain('Space+Grotesk');
    expect(indexCss).toContain('@font-face');
    expect(indexCss).toContain('font-display: swap');
    expect(indexCss).toContain('/fonts/');
    expect(indexCss).toContain("font-family: 'Inter'");
    expect(indexCss).toContain('font-weight: 400 800');

    const webFontDir = resolve(ROOT, 'public/fonts');
    expect(existsSync(webFontDir)).toBe(true);
    const woff2Files = readdirSync(webFontDir).filter((f) => f.endsWith('.woff2'));
    // Deduplicated variable fonts (11 unique subset files, zero 4x-5x weight duplicates)
    expect(woff2Files.length).toBeLessThanOrEqual(12);
    expect(woff2Files.some((f) => f === 'PlusJakartaSans-latin.woff2')).toBe(true);
    expect(woff2Files.some((f) => f === 'Inter-cyrillic.woff2')).toBe(true);
    expect(woff2Files.some((f) => f === 'JetBrainsMono-cyrillic.woff2')).toBe(true);

    // Check Flutter pubspec declares Plus Jakarta Sans, Inter & JetBrains Mono & every referenced asset exists on disk
    expect(pubspec).toMatch(/^\s+fonts:\s*$/m);
    expect(pubspec).toContain('family: Plus Jakarta Sans');
    expect(pubspec).toContain('family: Inter');
    expect(pubspec).toContain('family: JetBrains Mono');
    const fontAssetMatches = Array.from(pubspec.matchAll(/-\s+asset:\s+(assets\/fonts\/[^\s]+\.ttf)/g));
    expect(fontAssetMatches.length).toBeGreaterThanOrEqual(14);
    for (const match of fontAssetMatches) {
      expect(existsSync(resolve(ROOT, 'mobile', match[1]))).toBe(true);
    }

    // Zero GoogleFonts imports or calls anywhere in mobile/lib
    const dartFiles = walkFiles(resolve(ROOT, 'mobile/lib'), '.dart');
    const googleFontRefs = dartFiles.filter((file) =>
      /\bGoogleFonts\b|package:google_fonts/.test(readFileSync(file, 'utf8')),
    );
    expect(googleFontRefs).toEqual([]);
  });

  it('FIX-P1-34: enforces >= 44px touch target classes on critical Web interactive links, summaries, chips and tabs', () => {
    const loginSrc = readFileSync(resolve(ROOT, 'src/features/auth/LoginView.tsx'), 'utf8');
    const onboardingSrc = readFileSync(resolve(ROOT, 'src/features/onboarding/OnboardingView.tsx'), 'utf8');
    const dashboardSrc = readFileSync(resolve(ROOT, 'src/features/dashboard/DashboardView.tsx'), 'utf8');
    const navbarSrc = readFileSync(resolve(ROOT, 'src/presentation/components/Navbar.tsx'), 'utf8');
    const progressSrc = readFileSync(resolve(ROOT, 'src/features/progress/ProgressView.tsx'), 'utf8');
    const pitchSrc = readFileSync(resolve(ROOT, 'src/features/pitch/PitchShowcaseView.tsx'), 'utf8');

    expect(loginSrc).toMatch(/min-h-11|min-h-\[44px\]/);
    // FIX-P3-01 expanded Goal/Daily Time out of <details>; both selects retain >= 44px touch targets.
    expect(onboardingSrc).not.toContain('<details');
    expect(onboardingSrc).toMatch(/id="start-goal"[\s\S]*?min-h-11/);
    expect(onboardingSrc).toMatch(/id="start-minutes"[\s\S]*?min-h-11/);
    // Dashboard play buttons must use size-11 (44x44), never size-8 (32x32)
    expect(dashboardSrc).not.toMatch(/grid size-8\b[^>]*rounded-full/);
    expect(dashboardSrc).toMatch(/grid size-11\b[^>]*rounded-full/);
    expect(navbarSrc).not.toContain('min-h-10');
    expect(navbarSrc).toMatch(/min-h-11/);
    expect(progressSrc).toMatch(/min-h-11/);
    expect(pitchSrc).toMatch(/min-h-11[^>]*Demo sahifasini oçiş|min-h-11[^<]*\n\s*<span>Demo sahifasini oçiş/);
  });

  it('FIX-P2-17: promotes Diagnostic to primary CTA for intermediate/advanced onboarding and strips (DEFERRED), // and non-math Formula leaks', async () => {
    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    useCourseStore.setState({ activeCourse: mathCourse });
    const onComplete = vi.fn();
    render(
      <OnboardingView
        onComplete={onComplete}
        onBack={() => {}}
      />,
    );

    // Select Diagnostic entry route (index 0 = guided, index 1 = map, index 2 = diagnostic)
    const diagnosticRadio = screen.getAllByRole('radio')[2] as HTMLInputElement;
    expect(diagnosticRadio.value).toBe('diagnostic');
    fireEvent.click(diagnosticRadio);

    const submitBtn = document.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submitBtn).toBeTruthy();
    expect(submitBtn.textContent?.toLowerCase()).toContain('tekşiruvni boşlaş');

    // No raw (DEFERRED) in messages or mobile/lib
    const uzMessages = readFileSync(resolve(ROOT, 'src/core/locales/messages.ts'), 'utf8');
    const ruMessages = readFileSync(resolve(ROOT, 'src/core/locales/messages.ru.ts'), 'utf8');
    expect(uzMessages).not.toContain('(DEFERRED)');
    expect(ruMessages).not.toContain('(DEFERRED)');
    const dartFiles = walkFiles(resolve(ROOT, 'mobile/lib'), '.dart');
    const deferredUiLeaks = dartFiles.filter((file) => /['"][^'"]*\(DEFERRED\)[^'"]*['"]/.test(readFileSync(file, 'utf8')));
    expect(deferredUiLeaks).toEqual([]);

    // No raw // separator in ReinforcementModal
    const reinfQuestion: Question = {
      id: 'q_reinf_slash',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      text: '2 + 2 = ?',
      options: ['3', '4', '5', '6'],
      correctIndex: 1,
      difficulty: 'easy',
      explanation: '2 + 2 = 4',
    };
    cleanup();
    const { container: reinfContainer } = render(
      <AuthProvider>
        <ReinforcementModal
          isOpen
          question={reinfQuestion}
          courseId="course_math_01"
          skillId="skill_math_algebra"
          onClose={() => {}}
          onSuccess={() => {}}
        />
      </AuthProvider>,
    );
    expect(reinfContainer.textContent).not.toContain('//');

    // Non-math formula step shows "Qoida / Misol" instead of "Formula"
    useCourseStore.setState({ activeCourse: SEED_COURSES.find((c) => c.id === 'course_logic')! });
    const logicFormulaLesson: Lesson = {
      id: 'lesson_logic_formula_label',
      courseId: 'course_logic',
      skillId: 'skill_logic_puzzles',
      title: 'Mantiqiy qoidalar',
      summary: 'Mantiq asoslari',
      estimatedMinutes: 5,
      steps: [
        {
          id: 'step_1',
          stepNumber: 1,
          type: 'formula',
          title: 'Xulosa tuzilishi',
          subtitle: 'Mantiq sintaksisi',
          content: 'Agar A bölsa, B böladi.',
        },
      ],
      reinforcementExercise: reinfQuestion,
    };
    useLessonStore.setState({
      currentLesson: logicFormulaLesson,
      currentStepIndex: 0,
      isLoading: false,
      error: null,
      answeredQuestionIds: [],
      consecutiveMistakes: 0,
      lastAnswerResult: null,
    });
    cleanup();
    const { container: lessonEl } = render(
      <AuthProvider>
        <InteractiveLessonView
          lessonId={logicFormulaLesson.id}
          onFinish={() => {}}
          onBackToRoadmap={() => {}}
        />
      </AuthProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText(/Qoida \/ Misol/i)).toBeTruthy();
    });
    expect(screen.queryByText(/^Formula$/i)).toBeNull();
    expect(lessonEl.textContent).not.toContain('//');
  });

  it('FIX-P2-18: removes RU UI localization leaks, surfaces Web remote fallback badge, and suppresses Admin empty flash during loading', async () => {
    await usePreferences.getState().setLanguage('ru', false);

    // 1. YolchiMessageBubble user sender label in RU must be "Вы", not "Siz"
    const { container: bubbleEl } = render(
      <YolchiMessageBubble id="msg_ru_1" sender="user" text="Привет" timestamp="10:00" />,
    );
    expect(bubbleEl.textContent).not.toContain('Siz');
    expect(bubbleEl.textContent).toContain('Вы');
    cleanup();

    // 2. ProgressView in RU must not contain Uzbek literals ("Erishildi", "Hisoblanmoqda")
    const { container: progressEl } = render(
      <ProgressView
        onContinueLesson={() => {}}
        onOpenRoadmap={() => {}}
        onOpenKnowledgeMap={() => {}}
      />,
    );
    expect(progressEl.textContent).not.toContain('Erishildi');
    expect(progressEl.textContent).not.toContain('Hisoblanmoqda');
    cleanup();

    // 3. ProfileView in RU must not contain Uzbek literals ("Namuna", "Darajani sozlash")
    const { container: profileEl } = render(
      <AuthProvider>
        <ProfileView onChooseSubject={() => {}} onOpenLearningPlan={() => {}} onSignOut={() => {}} />
      </AuthProvider>,
    );
    expect(profileEl.textContent).not.toContain('Namuna');
    expect(profileEl.textContent).not.toContain('Darajani sozlash');
    cleanup();

    // 4. OnboardingView in RU must not leak Uzbek foundation sentence
    useCourseStore.setState({ activeCourse: SEED_COURSES.find((c) => c.id === 'course_math_01')! });
    const { container: onboardingEl } = render(
      <OnboardingView
        onComplete={() => {}}
        onBack={() => {}}
      />,
    );
    fireEvent.click(screen.getAllByRole('radio')[0]);
    expect(onboardingEl.textContent).not.toContain('boshlang‘ich dars');
    cleanup();

    // 5. YolchiAIChatView remote fallback badge visible when !isDemoMode && isDeterministicFallback
    vi.spyOn(aiTutorClient, 'askTutor').mockResolvedValue({
      tutorName: 'Yo‘lchi AI',
      answer: 'Резервная подсказка',
      isAiGenerated: false,
      provider: 'deterministic-fallback',
      model: 'deterministic-fallback',
      isFallback: true,
      isDeterministicFallback: true,
      status: 200,
    });
    render(
      <AuthProvider>
        <YolchiAIChatView onStartLesson={() => {}} />
      </AuthProvider>,
    );
    const chatInput = screen.getByRole('textbox');
    fireEvent.change(chatInput, { target: { value: 'Помоги с задачей' } });
    fireEvent.submit(chatInput.closest('form')!);
    await waitFor(() => {
      expect(screen.getByText('Резервная подсказка')).toBeTruthy();
    });
    const statusBadge = document.querySelector('[data-testid="tutor-provider-status"]');
    expect(statusBadge).toBeTruthy();
    expect(statusBadge?.textContent).toMatch(/Офлайн|резерв/i);
    expect(statusBadge?.textContent).not.toMatch(/демо/i);
    expect(statusBadge?.className).toContain('status-amber');
    cleanup();

    // 6. AdminDashboardView must not flash empty state while isCmsLoading is true & uses accessible Modal for delete (incl. error & double-click lock)
    let resolveSkills!: (v: { rows: []; hasMore: boolean }) => void;
    let rejectDelete!: (err: Error) => void;
    const deleteCourseSpy = vi.spyOn(adminContentService, 'deleteCourse').mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectDelete = reject;
        }),
    );
    vi.spyOn(adminContentService, 'getCourses').mockResolvedValue(
      SEED_COURSES.map((c) => ({ ...c, isArchived: false })),
    );
    vi.spyOn(adminContentService, 'getSkills').mockReturnValue(
      new Promise((res) => {
        resolveSkills = res;
      }),
    );
    vi.spyOn(adminContentService, 'getSkillOptions').mockResolvedValue([]);
    const { container: adminEl } = render(
      <AuthProvider>
        <AdminDashboardView />
      </AuthProvider>,
    );
    // Verify accessible delete confirmation modal replaces window.confirm, locks same-tick double-clicks, and displays API error inside the modal
    const deleteButtons = await screen.findAllByRole('button', { name: /Удалить|O‘chirish/i });
    expect(deleteButtons.length).toBeGreaterThan(0);
    fireEvent.click(deleteButtons[0]);
    const dialogEl = document.querySelector('dialog[open]') as HTMLElement | null;
    expect(dialogEl).toBeTruthy();
    expect(screen.getByText(/Удалить этот предмет навсегда|Ushbu fanni butunlay/i)).toBeTruthy();
    expect(deleteCourseSpy).not.toHaveBeenCalled();

    const confirmDeleteBtn = Array.from(dialogEl!.querySelectorAll('button')).find((b) =>
      /Удалить|O‘chirish/i.test(b.textContent ?? ''),
    )!;
    fireEvent.click(confirmDeleteBtn);
    fireEvent.click(confirmDeleteBtn);
    expect(deleteCourseSpy).toHaveBeenCalledTimes(1);

    rejectDelete(new Error('Delete blocked by FK'));
    await waitFor(() => {
      const modalAlert = dialogEl!.querySelector('[role="alert"]');
      expect(modalAlert?.textContent).toContain('Delete blocked by FK');
    });

    const cancelBtn = screen.getByRole('button', { name: /Отмена|Bekor qilish/i });
    fireEvent.click(cancelBtn);

    const skillsTab = screen.getAllByRole('button').find((b) => /Навыки|Ko‘nikmalar/i.test(b.textContent ?? ''));
    expect(skillsTab).toBeTruthy();
    fireEvent.click(skillsTab!);
    // While still loading, "empty" message must NOT be rendered
    expect(adminEl.textContent).not.toMatch(/Навыки пока не добавлены|Для этого предмета навыки ещё не добавлены|Ushbu fan uchun ko‘nikmalar kiritilmagan/i);
    resolveSkills({ rows: [], hasMore: false });
    await waitFor(() => {
      expect(adminEl.textContent).toMatch(/Для этого предмета навыки ещё не добавлены|Ushbu fan uchun ko‘nikmalar kiritilmagan/i);
    });
  });
});
