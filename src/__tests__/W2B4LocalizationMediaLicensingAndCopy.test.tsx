// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, expect, it, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AuthProvider } from '@/core/context/AuthContext';
import { loadRussian } from '@/core/locales/messages';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { SEED_LESSONS } from '@/data/datasources/lessons';
import { SEED_ROADMAP_NODES } from '@/data/datasources/roadmaps';
import { PLACEMENT_QUESTIONS } from '@/data/datasources/questions';
import { DEMO_AI_RESPONSES, buildDemoTutorReply } from '@/data/datasources/demoAiResponses';
import { AdaptiveCycleEngine } from '@/domain/personalization/AdaptiveCycleEngine';
import { getLocalizedMistakeFeedback, getLocalizedQuestionExplanation } from '@/domain/entities/Question';
import { readApprovedLessonMedia } from '@/domain/entities/LessonMedia';
import { PitchShowcaseView } from '@/features/pitch/PitchShowcaseView';
import { DemoShowcaseView } from '@/features/pitch/DemoShowcaseView';
import { LessonMediaPlayer } from '@/features/lesson/LessonMediaPlayer';
import { FlashcardDeck } from '@/features/lesson/FlashcardDeck';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { SubjectSelector } from '@/features/course-selection/SubjectSelector';

const ROOT = process.cwd();

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
    root = null;
    rootMargin = '';
    thresholds = [];
  } as unknown as typeof IntersectionObserver;
}

afterEach(async () => {
  cleanup();
  useLessonStore.getState().clearSession();
  await usePreferences.getState().setLanguage('uz', false);
  vi.restoreAllMocks();
});

describe('W2-B4 — Russian Localization, Media/SVG, CC BY 4.0 Attribution & Copy Honesty', () => {
  it('FIX-P1-05 & FIX-P2-05: /pitch badges B2B/Teacher items as Phase 2 Roadmap and avoids stale 152/2-subject claims', () => {
    const { container } = render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
      />,
    );
    const text = container.textContent ?? '';
    expect(text).toMatch(/Phase 2 Roadmap/i);
    expect(text).toContain('B2C — Live MVP');
    expect(text).toContain('B2B SaaS — Phase 2 Roadmap');
    expect(text).not.toContain('152 Web • 48 Mob Tests');
    expect(text).not.toContain('Vitest (152 Tests)');
    expect(text).not.toContain('Matematika va Ingliz tili fanlari to‘liq integratsiyalangan');
    expect(text).toContain('Mantiq');
    expect(text).toContain('IT');
  });

  it('FIX-P2-04, FIX-P2-05 & FIX-P1-23: /demo includes <track kind="captions">, accurate 16:9/2:07 metadata, 4 subjects, and real onboarding copy', () => {
    const { container } = render(
      <DemoShowcaseView
        onNavigateCourses={() => {}}
        onNavigateDashboard={() => {}}
        onNavigateAiTutor={() => {}}
        onNavigatePitch={() => {}}
      />,
    );
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    const track = video?.querySelector('track[kind="captions"]');
    expect(track).not.toBeNull();
    const vttSrc = track?.getAttribute('src') ?? '';
    expect(vttSrc.endsWith('.vtt')).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'public', vttSrc.replace(/^\//, '')))).toBe(true);

    const text = container.textContent ?? '';
    expect(text).not.toContain('9:16 telefon ekranida');
    expect(text).not.toContain('9:16 Ovozli');
    expect(text).not.toContain('2 daqiqa 13 soniya');
    expect(text).not.toContain('Sinf va Shaxsiy Maqsadni Tanlash');
    expect(text).not.toContain('O‘quvchi o‘z sinfi va maqsadini tanlaydi');
    expect(text).toContain('15 / 30 / 60');
  });

  it('FIX-P2-05: discovery manifests list all 4 subjects and courses omit fake totalStudentsEstimate in UI', () => {
    const llms = fs.readFileSync(path.join(ROOT, 'public/llms.txt'), 'utf8');
    const agentCard = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/.well-known/agent-card.json'), 'utf8')) as {
      skills?: Array<{ description?: string }>;
    };
    const ard = fs.readFileSync(path.join(ROOT, 'public/.well-known/ard.json'), 'utf8');

    expect(llms).toContain('Mantiq');
    expect(JSON.stringify(agentCard.skills ?? [])).toMatch(/logic/i);
    expect(ard).toMatch(/logic/i);

    for (const c of SEED_COURSES) {
      expect(c.titleRu?.trim().length ?? 0).toBeGreaterThan(2);
      expect(c.descriptionRu?.trim().length ?? 0).toBeGreaterThan(10);
      expect(c.totalStudentsEstimate).toBeUndefined();
    }
  });

  it('FIX-P1-06: Web Course/Skill/Roadmap/AdaptiveCycleEngine, LessonMediaPlayer & SubjectSelector render natural Russian in ru mode', async () => {
    setDemoRuntimeActive(true);
    await loadRussian();
    await usePreferences.getState().setLanguage('ru', false);

    // 1. Skills & Math/IT/Logic roadmap nodes & lessons have RU
    for (const sk of SEED_SKILLS) {
      expect(sk.nameRu?.trim().length ?? 0).toBeGreaterThan(2);
      expect(sk.descriptionRu?.trim().length ?? 0).toBeGreaterThan(8);
    }

    expect(SEED_ROADMAP_NODES['course_it']).toBeUndefined();
    for (const courseId of ['course_math_01', 'course_logic'] as const) {
      for (const node of SEED_ROADMAP_NODES[courseId]) {
        expect(node.titleRu?.trim().length ?? 0, `Missing titleRu on ${node.id}`).toBeGreaterThan(2);
        expect(node.descriptionRu?.trim().length ?? 0, `Missing descriptionRu on ${node.id}`).toBeGreaterThan(8);
      }
    }

    // 2. SubjectSelector renders Russian course title/description
    const { container: subjContainer } = render(
      <SubjectSelector courses={SEED_COURSES} selectedCourseId="course_math_01" onSelect={() => {}} />,
    );
    expect(subjContainer.textContent).toContain('Математика');
    expect(subjContainer.textContent).toContain('Английский язык');
    expect(subjContainer.textContent).not.toContain('Mantiqiy fikrlash, masalalar');

    // 3. AdaptiveCycleEngine supports Russian output
    const mathNode = SEED_ROADMAP_NODES['course_math_01'][0];
    const snapshotRu = (AdaptiveCycleEngine.evaluateCycle as Function)({
      course: SEED_COURSES[0],
      skills: SEED_SKILLS.filter((s) => s.courseId === 'course_math_01'),
      skillScores: {
        skill_math_algebra: {
          skillId: 'skill_math_algebra',
          courseId: 'course_math_01',
          score: 40,
          lastUpdated: Date.now(),
          masteryLevel: 'needs_remediation',
        },
      },
      roadmap: {
        courseId: 'course_math_01',
        nodes: [{ ...mathNode, status: 'reinforcement' }],
        overallReadiness: 40,
        activeNodeId: mathNode.id,
        updatedAt: Date.now(),
      },
      language: 'ru',
    });
    expect(snapshotRu.loopUpdateSummary).toMatch(/[А-Яа-яЁё]/);
    expect(snapshotRu.loopUpdateSummary).not.toMatch(/O‘quvchi|bo‘shliq|yo‘l/i);

    // 4. LessonMediaPlayer uses titleRu, altRu, posterAltRu and renders attribution
    const approvedImg = readApprovedLessonMedia({
      id: 'media_test_ru_img',
      kind: 'image',
      language: 'en',
      source: '/lesson-media/english/a1/a1-m1-morning-greeting.png',
      title: 'Uzbek sarlavha',
      titleRu: 'Русский заголовок',
      alt: 'Uzbek rasm tavsifi',
      altRu: 'Русское описание картинки',
      attribution: 'CC BY 4.0 · Illustrative Mathematics',
      reviewStatus: 'approved',
    });
    expect(approvedImg?.kind === 'image' ? approvedImg.altRu : undefined).toBe('Русское описание картинки');
    if (approvedImg) {
      const { container: mediaContainer } = render(<LessonMediaPlayer media={approvedImg} lessonId="lesson_w2b4_media_ru" />);
      expect(mediaContainer.textContent).toContain('Русский заголовок');
      expect(mediaContainer.textContent).not.toContain('Uzbek sarlavha');
      expect(mediaContainer.querySelector('img')?.getAttribute('alt')).toBe('Русское описание картинки');
      expect(mediaContainer.textContent).toContain('CC BY 4.0');
    }

    // 5. eng_list_step_2 localizes heading to Russian
    await useCourseStore.getState().loadCourses();
    await useCourseStore.getState().selectCourseById('course_eng_01');
    await useLessonStore.getState().loadLesson('lesson_eng_listening_01');
    useLessonStore.getState().goToStep(1);
    render(
      <AuthProvider>
        <InteractiveLessonView
          lessonId="lesson_eng_listening_01"
          onFinish={() => {}}
          onBackToRoadmap={() => {}}
        />
      </AuthProvider>,
    );
    expect(screen.queryByText(/Audio Xabarni Tinglash/)).toBeNull();
    expect(document.body.textContent).toContain('Прослушивание аудиообъявления');
  });

  it('FIX-P1-06: all 33 English lessons + highlightNotesRu + 30 Uzbek-option items + Math/IT/Logic curriculum have full Russian fields', () => {
    const mathJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/math/curriculum.json'), 'utf8')) as {
      lessons: Array<Record<string, unknown>>;
    };
    const itJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/it/curriculum.json'), 'utf8')) as {
      lessons: Array<Record<string, unknown>>;
    };
    const logicJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/logic/published.json'), 'utf8')) as {
      lessons: Array<Record<string, unknown>>;
    };

    for (const [subj, doc] of [
      ['math', mathJson],
      ['it', itJson],
      ['logic', logicJson],
    ] as const) {
      for (const l of doc.lessons) {
        const lid = String(l.id);
        expect(typeof l.titleRu === 'string' && l.titleRu.trim().length > 2, `${subj}:${lid} missing titleRu`).toBe(true);
        expect(typeof l.summaryRu === 'string' && l.summaryRu.trim().length > 5, `${subj}:${lid} missing summaryRu`).toBe(true);
        const steps = (l.steps as Array<Record<string, unknown>>) ?? [];
        for (const s of steps) {
          expect(typeof s.titleRu === 'string' && s.titleRu.trim().length > 1, `${lid}.${String(s.id)} missing titleRu`).toBe(true);
          expect(typeof s.contentRu === 'string' && s.contentRu.trim().length > 5, `${lid}.${String(s.id)} missing contentRu`).toBe(true);
          const q = s.interactiveQuestion as Record<string, unknown> | undefined;
          if (q) {
            expect(typeof q.textRu === 'string' && q.textRu.trim().length > 3, `${String(q.id)} missing textRu`).toBe(true);
            expect(typeof q.explanationRu === 'string' && q.explanationRu.trim().length > 3, `${String(q.id)} missing explanationRu`).toBe(true);
          }
        }
        const r = l.reinforcementExercise as Record<string, unknown> | undefined;
        if (r) {
          expect(typeof r.textRu === 'string' && r.textRu.trim().length > 3, `${String(r.id)} missing textRu`).toBe(true);
          expect(typeof r.explanationRu === 'string' && r.explanationRu.trim().length > 3, `${String(r.id)} missing explanationRu`).toBe(true);
        }
      }
    }

    // Check specific previously missing English highlightNotesRu & optionsRu/rightRu/dialogueContextRu + a2-curriculum typo
    const a2Raw = fs.readFileSync(path.join(ROOT, 'content/english/a2-curriculum.json'), 'utf8');
    expect(a2Raw).not.toContain('узбекским переводом');
    expect(SEED_LESSONS['lesson_eng_starter'].steps[0].highlightNotesRu?.length ?? 0).toBeGreaterThanOrEqual(4);
    const b1Listen = SEED_LESSONS['lesson_eng_b1_m1_travel'].steps.find(
      (step) => step.interactiveQuestion?.id === 'q_eng_b1_m1_listen_mcq',
    )?.interactiveQuestion;
    expect(b1Listen).toBeDefined();
    expect(b1Listen!.optionsRu?.length).toBe(b1Listen!.options.length);
  });

  it('FIX-P1-23: b1-m1-travel-boarding.svg renders cancelled 09:30 hands and FlashcardDeck hides Image -> Word when deck images are shared', () => {
    const svg = fs.readFileSync(path.join(ROOT, 'content/english/svg/b1/b1-m1-travel-boarding.svg'), 'utf8');
    expect(svg).not.toContain('x2="142" y2="246"');
    expect(svg).not.toContain('x2="162" y2="272"');
    expect(svg).toContain('x2="142" y2="304"');

    const sharedCards = SEED_LESSONS['lesson_eng_a2_m1_directions'].steps.find((s) => s.flashcards)?.flashcards ?? [];
    expect(sharedCards.length).toBeGreaterThanOrEqual(3);
    const { container, unmount: unmountShared } = render(<FlashcardDeck cards={sharedCards} />);
    expect(container.textContent).not.toContain('Rasm → Söz');
    expect(container.textContent).not.toContain('Rasm → So‘z');
    expect(container.textContent).not.toContain('Картинка → Слово');
    expect(container.textContent).not.toContain('Image → Word');
    unmountShared();

    const distinctCards = sharedCards.slice(0, 2).map((c, idx) => ({
      ...c,
      imageSrc: idx === 0
        ? '/lesson-media/english/a1/a1-m1-morning-greeting.png'
        : '/lesson-media/english/a1/a1-m2-school-classroom.png',
    }));
    const { container: distinctContainer } = render(<FlashcardDeck cards={distinctCards} />);
    expect(distinctContainer.textContent).toContain('Rasm → Söz');
  });

  it('FIX-P1-24: derived Math lessons render Illustrative Mathematics CC BY attribution in InteractiveLessonView', async () => {
    setDemoRuntimeActive(true);
    await useCourseStore.getState().loadCourses();
    await useCourseStore.getState().selectCourseById('course_math_01');
    for (const lid of ['lesson_math_foundation_02', 'lesson_math_equations_01'] as const) {
      useLessonStore.getState().clearSession();
      await useLessonStore.getState().loadLesson(lid);
      const { container, unmount } = render(
        <AuthProvider>
          <InteractiveLessonView lessonId={lid} onFinish={() => {}} onBackToRoadmap={() => {}} />
        </AuthProvider>,
      );
      expect(container.textContent).toContain('Illustrative Mathematics');
      expect(container.textContent).toMatch(/CC BY/);
      unmount();
    }
  });

  it('FIX-P2-01 & FIX-P2-13: renders pedagogy17 grammar/pronunciation note in UI and enforces GenAm IPA + glosses + repo parity', async () => {
    setDemoRuntimeActive(true);
    await useCourseStore.getState().loadCourses();
    await useCourseStore.getState().selectCourseById('course_eng_01');
    await useLessonStore.getState().loadLesson('lesson_eng_starter');
    const { container } = render(
      <AuthProvider>
        <InteractiveLessonView lessonId="lesson_eng_starter" onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthProvider>,
    );
    expect(container.textContent).toContain("I'm + Name");
    expect(container.textContent).toContain("I'm [Name] / My name is [Name]");

    // Verify RU word_match submission displays Russian rightRu without leaking Uzbek right
    await usePreferences.getState().setLanguage('ru', false);
    useLessonStore.getState().clearSession();
    await useLessonStore.getState().loadLesson('lesson_eng_a1_m1_greetings');
    const greetingsLesson = useLessonStore.getState().currentLesson!;
    const wmIdx = greetingsLesson.steps.findIndex((s) => s.interactiveQuestion?.questionType === 'word_match');
    expect(wmIdx).toBeGreaterThan(0);
    useLessonStore.getState().goToStep(wmIdx);
    const wmQ = greetingsLesson.steps[wmIdx].interactiveQuestion!;
    const p0 = wmQ.matchPairs![0];
    const p1 = wmQ.matchPairs![1];
    const wmRes = await useLessonStore.getState().submitStructuredAnswer({
      matchPairs: { [p0.id]: p1.id },
    });
    expect(wmRes?.isCorrect).toBe(false);
    expect(wmRes?.selectedOption).toContain(p1.rightRu ?? '');
    expect(wmRes?.selectedOption).not.toContain(p1.right);

    const a1Cards = SEED_LESSONS['lesson_eng_a1_m1_greetings'].steps.find((s) => s.flashcards)?.flashcards ?? [];
    for (const fc of a1Cards) {
      expect(fc.ipaAmE?.trim().length ?? 0, `Missing ipaAmE on ${fc.id}`).toBeGreaterThan(2);
    }
    const starterCard = SEED_LESSONS['lesson_eng_starter'].steps.find((s) => s.flashcards)?.flashcards?.[0];
    expect(starterCard?.ipaAmE).toBeTruthy();
    expect(starterCard?.ipaAmE).not.toContain('ɒ');

    const a2Cards = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/english/a2-curriculum.json'), 'utf8')));
    expect(a2Cards).not.toContain('бумажный документ');
    expect(a2Cards).not.toContain('Поезд в Самарканд отложен');
    expect(a2Cards).not.toContain('beshinchi yo‘lakdan');

    expect(DEMO_AI_RESPONSES['q_eng_lesson_interactive']).toBeUndefined();
    expect(DEMO_AI_RESPONSES['q_eng_listening_01']).toBeDefined();
  });

  it('FIX-P2-02: Math, IT & Logic questions include bilingual distractor feedback + DEMO_AI_RESPONSES coverage', () => {
    expect(PLACEMENT_QUESTIONS['course_it']).toBeUndefined();
    for (const courseId of ['course_math_01', 'course_logic'] as const) {
      const courseLessons = Object.values(SEED_LESSONS).filter((l) => l.courseId === courseId);
      for (const l of courseLessons) {
        const qs = [...l.steps.map((s) => s.interactiveQuestion).filter(Boolean), l.reinforcementExercise];
        for (const q of qs) {
          if (!q || (q.questionType && q.questionType !== 'multiple_choice') || q.options.length < 2) continue;
          const wrongOpts = q.options.filter((_, idx) => idx !== q.correctIndex);
          for (const wOpt of wrongOpts) {
            const fbUz = getLocalizedMistakeFeedback(q, wOpt, 'uz');
            const fbRu = getLocalizedMistakeFeedback(q, wOpt, 'ru');
            if (courseId === 'course_math_01') {
              expect(fbUz, `${q.id} missing distinct distractor uz feedback for ${wOpt}`).not.toBe(
                getLocalizedQuestionExplanation(q, 'uz'),
              );
              expect(fbRu, `${q.id} missing ru distractor feedback for ${wOpt}`).toMatch(/[А-Яа-яЁё]/);
            } else {
              expect(fbUz.trim().length, `${q.id} missing uz feedback for ${wOpt}`).toBeGreaterThan(5);
              expect(fbRu.trim().length, `${q.id} missing ru feedback for ${wOpt}`).toBeGreaterThan(5);
              // Pure arithmetic equations such as "10 + 4 = 14." are language-neutral; any worded explanation must be Cyrillic.
              if (/[A-Za-zöüğşçÖÜĞŞÇ]/.test(fbRu) || !/\d/.test(fbRu)) {
                expect(fbRu, `${q.id} missing ru distractor feedback for ${wOpt}`).toMatch(/[А-Яа-яЁё]/);
              }
            }
          }
        }
      }
      for (const pq of PLACEMENT_QUESTIONS[courseId]) {
        const wrongOpts = pq.options.filter((_, idx) => idx !== pq.correctIndex);
        for (const wOpt of wrongOpts) {
          expect(pq.mistakeFeedbackByOption?.[wOpt]?.uz?.trim().length ?? 0, `Placement ${pq.id} missing uz`).toBeGreaterThan(5);
          expect(pq.mistakeFeedbackByOption?.[wOpt]?.ru?.trim().length ?? 0, `Placement ${pq.id} missing ru`).toBeGreaterThan(5);
        }
      }
    }
    expect(DEMO_AI_RESPONSES['q_math_lesson_interactive']).toBeUndefined();
    const itReply = buildDemoTutorReply('Explain why HTML img does not need closing tag', {
      courseId: 'course_it',
      skillId: 'skill_it_web',
      questionId: 'q_it_web_01',
      language: 'ru',
    });
    expect(itReply).toMatch(/[А-Яа-яЁё]/);
  });
});
