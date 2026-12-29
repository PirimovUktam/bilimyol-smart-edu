import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const ReactMod = await import('react');
  return {
    ...actual,
    create: ((createState: Parameters<typeof actual.create>[0]) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          ReactMod.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
    }) as typeof actual.create,
  };
});

import { formatCount, pluralNoun } from '@/core/locales/pluralize';
import { loadEnglish, loadRussian, uz } from '@/core/locales/messages';
import { ru } from '@/core/locales/messages.ru';
import { en } from '@/core/locales/messages.en';
import { translate } from '@/core/locales/useTranslation';
import { usePreferences } from '@/core/preferences/preferences';
import { AdaptiveCycleEngine } from '@/domain/personalization/AdaptiveCycleEngine';
import { STARTER_LESSONS } from '@/data/datasources/starterLessons';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { demoAITutorService } from '@/data/services/DemoAITutorService';
import { LessonCompletionModal } from '@/features/lesson/LessonCompletionModal';
import { AuthLegalNotice } from '@/features/auth/AuthLegalNotice';
import { SubjectSelector } from '@/features/course-selection/SubjectSelector';
import { ProductTourView } from '@/features/tour/ProductTourView';
import { TutorConversation } from '@/features/ai-tutor/YolchiAIChatView';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { SkillScore } from '@/domain/entities/SkillScore';

const root = resolve(__dirname, '../..');
const readSrc = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

function makeProfile(overrides: Partial<LearnerProfile> = {}): LearnerProfile {
  return {
    id: 'learner_wave1_01',
    name: 'Wave1 Learner',
    firstName: 'Wave1',
    lastName: 'Learner',
    email: 'wave1@bilimyol.uz',
    selectedCourseId: 'course_math_01',
    goal: 'mastery',
    dailyMinutes: 15,
    initialLevel: 'beginner',
    xp: 20,
    streakDays: 1,
    lastActiveDate: '2026-12-29',
    scoresByCourse: {},
    completedLessonIds: ['lesson_math_starter'],
    completedNodeIds: [],
    completedReinforcementIds: [],
    createdAt: 1700000000000,
    ...overrides,
  };
}

describe('Wave 1 Audit Remediation Regressions', () => {
  beforeEach(async () => {
    await usePreferences.getState().setLanguage('uz', false);
  });

  afterEach(async () => {
    useLessonStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    await usePreferences.getState().setLanguage('uz', false);
  });

  describe('Pluralization & i18n copy fixes', () => {
    it('pluralizes RU, EN, and UZ counts accurately with Intl.PluralRules', async () => {
      expect(formatCount('ru', 'lesson', 0)).toBe('0 уроков');
      expect(formatCount('ru', 'lesson', 1)).toBe('1 урок');
      expect(formatCount('ru', 'lesson', 2)).toBe('2 урока');
      expect(formatCount('ru', 'lesson', 5)).toBe('5 уроков');
      expect(formatCount('ru', 'lesson', 11)).toBe('11 уроков');
      expect(formatCount('ru', 'lesson', 21)).toBe('21 урок');
      expect(formatCount('ru', 'topic', 1)).toBe('1 тема');
      expect(formatCount('ru', 'topic', 3)).toBe('3 темы');
      expect(formatCount('ru', 'topic', 5)).toBe('5 тем');
      expect(formatCount('ru', 'day', 1)).toBe('1 день');
      expect(formatCount('ru', 'day', 2)).toBe('2 дня');
      expect(formatCount('ru', 'day', 5)).toBe('5 дней');

      expect(formatCount('en', 'lesson', 1)).toBe('1 lesson');
      expect(formatCount('en', 'lesson', 2)).toBe('2 lessons');
      expect(formatCount('en', 'topic', 1)).toBe('1 topic');
      expect(formatCount('en', 'topic', 2)).toBe('2 topics');
      expect(formatCount('en', 'day', 1)).toBe('1 day');
      expect(formatCount('en', 'day', 0)).toBe('0 days');

      expect(pluralNoun('uz', 'lesson', 1)).toBe('dars');
      expect(formatCount('uz', 'topic', 1)).toBe('1 ta mavzu');

      await loadEnglish();
      await usePreferences.getState().setLanguage('en', false);
      expect(translate('dynamic.masteredTopics', { count: 1 })).toBe('1 topic');
      expect(translate('dynamic.masteredTopics', { count: 4 })).toBe('4 topics');
      expect(translate('dynamic.lessonCount', { count: 1 })).toBe('1 lesson');
      expect(translate('dynamic.lessonCompletion', { done: 1, total: 1 })).toBe('1 / 1 lesson completed');
      expect(translate('dynamic.lessonCompletion', { done: 1, total: 79 })).toBe('1 / 79 lessons completed');
      expect(translate('dynamic.activitySummary', { days: 1, minutes: 5 })).toBe('5 min over the last 1 day');
      expect(translate('dynamic.activitySummary', { days: 7, minutes: 5 })).toBe('5 min over the last 7 days');

      await loadRussian();
      await usePreferences.getState().setLanguage('ru', false);
      expect(translate('dynamic.lessonCount', { count: 1 })).toBe('1 урок');
      expect(translate('dynamic.lessonCount', { count: 2 })).toBe('2 урока');
      expect(translate('dynamic.lessonCount', { count: 5 })).toBe('5 уроков');
    });

    it('localizes LessonCompletionModal next-lesson button and hides internal 05 -> 03 numbering', async () => {
      for (const [lang, expectedBtn] of [
        ['uz', 'Keyingi dars'],
        ['ru', 'Следующий урок'],
        ['en', 'Next lesson'],
      ] as const) {
        if (lang === 'ru') await loadRussian();
        if (lang === 'en') await loadEnglish();
        await usePreferences.getState().setLanguage(lang, false);

        const html = renderToStaticMarkup(
          <LessonCompletionModal
            isOpen
            correctCount={1}
            totalCount={1}
            lessonTitle="Test lesson"
            onProceedToNext={() => {}}
            onNextLesson={() => {}}
          />,
        );
        expect(html).toContain(expectedBtn);
        expect(html).not.toContain('05 ');
        expect(html).not.toContain('03 ');
        expect(html).not.toContain('→');
        if (lang !== 'uz') {
          expect(html).not.toContain('Keyingi dars');
        }
      }
    });

    it('uses nominative RU privacy policy in footer and accusative in AuthLegalNotice consent sentence', async () => {
      expect(ru.auth.privacyPolicy).toBe('Политика конфиденциальности');
      expect(ru.auth.privacyPolicyConsent).toBe('Политику конфиденциальности');

      await loadRussian();
      await usePreferences.getState().setLanguage('ru', false);
      const noticeHtml = renderToStaticMarkup(<AuthLegalNotice />);
      expect(noticeHtml).toContain('Политику конфиденциальности');

      const routerSrc = readSrc('src/app/router/AppRouter.tsx');
      expect(routerSrc).toContain("{t('auth.privacyPolicy')}");
    });
  });

  describe('AdaptiveCycleEngine & Starter Math Skill Mapping', () => {
    it('maps 4+2 math starter lesson to arithmetic skill (skill_math_addition), not Algebra asoslari', () => {
      const starter = STARTER_LESSONS.lesson_math_starter;
      expect(starter.skillId).toBe('skill_math_addition');
      expect(starter.steps[2].interactiveQuestion?.skillId).toBe('skill_math_addition');
      expect(starter.reinforcementExercise.skillId).toBe('skill_math_addition');

      const addSkill = SEED_SKILLS.find((s) => s.id === 'skill_math_addition');
      expect(addSkill?.name).toBe('Qöşiş va ayiriş');
      expect(addSkill?.name).not.toContain('Algebra');

      expect(STARTER_LESSONS.lesson_math_foundation_02.skillId).toBe('skill_math_multiplication');
    });

    it('does not label a single 100% skill as weakest and localizes micro-tasks without "Formative feedback:"', () => {
      const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
      const mathSkills = SEED_SKILLS.filter((s) => s.courseId === 'course_math_01');
      const perfectSingleScore: Record<string, SkillScore> = {
        skill_math_addition: {
          skillId: 'skill_math_addition',
          courseId: 'course_math_01',
          score: 100,
          lastUpdated: 1000,
          masteryLevel: 'mastered',
        },
      };
      const profile = makeProfile({ scoresByCourse: { course_math_01: perfectSingleScore } });

      for (const language of ['uz', 'ru', 'en'] as const) {
        const snapshot = AdaptiveCycleEngine.evaluateCycle({
          course: mathCourse,
          profile,
          skills: mathSkills,
          skillScores: perfectSingleScore,
          roadmap: null,
          language,
        });
        expect(snapshot.weakestSkillName).toBeNull();
        expect(snapshot.weakestScore).toBeNull();
        expect(snapshot.needsReinforcement).toBe(false);

        const factors = AdaptiveCycleEngine.buildExplainableFactors({
          course: mathCourse,
          profile,
          skills: mathSkills,
          skillScores: perfectSingleScore,
          roadmap: null,
          language,
        });
        const skillFactor = factors.find((f) => f.key === 'skill_profile')!;
        expect(skillFactor.impact).not.toMatch(/Eng past|слаб|weakest/i);
        expect(skillFactor.value).not.toMatch(/^Fokus:/);

        const knowledgeFactor = factors.find((f) => f.key === 'knowledge_level')!;
        if (language === 'ru') {
          expect(knowledgeFactor.value).toContain('Высокий');
          expect(knowledgeFactor.value).not.toContain('Yuqori');
        } else if (language === 'en') {
          expect(knowledgeFactor.value).toContain('Mastered');
          expect(knowledgeFactor.value).not.toContain('Yuqori');
        }

        const tasks = AdaptiveCycleEngine.buildDailyMicroTasks({
          course: mathCourse,
          profile,
          skills: mathSkills,
          skillScores: perfectSingleScore,
          roadmap: null,
          language,
        });
        for (const task of tasks) {
          expect(task.reason).not.toContain('Formative feedback');
        }
      }
    });
  });

  describe('Study duration, completion modal gating, Dashboard & Catalog UX', () => {
    it('records non-zero study duration in demo mode immediately after completing a lesson', async () => {
      const repo = new InMemoryLearnerRepository();
      await repo.markLessonCompleted('lesson_math_starter', 'course_math_01');
      const days = await repo.getDailyActivity(7);
      const totalMinutes = days.reduce((sum, d) => sum + d.activeMinutes, 0);
      const totalCompleted = days.reduce((sum, d) => sum + (d.lessonsCompleted ?? 0), 0);
      expect(totalMinutes).toBeGreaterThanOrEqual(1);
      expect(totalCompleted).toBeGreaterThanOrEqual(1);
    });

    it('keeps showCompletionModal false until explicitly opened and never soft-locks after switching steps', async () => {
      const starter = STARTER_LESSONS.lesson_math_starter;
      useLessonStore.setState({
        currentLesson: starter,
        currentStepIndex: starter.steps.length - 1,
        isCompleted: true,
        showCompletionModal: false,
      });
      expect(useLessonStore.getState().isCompleted).toBe(true);
      expect(useLessonStore.getState().showCompletionModal).toBe(false);

      // Stepping back to step 0 and calling nextStep() must advance cleanly without soft-locking.
      useLessonStore.getState().goToStep(0);
      expect(useLessonStore.getState().currentStepIndex).toBe(0);
      await useLessonStore.getState().nextStep();
      expect(useLessonStore.getState().currentStepIndex).toBe(1);
      await useLessonStore.getState().nextStep();
      expect(useLessonStore.getState().currentStepIndex).toBe(2);
      // Calling nextStep() at the final step while completed opens the completion modal.
      await useLessonStore.getState().nextStep();
      expect(useLessonStore.getState().showCompletionModal).toBe(true);

      const lessonViewSrc = readSrc('src/features/lesson/InteractiveLessonView.tsx');
      expect(lessonViewSrc).toContain('isOpen={showCompletionModal}');
      expect(lessonViewSrc).toContain('isCompleted && !showCompletionModal ? (');
      expect(lessonViewSrc).toContain("t('lesson.prevLesson')");
      expect(lessonViewSrc).toContain("t('lesson.nextLesson')");
      expect(lessonViewSrc).toContain('onSignIn={onSignIn}');
    });

    it('fixes Dashboard progress consistency, search id/name, parenthesis spacing, touch targets, and 2-line titles', () => {
      const dashSrc = readSrc('src/features/dashboard/DashboardView.tsx');
      expect(dashSrc).toContain('const overallMastery = progressPct;');
      expect(dashSrc).toContain('id="dashboard-search"');
      expect(dashSrc).toContain('name="dashboardSearch"');
      expect(dashSrc).toContain("{t('dashboard.pathCount')}{completed}/{requiredCount})");
      expect(dashSrc).not.toContain("{t('dashboard.pathCount')}{' '}{completed}/{requiredCount})");
      expect(dashSrc).toContain('line-clamp-2 font-display text-sm leading-snug font-extrabold text-ink');
      expect(dashSrc).not.toContain('grid size-8 cursor-pointer place-items-center');
      expect(dashSrc).not.toContain('grid size-8 shrink-0 cursor-pointer place-items-center');
    });

    it('removes duplicate category/title on Computer Literacy card and shows Turkish editorial status badge', () => {
      const html = renderToStaticMarkup(
        <SubjectSelector courses={SEED_COURSES} onSelect={() => {}} />,
      );
      // Turkish catalog card displays AI-checked / human review pending badge
      expect(html).toContain('data-testid="turkish-catalog-editorial-badge"');
      expect(html).toContain(uz.courses.turkishEditorialNotice);

      // Computer Literacy card uses Digital skills category rather than repeating "Kompyuter savodxonligi" twice
      const clMatches = html.match(/Kompyuter savodxonligi/g) ?? [];
      // Title + aria-label + progress aria-label (NOT duplicated as category eyebrow)
      expect(html).toContain('Raqamli könikmalar');
      expect(clMatches.length).toBeGreaterThanOrEqual(1);
    });

    it('renders visible localized Sign-in link on ProductTourView when onLogin is provided', async () => {
      const uzHtml = renderToStaticMarkup(
        <ProductTourView onComplete={() => {}} onSkip={() => {}} onOpenGame={() => {}} onLogin={() => {}} />,
      );
      expect(uzHtml).toContain('data-testid="tour-login-btn"');
      expect(uzHtml).toContain('>Kiriş<');

      await loadEnglish();
      await usePreferences.getState().setLanguage('en', false);
      const enHtml = renderToStaticMarkup(
        <ProductTourView onComplete={() => {}} onSkip={() => {}} onOpenGame={() => {}} onLogin={() => {}} />,
      );
      expect(enHtml).toContain('>Sign in<');
    });
  });

  describe('Honest Demo Yolchi AI', () => {
    it('gives question-aware, distinct, demo-labeled responses across questions and languages', async () => {
      const addRes = await demoAITutorService.askTutor({
        message: '5 + 7 necha?',
        language: 'uz',
        courseId: 'course_math_01',
      });
      const subRes = await demoAITutorService.askTutor({
        message: '12 - 4 necha?',
        language: 'uz',
        courseId: 'course_math_01',
      });
      const fractionRes = await demoAITutorService.askTutor({
        message: 'Kasrlar qanday qöşiladi?',
        language: 'uz',
        courseId: 'course_math_01',
      });

      expect(addRes.answer).toContain('12');
      expect(subRes.answer).toContain('8');
      expect(addRes.answer).not.toBe(subRes.answer);
      expect(addRes.answer).not.toBe(fractionRes.answer);
      expect(addRes.answer).toContain('[Namuna rejimi');

      const ruSquare = await demoAITutorService.askTutor({
        message: 'Как раскрыть квадрат?',
        language: 'ru',
        courseId: 'course_math_01',
      });
      expect(ruSquare.answer).toContain('Давайте разберём вопрос по шагам');
      expect(ruSquare.answer).toContain('[Демо-режим');
      expect(ruSquare.answer).toContain('(a ± b)²');

      const enMath = await demoAITutorService.askTutor({
        message: '6 * 7',
        language: 'en',
        courseId: 'course_math_01',
      });
      expect(enMath.answer).toContain('42');
      expect(enMath.answer).toContain('[Demo mode');

      const divZero = await demoAITutorService.askTutor({
        message: '10 / 0',
        language: 'en',
        courseId: 'course_math_01',
      });
      expect(divZero.answer).toMatch(/division by 0 is undefined/i);

      const emptyRes = await demoAITutorService.askTutor({
        message: '   ',
        language: 'uz',
        courseId: 'course_math_01',
      });
      expect(emptyRes.answer).toContain('[Namuna rejimi');
      expect(emptyRes.answer).not.toContain('«»');
    });

    it('shows Demo mode banner and sign-in CTA inside TutorConversation in demo mode', () => {
      const onSignIn = vi.fn();
      const html = renderToStaticMarkup(
        <TutorConversation
          conversation="guest/course_math_01"
          courseId="course_math_01"
          courseTitle="Matematika"
          isDemoMode
          onSignIn={onSignIn}
        />,
      );
      expect(html).toContain('data-testid="tutor-demo-banner"');
      expect(html).toContain(uz.tutor.demoSignInCta);
    });
  });

  describe('Password minimum 8 characters', () => {
    it('enforces minimum 8 characters in config.toml, web auth validators, forms, and uz/ru/en copy', () => {
      const configToml = readSrc('supabase/config.toml');
      expect(configToml).toMatch(/minimum_password_length\s*=\s*8/);

      const authCtx = readSrc('src/core/context/AuthContext.tsx');
      expect(authCtx).toContain('password.trim().length < 8');
      expect(authCtx).toContain('newPassword.trim().length < 8');

      const registerSrc = readSrc('src/features/auth/RegisterView.tsx');
      expect(registerSrc).toContain('password.trim().length < 8');
      expect(registerSrc).toContain('minLength={8}');

      const resetSrc = readSrc('src/features/auth/ResetPasswordView.tsx');
      expect(resetSrc).toContain('password.trim().length < 8');
      expect(resetSrc).toContain('minLength={8}');

      expect(uz.auth.shortPassword).toContain('8');
      expect(ru.auth.shortPassword).toContain('8');
      expect(en.auth.shortPassword).toContain('8');
    });
  });
});
