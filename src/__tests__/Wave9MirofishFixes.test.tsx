import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const React = await import('react');
  return {
    ...actual,
    create: ((createState: Parameters<typeof actual.create>[0]) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          React.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
    }) as typeof actual.create,
  };
});

vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

import { AuthProvider } from '@/core/context/AuthContext';
import { syncPreferenceDocument, usePreferences } from '@/core/preferences/preferences';
import { translate } from '@/core/locales/useTranslation';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { usePlacementStore } from '@/app/store/usePlacementStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { SEED_COURSES } from '@/data/datasources/courses';
import { loadDemoStarterLessonById } from '@/data/datasources/demoStarterLessons';
import { MATH_ALL_LESSON_IDS, MATH_REQUIRED_MASTERY_TOPIC_COUNT } from '@/data/datasources/mathCatalog';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { InMemoryLessonRepository } from '@/data/repositories/InMemoryLessonRepository';
import { mapLearnerLesson } from '@/data/repositories/SupabaseLessonRepository';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { Lesson } from '@/domain/entities/Lesson';
import { AdaptiveCycleEngine } from '@/domain/personalization/AdaptiveCycleEngine';
import { DashboardView } from '@/features/dashboard/DashboardView';
import { CosmicRunnerView } from '@/features/game/CosmicRunnerView';
import { getRunnerRank } from '@/features/game/gameEngine';
import { ComputerLiteracyActivity } from '@/features/lesson/ComputerLiteracyActivity';
import { formatNotificationRelative } from '@/features/notifications/notificationFeed';
import { PlacementTestView } from '@/features/placement/PlacementTestView';
import { Badge } from '@/presentation/components/Badge';

describe('Wave 9 Mirofish audit fixes', () => {
  beforeEach(() => {
    setDemoRuntimeActive(false);
    usePreferences.setState({ language: 'uz', theme: 'light' });
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    usePlacementStore.getState().resetPlacement();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setDemoRuntimeActive(false);
    usePreferences.setState({ language: 'uz', theme: 'light' });
  });

  it('renders WCAG AA light + dark classes on Badge semantic variants', () => {
    const expectedPairs = [
      ['teal', 'text-cyan-800', 'dark:text-cyan-300'],
      ['amber', 'text-amber-800', 'dark:text-amber-200'],
      ['rose', 'text-rose-700', 'dark:text-rose-300'],
      ['emerald', 'text-emerald-800', 'dark:text-emerald-300'],
      ['purple', 'text-violet-800', 'dark:text-violet-300'],
    ] as const;

    for (const [variant, lightClass, darkClass] of expectedPairs) {
      const html = renderToStaticMarkup(<Badge variant={variant}>Label</Badge>);
      expect(html).toContain(lightClass);
      expect(html).toContain(darkClass);
      expect(html).not.toMatch(/\b(?<!dark:)text-(cyan|amber|rose|emerald|purple)-300\b/);
    }
  });

  it('uses semantic donut track, 78-topic math hydration fallback, 0 achievements for fresh demo, and combobox ARIA on DashboardView', () => {
    expect(MATH_REQUIRED_MASTERY_TOPIC_COUNT).toBe(MATH_ALL_LESSON_IDS.length - 1);
    expect(MATH_REQUIRED_MASTERY_TOPIC_COUNT).toBe(78);

    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    const freshDemoLearner: LearnerProfile = {
      id: 'demo_fresh',
      firstName: 'Namuna',
      email: 'demo@bilimyol.uz',
      role: 'student',
      xp: 0,
      streakDays: 0,
      dailyMinutes: 15,
      completedLessonIds: [],
      scoresByCourse: {},
      courseLevels: { course_math_01: 'beginner' },
      placementScoreByCourse: {},
      placementCefrByCourse: {},
    };

    useCourseStore.setState({ courses: SEED_COURSES, activeCourse: mathCourse, activeCourseSkills: [] });
    useLearnerStore.setState({ profile: freshDemoLearner });
    // Intentionally leave roadmap null to simulate pre-hydration state
    useRoadmapStore.setState({ roadmap: null });

    const html = renderToStaticMarkup(
      <AuthProvider>
        <DashboardView
          onOpenGame={() => {}}
          onContinueLesson={() => {}}
          onOpenRoadmap={() => {}}
          onOpenCourses={() => {}}
          onOpenOnboarding={() => {}}
          onStartPlacement={() => {}}
          onOpenAITutor={() => {}}
          onOpenProgress={() => {}}
          onOpenProfile={() => {}}
        />
      </AuthProvider>,
    );

    expect(html).toContain('stroke="var(--color-muted)"');
    expect(html).not.toContain('rgba(255,255,255,0.08)');
    expect(html).toContain('0/78');
    expect(html).not.toContain('0/0');
    expect(html).not.toContain('0/79');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-controls="dashboard-search-listbox"');
    // Fresh 0 XP demo must not show false praise "a’lo natija"
    expect(html).not.toContain('a’lo natija');
    expect(html).toContain('boşlaşga tayyor');
    // Daily minutes label keeps a space between number and unit
    expect(html).toContain('15 daq');
    // Achievements stat should show 0 for fresh demo learner
    expect(html).toMatch(/Yutuqlar<\/span><strong[^>]*>0<\/strong>/);
  });

  it('formats NotificationBell relative timestamps in EN, RU, and UZ with proper pluralization', () => {
    const now = Date.parse('2026-12-30T12:00:00Z');
    const secAgo = new Date(now - 20_000).toISOString();
    const oneMinAgo = new Date(now - 60_000).toISOString();
    const fiveMinAgo = new Date(now - 5 * 60_000).toISOString();
    const twoMinAgo = new Date(now - 2 * 60_000).toISOString();
    const oneHourAgo = new Date(now - 3_600_000).toISOString();
    const oneDayAgo = new Date(now - 86_400_000).toISOString();
    const twoDaysAgo = new Date(now - 2 * 86_400_000).toISOString();
    const fiveDaysAgo = new Date(now - 5 * 86_400_000).toISOString();

    expect(formatNotificationRelative(secAgo, 'en', now)).toBe('just now');
    expect(formatNotificationRelative(oneMinAgo, 'en', now)).toBe('1 minute ago');
    expect(formatNotificationRelative(fiveMinAgo, 'en', now)).toBe('5 minutes ago');
    expect(formatNotificationRelative(oneHourAgo, 'en', now)).toBe('1 hour ago');
    expect(formatNotificationRelative(oneDayAgo, 'en', now)).toBe('1 day ago');
    expect(formatNotificationRelative(twoDaysAgo, 'en', now)).toBe('2 days ago');

    expect(formatNotificationRelative(secAgo, 'ru', now)).toBe('только что');
    expect(formatNotificationRelative(oneMinAgo, 'ru', now)).toBe('1 минуту назад');
    expect(formatNotificationRelative(twoMinAgo, 'ru', now)).toBe('2 минуты назад');
    expect(formatNotificationRelative(fiveMinAgo, 'ru', now)).toBe('5 минут назад');
    expect(formatNotificationRelative(oneHourAgo, 'ru', now)).toBe('1 час назад');
    expect(formatNotificationRelative(oneDayAgo, 'ru', now)).toBe('1 день назад');
    expect(formatNotificationRelative(twoDaysAgo, 'ru', now)).toBe('2 дня назад');
    expect(formatNotificationRelative(fiveDaysAgo, 'ru', now)).toBe('5 дней назад');

    expect(formatNotificationRelative(secAgo, 'uz', now)).toBe('hozirgina');
    expect(formatNotificationRelative(fiveMinAgo, 'uz', now)).toBe('5 daqiqa oldin');
    expect(formatNotificationRelative(oneDayAgo, 'uz', now)).toBe('1 kun oldin');
  });

  it('renders PlacementTestView results with spacing before correctCount and localized skill names', async () => {
    await usePreferences.getState().setLanguage('en', false);
    const engCourse = SEED_COURSES.find((c) => c.id === 'course_eng_01')!;
    const engSkills = SEED_SKILLS.filter((s) => s.courseId === 'course_eng_01');
    useCourseStore.setState({ courses: SEED_COURSES, activeCourse: engCourse, activeCourseSkills: engSkills });
    usePlacementStore.setState({
      isLoading: false,
      error: null,
      assessmentResult: {
        courseId: 'course_eng_01',
        completedAt: Date.now(),
        submissions: [
          { questionId: 'q1', skillId: 'skill_eng_vocab', selectedIndex: 0, isCorrect: true },
          { questionId: 'q2', skillId: 'skill_eng_grammar', selectedIndex: 1, isCorrect: false },
        ],
        computedScores: {
          skill_eng_vocab: { skillId: 'skill_eng_vocab', score: 85, confidence: 0.8, attempts: 1, lastUpdated: Date.now() },
        },
        recommendedStartingLevel: 'elementary',
        placementCefr: 'A1',
      },
    });

    const html = renderToStaticMarkup(
      <AuthProvider>
        <PlacementTestView onComplete={() => {}} onChooseCourse={() => {}} onStartLearning={() => {}} />
      </AuthProvider>,
    );

    expect(html).toContain('1 / 2 answer correct.');
    expect(html).not.toContain('2answer');
    expect(html).toContain('Vocabulary');
    expect(html).not.toContain('Luğat boyligi');
  });

  it('preserves English generated lessons without Uzbek ş/ç normalization in SupabaseLessonRepository and InMemoryLessonRepository', async () => {
    const rawEnRow = {
      id: 'lesson_gen_en_1',
      course_id: 'course_eng_01',
      skill_id: 'skill_eng_grammar',
      language: 'en',
      title: 'How teachers show and choose words',
      summary: 'Check each shade and choice carefully.',
      estimated_minutes: 10,
      steps: [
        {
          id: 'step_1',
          stepNumber: 1,
          type: 'concept',
          title: 'Choose the right expression',
          content: 'Teachers should show each check before publishing.',
          interactiveQuestion: {
            id: 'q_en_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_grammar',
            text: 'Which choice should the teacher show?',
            options: ['Choose one', 'Show shade', 'Check chart', 'Watch match'],
            correctIndex: 0,
            difficulty: 'easy',
            explanation: 'Choose is the right verb to show in this check.',
          },
        },
      ],
    };

    const mapped = mapLearnerLesson(rawEnRow);
    expect(mapped.language).toBe('en');
    expect(mapped.title).toBe('How teachers show and choose words');
    expect(mapped.summary).toBe('Check each shade and choice carefully.');
    expect(mapped.steps[0].content).toBe('Teachers should show each check before publishing.');
    expect(mapped.steps[0].interactiveQuestion?.text).toBe('Which choice should the teacher show?');
    expect(mapped.title).not.toMatch(/[şçö]/);

    const repo = new InMemoryLessonRepository();
    await repo.saveLesson(mapped);
    const saved = await repo.getLessonById(mapped.id);
    expect(saved?.title).toBe('How teachers show and choose words');
    expect(saved?.steps[0].content).toBe('Teachers should show each check before publishing.');

    const uzLesson: Lesson = {
      ...mapped,
      id: 'lesson_gen_uz_1',
      courseId: 'course_math_01',
      language: 'uz',
      title: 'Boshlangich tushunchalar',
      summary: 'Chuqur mashqlar',
    };
    await repo.saveLesson(uzLesson);
    const savedUz = await repo.getLessonById(uzLesson.id);
    expect(savedUz?.title).toContain('ş');
    expect(savedUz?.title).toContain('ç');
  });

  it('uses updated Uzbek orthography across CosmicRunnerView and gameEngine', () => {
    expect(getRunnerRank(5).title).toBe('Yulduz izlovçi');
    expect(getRunnerRank(15).title).toBe('Orbita tadqiqotçisi');

    const html = renderToStaticMarkup(<CosmicRunnerView />);
    expect(html).toContain('PARVOZ DAFTARÇASI');
    expect(html).toContain('Koinot sirlarini oçamizmi?');
    expect(html).toContain('SAKRAŞ');
    expect(html).toContain('Sirli kaşfiyot');
    expect(html).not.toMatch(/Kashfiyot|ochamizmi|SAKRASH|DAFTARCHASI|izlovchi|tadqiqotchisi/);
  });

  it('avoids fake 25% -> 0% regression in AdaptiveCycleEngine when learner has no mastery yet', () => {
    const freshLearner: LearnerProfile = {
      id: 'learner_zero',
      firstName: 'Zero',
      email: 'zero@example.com',
      role: 'student',
      xp: 0,
      streakDays: 0,
      dailyMinutes: 15,
      completedLessonIds: [],
      scoresByCourse: {},
      courseLevels: {},
      placementScoreByCourse: {},
      placementCefrByCourse: {},
    };
    const engCourse = SEED_COURSES.find((c) => c.id === 'course_eng_01')!;
    const engSkills = SEED_SKILLS.filter((s) => s.courseId === 'course_eng_01');
    const effectiveness = AdaptiveCycleEngine.measureEffectiveness({
      course: engCourse,
      profile: freshLearner,
      skills: engSkills,
      skillScores: {},
      roadmap: null,
      language: 'en',
    });
    expect(effectiveness.baselineScore).toBe(0);
    expect(effectiveness.currentScore).toBe(0);
    expect(effectiveness.growthDelta).toBe(0);
    expect(effectiveness.skillDeltas.every((item) => item.baseline === 0)).toBe(true);
  });

  it('renders only a single Check button for ComputerLiteracyActivity orientation step', () => {
    const html = renderToStaticMarkup(
      <ComputerLiteracyActivity
        lessonId="lesson_computer_00_01"
        activity={{
          kind: 'orientation',
          goal: 'Vosita va natijani ajrating.',
          instructions: ['Har bir element turini tanlang.'],
          task: 'Maktabga ariza yozishda matn muharriri va Ariza.docx rolini ajrating.',
        }}
        onComplete={() => {}}
        onReset={() => {}}
      />,
    );

    expect(html).toContain('Javoblarni tekşiriş');
    expect(html).not.toContain('Natijani tekşiriş');
  });

  it('updates document.title and light theme-color when preferences sync', () => {
    const meta = {
      content: '',
      setAttribute: vi.fn((name: string, value: string) => {
        if (name === 'content') meta.content = value;
      }),
    };
    const fakeDocument = {
      title: '',
      documentElement: {
        dataset: {} as Record<string, string>,
        lang: '',
        style: { colorScheme: '' },
        classList: { toggle: vi.fn() },
      },
      querySelector: vi.fn(() => meta),
    };
    vi.stubGlobal('document', fakeDocument);

    syncPreferenceDocument('light', 'en');
    expect(fakeDocument.title).toBe('BilimYöl Smart Edu — Personalized Learning Platform');
    expect(meta.content).toBe('#F6F7F9');

    syncPreferenceDocument('dark', 'ru');
    expect(fakeDocument.title).toBe('BilimYöl Smart Edu — Персонализированная образовательная платформа');
    expect(meta.content).toBe('#151521');
  });

  it('pluralizes EN singular and RU plural forms across localized messages', async () => {
    await usePreferences.getState().setLanguage('en', false);
    expect(translate('studyPlan.updated', { count: 1, minutes: 15 })).toBe('Your plan has 1 session. First session: 15 min.');
    expect(translate('studyPlan.updated', { count: 3, minutes: 15 })).toBe('Your plan has 3 sessions. First session: 15 min.');
    expect(translate('path.srsDueCount', { count: 1 })).toBe('1 card');
    expect(translate('lesson.wordCount', { count: 1 })).toBe('1 word');
    expect(translate('profile.devicesDaysAgo', { count: 1 })).toBe('1 day ago');
    expect(translate('assessment.correctCount', { count: 1 })).toBe('answer correct.');
    expect(translate('assessment.correctCount', { count: 4 })).toBe('answers correct.');

    await usePreferences.getState().setLanguage('ru', false);
    expect(translate('studyPlan.updated', { count: 1, minutes: 15 })).toBe('В плане 1 занятие. Первое займёт 15 мин.');
    expect(translate('studyPlan.updated', { count: 2, minutes: 15 })).toBe('В плане 2 занятия. Первое займёт 15 мин.');
    expect(translate('studyPlan.updated', { count: 5, minutes: 15 })).toBe('В плане 5 занятий. Первое займёт 15 мин.');
    expect(translate('path.srsDueCount', { count: 1 })).toBe('1 карточка');
    expect(translate('path.srsDueCount', { count: 3 })).toBe('3 карточки');
    expect(translate('path.srsDueCount', { count: 5 })).toBe('5 карточек');
    expect(translate('lesson.wordCount', { count: 1 })).toBe('1 слово');
    expect(translate('lesson.wordCount', { count: 2 })).toBe('2 слова');
    expect(translate('lesson.wordCount', { count: 5 })).toBe('5 слов');
    expect(translate('shell.notificationsNew', { count: 1 })).toBe('1 новое');
    expect(translate('shell.notificationsNew', { count: 4 })).toBe('4 новых');
    expect(translate('progress.accuracySummary', { correct: 1, total: 1 })).toBe('1 ответ, из них 1 верный');
    expect(translate('progress.accuracySummary', { correct: 2, total: 3 })).toBe('3 ответа, из них 2 верных');
    expect(translate('progress.accuracySummary', { correct: 5, total: 5 })).toBe('5 ответов, из них 5 верных');
  });

  it('uses consistent Sardor speaker label in Turkish lesson_tr_a1_01 dialogue', async () => {
    const starter = await loadDemoStarterLessonById('lesson_tr_a1_01');
    const step2 = starter?.steps.find((s) => s.stepNumber === 2);
    expect(step2?.content).toContain('Sardor: Merhaba Emel! Hoş bulduk. Ben Sardor.');
    expect(step2?.content).not.toContain('Ahmet: Merhaba Emel! Hoş bulduk. Ben Sardor.');

    const m01 = JSON.parse(readFileSync('content/turkish/m01_a1.json', 'utf8')) as {
      lessons: Array<{ id: string; dialogueLines: Array<{ speaker: string; tr: string }> }>;
    };
    const l1 = m01.lessons.find((l) => l.id === 'lesson_tr_a1_01');
    const sardorLine = l1?.dialogueLines.find((line) => line.tr.includes('Ben Sardor'));
    expect(sardorLine?.speaker).toBe('Sardor');
  });
});
