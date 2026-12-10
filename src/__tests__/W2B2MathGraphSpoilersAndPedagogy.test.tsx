// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { MathFunctionGraph } from '@/features/lesson/MathFunctionGraph';
import { SEED_LESSONS } from '@/data/datasources/lessons';
import { COMPUTER_LITERACY_LESSONS } from '@/data/datasources/computerLiteracy';
import { PLACEMENT_QUESTIONS } from '@/data/datasources/questions';
import { PLACEMENT_QUESTION_METADATA } from '@/data/datasources/placementMetadata';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { DemoAITutorService } from '@/data/services/DemoAITutorService';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { mapLearnerLesson } from '@/data/repositories/SupabaseLessonRepository';
import { matchesAcceptedAnswer, Question } from '@/domain/entities/Question';
import { uz } from '@/core/locales/messages';
import { ru } from '@/core/locales/messages.ru';

const ROOT = process.cwd();

const SPOILER_LATEX_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'implication arrow (\\implies / => / ->)', regex: /\\implies|\\Rightarrow|=>|->|→/ },
  { label: 'worked placeholder (= ?)', regex: /=\s*\?/ },
  { label: 'discriminant formula giveaway', regex: /\bD\s*=\s*b\^2\s*-\s*4ac/i },
  { label: 'vertex formula giveaway', regex: /x_0\s*=\s*-\\frac\{b\}\{2a\}/i },
  { label: 'numeric function argument substitution f(n) =', regex: /\b[fg]\(\s*-?\d+\s*\)\s*=/ },
  { label: 'chained function equation f(x) = ... = c', regex: /\b[fg]\(x\)\s*=\s*[^=]+=\s*-?\d+/ },
  { label: 'pre-set x-intercept equation 0 = kx + b', regex: /^\s*0\s*=\s*[-+]?\d*x/ },
  { label: 'pre-set line intersection equation', regex: /^\s*2x\s*\+\s*1\s*=\s*-x\s*\+\s*4\s*$/ },
  { label: 'identity expansion giveaway a^2 + b^2 = (a+b)^2 - 2ab', regex: /a\^2\s*\+\s*b\^2\s*=\s*\(a\s*\+\s*b\)\^2/ },
];

function assertCleanFormulaLatex(latex: string | undefined, contextLabel: string): void {
  if (!latex) return;
  for (const rule of SPOILER_LATEX_PATTERNS) {
    expect(
      rule.regex.test(latex),
      `${contextLabel} leaked spoiler (${rule.label}) in formulaLatex: "${latex}"`,
    ).toBe(false);
  }
}

describe('W2-B2 — MathFunctionGraph, Anti-Spoiler Pedagogy, Evaluators & Placement Parity', () => {
  describe('FIX-P0-04: Dynamic 4-quadrant MathFunctionGraph', () => {
    it('renders y = 2x - 4 from lesson_math_functions_03 with (0, -4) and (2, 0) intercepts and never 2x + 3', () => {
      const lesson03 = SEED_LESSONS['lesson_math_functions_03'];
      expect(lesson03).toBeDefined();
      const graphStep = lesson03.steps.find((s) => s.visualModelData?.type === 'function_graph');
      expect(graphStep?.visualModelData?.functionExpr).toBe('y = 2x - 4');

      const { container } = render(
        <MathFunctionGraph
          functionExpr={graphStep?.visualModelData?.functionExpr}
          points={graphStep?.visualModelData?.points}
        />,
      );

      expect(container.textContent).toContain('y = 2x - 4');
      expect(container.textContent).not.toContain('2x + 3');
      expect(container.textContent).toContain('(0, -4)');
      expect(container.textContent).toContain('(2, 0)');

      const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
      expect(slider).toBeTruthy();
      expect(Number(slider.min)).toBeLessThan(0);

      fireEvent.change(slider, { target: { value: '0' } });
      expect(container.textContent).toContain('-4');

      fireEvent.change(slider, { target: { value: '2' } });
      expect(container.textContent).toContain('x = 2');

      fireEvent.change(slider, { target: { value: '-1' } });
      expect(container.textContent).toContain('-6');
    });

    it('plots diverse linear functions accurately (decreasing y = -2x + 6 and origin y = 3x)', () => {
      const { container: decContainer } = render(
        <MathFunctionGraph
          functionExpr="y = -2x + 6"
          points={[
            { x: 0, y: 6 },
            { x: 3, y: 0 },
          ]}
        />,
      );
      expect(decContainer.textContent).toContain('y = -2x + 6');
      expect(decContainer.textContent).toContain('(0, 6)');
      expect(decContainer.textContent).toContain('(3, 0)');

      const decSlider = decContainer.querySelector('input[type="range"]') as HTMLInputElement;
      fireEvent.change(decSlider, { target: { value: '3' } });
      expect(decContainer.textContent).toContain('0');

      const { container: originContainer } = render(
        <MathFunctionGraph functionExpr="y = 3x" points={[{ x: 0, y: 0 }, { x: 2, y: 6 }]} />,
      );
      expect(originContainer.textContent).toContain('y = 3x');
      expect(originContainer.textContent).toContain('(0, 0)');

      // Fractional slopes (x/2 - 1, 1/2x + 3), horizontal lines (y = -4), steep slopes (y = 10x - 20)
      const { container: fracContainer } = render(<MathFunctionGraph functionExpr="y = x/2 - 1" />);
      expect(fracContainer.textContent).toContain('y = x/2 - 1');
      expect(fracContainer.textContent).toContain('(0, -1)');
      expect(fracContainer.textContent).toContain('(2, 0)');
      expect(fracContainer.textContent).toContain('x = 1 → y = -0.5');

      const { container: ratContainer } = render(<MathFunctionGraph functionExpr="y = 1/2x + 3" />);
      expect(ratContainer.textContent).toContain('y = 1/2x + 3');
      expect(ratContainer.textContent).toContain('(0, 3)');
      expect(ratContainer.textContent).toContain('x = 1 → y = 3.5');

      const { container: horizContainer } = render(<MathFunctionGraph functionExpr="y = -4" />);
      expect(horizContainer.textContent).toContain('y = -4');
      expect(horizContainer.textContent).toContain('x = 1 → y = -4');

      const { container: steepContainer } = render(<MathFunctionGraph functionExpr="y = 10x - 20" />);
      expect(steepContainer.textContent).toContain('y = 10x - 20');
      expect(steepContainer.textContent).toContain('(0, -20)');
      expect(steepContainer.textContent).toContain('(2, 0)');

      // Non-linear fallback never displays a contradictory non-linear heading over 2x + 3
      const { container: nonLinContainer } = render(<MathFunctionGraph functionExpr="y = x^2 - 4" />);
      expect(nonLinContainer.textContent).toContain('f(x) = 2x + 3');
      expect(nonLinContainer.textContent).not.toContain('x^2 - 4');
    });

    it('removes (4, 11) pre-spoiler and sliderX=4 default from lesson_math_functions_01 visual step', () => {
      const lesson01 = SEED_LESSONS['lesson_math_functions_01'];
      const graphStep = lesson01.steps.find((s) => s.visualModelData?.type === 'function_graph');
      expect(graphStep?.visualModelData?.points).toBeDefined();
      const hasFourEleven = (graphStep?.visualModelData?.points ?? []).some(
        (pt) => pt.x === 4 || pt.y === 11,
      );
      expect(hasFourEleven).toBe(false);

      const { container } = render(
        <MathFunctionGraph
          functionExpr={graphStep?.visualModelData?.functionExpr}
          points={graphStep?.visualModelData?.points}
        />,
      );
      const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
      expect(Number(slider.value)).not.toBe(4);
      expect(container.textContent).not.toContain('(4, 11)');
    });

    it('passes visualModelData props from InteractiveLessonView to MathFunctionGraph', () => {
      const viewSource = fs.readFileSync(
        path.join(ROOT, 'src/features/lesson/InteractiveLessonView.tsx'),
        'utf8',
      );
      expect(viewSource).not.toMatch(/visualModelData\?\.type\s*===\s*'function_graph'\s*&&\s*<MathFunctionGraph\s*\/>/);
      expect(viewSource).toContain('functionExpr={currentStep.visualModelData.functionExpr}');
    });
  });

  describe('FIX-P0-05: Pedagogical Anti-Spoiler Enforcement', () => {
    it('strips worked substitutions, arrows, and answer-form giveaways from all SEED_LESSONS and PLACEMENT_QUESTIONS', () => {
      for (const lesson of Object.values(SEED_LESSONS)) {
        for (const step of lesson.steps) {
          if (step.interactiveQuestion) {
            assertCleanFormulaLatex(
              step.interactiveQuestion.formulaLatex,
              `lesson ${lesson.id} step ${step.id} (${step.interactiveQuestion.id})`,
            );
          }
        }
        assertCleanFormulaLatex(
          lesson.reinforcementExercise.formulaLatex,
          `lesson ${lesson.id} reinforcement (${lesson.reinforcementExercise.id})`,
        );
        if (lesson.alternateExercise) {
          assertCleanFormulaLatex(
            lesson.alternateExercise.formulaLatex,
            `lesson ${lesson.id} alternate (${lesson.alternateExercise.id})`,
          );
        }
      }

      for (const [courseId, questions] of Object.entries(PLACEMENT_QUESTIONS)) {
        for (const q of questions) {
          assertCleanFormulaLatex(q.formulaLatex, `placement ${courseId}:${q.id}`);
        }
      }

      const graph03 = PLACEMENT_QUESTIONS['course_math_01'].find((q) => q.id === 'q_math_graph_03');
      expect(graph03?.formulaLatex).toBeUndefined();

      const graph01Lesson = SEED_LESSONS['lesson_math_functions_03'].reinforcementExercise;
      expect(graph01Lesson.id).toBe('q_math_graph_01_lesson');
      expect(graph01Lesson.formulaLatex).not.toContain('-4');
      expect(graph01Lesson.text).not.toContain('2x - 4');

      const algStep2 = SEED_LESSONS['lesson_math_algebra_01'].steps.find((s) => s.stepNumber === 2);
      expect(algStep2?.content).not.toMatch(/\(x\s*[-−]\s*3\)\s*[²^]/);
    });

    it('keeps DemoAITutorService and yolchi-tutor free of worked formulaLatex spoilers', async () => {
      const tutor = new DemoAITutorService();
      const generated = await tutor.generateLesson({
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        topic: 'Funksiyalar',
      });
      for (const step of generated.steps) {
        if (step.type !== 'interactive_question') {
          expect(step.content ?? '').not.toMatch(/f\(4\)\s*=\s*11|\(4,\s*11\)/);
        }
      }
      for (const q of generated.questions) {
        assertCleanFormulaLatex(q.formulaLatex ?? undefined, `demo tutor question ${q.id}`);
      }
      const fallbackQ = await tutor.generateReinforcement({
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
      });
      assertCleanFormulaLatex(fallbackQ.formulaLatex ?? undefined, 'demo tutor reinforcement');

      const edgeSource = fs.readFileSync(
        path.join(ROOT, 'supabase/functions/yolchi-tutor/index.ts'),
        'utf8',
      );
      expect(edgeSource).not.toContain('f(4) = 2(4) + 3');
      expect(edgeSource).not.toContain('f(2) = 3(2) + 2');
      expect(edgeSource).not.toContain('(x + 3)^2 = x^2 + 6x + 9');
    });
  });

  describe('FIX-P1-10: numeric & code_exact Evaluators + Subject-Neutral Text Input', () => {
    it('evaluates numeric mode with Unicode minus, variable prefix, spaces, fractions, and edge zeros', () => {
      expect(matchesAcceptedAnswer('-4', ['-4'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('−4', ['-4'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer(' -4.0 ', ['-4'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('x = -4', ['-4', 'x = -4'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('x=−4', ['-4'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('x = +4.0', ['4'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('-0', ['0'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('-0.00', ['0'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('0/5', ['0'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('-1/2', ['-0.5'], 'numeric')).toBe(true);
      expect(matchesAcceptedAnswer('1/0', ['0', '1'], 'numeric')).toBe(false);
      expect(matchesAcceptedAnswer('4', ['-4'], 'numeric')).toBe(false);
      expect(matchesAcceptedAnswer('', ['-4'], 'numeric')).toBe(false);
    });

    it('evaluates code_exact mode preserving case sensitivity, quotes, and commas', () => {
      expect(matchesAcceptedAnswer('True', ['True'], 'code_exact')).toBe(true);
      expect(matchesAcceptedAnswer('  True  ', ['True'], 'code_exact')).toBe(true);
      expect(matchesAcceptedAnswer('true', ['True'], 'code_exact')).toBe(false);
      expect(matchesAcceptedAnswer('0, 1, 2', ['0, 1, 2'], 'code_exact')).toBe(true);
      expect(matchesAcceptedAnswer('0,1,2', ['0, 1, 2'], 'code_exact')).toBe(true);
      expect(matchesAcceptedAnswer('‘Salom’', ["'Salom'"], 'code_exact')).toBe(true);
      expect(matchesAcceptedAnswer('0 1 2', ['0, 1, 2'], 'code_exact')).toBe(false);
    });

    it('preserves evaluationMode in SupabaseLessonRepository and avoids case-folding dedup in InMemoryLearnerRepository', async () => {
      const mapped = mapLearnerLesson({
        id: 'lesson_test_code_exact',
        course_id: 'course_it',
        skill_id: 'skill_it_python',
        title: 'Python Test',
        summary: 'Summary',
        estimated_minutes: 5,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'interactive_question',
            title: 'Quiz',
            content: 'Solve',
            interactiveQuestion: {
              id: 'q_test_code_exact',
              questionType: 'text_input',
              evaluationMode: 'code_exact',
              text: 'Output?',
              options: [],
              difficulty: 'medium',
            },
          },
        ],
        reinforcement_exercise: {
          id: 'q_test_code_exact_reinf',
          questionType: 'text_input',
          evaluationMode: 'numeric',
          text: 'Numeric?',
          options: [],
          difficulty: 'medium',
        },
      });

      expect(mapped.steps[0].interactiveQuestion?.evaluationMode).toBe('code_exact');
      expect(mapped.reinforcementExercise.evaluationMode).toBe('numeric');

      // Retired course_it is excluded; Math lessons include constructive text_input active-recall items,
      // Logic ships 12 published lessons, and Computer Literacy ships 62 lazy lessons.
      expect(Object.values(SEED_LESSONS).filter((l) => l.courseId === 'course_it')).toHaveLength(0);
      expect(Object.values(SEED_LESSONS).filter((l) => l.courseId === 'course_logic')).toHaveLength(12);
      expect(Object.keys(COMPUTER_LITERACY_LESSONS)).toHaveLength(62);

      const mathCourseLessons = Object.values(SEED_LESSONS).filter((l) => l.courseId === 'course_math_01');
      const mathTextQuestions: Question[] = [];
      for (const l of mathCourseLessons) {
        for (const s of l.steps) {
          if (s.interactiveQuestion?.questionType === 'text_input') {
            mathTextQuestions.push(s.interactiveQuestion);
          }
        }
        if (l.reinforcementExercise.questionType === 'text_input') {
          mathTextQuestions.push(l.reinforcementExercise);
        }
      }
      expect(mathTextQuestions.length, 'course_math_01 should have >= 1 text_input item').toBeGreaterThanOrEqual(1);

      const repo = new InMemoryLearnerRepository();
      const mathBridgeLesson = SEED_LESSONS['lesson_math_prealgebra_bridge'];
      const mathBridgeQuiz = mathBridgeLesson.steps.find((s) => s.interactiveQuestion)?.interactiveQuestion;
      expect(mathBridgeQuiz).toBeDefined();
      if (!mathBridgeQuiz) throw new Error('Expected lesson_math_prealgebra_bridge interactiveQuestion');
      expect(mathBridgeQuiz.questionType).toBe('text_input');
      expect(mathBridgeQuiz.evaluationMode).toBe('numeric');

      const wrongAttempt = await repo.submitAnswerAttempt({
        courseId: 'course_math_01',
        skillId: mathBridgeLesson.skillId,
        lessonId: mathBridgeLesson.id,
        questionId: mathBridgeQuiz.id,
        questionType: 'text_input',
        evaluationMode: 'numeric',
        selectedIndex: 0,
        selectedAnswer: '126',
      });
      expect(wrongAttempt.isCorrect).toBe(false);

      const rightAttempt = await repo.submitAnswerAttempt({
        courseId: 'course_math_01',
        skillId: mathBridgeLesson.skillId,
        lessonId: mathBridgeLesson.id,
        questionId: mathBridgeQuiz.id,
        questionType: 'text_input',
        evaluationMode: 'numeric',
        selectedIndex: 0,
        selectedAnswer: mathBridgeQuiz.acceptedAnswers![0],
      });
      expect(rightAttempt.isCorrect).toBe(true);
      expect(rightAttempt.alreadyProcessed).toBe(false);

      // Punctuation-only ("-") or empty ("") answers on Math/IT never leak English-only feedback
      const mathEqLesson = SEED_LESSONS['lesson_math_equations_01'];
      const mathEqQuiz = mathEqLesson.steps.find((s) => s.interactiveQuestion)?.interactiveQuestion;
      if (!mathEqQuiz) throw new Error('Expected lesson_math_equations_01 interactiveQuestion');
      const signOnlyMath = await repo.submitAnswerAttempt({
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
        lessonId: 'lesson_math_equations_01',
        questionId: mathEqQuiz.id,
        questionType: 'text_input',
        evaluationMode: 'numeric',
        selectedIndex: 0,
        selectedAnswer: '-',
        language: 'uz',
      });
      expect(signOnlyMath.isCorrect).toBe(false);
      expect((signOnlyMath.explanation ?? '').toLowerCase()).not.toContain('ingliz');
      expect((signOnlyMath.explanation ?? '').toLowerCase()).not.toContain('bo‘sh');
      expect((signOnlyMath.explanation ?? '').toLowerCase()).not.toContain('böş');

      const emptyMathRu = await repo.submitAnswerAttempt({
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
        lessonId: 'lesson_math_equations_01',
        questionId: mathEqQuiz.id,
        questionType: 'text_input',
        evaluationMode: 'numeric',
        selectedIndex: 0,
        selectedAnswer: '   ',
        language: 'ru',
      });
      expect(emptyMathRu.isCorrect).toBe(false);
      expect((emptyMathRu.explanation ?? '').toLowerCase()).not.toContain('английск');
    });

    it('provides subject-neutral text_input labels/placeholders in uz and ru locales', () => {
      expect(uz.lesson.typeAnswerGeneric).toBeDefined();
      expect(uz.lesson.typeAnswerGeneric.toLowerCase()).not.toContain('ingliz');
      expect(uz.lesson.answerPlaceholderGeneric.toLowerCase()).not.toContain('ingliz');
      expect(uz.lesson.emptyAnswerErrorGeneric.toLowerCase()).not.toContain('ingliz');

      expect(ru.lesson.typeAnswerGeneric).toBeDefined();
      expect(ru.lesson.typeAnswerGeneric.toLowerCase()).not.toContain('английск');
      expect(ru.lesson.answerPlaceholderGeneric.toLowerCase()).not.toContain('английск');
      expect(ru.lesson.emptyAnswerErrorGeneric.toLowerCase()).not.toContain('английск');
    });
  });

  describe('FIX-P1-15: Placement Bank Difficulty Coverage & 1:1 Web/Mobile Parity', () => {
    it('ensures every skill across all 4 courses has easy, medium, and hard items on Web', () => {
      for (const skill of SEED_SKILLS.filter((s) => s.courseId !== 'course_computer_literacy_01')) {
        const items = (PLACEMENT_QUESTIONS[skill.courseId] ?? []).filter((q) => q.skillId === skill.id);
        const diffs = new Set(items.map((q) => q.difficulty));
        expect(diffs.has('easy'), `${skill.id} missing easy placement item`).toBe(true);
        expect(diffs.has('medium'), `${skill.id} missing medium placement item`).toBe(true);
        expect(diffs.has('hard'), `${skill.id} missing hard placement item`).toBe(true);
      }

      // course_it is retired; course_computer_literacy_01 ships 62 lazy guided lessons without legacy placement questions.
      expect(PLACEMENT_QUESTIONS['course_it']).toBeUndefined();
      expect(PLACEMENT_QUESTIONS['course_computer_literacy_01']).toBeUndefined();
      const compLessons = Object.values(COMPUTER_LITERACY_LESSONS);
      expect(compLessons).toHaveLength(62);
      for (const skill of SEED_SKILLS.filter((s) => s.courseId === 'course_computer_literacy_01')) {
        expect(compLessons.some((l) => l.skillId === skill.id), `${skill.id} missing computer literacy lessons`).toBe(true);
      }
    });

    it('keeps PLACEMENT_QUESTION_METADATA and Mobile questions_data.dart in 1:1 parity with Web PLACEMENT_QUESTIONS', () => {
      for (const [courseId, questions] of Object.entries(PLACEMENT_QUESTIONS)) {
        const meta = PLACEMENT_QUESTION_METADATA[courseId] ?? [];
        expect(meta.map((m) => `${m.id}:${m.skillId}:${m.difficulty}`)).toEqual(
          questions.map((q) => `${q.id}:${q.skillId}:${q.difficulty}`),
        );
      }

      const dartSource = fs.readFileSync(
        path.join(ROOT, 'mobile/lib/data/datasources/questions_data.dart'),
        'utf8',
      );
      for (const courseId of ['course_math_01', 'course_logic'] as const) {
        for (const q of PLACEMENT_QUESTIONS[courseId]) {
          expect(dartSource, `Mobile missing placement question ${q.id}`).toContain(`id: '${q.id}'`);
          expect(
            dartSource,
            `Mobile placement question ${q.id} difficulty mismatch (${q.difficulty})`,
          ).toMatch(new RegExp(`id:\\s*'${q.id}'[\\s\\S]{0,600}?difficulty:\\s*QuestionDifficulty\\.${q.difficulty}`));
        }
      }
    });
  });
});
