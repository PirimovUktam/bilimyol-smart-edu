import { beforeEach, describe, expect, it } from 'vitest';
import learnerJson from '../../content/physics/learner.json';
import { InMemoryCourseRepository } from '../data/repositories/InMemoryCourseRepository';
import { InMemoryLessonRepository } from '../data/repositories/InMemoryLessonRepository';
import { InMemoryLearnerRepository } from '../data/repositories/InMemoryLearnerRepository';
import { mapLearnerLesson } from '../data/repositories/SupabaseLessonRepository';
import { mapCourseRow } from '../data/repositories/SupabaseCourseRepository';
import {
  PHYSICS_ALL_FLASHCARD_ENTRIES,
  PHYSICS_ASSESSMENTS,
  PHYSICS_FINAL_ASSESSMENT,
  PHYSICS_LESSONS,
  PHYSICS_PLACEMENT_QUESTIONS,
  PHYSICS_ROADMAP,
} from '../data/datasources/physics';
import {
  PHYSICS_DOMAIN_LABELS,
  estimatePhysicsCertificateGrade,
} from '../data/datasources/physicsCatalog';
import { DemoAITutorService } from '../data/services/DemoAITutorService';
import { ALL_PHYSICS_SIM_KINDS, evaluatePhysicsSimulation, getDefaultPhysicsParams } from '../features/lesson/physicsModels';
import { useLessonStore } from '../app/store/useLessonStore';

describe('Physics Education System (0 → Milliy Sertifikat A+)', () => {
  let courseRepo: InMemoryCourseRepository;
  let lessonRepo: InMemoryLessonRepository;
  let learnerRepo: InMemoryLearnerRepository;

  beforeEach(() => {
    courseRepo = new InMemoryCourseRepository();
    lessonRepo = new InMemoryLessonRepository();
    learnerRepo = new InMemoryLearnerRepository();
    useLessonStore.getState().resetLessonState();
    useLessonStore.getState().clearError();
  });

  it('registers course_physics_01 with 8 ordered skills, 51 lessons, and 3-lesson 0-level foundation path without touching other courses', async () => {
    const course = await courseRepo.getCourseById('course_physics_01');
    expect(course).not.toBeNull();
    expect(course?.title).toBe('Fizika');
    expect(course?.starterLessonId).toBe('lesson_phys_01_01');
    expect(course?.foundationLessonIds).toEqual([
      'lesson_phys_01_01',
      'lesson_phys_01_02',
      'lesson_phys_01_03',
    ]);
    expect(course?.skills).toHaveLength(8);
    expect(course?.lessons).toHaveLength(51);

    const skills = await courseRepo.getSkillsByCourseId('course_physics_01');
    expect(skills).toHaveLength(8);
    expect(skills.map((s) => s.code)).toEqual([
      'PHYS-01',
      'PHYS-02',
      'PHYS-03',
      'PHYS-04',
      'PHYS-05',
      'PHYS-06',
      'PHYS-07',
      'PHYS-08',
    ]);

    // Verify existing subjects remain intact
    for (const otherId of ['course_math_01', 'course_eng_01', 'course_computer_literacy_01', 'course_logic']) {
      const other = await courseRepo.getCourseById(otherId);
      expect(other).not.toBeNull();
      expect(other!.lessons.length).toBeGreaterThan(0);
    }
  });

  it('enforces the 15-part lesson standard (17 visible steps including Step 10 Mustahkamlash mashqlari), 42 distinct working virtual labs, 126 flashcards, and 5-tier questions across all 42 teaching lessons', async () => {
    const teachingLessons = Object.values(PHYSICS_LESSONS).filter(
      (lesson) => !lesson.id.endsWith('_99') && lesson.id !== 'lesson_phys_09_01',
    );
    expect(teachingLessons).toHaveLength(42);
    expect(PHYSICS_ALL_FLASHCARD_ENTRIES).toHaveLength(126);

    const simKindsUsed = new Set<string>();
    const allQuestionIds = new Set<string>();

    for (const lesson of teachingLessons) {
      const loaded = await lessonRepo.getLessonById(lesson.id);
      expect(loaded).not.toBeNull();
      expect(loaded?.courseId).toBe('course_physics_01');
      expect(loaded?.steps).toHaveLength(17);

      // Physics rich content (with zero external bibliography leakage)
      expect(loaded?.physicsContent).toBeDefined();
      expect(loaded!.physicsContent!.objectives.length).toBeGreaterThanOrEqual(2);
      expect(loaded!.physicsContent!.priorKnowledge.length).toBeGreaterThanOrEqual(2);
      expect(loaded!.physicsContent!.terms.length).toBeGreaterThanOrEqual(2);
      expect(loaded!.physicsContent!.workedExamples.length).toBeGreaterThanOrEqual(2);
      expect(loaded!.physicsContent!.commonMistakes.length).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(loaded!.physicsContent)).not.toMatch(/https?:\/\//i);
      expect('provenance' in (loaded!.physicsContent as unknown as Record<string, unknown>)).toBe(false);

      // Diagram, Formula, Virtual Lab, Visible Step 10 Mustahkamlash mashqlari, Flashcards, and 5-tier Quiz
      const visualStep = loaded!.steps.find((s) => s.physicsVisual);
      const formulaStep = loaded!.steps.find((s) => s.type === 'formula' && s.formulaData);
      const labStep = loaded!.steps.find((s) => s.physicsLab);
      const reinfStep = loaded!.steps[9];
      const flashcardStep = loaded!.steps.find((s) => s.type === 'flashcard' && s.flashcards?.length === 3);
      const interactiveSteps = loaded!.steps.filter((s) => s.interactiveQuestion);

      expect(visualStep).toBeDefined();
      expect(formulaStep).toBeDefined();
      expect(labStep).toBeDefined();
      expect(reinfStep.stepNumber).toBe(10);
      expect(reinfStep.title).toContain('10. Mustahkamlash mashqlari');
      expect(reinfStep.interactiveQuestion?.id).toBe(loaded!.reinforcementExercise.id);
      expect(flashcardStep?.stepNumber).toBe(11);
      expect(interactiveSteps).toHaveLength(6);

      const simKind = labStep!.physicsLab!.simKind;
      simKindsUsed.add(simKind);
      const simOut = evaluatePhysicsSimulation(simKind, getDefaultPhysicsParams(simKind), 1.0);
      expect(simOut.readouts.length).toBeGreaterThanOrEqual(3);
      expect(simOut.graph.points.length).toBeGreaterThanOrEqual(8);

      const topicQuizSteps = interactiveSteps.slice(1);
      expect(topicQuizSteps.map((s) => s.interactiveQuestion?.physicsTier)).toEqual([
        'beginner',
        'intermediate',
        'advanced',
        'national_certificate',
        'aplus_challenge',
      ]);

      for (const st of interactiveSteps) {
        const q = st.interactiveQuestion!;
        expect(allQuestionIds.has(q.id)).toBe(false);
        allQuestionIds.add(q.id);
        expect(q.options).toHaveLength(4);
        expect(q.skillDomain).toBe(loaded!.moduleId);
      }
    }

    expect(simKindsUsed.size).toBe(42);
    expect([...simKindsUsed].sort()).toEqual([...ALL_PHYSICS_SIM_KINDS].sort());
  });

  it('provides 8 module checkpoints (80% threshold), 24-question multi-domain Milliy Sertifikat A+ Final Mock Exam with grade estimator, and 24 adaptive placement questions', async () => {
    expect(PHYSICS_ASSESSMENTS).toHaveLength(8);
    for (const checkpoint of PHYSICS_ASSESSMENTS) {
      expect(checkpoint.steps.filter((s) => s.interactiveQuestion)).toHaveLength(5);
    }
    expect(PHYSICS_FINAL_ASSESSMENT.id).toBe('lesson_phys_09_01');
    const mockQuestions = PHYSICS_FINAL_ASSESSMENT.steps
      .filter((s) => s.interactiveQuestion)
      .map((s) => s.interactiveQuestion!);
    expect(mockQuestions).toHaveLength(24);
    for (const domainId of Object.keys(PHYSICS_DOMAIN_LABELS)) {
      expect(mockQuestions.filter((q) => q.skillDomain === domainId)).toHaveLength(3);
    }

    expect(estimatePhysicsCertificateGrade(95).band).toBe('A+');
    expect(estimatePhysicsCertificateGrade(84).band).toBe('A');
    expect(estimatePhysicsCertificateGrade(75).band).toBe('B+');
    expect(estimatePhysicsCertificateGrade(67).band).toBe('B');
    expect(estimatePhysicsCertificateGrade(58).band).toBe('C+');
    expect(estimatePhysicsCertificateGrade(50).band).toBe('C');
    expect(estimatePhysicsCertificateGrade(30).band).toBe('below');

    const roadmap = await lessonRepo.getBaseRoadmapNodes('course_physics_01');
    expect(roadmap).toHaveLength(51);
    expect(PHYSICS_ROADMAP).toHaveLength(51);
    expect(roadmap[0].prerequisites).toEqual([]);
    for (let i = 1; i < roadmap.length; i++) {
      expect(roadmap[i].prerequisites).toEqual([roadmap[i - 1].id]);
    }
    expect(roadmap.at(-1)?.id).toBe('node_phys_final_assessment');
    expect(roadmap.at(-1)?.nodeKind).toBe('level_assessment');

    const placement = await courseRepo.getPlacementQuestions('course_physics_01');
    expect(placement).toHaveLength(24);
    expect(PHYSICS_PLACEMENT_QUESTIONS).toHaveLength(24);
    for (let i = 1; i <= 8; i++) {
      const skillId = `skill_phys_${String(i).padStart(2, '0')}`;
      const forSkill = placement.filter((q) => q.skillId === skillId);
      expect(forSkill).toHaveLength(3);
      expect(new Set(forSkill.map((q) => q.difficulty))).toEqual(new Set(['easy', 'medium', 'hard']));
    }
  });

  it('strips all answer keys and provenance from learner.json while grading real attempts accurately in InMemoryLearnerRepository', async () => {
    const rawLearner = JSON.stringify(learnerJson);
    expect(rawLearner).not.toMatch(/"(correctIndex|explanations|provenance)"/);

    const sampleLesson = PHYSICS_LESSONS.lesson_phys_01_01;
    const quizQuestions = sampleLesson.steps
      .filter((s) => s.interactiveQuestion)
      .map((s) => s.interactiveQuestion!);

    const firstQ = quizQuestions[0];
    const wrongIdx = (firstQ.correctIndex! + 1) % 4;

    const wrongAttempt = await learnerRepo.submitAnswerAttempt({
      courseId: 'course_physics_01',
      skillId: sampleLesson.skillId,
      lessonId: sampleLesson.id,
      questionId: firstQ.id,
      selectedIndex: wrongIdx,
      selectedAnswer: firstQ.options[wrongIdx],
    });
    expect(wrongAttempt.isCorrect).toBe(false);
    expect(wrongAttempt.explanation.length).toBeGreaterThan(10);

    const rightAttempt = await learnerRepo.submitAnswerAttempt({
      courseId: 'course_physics_01',
      skillId: sampleLesson.skillId,
      lessonId: sampleLesson.id,
      questionId: firstQ.id,
      selectedIndex: firstQ.correctIndex!,
      selectedAnswer: firstQ.options[firstQ.correctIndex!],
    });
    expect(rightAttempt.isCorrect).toBe(true);

    // Reinforcement question grading
    const reinf = sampleLesson.reinforcementExercise;
    const reinfAttempt = await learnerRepo.submitAnswerAttempt({
      courseId: 'course_physics_01',
      skillId: sampleLesson.skillId,
      lessonId: sampleLesson.id,
      questionId: reinf.id,
      selectedIndex: reinf.correctIndex!,
      selectedAnswer: reinf.options[reinf.correctIndex!],
    });
    expect(reinfAttempt.isCorrect).toBe(true);
  });

  it('maps sanitized Supabase learner_lessons rows without losing worked example results or virtual lab configs', () => {
    const source = PHYSICS_LESSONS.lesson_phys_04_03;
    const simulatedRow = {
      id: source.id,
      course_id: source.courseId,
      skill_id: source.skillId,
      title: source.title,
      summary: source.summary,
      estimated_minutes: source.estimatedMinutes,
      is_locked: false,
      steps: JSON.parse(JSON.stringify(source.steps)),
      reinforcement_exercise: JSON.parse(JSON.stringify(source.reinforcementExercise)),
      physics_content: {
        ...source.physicsContent,
        workedExamples: source.physicsContent!.workedExamples.map((we) => ({
          title: we.title,
          problem: we.problem,
          given: we.given,
          formulaLatex: we.formulaLatex,
          solutionSteps: we.solutionSteps,
          resultText: we.answer,
        })),
      },
    };

    const mapped = mapLearnerLesson(simulatedRow);
    expect(mapped.id).toBe('lesson_phys_04_03');
    expect(mapped.requiresMastery).toBe(false);
    expect(mapped.steps.some((s) => s.physicsLab?.simKind === 'ohm_circuit_lab')).toBe(true);
    expect(mapped.steps.some((s) => s.physicsVisual?.kind === 'circuit')).toBe(true);
    expect(mapped.physicsContent?.workedExamples[0].answer).toContain('3 A');
    expect(mapped.title).toContain('Özgarmas elektr toki, qarşilik');

    const mappedCourse = mapCourseRow({
      id: 'course_physics_01',
      title: 'Fizika: 0 dan Milliy Sertifikat A+ gacha',
      subject: 'physics',
      description: 'To‘g‘ri chiziqli harakat, o‘lchash, yorug‘lik va atom fizikasi.',
    });
    expect(mappedCourse.description).toContain('Töğri çiziqli harakat, ölçaş, yoruğlik');
    expect(mappedCourse.description).toMatch(/[öüğşç]/i);
  });

  it('enforces virtual lab completion and 80% score threshold inside useLessonStore', async () => {
    const store = useLessonStore;
    await store.getState().loadLesson('lesson_phys_01_01');
    const lesson = store.getState().currentLesson!;
    const labStepIdx = lesson.steps.findIndex((s) => Boolean(s.physicsLab));
    expect(labStepIdx).toBe(6);

    // Jump to lab step and verify nextStep is blocked until lab is completed
    store.getState().goToStep(labStepIdx);
    await store.getState().nextStep();
    expect(store.getState().currentStepIndex).toBe(labStepIdx);
    expect(store.getState().error).toContain('virtual tajriba');

    // Confirm lab completion -> nextStep advances cleanly
    store.getState().markPracticeStepCompleted(lesson.steps[labStepIdx].id);
    await store.getState().nextStep();
    expect(store.getState().currentStepIndex).toBe(labStepIdx + 1);

    // Jump to final step with 0/5 answers -> blocked by 80% threshold
    store.getState().goToStep(lesson.steps.length - 1);
    await store.getState().nextStep();
    expect(store.getState().isCompleted).toBe(false);
    expect(store.getState().error).toContain('80 foiz');
  });

  it('serves physics-authentic Yo‘lchi AI responses without leaking math or English fallbacks', async () => {
    const ai = new DemoAITutorService();
    const generated = await ai.generateLesson({
      courseId: 'course_physics_01',
      skillId: 'skill_phys_02',
      topic: 'Nyuton qonunlari',
      difficulty: 'medium',
    });
    expect(generated.courseId).toBe('course_physics_01');
    expect(generated.title.toLowerCase()).toContain('fizika');
    expect(generated.questions[0].text).not.toContain('f(x)');

    const explanation = await ai.explainMistake({
      courseId: 'course_physics_01',
      skillId: 'skill_phys_01',
      questionId: 'q_phys_01_01_02',
      questionText: 'Avtomobil 54 km/soat...',
      selectedOption: '108 m',
      correctOption: '1800 m',
    });
    expect(explanation.title).toContain('SI');
    expect(explanation.remediationStep).toContain('SI');

    const chat = await ai.askTutor({
      courseId: 'course_physics_01',
      skillId: 'skill_phys_04',
      topic: 'Om qonuni',
      question: 'Ichki qarshilik nima?',
    });
    expect(chat.answer).toContain('SI');
  });
});
