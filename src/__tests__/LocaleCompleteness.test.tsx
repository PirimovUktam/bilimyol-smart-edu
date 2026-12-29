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

import { loadEnglish, loadRussian, message, uz, type MessageKey } from '@/core/locales/messages';
import { ru } from '@/core/locales/messages.ru';
import { en } from '@/core/locales/messages.en';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { AuthProvider } from '@/core/context/AuthContext';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { SEED_ROADMAP_NODES } from '@/data/datasources/roadmaps';
import { RecommendationEngine } from '@/domain/personalization/RecommendationEngine';
import { RouteEngine } from '@/domain/personalization/RouteEngine';
import { SubjectSelector } from '@/features/course-selection/SubjectSelector';
import { TutorConversation } from '@/features/ai-tutor/YolchiAIChatView';
import { YolchiMessageBubble } from '@/features/ai-tutor/YolchiMessageBubble';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { StudentGroupAssignmentsCard } from '@/features/assignments/StudentGroupAssignments';

const root = resolve(__dirname, '../..');
const readRepoFile = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

function extractPlaceholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

// Proper names, brand terms, and target-language study tokens that legitimately keep their spelling.
const ALLOWED_PROPER_NOUNS =
  /BilimYöl|Yölçi|Pirimov Öktam|Türkçe|Özbekça|Bir Türk kahvesi lütfen|TYS Konuşma|Yunus Emre Enstitüsü|Milliy Sertifikat|Ziyo Parvozi|To be: am \/ is \/ are|Present Simple/g;

// Uzbek-only characters (new BilimYol Latin alphabet) that must never leak into RU or EN strings.
const UZBEK_ONLY_CHARS = /[\u015f\u00e7\u00f6\u011f\u015e\u00c7\u00d6\u011e]/;

// Common Uzbek UI words that must never leak into RU or EN learner UI keys.
const UZBEK_LEAK_WORDS =
  /\b(?:dars|darslar|darsni|darslik|mavzu|mavzular|mavzusi|fanlar|fanni|qadam|javob|savol|savollar|hisoblanmoqda|erishildi|yuborish|saqlash|qayta|yakunlandi|tugallandi|mustahkamlash|boshlash|kirish|chiqish|natija|natijalar|reyting|topshiriq|bildirishnoma)\b/i;

const RU_SAME_AS_UZ_ALLOWLIST = new Set<string>([
  'profile.providerGoogle',
  'profile.providerEmail',
  'common.tutor',
  'auth.phonePlaceholder',
  'tour.stepCounter',
  'tour.nodeFocal',
  'tour.nodePresent',
  'legal.lastUpdatedDate',
]);

const EN_SAME_AS_UZ_ALLOWLIST = new Set<string>([
  'profile.username',
  'profile.providerGoogle',
  'profile.providerEmail',
  'dashboard.tutorTitle',
  'common.tutor',
  'auth.phonePlaceholder',
  'lesson.flashcard',
  'lesson.formula',
  'lesson.remedialBadge',
  'path.progress',
  'adaptive.stepProgress',
  'tour.stepCounter',
  'tour.nodeFocal',
  'tour.nodePresent',
  'legal.lastUpdatedDate',
]);

describe('Wave 2 — Web i18n Completeness & Key Parity', () => {
  beforeEach(async () => {
    await Promise.all([loadRussian(), loadEnglish()]);
    await usePreferences.getState().setLanguage('uz', false);
  });

  afterEach(async () => {
    useLessonStore.getState().clearSession();
    await usePreferences.getState().setLanguage('uz', false);
  });

  describe('100% Locale Key Parity (uz <-> ru <-> en)', () => {
    it('enforces exact namespace parity and 100% non-empty key parity across uz, ru, and en with zero orphan keys', () => {
      const uzNamespaces = Object.keys(uz) as (keyof typeof uz)[];
      const ruNamespaces = Object.keys(ru);
      const enNamespaces = Object.keys(en);

      expect(ruNamespaces.sort()).toEqual([...uzNamespaces].sort());
      expect(enNamespaces.sort()).toEqual([...uzNamespaces].sort());

      const missingRu: string[] = [];
      const extraRu: string[] = [];
      const emptyRu: string[] = [];
      const missingEn: string[] = [];
      const extraEn: string[] = [];
      const emptyEn: string[] = [];
      const placeholderMismatches: string[] = [];

      for (const ns of uzNamespaces) {
        const uzObj = uz[ns] as Record<string, string>;
        const ruObj = (ru[ns] ?? {}) as Record<string, string | undefined>;
        const enObj = (en[ns] ?? {}) as Record<string, string | undefined>;

        const uzKeys = Object.keys(uzObj);
        const ruKeys = Object.keys(ruObj);
        const enKeys = Object.keys(enObj);

        for (const key of uzKeys) {
          const fullKey = `${ns}.${key}` as MessageKey;
          const uzVal = uzObj[key];
          expect(uzVal.trim().length, `Empty uz key: ${fullKey}`).toBeGreaterThan(0);

          const ruVal = ruObj[key];
          if (ruVal === undefined) {
            missingRu.push(fullKey);
          } else if (ruVal.trim().length === 0) {
            emptyRu.push(fullKey);
          } else {
            expect(message('ru', fullKey)).toBe(ruVal);
            if (extractPlaceholders(ruVal).join(',') !== extractPlaceholders(uzVal).join(',')) {
              placeholderMismatches.push(`ru:${fullKey}`);
            }
          }

          const enVal = enObj[key];
          if (enVal === undefined) {
            missingEn.push(fullKey);
          } else if (enVal.trim().length === 0) {
            emptyEn.push(fullKey);
          } else {
            expect(message('en', fullKey)).toBe(enVal);
            if (extractPlaceholders(enVal).join(',') !== extractPlaceholders(uzVal).join(',')) {
              placeholderMismatches.push(`en:${fullKey}`);
            }
          }
        }

        for (const key of ruKeys) {
          if (!(key in uzObj)) extraRu.push(`${ns}.${key}`);
        }
        for (const key of enKeys) {
          if (!(key in uzObj)) extraEn.push(`${ns}.${key}`);
        }
      }

      expect(missingRu, 'Missing keys in messages.ru.ts').toEqual([]);
      expect(extraRu, 'Orphan extra keys in messages.ru.ts').toEqual([]);
      expect(emptyRu, 'Empty keys in messages.ru.ts').toEqual([]);
      expect(missingEn, 'Missing keys in messages.en.ts').toEqual([]);
      expect(extraEn, 'Orphan extra keys in messages.en.ts').toEqual([]);
      expect(emptyEn, 'Empty keys in messages.en.ts').toEqual([]);
      expect(placeholderMismatches, 'Placeholder mismatches across locales').toEqual([]);
    });

    it('contains zero untranslated Uzbek leaks across learner UI keys in messages.ru.ts and messages.en.ts', () => {
      const uzNamespaces = (Object.keys(uz) as (keyof typeof uz)[]).filter((ns) => ns !== 'admin');
      const leaks: string[] = [];

      for (const ns of uzNamespaces) {
        const uzObj = uz[ns] as Record<string, string>;
        const ruObj = (ru[ns] ?? {}) as Record<string, string>;
        const enObj = (en[ns] ?? {}) as Record<string, string>;

        for (const key of Object.keys(uzObj)) {
          const fullKey = `${ns}.${key}`;
          const uzVal = uzObj[key];

          const ruVal = ruObj[key];
          if (typeof ruVal === 'string') {
            const cleanedRu = ruVal.replace(ALLOWED_PROPER_NOUNS, '');
            if (UZBEK_ONLY_CHARS.test(cleanedRu) || UZBEK_LEAK_WORDS.test(cleanedRu)) {
              leaks.push(`ru:${fullKey}="${ruVal}"`);
            } else if (ruVal === uzVal && !RU_SAME_AS_UZ_ALLOWLIST.has(fullKey)) {
              leaks.push(`ru-identical:${fullKey}="${ruVal}"`);
            }
          }

          const enVal = enObj[key];
          if (typeof enVal === 'string') {
            const cleanedEn = enVal.replace(ALLOWED_PROPER_NOUNS, '');
            if (UZBEK_ONLY_CHARS.test(cleanedEn) || UZBEK_LEAK_WORDS.test(cleanedEn)) {
              leaks.push(`en:${fullKey}="${enVal}"`);
            } else if (enVal === uzVal && !EN_SAME_AS_UZ_ALLOWLIST.has(fullKey)) {
              leaks.push(`en-identical:${fullKey}="${enVal}"`);
            }
          }
        }
      }

      expect(leaks, 'Untranslated Uzbek leakage found in RU/EN locale files').toEqual([]);
    });
  });

  describe('All 6 Courses Localization (UZ / RU / EN)', () => {
    it('renders all 6 course titles and descriptions in Russian and English with Fizika -> Физика / Physics', async () => {
      await usePreferences.getState().setLanguage('ru', false);
      const ruHtml = renderToStaticMarkup(<SubjectSelector courses={SEED_COURSES} onSelect={() => {}} />);
      for (const expectedRu of [
        'Математика',
        'Английский язык',
        'Компьютерная грамотность',
        'Логика',
        'Физика',
        'Турецкий язык',
      ]) {
        expect(ruHtml).toContain(expectedRu);
      }
      for (const forbiddenUz of ['Matematika', 'Ingliz tili', 'Kompyuter savodxonligi', 'Mantiq', 'Fizika', 'Turk tili']) {
        expect(ruHtml).not.toContain(forbiddenUz);
      }

      await usePreferences.getState().setLanguage('en', false);
      const enHtml = renderToStaticMarkup(<SubjectSelector courses={SEED_COURSES} onSelect={() => {}} />);
      for (const expectedEn of [
        'Mathematics',
        'English',
        'Computer Literacy',
        'Logic',
        'Physics',
        'Turkish',
      ]) {
        expect(enHtml).toContain(expectedEn);
      }
      for (const forbiddenUz of ['Matematika', 'Ingliz tili', 'Kompyuter savodxonligi', 'Mantiq', 'Fizika', 'Turk tili']) {
        expect(enHtml).not.toContain(forbiddenUz);
      }
    });
  });

  describe('Lesson Body Language Notice', () => {
    it('shows 1-line localized Uzbek-body notice in EN and in RU when step lacks native contentRu, and hides it in UZ or native RU', async () => {
      setDemoRuntimeActive(true);
      await useCourseStore.getState().loadCourses();
      await useCourseStore.getState().selectCourseById('course_math_01');
      useLessonStore.getState().clearSession();
      await useLessonStore.getState().loadLesson('lesson_math_starter');

      // UZ: no notice
      await usePreferences.getState().setLanguage('uz', false);
      const uzHtml = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView lessonId="lesson_math_starter" onFinish={() => {}} onBackToRoadmap={() => {}} />
        </AuthProvider>,
      );
      expect(uzHtml).not.toContain('data-testid="lesson-body-language-notice"');

      // EN on Uzbek starter lesson: shows EN notice + localized Physics/Math eyebrow ("Mathematics")
      await usePreferences.getState().setLanguage('en', false);
      const enHtml = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView lessonId="lesson_math_starter" onFinish={() => {}} onBackToRoadmap={() => {}} />
        </AuthProvider>,
      );
      expect(enHtml).toContain('data-testid="lesson-body-language-notice"');
      expect(enHtml).toContain('Mathematics');
      expect(enHtml).not.toContain('>Matematika<');

      // RU on Uzbek-only starter lesson (no contentRu): shows RU notice
      await usePreferences.getState().setLanguage('ru', false);
      const ruUzBodyHtml = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView lessonId="lesson_math_starter" onFinish={() => {}} onBackToRoadmap={() => {}} />
        </AuthProvider>,
      );
      expect(ruUzBodyHtml).toContain('data-testid="lesson-body-language-notice"');
      expect(ruUzBodyHtml).toContain('Математика');

      // RU on English A1 lesson that HAS native contentRu: hides notice
      await useCourseStore.getState().selectCourseById('course_eng_01');
      useLessonStore.getState().clearSession();
      await useLessonStore.getState().loadLesson('lesson_eng_a1_m1_greetings');
      const ruNativeBodyHtml = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView lessonId="lesson_eng_a1_m1_greetings" onFinish={() => {}} onBackToRoadmap={() => {}} />
        </AuthProvider>,
      );
      expect(ruNativeBodyHtml).not.toContain('data-testid="lesson-body-language-notice"');
    });
  });

  describe('Wave 2 Targeted Cleanups & Hardcoded String Elimination', () => {
    it('adds id and name to YolchiAIChatView textarea and localizes YolchiMessageBubble user label', async () => {
      await usePreferences.getState().setLanguage('en', false);
      const chatHtml = renderToStaticMarkup(
        <TutorConversation
          conversation="guest/course_turkish_01"
          courseId="course_turkish_01"
          courseTitle="Turkish"
          isDemoMode
        />,
      );
      expect(chatHtml).toMatch(/<textarea[^>]*\bid="[^"]+"[^>]*\bname="[^"]+"/);
      expect(chatHtml).not.toContain('Kafeda:');
      expect(chatHtml).not.toContain('Dökonda:');

      const bubbleHtml = renderToStaticMarkup(
        <YolchiMessageBubble id="m1" sender="user" text="Hello" timestamp="10:00" />,
      );
      expect(bubbleHtml).toContain('>You<');
      expect(bubbleHtml).not.toContain('>Siz<');
    });

    it('localizes RecommendationEngine output in EN and RU with zero Uzbek strings', () => {
      const mathSkills = SEED_SKILLS.filter((s) => s.courseId === 'course_math_01');
      const mathNodes = SEED_ROADMAP_NODES.course_math_01;
      const gapScores = {
        skill_math_functions: {
          skillId: 'skill_math_functions',
          courseId: 'course_math_01',
          score: 35,
          lastUpdated: 1000,
          masteryLevel: 'needs_remediation' as const,
        },
      };
      const roadmap = RouteEngine.adaptRoadmap('course_math_01', mathNodes, gapScores, [], []);

      const enRec = RecommendationEngine.generateRecommendation('course_math_01', mathSkills, gapScores, roadmap, null, 'en');
      expect(enRec.title).not.toMatch(/Mustahkam|Bugungi|Maqsadli/i);
      expect(enRec.subtitle).not.toMatch(/böşliq|daqiqalik|bosqiç/i);
      expect(enRec.reason).not.toMatch(/Uşbu|könikma|darajasida/i);

      const ruRec = RecommendationEngine.generateRecommendation('course_math_01', mathSkills, gapScores, roadmap, null, 'ru');
      expect(ruRec.title).not.toMatch(/Mustahkam|Bugungi|Maqsadli/i);
      expect(ruRec.subtitle).not.toMatch(/böşliq|daqiqalik|bosqiç/i);
      expect(ruRec.reason).not.toMatch(/Uşbu|könikma|darajasida/i);
    });

    it('supports EN in StudentGroupAssignmentsCard without leaking Uzbek', () => {
      const html = renderToStaticMarkup(
        <StudentGroupAssignmentsCard
          assignments={[
            {
              id: 'a1',
              groupId: 'g1',
              title: 'Practice',
              courseId: 'course_math_01',
              lessonId: 'lesson_math_starter',
              dueAt: '2026-12-30T18:00:00Z',
              status: 'active',
            },
          ]}
          completedLessonIds={[]}
          language="en"
          onOpenAssignment={() => {}}
        />,
      );
      expect(html).toContain('Group assignments');
      expect(html).not.toContain('Guruh topşiriqlari');
      expect(html).not.toContain('Topşiriqni oçiş');
    });

    it('documents Flutter mobile speech_to_text accurately in docs/turkish/SPEAKING_PRIVACY.md', () => {
      const doc = readRepoFile('docs/turkish/SPEAKING_PRIVACY.md');
      expect(doc).toContain('speech_to_text');
      expect(doc).toContain('mobile/lib/core/speech/turkish_speech_engine.dart');
      expect(doc).not.toContain('no microphone/STT plugin');
      expect(doc).not.toContain('**Not integrated**');
    });
  });
});
