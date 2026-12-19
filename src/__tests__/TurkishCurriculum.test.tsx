import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import learnerJson from '../../content/turkish/learner.json';
import { InMemoryCourseRepository } from '@/data/repositories/InMemoryCourseRepository';
import { InMemoryLessonRepository } from '@/data/repositories/InMemoryLessonRepository';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { TURKISH_LESSONS, TURKISH_ROADMAP } from '@/data/datasources/turkish';
import { TURKISH_COURSE, TURKISH_SKILLS, estimateTurkishTysBand } from '@/data/datasources/turkishCatalog';
import { TURKISH_ALL_FLASHCARD_ENTRIES } from '@/data/datasources/turkishFlashcards';
import { TURKISH_PLACEMENT_QUESTIONS } from '@/data/datasources/turkishPlacement';
import { DemoAITutorService } from '@/data/services/DemoAITutorService';
import { matchesAcceptedAnswer, normalizeTurkishFreeText } from '@/domain/entities/Question';
import {
  computeTurkishPlacementCefr,
  getTurkishPlacementEntryNodeId,
} from '@/domain/personalization/TurkishCefrPlacement';
import { RouteEngine } from '@/domain/personalization/RouteEngine';
import { SubmitPlacementTestUseCase } from '@/domain/usecases/SubmitPlacementTestUseCase';
import { updatedCourseText } from '@/core/locales/uzbekAlphabet';
import {
  TurkishCarouselDeck,
  TurkishDomainBadge,
  TurkishGrammarVisualizer,
  TurkishSpeakingStudio,
  TurkishTysReadinessCard,
} from '@/features/lesson/TurkishExperienceWidgets';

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
    expect(course?.lessons).toHaveLength(43);
    expect(course?.starterLessonId).toBe('lesson_tr_a1_01');
    expect(course?.foundationLessonIds).toEqual(['lesson_tr_a1_01', 'lesson_tr_a1_02']);

    const skills = await courseRepo.getSkillsByCourseId('course_turkish_01');
    expect(skills).toHaveLength(6);
    expect(skills.map((s) => s.id)).toEqual(TURKISH_SKILLS.map((s) => s.id));

    const placement = await courseRepo.getPlacementQuestions('course_turkish_01');
    expect(placement).toHaveLength(18);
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
    expect(allLessons).toHaveLength(43);
    expect(TURKISH_ROADMAP).toHaveLength(43);
    expect(TURKISH_ALL_FLASHCARD_ENTRIES.length).toBeGreaterThanOrEqual(144);

    const teaching = allLessons.filter((l) => !l.id.endsWith('_99') && !l.id.includes('tys_mock'));
    const assessments = allLessons.filter((l) => l.id.endsWith('_99') || l.id.includes('tys_mock'));
    expect(teaching).toHaveLength(36);
    expect(assessments).toHaveLength(7);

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
    const serializedLearner = JSON.stringify(learnerJson);
    expect(serializedLearner).not.toContain('"correctIndex"');
    expect(serializedLearner).not.toContain('"acceptedAnswers"');
    expect(serializedLearner).not.toContain('"provenance"');
  });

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
    expect(getTurkishPlacementEntryNodeId('C1')).toBe('node_tr_c1_01');
    expect(getTurkishPlacementEntryNodeId('B2')).toBe('node_tr_b2_01');
    expect(getTurkishPlacementEntryNodeId('A2')).toBe('node_tr_a2_01');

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

  it('estimates TYS B2–C1 bands honestly with non-official YEE disclaimer and renders all Turkish widgets cleanly', async () => {
    expect(estimateTurkishTysBand(78).band).toBe('C1');
    expect(estimateTurkishTysBand(58).band).toBe('B2');
    expect(estimateTurkishTysBand(35).band).toBe('below_b2');
    expect(estimateTurkishTysBand(78).disclaimerUz).toContain('Yunus Emre Enstitüsü');

    const lessonA1 = TURKISH_LESSONS.lesson_tr_a1_01;
    const carouselStep = lessonA1.steps.find((s) => s.turkishCarousel);
    const labStep = lessonA1.steps.find((s) => s.turkishGrammarLab);
    const speakStep = lessonA1.steps.find((s) => s.turkishSpeaking);

    const badgeHtml = renderToStaticMarkup(<TurkishDomainBadge domain="speaking" language="uz" />);
    expect(badgeHtml).toContain('Konuşma');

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

    const tysHtml = renderToStaticMarkup(
      <TurkishTysReadinessCard
        scorePct={74}
        correctCount={15}
        totalCount={20}
        domainStats={[
          { domain: 'reading', passed: 4, total: 5 },
          { domain: 'listening', passed: 4, total: 5 },
          { domain: 'writing', passed: 3, total: 5 },
          { domain: 'speaking', passed: 4, total: 5 },
        ]}
        language="uz"
      />,
    );
    expect(tysHtml).toContain('TYS');
    expect(tysHtml).toContain('Yunus Emre');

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
});
