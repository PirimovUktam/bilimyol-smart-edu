import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Lesson, LessonFlashcard } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { CefrLevelId } from '@/domain/entities/Question';
import { InMemoryCourseRepository } from '@/data/repositories/InMemoryCourseRepository';
import { InMemoryLessonRepository } from '@/data/repositories/InMemoryLessonRepository';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { TURKISH_COURSE, TURKISH_SKILLS, estimateTurkishTysBand } from '@/data/datasources/turkishCatalog';
import { TURKISH_PLACEMENT_QUESTIONS } from '@/data/datasources/turkishPlacement';
import { DemoAITutorService } from '@/data/services/DemoAITutorService';
import { matchesAcceptedAnswer, normalizeTurkishFreeText } from '@/domain/entities/Question';
import {
  computeTurkishPlacementCefr,
  getTurkishPlacementEntryNodeId,
  getTurkishPlacementUnlockedNodeIds,
} from '@/domain/personalization/TurkishCefrPlacement';
import { isTurkishTysMock } from '@/domain/entities/Lesson';
import { RouteEngine } from '@/domain/personalization/RouteEngine';
import { SubmitPlacementTestUseCase } from '@/domain/usecases/SubmitPlacementTestUseCase';
import { updatedCourseText } from '@/core/locales/uzbekAlphabet';
import {
  TurkishCarouselDeck,
  TurkishDomainBadge,
  TurkishEditorialBadge,
  TurkishGrammarVisualizer,
  TurkishLevelExitSummary,
  TurkishSpeakingStudio,
  TurkishTysReadinessCard,
  TurkishVocabBankPanel,
} from '@/features/lesson/TurkishExperienceWidgets';
import { computeTysResult } from '@/domain/assessment/tysScoring';
import { hasPassedRequiredQuestions } from '@/app/store/useLessonStore';

const turkishContentDir = path.resolve(process.cwd(), 'content', 'turkish');
const publishedTurkish = JSON.parse(
  fs.readFileSync(path.join(turkishContentDir, 'published.json'), 'utf8'),
) as { lessons: Lesson[]; roadmap: LearningPathNode[] };
const TURKISH_LESSONS: Record<string, Lesson> = Object.fromEntries(
  publishedTurkish.lessons.map((lesson) => [lesson.id, lesson]),
);
const TURKISH_ROADMAP: LearningPathNode[] = publishedTurkish.roadmap;
const TURKISH_ALL_FLASHCARD_ENTRIES = JSON.parse(
  fs.readFileSync(path.join(turkishContentDir, 'flashcards.json'), 'utf8'),
) as Array<{ lessonId: string; moduleId: string; cefrLevel: CefrLevelId; card: LessonFlashcard }>;
const learnerJsonText = fs.readFileSync(path.join(turkishContentDir, 'learner.json'), 'utf8');

describe('BilimYo‘l Turkish Language Experience (CEFR A1–C2 + TYS B2–C1)', () => {
  let courseRepo: InMemoryCourseRepository;
  let lessonRepo: InMemoryLessonRepository;
  let learnerRepo: InMemoryLearnerRepository;

  beforeEach(() => {
    courseRepo = new InMemoryCourseRepository();
    lessonRepo = new InMemoryLessonRepository();
    learnerRepo = new InMemoryLearnerRepository();
  });

  it('registers course_turkish_01 with 6 ordered skills, 43 lessons, 7 modules, and 18 placement items without affecting other courses', async () => {
    const course = await courseRepo.getCourseById('course_turkish_01');
    expect(course).not.toBeNull();
    expect(course?.id).toBe(TURKISH_COURSE.id);
    expect(course?.title).toBe('Turk tili');
    expect(course?.skills).toHaveLength(6);
    expect(course?.lessons.length).toBeGreaterThanOrEqual(43);
    expect(course?.starterLessonId).toBe('lesson_tr_a1_01');
    expect(course?.foundationLessonIds).toEqual(['lesson_tr_a1_01', 'lesson_tr_a1_02']);

    const skills = await courseRepo.getSkillsByCourseId('course_turkish_01');
    expect(skills).toHaveLength(6);
    expect(skills.map((s) => s.id)).toEqual(TURKISH_SKILLS.map((s) => s.id));

    const placement = await courseRepo.getPlacementQuestions('course_turkish_01');
    expect(placement.length).toBeGreaterThanOrEqual(18);
    expect(new Set(placement.map((q) => q.skillId)).size).toBe(6);

    // Cross-course isolation
    for (const otherId of ['course_math_01', 'course_eng_01', 'course_computer_literacy_01', 'course_logic', 'course_physics_01']) {
      const other = await courseRepo.getCourseById(otherId);
      expect(other).not.toBeNull();
      expect(other!.lessons.length).toBeGreaterThan(0);
    }
  });

  it('enforces the 9-stage pedagogy across all 36 teaching lessons + 7 checkpoints/TYS Mock and 144+ flashcards', async () => {
    const allLessons = Object.values(TURKISH_LESSONS);
    expect(allLessons.length).toBeGreaterThanOrEqual(43);
    expect(TURKISH_ROADMAP).toHaveLength(allLessons.length);
    expect(TURKISH_ALL_FLASHCARD_ENTRIES.length).toBeGreaterThanOrEqual(144);

    const teaching = allLessons.filter((l) => !l.id.endsWith('_99') && !l.id.includes('tys_mock'));
    const assessments = allLessons.filter((l) => l.id.endsWith('_99') || l.id.includes('tys_mock'));
    expect(teaching.length).toBeGreaterThanOrEqual(36);
    expect(assessments.length).toBeGreaterThanOrEqual(7);

    const seenQIds = new Set<string>();
    for (const lesson of teaching) {
      const loaded = await lessonRepo.getLessonById(lesson.id);
      expect(loaded).not.toBeNull();
      expect(loaded!.steps.length).toBeGreaterThanOrEqual(11);
      expect(loaded!.steps.some((s) => (s.turkishCarousel?.length ?? 0) >= 4)).toBe(true);
      expect(loaded!.steps.some((s) => Boolean(s.turkishGrammarLab?.chain.length))).toBe(true);
      expect(loaded!.steps.some((s) => Boolean(s.turkishSpeaking?.roleplayPromptTr))).toBe(true);
      expect(loaded!.steps.some((s) => (s.flashcards?.length ?? 0) >= 4)).toBe(true);
      expect(loaded!.steps.some((s) => s.media?.kind === 'audio' && s.media?.language === 'tr')).toBe(true);

      for (const step of loaded!.steps) {
        if (step.interactiveQuestion) {
          expect(step.interactiveQuestion.skillId).toBe(loaded!.skillId);
          expect(seenQIds.has(step.interactiveQuestion.id)).toBe(false);
          seenQIds.add(step.interactiveQuestion.id);
        }
      }
      expect(loaded!.reinforcementExercise.skillId).toBe(loaded!.skillId);
      expect(seenQIds.has(loaded!.reinforcementExercise.id)).toBe(false);
      seenQIds.add(loaded!.reinforcementExercise.id);
    }

    // Learner-safe payload must never leak answer keys or provenance
    expect(learnerJsonText).not.toContain('"correctIndex"');
    expect(learnerJsonText).not.toContain('"acceptedAnswers"');
    expect(learnerJsonText).not.toContain('"provenance"');
  }, 30_000);

  it('normalizes Turkish İ/i and I/ı accurately and exempts course_turkish_01 from Uzbek spelling rewrites', () => {
    expect(normalizeTurkishFreeText("İstanbul'da çalışıyorum!")).toBe("istanbul'da çalışıyorum");
    expect(normalizeTurkishFreeText('Iğdır')).toBe('ığdır');
    expect(matchesAcceptedAnswer("İstanbul'da yaşıyorum.", ["istanbul'da yaşıyorum"], 'tr')).toBe(true);
    expect(matchesAcceptedAnswer('Iğdır', ['ığdır'], 'tr')).toBe(true);
    expect(matchesAcceptedAnswer('igdir', ['ığdır'], 'tr')).toBe(false);

    // Must not mangle Turkish sh/ch/g' sequences when course_turkish_01 is active
    expect(updatedCourseText("İstanbul'da hoş geldiniz, çorba ve oğlak", 'course_turkish_01')).toBe(
      "İstanbul'da hoş geldiniz, çorba ve oğlak",
    );
  });

  it('calibrates CEFR placement A1–C1, isolates placement from earned mastery, and unlocks entry nodes in RouteEngine', async () => {
    const perfectSubs = TURKISH_PLACEMENT_QUESTIONS.map((q) => ({
      questionId: q.id,
      selectedIndex: q.correctIndex ?? 0,
      isCorrect: true,
      timeSpentSeconds: 10,
    }));
    expect(computeTurkishPlacementCefr(TURKISH_PLACEMENT_QUESTIONS, perfectSubs)).toBe('C1');
    expect(getTurkishPlacementEntryNodeId('C2')).toBe('node_tr_c2_01');
    expect(getTurkishPlacementEntryNodeId('C1')).toBe('node_tr_c1_01');
    expect(getTurkishPlacementEntryNodeId('B2')).toBe('node_tr_b2_01');
    expect(getTurkishPlacementEntryNodeId('A2')).toBe('node_tr_a2_01');
    expect(getTurkishPlacementUnlockedNodeIds('C2')).toContain('node_tr_c2_01');
    expect(getTurkishPlacementUnlockedNodeIds('C1')).not.toContain('node_tr_c2_01');

    // Synthetic C2 placement verification: >=90% overall, C1 >=70%, C2 >=67% -> C2
    const c2SyntheticQuestions = [
      ...TURKISH_PLACEMENT_QUESTIONS,
      ...Array.from({ length: 6 }, (_, i) => ({
        ...TURKISH_PLACEMENT_QUESTIONS[0],
        id: `q_synth_c2_${i}`,
        cefrLevel: 'C2' as const,
      })),
    ];
    const c2PerfectSubs = c2SyntheticQuestions.map((q) => ({
      questionId: q.id,
      selectedIndex: q.correctIndex ?? 0,
      isCorrect: true,
      timeSpentSeconds: 10,
    }));
    expect(computeTurkishPlacementCefr(c2SyntheticQuestions, c2PerfectSubs)).toBe('C2');
    // Fail C2 tier (< 67% on C2 items) -> falls back to C1
    const c2FailSubs = c2SyntheticQuestions.map((q) => ({
      questionId: q.id,
      selectedIndex: q.correctIndex ?? 0,
      isCorrect: q.id.startsWith('q_synth_c2_') ? q.id.endsWith('_0') : true,
      timeSpentSeconds: 10,
    }));
    expect(computeTurkishPlacementCefr(c2SyntheticQuestions, c2FailSubs)).not.toBe('C2');

    const useCase = new SubmitPlacementTestUseCase(courseRepo, learnerRepo);
    const result = await useCase.execute('course_turkish_01', perfectSubs);
    expect(result.placementCefr).toBe('C1');
    expect(result.recommendedNodeId).toBe('node_tr_c1_01');

    const profile = await learnerRepo.getProfile();
    // Placement scores must stay isolated from earned lesson mastery
    expect(profile.scoresByCourse.course_turkish_01 ?? {}).toEqual({});
    expect(profile.placementCefrByCourse?.course_turkish_01).toBe('C1');

    const adapted = RouteEngine.adaptRoadmap(
      'course_turkish_01',
      TURKISH_ROADMAP,
      {},
      [],
      [],
      { placementCefr: 'B2' },
    );
    const b2Entry = adapted.nodes.find((n) => n.id === 'node_tr_b2_01');
    expect(b2Entry?.status).toBe('available');
    expect(b2Entry?.isPlacementUnlocked).toBe(true);
    expect(adapted.activeNodeId).toBe('node_tr_b2_01');
  });

  it('estimates TYS B2–C1 bands strictly enforcing YEE 2026-11-23 section minimums, validates 180-min TYS mock & editorial gates, and renders all Turkish widgets cleanly', async () => {
    expect(
      estimateTurkishTysBand({ reading: 20, listening: 18, writing: 20, speaking: 20 }).band,
    ).toBe('C1');
    expect(
      estimateTurkishTysBand({ reading: 14, listening: 12, writing: 16, speaking: 16 }).band,
    ).toBe('B2');
    const failedMin = estimateTurkishTysBand({
      reading: 7,
      listening: 25,
      writing: 25,
      speaking: 25,
    });
    expect(failedMin.totalScore).toBe(82);
    expect(failedMin.band).toBe('below_minimum');
    expect(failedMin.failedMinimums).toEqual(['reading']);
    expect(failedMin.disclaimerUz).toContain('Yunus Emre Enstitüsü');
    expect(failedMin.disclaimerUz).toContain('MTT/Rasch');

    // Full 180-min TYS Mock structure & completion gate (generalized via isTurkishTysMock)
    const tysMock = TURKISH_LESSONS.lesson_tr_tys_99;
    expect(tysMock).toBeDefined();
    expect(isTurkishTysMock(tysMock)).toBe(true);
    expect(isTurkishTysMock(TURKISH_LESSONS.lesson_tr_a1_01)).toBe(false);
    expect(isTurkishTysMock(TURKISH_LESSONS.lesson_tr_a1_99)).toBe(false);
    expect(tysMock.estimatedMinutes).toBe(180);
    const mockQuestions = tysMock.steps.flatMap((s) => (s.interactiveQuestion ? [s.interactiveQuestion] : []));
    const rQs = mockQuestions.filter((q) => q.skillDomain === 'reading');
    const lQs = mockQuestions.filter((q) => q.skillDomain === 'listening');
    const wQs = mockQuestions.filter((q) => q.skillDomain === 'writing');
    const sQs = mockQuestions.filter((q) => q.skillDomain === 'speaking');
    expect(rQs).toHaveLength(40);
    expect(lQs).toHaveLength(30);
    expect(wQs).toHaveLength(2);
    expect(wQs.map((q) => q.minWords)).toEqual([125, 200]);
    expect(sQs).toHaveLength(8);

    const allMockIds = mockQuestions.map((q) => q.id);
    // Passes when every question is attempted (even with wrong MCQs) AND w1>=125w, w2>=200w
    expect(
      hasPassedRequiredQuestions(tysMock, [], allMockIds, {
        [wQs[0].id]: { words: 130, checked: 3, total: 4, checkedIds: ['c1', 'c2', 'c3'] },
        [wQs[1].id]: { words: 210, checked: 4, total: 4, checkedIds: ['c1', 'c2', 'c3', 'c4'] },
      }),
    ).toBe(true);
    // Fails when w2 is below 200 words
    expect(
      hasPassedRequiredQuestions(tysMock, [], allMockIds, {
        [wQs[0].id]: { words: 130, checked: 4, total: 4, checkedIds: ['c1', 'c2', 'c3', 'c4'] },
        [wQs[1].id]: { words: 150, checked: 4, total: 4, checkedIds: ['c1', 'c2', 'c3', 'c4'] },
      }),
    ).toBe(false);

    // Every single one of the 43 Turkish lessons carries editorial status with pending human review
    for (const lesson of Object.values(TURKISH_LESSONS)) {
      expect(lesson.turkishContent?.editorial?.aiQaStatus).toBe('passed');
      expect(lesson.turkishContent?.editorial?.humanReviewStatus).toBe('pending');
      expect(lesson.turkishContent?.editorial?.humanReviewer).toBeNull();
    }

    const lessonA1 = TURKISH_LESSONS.lesson_tr_a1_01;
    const carouselStep = lessonA1.steps.find((s) => s.turkishCarousel);
    const labStep = lessonA1.steps.find((s) => s.turkishGrammarLab);
    const speakStep = lessonA1.steps.find((s) => s.turkishSpeaking);

    const badgeHtml = renderToStaticMarkup(<TurkishDomainBadge domain="speaking" language="uz" />);
    expect(badgeHtml).toContain('Konuşma');

    const editorialHtml = renderToStaticMarkup(
      <TurkishEditorialBadge editorial={lessonA1.turkishContent?.editorial} language="uz" />,
    );
    expect(editorialHtml).toContain('kutilmoqda');

    const carouselHtml = renderToStaticMarkup(
      <TurkishCarouselDeck slides={carouselStep!.turkishCarousel!} language="uz" />,
    );
    expect(carouselHtml).toContain(carouselStep!.turkishCarousel![0].title);

    const labHtml = renderToStaticMarkup(
      <TurkishGrammarVisualizer lab={labStep!.turkishGrammarLab!} language="uz" />,
    );
    expect(labHtml).toContain(labStep!.turkishGrammarLab!.root);

    const speakHtml = renderToStaticMarkup(
      <TurkishSpeakingStudio activity={speakStep!.turkishSpeaking!} language="uz" />,
    );
    expect(speakHtml).toContain(speakStep!.turkishSpeaking!.targetPhrase);

    const vocabBankHtml = renderToStaticMarkup(
      <TurkishVocabBankPanel
        bank={{
          audioSrc: '/lesson-media/turkish/audio_tr_a1_07_vocab.mp3',
          items: [
            {
              id: 'vb_test_1',
              lemma: 'randevu',
              pos: 'isim',
              uz: 'uchrashuv / qabul vaqti',
              ru: 'запись / встреча',
              exampleTr: 'Doktordan yarın için randevu aldım.',
              exampleUz: 'Shifokordan ertaga qabul vaqti oldim.',
              exampleRu: 'Я записался к врачу на завтра.',
              topic: 'Sog‘liq',
              cefrLevel: 'A1',
            },
          ],
        }}
        language="uz"
      />,
    );
    expect(vocabBankHtml).toContain('randevu');
    expect(vocabBankHtml).toContain('Lug‘at banki');

    const exitHtml = renderToStaticMarkup(
      <TurkishLevelExitSummary
        cefrLevel="A2"
        correctCount={7}
        totalCount={8}
        domainStats={[{ domain: 'reading', passed: 3, total: 4 }]}
        language="uz"
      />,
    );
    expect(exitHtml).toContain('CEFR A2');
    expect(exitHtml).not.toContain('TYS · B2');
    expect(exitHtml).not.toContain('TYS · C1');

    const tysHtml = renderToStaticMarkup(
      <TurkishTysReadinessCard
        result={computeTysResult({ reading: 7, listening: 25, writing: 25, speaking: 25 })}
        language="uz"
      />,
    );
    expect(tysHtml).toContain('Minimal baraj bajarilmadi');
    expect(tysHtml).toContain('Yunus Emre');
    expect(tysHtml).toContain('MTT/Rasch');

    // AI Turkish Speaking Partner 5-part coaching
    const demoTutor = new DemoAITutorService();
    const reply = await demoTutor.askTutor({
      message: 'Ben İstanbulde yaşıyorum',
      courseId: 'course_turkish_01',
      language: 'uz',
    });
    expect(reply.answer).toContain('1)');
    expect(reply.answer).toContain('5)');
  });

  it('exposes the complete A1.2 pilot module (tr_a1_b: lessons 07–14, 17 steps each, 180 vocab items, 64 flashcards, updated A1 exit prerequisite)', async () => {
    const pilotIds = [
      'lesson_tr_a1_07',
      'lesson_tr_a1_08',
      'lesson_tr_a1_09',
      'lesson_tr_a1_10',
      'lesson_tr_a1_11',
      'lesson_tr_a1_12',
      'lesson_tr_a1_13',
      'lesson_tr_a1_14',
    ];
    const expectedVocabCounts = [23, 23, 23, 23, 22, 22, 22, 22];
    let totalPilotVocab = 0;
    let totalPilotFlashcards = 0;

    for (let i = 0; i < pilotIds.length; i += 1) {
      const id = pilotIds[i];
      const lesson = await lessonRepo.getLessonById(id);
      expect(lesson, id).not.toBeNull();
      expect(lesson!.steps).toHaveLength(17);
      expect(lesson!.steps.some((s) => s.id === `${id}_s02b_listen_check`)).toBe(true);
      expect(lesson!.steps.some((s) => s.id === `${id}_s06b_read`)).toBe(true);
      expect(lesson!.steps.some((s) => s.id === `${id}_s06c_read`)).toBe(true);
      expect(lesson!.steps.some((s) => s.id === `${id}_s07b_write_free`)).toBe(true);
      const vocabStep = lesson!.steps.find((s) => s.id === `${id}_s09b_vocab_bank`);
      expect(vocabStep?.turkishVocabBank?.items).toHaveLength(expectedVocabCounts[i]);
      expect(vocabStep?.turkishVocabBank?.audioSrc).toBe(
        `/lesson-media/turkish/audio_tr_a1_${id.slice(-2)}_vocab.mp3`,
      );
      const fcStep = lesson!.steps.find((s) => s.id === `${id}_s09_remember`);
      expect(fcStep?.flashcards).toHaveLength(8);
      expect(lesson!.turkishContent?.editorial?.aiQaStatus).toBe('passed');
      expect(lesson!.turkishContent?.editorial?.humanReviewStatus).toBe('pending');
      expect(lesson!.turkishContent?.editorial?.humanReviewer).toBeNull();

      totalPilotVocab += vocabStep!.turkishVocabBank!.items.length;
      totalPilotFlashcards += fcStep!.flashcards!.length;
    }

    expect(totalPilotVocab).toBe(180);
    expect(totalPilotFlashcards).toBe(64);

    const a1TeachingNodes = TURKISH_ROADMAP.filter(
      (n) => n.cefrLevel === 'A1' && n.id !== 'node_tr_a1_99',
    );
    const lastA1TeachingNode = a1TeachingNodes[a1TeachingNodes.length - 1];
    const a1ExitNode = TURKISH_ROADMAP.find((n) => n.id === 'node_tr_a1_99');
    expect(a1ExitNode?.prerequisites).toEqual([lastA1TeachingNode.id]);
    const a1_07Node = TURKISH_ROADMAP.find((n) => n.id === 'node_tr_a1_07');
    expect(a1_07Node?.prerequisites).toEqual(['node_tr_a1_06']);
  });
});
