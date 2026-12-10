// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SEED_LESSONS } from '@/data/datasources/lessons';
import { COMPUTER_LITERACY_LESSONS } from '@/data/datasources/computerLiteracy';
import { PLACEMENT_QUESTIONS } from '@/data/datasources/questions';
import { SEED_COURSES } from '@/data/datasources/courses';
import {
  evaluateSentenceOrder,
  matchesAcceptedAnswer,
  normalizeFreeTextAnswer,
  type Question,
} from '@/domain/entities/Question';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { ReinforcementModal } from '@/features/reinforcement/ReinforcementModal';
import { FlashcardDeck } from '@/features/lesson/FlashcardDeck';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

vi.mock('@/core/context/useAuth', () => ({
  useAuth: () => ({
    profile: { id: 'demo_w2_b1', email: 'demo@bilimyol.uz', firstName: 'Demo', lastName: 'Learner' },
    user: null,
    isAuthenticated: true,
    isDemoMode: true,
    isLoading: false,
  }),
}));

describe('W2-B1 — Curriculum 1:1 Sync, Reading Context, Listening/Logic Integrity & English Fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCourseStore.setState({
      activeCourse: SEED_COURSES.find((c) => c.id === 'course_eng_01')!,
      activeCourseSkills: [],
      courses: SEED_COURSES,
    });
    useLearnerStore.setState({ profile: null });
  });

  it('FIX-P0-10: loads canonical JSON manifests for all 4 subjects, eliminates broken typos/math, and keeps Option-A share <= 40%', () => {
    for (const rel of [
      'content/math/curriculum.json',
      'content/logic/published.json',
      'content/computer-literacy/published.json',
    ]) {
      expect(fs.existsSync(path.join(process.cwd(), rel)), `Expected ${rel} to exist`).toBe(true);
    }

    const lessons = Object.values(SEED_LESSONS);
    // 55 active SEED_LESSONS (Math 10 + Logic 12 + English 33); course_it retired by PR #24; 62 lazy Computer Literacy lessons live in COMPUTER_LITERACY_LESSONS
    expect(lessons).toHaveLength(55);
    expect(lessons.filter((l) => l.courseId === 'course_it')).toHaveLength(0);
    expect(Object.keys(COMPUTER_LITERACY_LESSONS)).toHaveLength(62);

    const serializedAll = JSON.stringify({ SEED_LESSONS, PLACEMENT_QUESTIONS });
    expect(serializedAll).not.toMatch(/tuxtach/i);
    expect(serializedAll).not.toMatch(/\bchumchu\b/i);
    expect(serializedAll).not.toMatch(/\b62\s*=\s*36\b/i);

    const byCourse = new Map<string, number[]>();
    for (const lesson of lessons) {
      const qs = [
        ...lesson.steps.map((s) => s.interactiveQuestion).filter((q): q is Question => Boolean(q)),
        lesson.reinforcementExercise,
        ...(lesson.alternateExercise ? [lesson.alternateExercise] : []),
      ];
      for (const q of qs) {
        const qt = q.questionType ?? 'multiple_choice';
        if (['multiple_choice', 'error_correction', 'conversation_completion'].includes(qt)) {
          expect(q.correctIndex).toBeDefined();
          const arr = byCourse.get(lesson.courseId) ?? [];
          arr.push(q.correctIndex!);
          byCourse.set(lesson.courseId, arr);
        }
      }
    }

    for (const [courseId, indices] of byCourse.entries()) {
      const zeroShare = indices.filter((idx) => idx === 0).length / indices.length;
      expect(zeroShare, `${courseId} Option-A share ${zeroShare}`).toBeLessThanOrEqual(0.4);
    }
  });

  it('FIX-P0-13: renders contextSnippet in InteractiveLessonView and both contextSnippet + media in ReinforcementModal', () => {
    // Verify all 15 reading items with contextSnippet exist in SEED_LESSONS
    const snippetQuestions: Array<{ lessonId: string; stepIndex?: number; q: Question }> = [];
    for (const lesson of Object.values(SEED_LESSONS)) {
      lesson.steps.forEach((step, idx) => {
        if (step.interactiveQuestion?.contextSnippet) {
          snippetQuestions.push({ lessonId: lesson.id, stepIndex: idx, q: step.interactiveQuestion });
        }
      });
      if (lesson.reinforcementExercise?.contextSnippet) {
        snippetQuestions.push({ lessonId: lesson.id, q: lesson.reinforcementExercise });
      }
      if (lesson.alternateExercise?.contextSnippet) {
        snippetQuestions.push({ lessonId: lesson.id, q: lesson.alternateExercise });
      }
    }
    expect(snippetQuestions.length).toBeGreaterThanOrEqual(15);

    // Render InteractiveLessonView on lesson_eng_a1_exit reading step (step index 4 -> q_eng_a1_exit_read)
    const a1Exit = SEED_LESSONS.lesson_eng_a1_exit;
    const readStepIndex = a1Exit.steps.findIndex((s) => s.interactiveQuestion?.id === 'q_eng_a1_exit_read');
    expect(readStepIndex).toBeGreaterThanOrEqual(0);
    const readSnippet = a1Exit.steps[readStepIndex].interactiveQuestion!.contextSnippet!;
    expect(readSnippet.length).toBeGreaterThan(20);

    useLessonStore.setState({
      currentLesson: a1Exit,
      currentStepIndex: readStepIndex,
      answeredQuestionIds: a1Exit.steps
        .slice(0, readStepIndex)
        .map((s) => s.interactiveQuestion?.id)
        .filter((id): id is string => Boolean(id)),
      isLoading: false,
      lastAnswerResult: null,
      consecutiveMistakes: 0,
      isEvaluatingAnswer: false,
      isCompletingLesson: false,
      isCompleted: false,
      showAIPanel: false,
      showReinforcementModal: false,
      error: null,
      loadLesson: vi.fn().mockResolvedValue(undefined),
      goToStep: vi.fn(),
      clearSession: vi.fn(),
    });

    const { container, unmount } = render(
      <InteractiveLessonView
        lessonId="lesson_eng_a1_exit"
        onFinish={() => {}}
        onBackToRoadmap={() => {}}
      />,
    );
    const snippetEl = container.querySelector('[data-context-snippet]');
    expect(snippetEl).not.toBeNull();
    expect(snippetEl?.textContent).toBe(readSnippet);
    unmount();

    // Render ReinforcementModal with contextSnippet AND approved audio media
    const reinfWithSnippetAndMedia: Question = {
      ...SEED_LESSONS.lesson_eng_a1_u4_checkpoint.alternateExercise!,
      media: SEED_LESSONS.lesson_eng_listening_01.steps.find((s) => s.media?.kind === 'audio')!.media,
    };

    render(
      <ReinforcementModal
        isOpen={true}
        question={reinfWithSnippetAndMedia}
        courseId="course_eng_01"
        skillId="skill_eng_reading"
        lessonId="lesson_eng_a1_u4_checkpoint"
        onSuccess={() => {}}
        onClose={() => {}}
      />,
    );

    const modalSnippetEl = document.body.querySelector('[data-context-snippet]');
    expect(modalSnippetEl).not.toBeNull();
    expect(modalSnippetEl?.textContent).toBe(reinfWithSnippetAndMedia.contextSnippet);
    expect(document.querySelector('audio')).not.toBeNull();
  });

  it('FIX-P0-15: blocks AudioSimWave on interactive listening assessments and removes Logic sequence spoilers & overlap', () => {
    const listeningLessons = Object.values(SEED_LESSONS).filter(
      (l) => l.courseId === 'course_eng_01' && l.skillId === 'skill_eng_listening',
    );
    expect(listeningLessons.length).toBeGreaterThanOrEqual(4);

    for (const lesson of listeningLessons) {
      const hasApprovedAudio =
        lesson.steps.some((s) => s.media?.kind === 'audio' && s.media?.reviewStatus === 'approved') ||
        lesson.steps.some(
          (s) =>
            s.interactiveQuestion?.media?.kind === 'audio' &&
            s.interactiveQuestion?.media?.reviewStatus === 'approved',
        );
      expect(hasApprovedAudio, `${lesson.id} must use approved LessonMedia audio`).toBe(true);
    }

    // Placement logic sequences must not overlap across 3+ consecutive terms
    const logicPlace = PLACEMENT_QUESTIONS.course_logic;
    const pat02 = logicPlace.find((q) => q.id === 'q_logic_pat_02')!;
    const pat03 = logicPlace.find((q) => q.id === 'q_logic_pat_03')!;
    const pat04 = logicPlace.find((q) => q.id === 'q_logic_pat_04')!;
    expect(pat03.text.toLowerCase()).not.toContain('kvadratlar ketma-ketligi');
    expect(pat04.text).not.toContain('2, 3, 5, 9, 17');
    expect(pat04.options[pat04.correctIndex!]).not.toBe('33');
    expect(pat02.text).not.toBe(pat04.text);

    // lesson_logic_patterns_01 must not spoil 6^2 = 36 in teaching step if 36 is asked, nor state rule in stem
    const patLesson = SEED_LESSONS.lesson_logic_patterns_01;
    const stepBlob = JSON.stringify(patLesson.steps.filter((s) => !s.interactiveQuestion));
    expect(stepBlob).not.toContain('6²=36');
    for (const q of [
      ...patLesson.steps.map((s) => s.interactiveQuestion).filter((x): x is Question => Boolean(x)),
      patLesson.reinforcementExercise,
    ]) {
      expect(q.text).not.toMatch(/(har safar|ikki baravar oshadi|kvadratlar ketma-ketligi)/i);
    }
  });

  it('FIX-P1-20: localizes all 8 B1 lessons to Uzbek, gates sampleResponse until submit, normalizes sentence_order & multi-sentence free-text, and hides Uz->En front audio', async () => {
    // 1. B1 Uzbek prose localization (including step.highlightNotes)
    const b1Lessons = Object.values(SEED_LESSONS).filter((l) => l.cefrLevel === 'B1');
    expect(b1Lessons).toHaveLength(8);
    for (const lesson of b1Lessons) {
      expect(lesson.title).not.toMatch(/^(Travel Logistics|Unit \d Checkpoint|Work, Study|Sequential Storytelling|Discussions, Advice|B1 Integrated)/);
      expect(lesson.summary).not.toMatch(/^(You learn how|Verify your|Read an official|Audit a museum|Complete the B1)/);
      for (const step of lesson.steps) {
        for (const note of step.highlightNotes ?? []) {
          expect(note).not.toMatch(/^(Result now|Unfinished check|Finished past time|Condition \(Present Simple\)|Result \(will|Single connector|Background \+ interruption|Person:|Place of action|Advice vs urgency|Listener rule|Backshift):/);
        }
      }
    }

    // 1b. A1 cross-step anti-spoilers (lesson_eng_a1_m2_sentence_builder & lesson_eng_a1_exit)
    const a1SbNotes = (SEED_LESSONS.lesson_eng_a1_m2_sentence_builder.steps[0].highlightNotes ?? []).join(' ');
    expect(a1SbNotes).not.toContain('in the library');
    expect(a1SbNotes).toContain('Students');
    const a1ExitReinf = SEED_LESSONS.lesson_eng_a1_exit.reinforcementExercise;
    expect(a1ExitReinf.options.join(' ')).not.toContain('green tea');
    expect(a1ExitReinf.options[a1ExitReinf.correctIndex!]).toBe('One apple juice and a roll, please.');

    // 2. sampleResponse gated until post-submit in ReinforcementModal
    const completeMock = vi.fn().mockResolvedValue({
      isCorrect: true,
      oldScore: 40,
      newScore: 62,
      xpAwarded: 30,
    });
    useRoadmapStore.setState({ completeReinforcement: completeMock, isUpdating: false, error: null });

    const selfAssessedQ: Question = {
      ...SEED_LESSONS.lesson_eng_a1_m1_speaking.steps.find((s) => s.interactiveQuestion)!.interactiveQuestion!,
      sampleResponse: 'UNIQUE_POST_SUBMIT_SAMPLE_MODEL_W2B1',
    };

    const { unmount } = render(
      <ReinforcementModal
        isOpen={true}
        question={selfAssessedQ}
        courseId="course_eng_01"
        skillId="skill_eng_vocab"
        lessonId="lesson_eng_a1_m1_speaking"
        reinforcementNodeId="reinf_node_eng_a1_m1_speaking"
        onSuccess={() => {}}
        onClose={() => {}}
      />,
    );

    expect(screen.queryByText(/UNIQUE_POST_SUBMIT_SAMPLE_MODEL_W2B1/)).toBeNull();
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Hello! I am Sam from Bukhara.' } });
    expect(screen.queryByText(/UNIQUE_POST_SUBMIT_SAMPLE_MODEL_W2B1/)).toBeNull();

    const submitBtn = screen.getByRole('button', { name: /tekşiriş|проверить/i });
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(completeMock).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/UNIQUE_POST_SUBMIT_SAMPLE_MODEL_W2B1/)).toBeInTheDocument();
    });
    unmount();

    // 3. sentence_order normalized tokens & backward-compatible evaluation
    const orderQuestions: Question[] = [];
    for (const lesson of Object.values(SEED_LESSONS)) {
      for (const s of lesson.steps) {
        if (s.interactiveQuestion?.questionType === 'sentence_order') {
          orderQuestions.push(s.interactiveQuestion);
        }
      }
      if (lesson.reinforcementExercise?.questionType === 'sentence_order') {
        orderQuestions.push(lesson.reinforcementExercise);
      }
      if (lesson.alternateExercise?.questionType === 'sentence_order') {
        orderQuestions.push(lesson.alternateExercise);
      }
    }
    expect(orderQuestions).toHaveLength(9);
    for (const oq of orderQuestions) {
      for (const tok of oq.orderedTokens ?? []) {
        expect(tok).not.toMatch(/[.!?,]$/);
      }
      expect(evaluateSentenceOrder(oq.orderedTokens!, oq.orderedTokens, oq.acceptedAnswers)).toBe(true);
    }

    const b1ExitOrder = orderQuestions.find((q) => q.id === 'q_eng_b1_exit_order')!;
    expect(b1ExitOrder.orderedTokens).toContain('ought to');
    expect(b1ExitOrder.orderedTokens).not.toContain('we ought');

    // 4. Multi-sentence punctuation normalization + natural acceptedAnswers[]
    expect(normalizeFreeTextAnswer("I'm Sam. Nice to meet you!")).toBe("i'm sam nice to meet you");
    expect(normalizeFreeTextAnswer('14:30')).toBe('14:30');

    const starterQ = SEED_LESSONS.lesson_eng_starter.steps.find((s) => s.interactiveQuestion)!.interactiveQuestion!;
    expect(matchesAcceptedAnswer("I'm Sam. Nice to meet you!", starterQ.acceptedAnswers)).toBe(true);

    const b1BackupAlt = SEED_LESSONS.lesson_eng_b1_u2_checkpoint.alternateExercise!;
    expect(matchesAcceptedAnswer('You will lose your file unless you save a backup copy.', b1BackupAlt.acceptedAnswers)).toBe(true);

    const b1RepReinf = SEED_LESSONS.lesson_eng_b1_m4_decisions.reinforcementExercise;
    expect(matchesAcceptedAnswer('Ali told us he can send the agenda today', b1RepReinf.acceptedAnswers)).toBe(true);

    const b1RelFill = SEED_LESSONS.lesson_eng_b1_m3_narrative.reinforcementExercise;
    expect(matchesAcceptedAnswer('in which', b1RelFill.acceptedAnswers)).toBe(true);

    const b1ExitText = SEED_LESSONS.lesson_eng_b1_exit.steps.find(
      (s) => s.interactiveQuestion?.id === 'q_eng_b1_exit_grammar_text',
    )!.interactiveQuestion!;
    expect(matchesAcceptedAnswer("I've already downloaded my eticket", b1ExitText.acceptedAnswers)).toBe(true);

    const a2PlanText = SEED_LESSONS.lesson_eng_a2_m3_plans.steps.find(
      (s) => s.interactiveQuestion?.id === 'q_eng_a2_m3_plan_text',
    )!.interactiveQuestion!;
    expect(matchesAcceptedAnswer("On Sunday I'm going to see my grandma.", a2PlanText.acceptedAnswers)).toBe(true);

    // 5. FlashcardDeck Uz -> En hides front English audio before reveal, shows after reveal
    const cards = SEED_LESSONS.lesson_eng_starter.steps.find((s) => s.flashcards?.length)!.flashcards!;
    render(<FlashcardDeck cards={cards} />);
    expect(screen.getByRole('button', { name: /talaffuzni tinglaş/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /uz.*en/i }));
    expect(screen.queryByRole('button', { name: /talaffuzni tinglaş/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /javobni köriş/i }));
    expect(screen.getByRole('button', { name: /talaffuzni tinglaş/i })).toBeInTheDocument();

    // 6. SupabaseCourseRepository.getPlacementQuestions selects media, cefr_level, and text_ru for live listening placement
    const repoSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/data/repositories/SupabaseCourseRepository.ts'),
      'utf8',
    );
    expect(repoSrc).toMatch(/\.from\('learner_questions'\)[\s\S]{0,220}cefr_level[\s\S]{0,120}text_ru[\s\S]{0,120}media/);
    expect(repoSrc).toContain('readApprovedLessonMedia(q.media)');
  });
});
