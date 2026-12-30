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
import { translate } from '@/core/locales/useTranslation';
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
import { HelpView } from '@/features/help/HelpView';
import { FAQ_ITEMS, filterFaqItems } from '@/features/help/faqCatalog';
import { supportErrorMessage, validateSupportTicketDraft } from '@/features/help/supportService';
import { CosmicRunnerView } from '@/features/game/CosmicRunnerView';
import {
  getLocalizedModuleTitle,
  getLocalizedNodeDescription,
  getLocalizedNodeTitle,
  getLocalizedSkillName,
} from '@/core/locales/courseLocalization';
import { AdaptiveCycleEngine } from '@/domain/personalization/AdaptiveCycleEngine';
import {
  TurkishDomainBadge,
  TurkishEditorialBadge,
  TurkishSpeakingStudio,
  TurkishTysReadinessCard,
} from '@/features/lesson/TurkishExperienceWidgets';
import { PhysicsVirtualLab } from '@/features/lesson/PhysicsVirtualLab';
import { PhysicsVisualDiagram } from '@/features/lesson/PhysicsVisualDiagram';
import { computeTysResult } from '@/domain/assessment/tysScoring';
import { ROLE_SCOPE_NOTES } from '@/features/admin-platform/pages/settings/permissionMatrix';
import { WelcomeView } from '@/features/auth/WelcomeView';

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
  'common.mobileTutor',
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

    it('localizes HelpView, FAQ catalog, and support errors completely in EN and RU', async () => {
      for (const item of FAQ_ITEMS) {
        expect(item.qEn.trim().length).toBeGreaterThan(8);
        expect(item.aEn.trim().length).toBeGreaterThan(20);
      }
      expect(filterFaqItems('virtual lab', 'all', 'en').some((item) => item.id === 'virtual_labs')).toBe(true);
      expect(validateSupportTicketDraft('ab', '1234', 'en').subject).toContain('at least 3');
      expect(supportErrorMessage(new Error('rate_limited'), 'en')).toContain('Too many requests');

      await usePreferences.getState().setLanguage('en', false);
      const helpEn = renderToStaticMarkup(
        <AuthProvider>
          <HelpView onBack={() => {}} onOpenLogin={() => {}} />
        </AuthProvider>,
      );
      expect(helpEn).toContain('How can we');
      expect(helpEn).toContain('Frequently asked questions');
      expect(helpEn).toContain('Submit a request');
      expect(helpEn).not.toContain('Qanday yordam');
      expect(helpEn).not.toContain('Murojaat yuboriş');
      expect(helpEn).not.toContain('Köp söraladigan savollar');
    });

    it('localizes CosmicRunnerView completely in EN and RU without Uzbek leaks or nested main landmark', async () => {
      await usePreferences.getState().setLanguage('en', false);
      const gameEn = renderToStaticMarkup(<CosmicRunnerView />);
      expect(gameEn).toContain('Light Flight');
      expect(gameEn).toContain('Start flight');
      expect(gameEn).toContain('BILIMYÖL · LIGHT FLIGHT');
      expect(gameEn).not.toContain('<main');
      expect(gameEn).not.toContain('Ziyo parvozi');
      expect(gameEn).not.toContain('Parvozni boşlaş');
      expect(gameEn).not.toContain('Koinot sayyohi');

      await usePreferences.getState().setLanguage('ru', false);
      const gameRu = renderToStaticMarkup(<CosmicRunnerView />);
      expect(gameRu).toContain('Полёт знаний');
      expect(gameRu).toContain('BILIMYÖL · ПОЛЁТ ЗНАНИЙ');
      expect(gameRu).not.toContain('ZIYO PARVOZI');
    });

    it('localizes ALL Physics, Computer Literacy, Turkish skills, module titles, and reinforcement nodes in EN and RU', () => {
      const checkedSkillIds = [
        'skill_phys_01',
        'skill_phys_08',
        'skill_computer_00',
        'skill_computer_10',
        'skill_tr_speaking',
        'skill_tr_writing',
      ];
      for (const id of checkedSkillIds) {
        const skill = SEED_SKILLS.find((s) => s.id === id);
        expect(skill, `Missing seed skill ${id}`).toBeDefined();
        const ruName = getLocalizedSkillName(skill, 'ru');
        const enName = getLocalizedSkillName(skill, 'en');
        expect(ruName).not.toBe(skill!.name);
        expect(enName).not.toBe(skill!.name);
        expect(UZBEK_ONLY_CHARS.test(ruName)).toBe(false);
        expect(UZBEK_ONLY_CHARS.test(enName)).toBe(false);
      }

      expect(getLocalizedModuleTitle('phys_m01', 'Fizika asoslari', 'Основы физики', 'ru')).toBe('Основы физики');
      expect(getLocalizedModuleTitle('phys_m01', 'Fizika asoslari', 'Основы физики', 'en')).toContain('Physics basics');
      expect(getLocalizedModuleTitle('tr_a1', 'A1 · Ilk Qadamlar', 'A1 · Первые шаги', 'ru')).toBe('A1 · Первые шаги');
      expect(getLocalizedModuleTitle('tr_a1', 'A1 · Ilk Qadamlar', 'A1 · Первые шаги', 'en')).toContain('First Steps');

      const reinfNode = {
        id: 'reinf_node_math_func',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'Mustahkamlaş: Funksiyalar',
        titleRu: 'Закрепление: Функции',
        description: 'Yölçi AI tavsiyasi: Funksiyalar böyiça tuşunçalarni mustahkamlaş maşqi',
        isReinforcement: true,
        prerequisites: [],
        requiredScore: 50,
        status: 'available' as const,
        estimatedMinutes: 5,
        order: 3.5,
      };
      expect(getLocalizedNodeTitle(reinfNode, 'en')).toBe('Reinforcement: Functions');
      expect(getLocalizedNodeTitle(reinfNode, 'ru')).toBe('Закрепление: Функции');
      expect(getLocalizedNodeDescription(reinfNode, 'en')).not.toContain('tavsiyasi');

      const cycleEn = AdaptiveCycleEngine.evaluateCycle({
        skills: SEED_SKILLS.filter((s) => s.courseId === 'course_math_01'),
        skillScores: {
          skill_math_functions: {
            skillId: 'skill_math_functions',
            courseId: 'course_math_01',
            score: 35,
            lastUpdated: 1000,
            masteryLevel: 'needs_remediation',
          },
        },
        roadmap: { id: 'rm', courseId: 'course_math_01', title: '', nodes: [reinfNode], activeNodeId: reinfNode.id, updatedAt: 1 },
        language: 'en',
      });
      expect(cycleEn.activeNodeTitle).toBe('Reinforcement: Functions');
      expect(cycleEn.steps[2].metricLabel).not.toContain('Mustahkamlaş');
    });

    it('localizes TurkishExperienceWidgets and PhysicsVirtualLab/Diagram chrome in EN and RU', () => {
      const domainEn = renderToStaticMarkup(<TurkishDomainBadge domain="speaking" language="en" />);
      expect(domainEn).toContain('Speaking');
      expect(domainEn).not.toContain('Gapiriş');

      const editorialEn = renderToStaticMarkup(<TurkishEditorialBadge language="en" />);
      expect(editorialEn).toContain('AI-checked');
      expect(editorialEn).not.toContain('Ekspert tekşiruvi');

      const tysRu = renderToStaticMarkup(
        <TurkishTysReadinessCard
          result={computeTysResult({ reading: 20, listening: 20, writing: 20, speaking: 20 })}
          language="ru"
        />,
      );
      expect(tysRu).toContain('ориент.');
      expect(tysRu).not.toContain('taxminiy');

      const tysEn = renderToStaticMarkup(
        <TurkishTysReadinessCard
          result={computeTysResult({ reading: 20, listening: 20, writing: 20, speaking: 20 })}
          language="en"
        />,
      );
      expect(tysEn).toContain('estimated');
      expect(tysEn).toContain('Reading (Okuma)');
      expect(tysEn).not.toContain('taxminiy');

      const speakingEn = renderToStaticMarkup(
        <TurkishSpeakingStudio
          language="en"
          activity={{
            scenario: 'Cafe',
            targetPhrase: 'Merhaba',
            pronunciationGuide: 'mer-ha-ba',
            meaningUz: 'Salom',
            meaningRu: 'Привет',
            roleplayPromptTr: 'Merhaba!',
            roleplayPromptUz: 'Salom!',
            roleplayPromptRu: 'Привет!',
            modelReplies: ['Merhaba!'],
            tipsUz: [],
            tipsRu: [],
          }}
        />,
      );
      expect(speakingEn).toContain('Listen and repeat aloud');
      expect(speakingEn).not.toContain('Eşiting va ovoz');

      const labEn = renderToStaticMarkup(
        <PhysicsVirtualLab
          language="en"
          lessonId="test_lab"
          onComplete={() => {}}
          onReset={() => {}}
          lab={{
            simKind: 'newton_dynamics',
            title: 'Newton lab',
            goal: 'Explore F=ma',
            formulaLatex: 'a = F / m',
            predictionPrompt: 'What happens?',
            predictionOptions: ['Doubles', 'Halves'],
            correctPredictionIndex: 0,
            predictionExplanation: 'Direct proportion',
            instructions: ['Move slider'],
            conclusion: 'a proportional to F',
            safetyLevel: 'safe_home',
            safetyNote: 'Safe',
          }}
        />,
      );
      expect(labEn).toContain('VIRTUAL LABORATORY');
      expect(labEn).toContain('Confirm experiment conclusion');
      expect(labEn).not.toContain('VIRTUAL LABORATORIYA');
      expect(labEn).not.toContain('Tajriba xulosasini tasdiqlaş');

      const diagRu = renderToStaticMarkup(
        <PhysicsVisualDiagram
          language="ru"
          visual={{
            kind: 'mechanics',
            simKind: 'projectile_freefall',
            title: 'Trajectory',
            caption: 'Caption',
            altText: 'Alt',
            callouts: [],
          }}
        />,
      );
      expect(diagRu).toContain('ФИЗИЧЕСКАЯ ДИАГРАММА');
      expect(diagRu).not.toContain('FIZIK DIAGRAMMA');
    });

    it('localizes all math seed roadmap nodes (Algebra asoslari, etc.) in RU and EN without Uzbek leaks, unifies Light Flight, and fixes topicNumber & UX polish', async () => {
      for (const node of SEED_ROADMAP_NODES.course_math_01) {
        const titleRu = getLocalizedNodeTitle(node, 'ru');
        const titleEn = getLocalizedNodeTitle(node, 'en');
        const descRu = getLocalizedNodeDescription(node, 'ru');
        const descEn = getLocalizedNodeDescription(node, 'en');

        expect(titleRu).not.toBe(node.title);
        expect(titleEn).not.toBe(node.title);
        expect(descRu).not.toBe(node.description);
        expect(descEn).not.toBe(node.description);
        expect(UZBEK_ONLY_CHARS.test(titleRu)).toBe(false);
        expect(UZBEK_ONLY_CHARS.test(titleEn)).toBe(false);
        expect(UZBEK_ONLY_CHARS.test(descRu)).toBe(false);
        expect(UZBEK_ONLY_CHARS.test(descEn)).toBe(false);

        // Even if titleRu / descriptionRu are missing (e.g. legacy payload), skillId fallback prevents Uzbek leaks
        const stripped = { ...node, titleRu: undefined, descriptionRu: undefined };
        expect(getLocalizedNodeTitle(stripped, 'ru')).not.toBe(node.title);
        expect(getLocalizedNodeTitle(stripped, 'en')).not.toBe(node.title);
        expect(getLocalizedNodeDescription(stripped, 'ru')).not.toBe(node.description);
        expect(getLocalizedNodeDescription(stripped, 'en')).not.toBe(node.description);
      }

      expect(getLocalizedNodeTitle(SEED_ROADMAP_NODES.course_math_01[0], 'en')).toBe('Algebra basics');
      expect(getLocalizedNodeTitle(SEED_ROADMAP_NODES.course_math_01[0], 'ru')).toBe('Основы алгебры');
      expect(getLocalizedNodeTitle({ title: 'Algebra asoslari' }, 'en')).toBe('Algebra basics');
      expect(getLocalizedNodeTitle({ title: 'Algebra asoslari' }, 'ru')).toBe('Основы алгебры');

      // Reinforcement nodes preserve explicit titleRu in RU and strip prefix when resolving Uzbek seed titles without skillId
      expect(
        getLocalizedNodeTitle(
          {
            title: 'Mustahkamlaş: Salomlaşiş va sözlarni moslaş',
            titleRu: 'Закрепление: Приветствия и сопоставление фраз',
            skillId: 'skill_eng_vocab',
            isReinforcement: true,
          },
          'ru',
        ),
      ).toBe('Закрепление: Приветствия и сопоставление фраз');
      expect(
        getLocalizedNodeTitle({ title: 'Mustahkamlaş: Algebra asoslari', isReinforcement: true }, 'en'),
      ).toBe('Reinforcement: Algebra basics');
      expect(
        getLocalizedNodeTitle({ title: 'Mustahkamlaş: Algebra asoslari', isReinforcement: true }, 'ru'),
      ).toBe('Закрепление: Основы алгебры');

      // All English roadmap modules resolve cleanly in EN without Uzbek leaks
      for (const node of SEED_ROADMAP_NODES.course_eng_01) {
        if (!node.moduleId) continue;
        const modEn = getLocalizedModuleTitle(node.moduleId, node.moduleTitle, node.moduleTitleRu, 'en');
        expect(modEn).toMatch(/^Module \d+:/);
        expect(UZBEK_ONLY_CHARS.test(modEn)).toBe(false);
      }

      // Demo foundation plan metadata includes skillId so EN previews do not leak Uzbek
      const { DEMO_FOUNDATION_PLAN_META } = await import('@/data/datasources/demoStarterLessons');
      for (const meta of Object.values(DEMO_FOUNDATION_PLAN_META)) {
        expect(meta.skillId).toBeTruthy();
        const enTitle = getLocalizedNodeTitle(meta, 'en');
        expect(enTitle).not.toBe(meta.title);
        expect(UZBEK_ONLY_CHARS.test(enTitle)).toBe(false);
      }

      // KnowledgeMapView prerequisites and ProgressView mastery rows use getLocalizedNodeTitle (no raw node.title leak)
      const kmSrc = readFileSync(resolve(process.cwd(), 'src/features/knowledge-map/KnowledgeMapView.tsx'), 'utf-8');
      expect(kmSrc).not.toContain('return item ? [item.title] : [];');
      expect(kmSrc).toContain('getLocalizedNodeTitle(item, language)');
      const progressSrc = readFileSync(resolve(process.cwd(), 'src/features/progress/ProgressView.tsx'), 'utf-8');
      expect(progressSrc).toContain('getLocalizedNodeTitle(node, language)');

      // Unified EN game name
      expect(en.dashboard.game).toBe('Light Flight');
      expect(en.dashboard.game).not.toBe('Ziyo Flight');

      // Natural interpolated topicNumber across all 3 locales
      await usePreferences.getState().setLanguage('uz', false);
      expect(translate('path.topicNumber', { number: 2 })).toBe('2-mavzu');
      await usePreferences.getState().setLanguage('ru', false);
      expect(translate('path.topicNumber', { number: 2 })).toBe('Тема 2');
      await usePreferences.getState().setLanguage('en', false);
      expect(translate('path.topicNumber', { number: 2 })).toBe('Topic 2');

      // permissionMatrix display typo fixed
      expect(ROLE_SCOPE_NOTES.teacher).toContain('teacher_permissions');
      expect(ROLE_SCOPE_NOTES.teacher).not.toContain('teaçer_permissions');

      // WelcomeView has no bare unlabelled hardcoded stat
      await usePreferences.getState().setLanguage('en', false);
      const welcomeHtml = renderToStaticMarkup(
        <AuthProvider>
          <WelcomeView onRegister={() => {}} onLogin={() => {}} onGame={() => {}} />
        </AuthProvider>,
      );
      expect(welcomeHtml).toContain('Light Flight');
      expect(welcomeHtml).not.toContain('6 870 545');
    });
  });
});
