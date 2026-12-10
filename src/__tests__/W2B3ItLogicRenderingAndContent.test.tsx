// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { CodeBlock } from '@/presentation/components/CodeBlock';
import { isCodeLikeContent } from '@/presentation/components/codeDetection';
import { Formula, LearningText } from '@/presentation/components/LearningText';
import { YolchiMessageBubble } from '@/features/ai-tutor/YolchiMessageBubble';
import { SEED_LESSONS } from '@/data/datasources/lessons';
import { COMPUTER_LITERACY_LESSONS } from '@/data/datasources/computerLiteracy';
import { PLACEMENT_QUESTIONS } from '@/data/datasources/questions';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_ROADMAP_NODES } from '@/data/datasources/roadmaps';
import { DemoAITutorService } from '@/data/services/DemoAITutorService';
import type { Lesson } from '@/domain/entities/Lesson';
import { Question } from '@/domain/entities/Question';

const ROOT = process.cwd();

function loadArchivedItLessons(): Record<string, Lesson> {
  const doc = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'content/it/curriculum.json'), 'utf8'),
  ) as { lessons: Lesson[] };
  return Object.fromEntries(doc.lessons.map((lesson) => [lesson.id, lesson]));
}

function allPermutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += 1) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of allPermutations(rest)) {
      result.push([items[i], ...tail]);
    }
  }
  return result;
}

/**
 * Computes the unique cubic polynomial extrapolation P_3(5) for a 4-term
 * sequence [a1, a2, a3, a4] using Newton finite differences:
 *   a5 = a4 + (a4 - a3) + ((a4 - a3) - (a3 - a2)) + (((a4 - a3) - (a3 - a2)) - ((a3 - a2) - (a2 - a1)))
 */
function cubicExtrapolation5(terms: [number, number, number, number]): number {
  const [a1, a2, a3, a4] = terms;
  const d1 = [a2 - a1, a3 - a2, a4 - a3];
  const d2 = [d1[1] - d1[0], d1[2] - d1[1]];
  const d3 = d2[1] - d2[0];
  return a4 + d1[2] + d2[1] + d3;
}

function normalizeStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`'‘’"“”«».,?!:;()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('W2-B3 — IT Code Rendering, Logic Formal Proofs, Technical Accuracy & Track Completion', () => {
  describe('FIX-P0-06: Web HTML / CSS / Python code rendering vs Formula separation', () => {
    it('renders lesson_it_web_01 and lesson_it_python_01 via code blocks with preserved spaces/indentation and zero KaTeX .katex elements', () => {
      // course_it is retired from runtime SEED_LESSONS (PR #24); read archived JSON fixtures from disk to keep code-block rendering checks intact.
      expect(SEED_LESSONS['lesson_it_web_01']).toBeUndefined();
      expect(SEED_LESSONS['lesson_it_python_01']).toBeUndefined();
      expect(Object.values(SEED_LESSONS).filter((l) => l.courseId === 'course_it')).toEqual([]);

      const archivedIt = loadArchivedItLessons();
      const webLesson = archivedIt['lesson_it_web_01'];
      const pyLesson = archivedIt['lesson_it_python_01'];
      expect(webLesson).toBeDefined();
      expect(pyLesson).toBeDefined();

      // Zero archived IT lessons may encode code in formulaData (KaTeX math)
      for (const lesson of Object.values(archivedIt)) {
        for (const step of lesson.steps) {
          expect(step.formulaData, `IT step ${lesson.id}.${step.id} must not use formulaData`).toBeUndefined();
        }
      }

      // lesson_it_web_01 Step 2 must have multi-line ```html code block
      const webExample = webLesson.steps.find((s) => s.type === 'visual_example');
      expect(webExample?.content).toMatch(/```html\r?\n[\s\S]*<h1>[\s\S]*<\/h1>[\s\S]*```/);
      const webRender = render(<LearningText text={webExample!.content} />);
      const webCode = webRender.container.querySelector('pre code');
      expect(webCode).toBeTruthy();
      expect(webCode?.textContent).toContain('<main>');
      expect(webCode?.textContent).toContain('  <h1>');
      expect(webCode?.textContent).toContain('</h1>');
      expect(webCode?.textContent).toContain(' ');
      expect(webRender.container.querySelector('.katex')).toBeNull();
      expect(webRender.container.querySelector('h1')).toBeNull();
      expect(webRender.container.textContent).not.toContain('```');

      // lesson_it_python_01 Step 2 must have multi-line ```python code block with ASCII *
      const pyExample = pyLesson.steps.find((s) => s.type === 'visual_example');
      expect(pyExample?.content).toMatch(/```python\r?\n[\s\S]*```/);
      const pyRender = render(<LearningText text={pyExample!.content} />);
      const pyCode = pyRender.container.querySelector('pre code');
      expect(pyCode).toBeTruthy();
      expect(pyCode?.textContent).toContain('print(');
      expect(pyCode?.textContent).not.toContain('\u2217'); // never math asterisk ∗
      expect(pyRender.container.querySelector('.katex')).toBeNull();
      expect(pyRender.container.textContent).not.toContain('```');
    });

    it('safely escapes malicious HTML/XSS payloads inside code blocks and routes code-like Formula inputs away from KaTeX', () => {
      const payload = '```html\n<script>window.__xss=1</script>\n<img src="x" onerror="alert(1)">\n```';
      const { container } = render(<LearningText text={payload} />);
      expect(container.querySelector('script')).toBeNull();
      expect(container.querySelector('img')).toBeNull();
      const codeEl = container.querySelector('pre code');
      expect(codeEl?.textContent).toContain('<script>window.__xss=1</script>');
      expect(codeEl?.textContent).toContain('<img src="x" onerror="alert(1)">');

      // Guard: even if HTML is accidentally passed to <Formula>, it must NOT mount KaTeX or raw HTML
      const guarded = render(<Formula source="<h1>Salom, dunyo!</h1> <p>Test</p>" display />);
      expect(guarded.container.querySelector('.katex')).toBeNull();
      expect(guarded.container.querySelector('math')).toBeNull();
      expect(guarded.container.querySelector('h1')).toBeNull();
      expect(guarded.container.querySelector('code')?.textContent).toBe('<h1>Salom, dunyo!</h1> <p>Test</p>');

      // Guard: even if CSS rules are passed to <Formula>, they must route to CodeBlock rather than KaTeX
      const guardedCss = render(<Formula source=".card { padding: 16px; margin: 12px; }" display />);
      expect(guardedCss.container.querySelector('.katex')).toBeNull();
      expect(guardedCss.container.querySelector('math')).toBeNull();
      expect(guardedCss.container.querySelector('pre code')?.textContent).toBe('.card { padding: 16px; margin: 12px; }');

      // Genuine math LaTeX with < or > inequalities MUST still render as math (not misclassified as HTML!)
      const realMath = render(<Formula source="y = 2x - 4, \quad k < 0" display />);
      expect(realMath.container.querySelector('math')).not.toBeNull();

      // Edge cases: empty input & unclosed streaming code fence render safely with zero raw backticks
      const emptyRender = render(<LearningText text="" />);
      expect(emptyRender.container.textContent).toBe('');
      const streamingRender = render(<LearningText text={'Kodni yozing:\n```python\nfor i in range(2):\n    print(i)'} />);
      expect(streamingRender.container.textContent).not.toContain('```');
      expect(streamingRender.container.querySelector('pre code')?.textContent).toContain('    print(i)');

      // Code detection accuracy across real Python keywords, multi-line arithmetic, HTML void/form tags & math negatives
      expect(isCodeLikeContent('def add(a, b):\n    return a + b')).toBe(true);
      expect(isCodeLikeContent('import math')).toBe(true);
      expect(isCodeLikeContent('from math import sqrt')).toBe(true);
      expect(isCodeLikeContent('while count < 5:\n    count += 1')).toBe(true);
      expect(isCodeLikeContent('elif score >= 60:')).toBe(true);
      expect(isCodeLikeContent('a = 5 + 3\nb = 5 * 3\nc = 5 / 3')).toBe(true);
      expect(isCodeLikeContent('<textarea rows="3">')).toBe(true);
      expect(isCodeLikeContent('y = 2x - 4, \\quad k < 0')).toBe(false);
      expect(isCodeLikeContent('f(x) = 2x + 3')).toBe(false);
      expect(isCodeLikeContent('\\frac{x^2 - 9}{x - 3}')).toBe(false);
    });

    it('handles CodeBlock copy success/rejection/absence, keyboard focus, mixed $math$ + `code`, CRLF fences & streaming AI bubbles', async () => {
      // Mixed inline code containing '$' alongside genuine $math$ and CRLF fences
      const mixed = 'Narx `print("$5")` va formula $x + 1$ bilan:\r\n```python\r\nx = 2\r\nprint(x * 3)\r\n```\r\nDavom.';
      const mixedRender = render(<LearningText text={mixed} />);
      expect(mixedRender.container.textContent).not.toContain('```');
      expect(mixedRender.container.textContent).not.toContain('`');
      expect(mixedRender.container.querySelector('code')?.textContent).toBe('print("$5")');
      expect(mixedRender.container.querySelector('math')).not.toBeNull();
      expect(mixedRender.container.querySelector('pre[tabindex="0"] code')?.textContent).toBe('x = 2\nprint(x * 3)');
      mixedRender.unmount();

      // Streaming YolchiMessageBubble renders fenced Python without leaking raw ```
      const streamBubble = render(
        <YolchiMessageBubble
          id="stream_1"
          sender="yolchi"
          text={'Misol:\n```python\nfor i in range(2):\n    print(i)'}
          timestamp="12:00"
          isStreaming
        />,
      );
      expect(streamBubble.container.textContent).not.toContain('```');
      expect(streamBubble.container.querySelector('pre code')?.textContent).toContain('    print(i)');
      streamBubble.unmount();

      // CodeBlock Copy button: success, rejection, and missing clipboard all behave safely
      const originalClipboard = navigator.clipboard;
      try {
        const writeOk = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: writeOk }, configurable: true });
        const { getByRole, unmount } = render(<CodeBlock code={'x = 1\nprint(x)'} language="python" />);
        const btn = getByRole('button');
        fireEvent.click(btn);
        expect(writeOk).toHaveBeenCalledWith('x = 1\nprint(x)');
        await waitFor(() => expect(btn.textContent).toMatch(/Nusxalandi|Скопировано/));
        unmount();

        const writeReject = vi.fn().mockRejectedValue(new Error('denied'));
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: writeReject }, configurable: true });
        const rej = render(<CodeBlock code="a = 2" language="python" />);
        fireEvent.click(rej.getByRole('button'));
        expect(writeReject).toHaveBeenCalledWith('a = 2');
        rej.unmount();

        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
        const absent = render(<CodeBlock code="a = 3" language="python" />);
        expect(() => fireEvent.click(absent.getByRole('button'))).not.toThrow();
        absent.unmount();
      } finally {
        Object.defineProperty(navigator, 'clipboard', { value: originalClipboard, configurable: true });
      }
    });
  });

  describe('FIX-P0-07: Zero raw backticks in rendered Web stems, explanations, and multiline Python code', () => {
    it('renders indented Python fenced blocks and inline code cleanly with zero raw backticks in DOM', () => {
      expect(PLACEMENT_QUESTIONS['course_it']).toBeUndefined();
      const pyLoopFixture = 'Quyidagi Python kodi nimani chiqaradi?\n```python\nfor i in range(3):\n    print(i)\n```';
      const { container } = render(<LearningText text={pyLoopFixture} />);
      expect(container.textContent).not.toContain('```');
      expect(container.textContent).not.toContain('`');
      const codeBlock = container.querySelector('pre code');
      expect(codeBlock).toBeTruthy();
      expect(codeBlock?.textContent).toContain('for i in range(3):');
      expect(codeBlock?.textContent).toContain('\n    print(i)');
    });

    it('wraps question stems and explanations in LearningText across InteractiveLessonView, PlacementTestView, and ReinforcementModal', () => {
      const lessonViewSrc = fs.readFileSync(path.join(ROOT, 'src/features/lesson/InteractiveLessonView.tsx'), 'utf8');
      const placementViewSrc = fs.readFileSync(path.join(ROOT, 'src/features/placement/PlacementTestView.tsx'), 'utf8');
      const reinfModalSrc = fs.readFileSync(path.join(ROOT, 'src/features/reinforcement/ReinforcementModal.tsx'), 'utf8');

      expect(lessonViewSrc).toMatch(/<LearningText\s+text=\{localizedQuestionText\}/);
      expect(placementViewSrc).toMatch(/<LearningText\s+text=\{promptText\}/);
      expect(reinfModalSrc).toMatch(/<LearningText\s+text=\{/);
    });
  });

  describe('FIX-P0-09: Exhaustive 6-permutation uniqueness proof for q_logic_puz_04', () => {
    it('enforces a unique solution (Vali – Ali – Olim) across all 6 permutations on Web, Mobile, and SQL seed', () => {
      const q = PLACEMENT_QUESTIONS['course_logic'].find((item) => item.id === 'q_logic_puz_04');
      expect(q).toBeDefined();
      expect(q!.text).toContain('Uç döst');
      expect(q!.text).toContain('Ali eng oldinda emas');
      expect(q!.text).toContain('Ali eng oxirida ham emas');
      expect(q!.text).not.toContain('Vali eng oxirida ham emas');

      // Exhaustive brute-force over all 3! = 6 permutations of ['Ali', 'Vali', 'Olim']
      const perms = allPermutations(['Ali', 'Vali', 'Olim']);
      expect(perms).toHaveLength(6);

      const satisfying = perms.filter((order) => {
        const posAli = order.indexOf('Ali') + 1;
        const posVali = order.indexOf('Vali') + 1;
        const posOlim = order.indexOf('Olim') + 1;
        const clue1 = posAli !== 1; // Ali eng oldinda emas
        const clue2 = posAli !== 3; // Ali eng oxirida ham emas
        const clue3 = posOlim > posVali; // Olim Validan keyin
        return clue1 && clue2 && clue3;
      });

      expect(satisfying).toHaveLength(1);
      const uniqueStr = satisfying[0].join(' – ');
      expect(uniqueStr).toBe('Vali – Ali – Olim');
      expect(q!.options[q!.correctIndex!]).toBe(uniqueStr);

      // Verify exactly 1 option in q.options satisfies all clues
      const validOptions = q!.options.filter((opt) => {
        const parts = opt.split(/\s*[–-]\s*/);
        const posAli = parts.indexOf('Ali') + 1;
        const posVali = parts.indexOf('Vali') + 1;
        const posOlim = parts.indexOf('Olim') + 1;
        return posAli !== 1 && posAli !== 3 && posOlim > posVali;
      });
      expect(validOptions).toEqual(['Vali – Ali – Olim']);

      // Parity check against Mobile Dart & SQL seed
      const dartQuestions = fs.readFileSync(path.join(ROOT, 'mobile/lib/data/datasources/questions_data.dart'), 'utf8');
      const seedSql = fs.readFileSync(path.join(ROOT, 'supabase/seed/seed.sql'), 'utf8');
      expect(dartQuestions).toContain('Ali eng oxirida ham emas');
      expect(dartQuestions).not.toContain('Vali eng oxirida ham emas');
      expect(seedSql).toContain('Ali eng oxirida ham emas');
      expect(seedSql).not.toContain('Vali eng oxirida ham emas');
    });
  });

  describe('FIX-P1-11: Math pre-algebra bridges & bounded IT/Logic starter track completion', () => {
    it('ensures every skill in SEED_SKILLS has >= 2 mapped lessons and IT & Logic each ship >= 6 progressive lessons covering promised topics', () => {
      const lessonsBySkill = new Map<string, string[]>();
      const allActiveLessons = [...Object.values(SEED_LESSONS), ...Object.values(COMPUTER_LITERACY_LESSONS)];
      expect(Object.keys(COMPUTER_LITERACY_LESSONS)).toHaveLength(62);
      for (const lesson of allActiveLessons) {
        const list = lessonsBySkill.get(lesson.skillId) ?? [];
        list.push(lesson.id);
        lessonsBySkill.set(lesson.skillId, list);
      }

      for (const skill of SEED_SKILLS) {
        const mapped = lessonsBySkill.get(skill.id) ?? [];
        expect(
          mapped.length,
          `Skill ${skill.id} (${skill.name}) has only ${mapped.length} mapped lessons (< 2)`,
        ).toBeGreaterThanOrEqual(2);
      }

      const itLessons = Object.values(SEED_LESSONS).filter((l) => l.courseId === 'course_it');
      const archivedIt = Object.values(loadArchivedItLessons());
      const logicLessons = Object.values(SEED_LESSONS).filter((l) => l.courseId === 'course_logic');
      const mathLessons = Object.values(SEED_LESSONS).filter((l) => l.courseId === 'course_math_01');

      expect(itLessons).toHaveLength(0);
      expect(archivedIt.length).toBeGreaterThanOrEqual(6);
      expect(logicLessons).toHaveLength(12);
      expect(mathLessons.length).toBeGreaterThanOrEqual(9);

      // Verify archived IT disk fixture retains if/else, loops (for/range), CSS
      const itBlob = JSON.stringify(archivedIt);
      expect(itBlob).toMatch(/\bif\b[\s\S]*\belse\b/);
      expect(itBlob).toMatch(/for\s+\w+\s+in\s+range/);
      expect(itBlob).toMatch(/```css\b|margin-right|padding/);

      // Verify published PR #9 Logic topics: logic tables (jadval), sequences (ketma-ketlik) & propositions (mulohaza)
      const logicBlob = JSON.stringify(logicLessons);
      expect(logicBlob).toMatch(/jadval/i);
      expect(logicBlob).toMatch(/ketma-ketlik/i);
      expect(logicBlob).toMatch(/mulohaza/i);

      // Verify Math pre-algebra bridge topics: negative numbers, division, axes/quadrants
      const mathBlob = JSON.stringify(mathLessons);
      expect(mathBlob).toMatch(/manfiy/i);
      expect(mathBlob).toMatch(/bo‘lish/i);
      expect(mathBlob).toMatch(/chorak|koordinata/i);

      // Verify SEED_COURSES registers every SEED_LESSONS id for each course
      for (const course of SEED_COURSES) {
        const courseLessonIds = Object.values(SEED_LESSONS)
          .filter((l) => l.courseId === course.id)
          .map((l) => l.id);
        for (const id of courseLessonIds) {
          expect(course.lessons, `${course.id} SEED_COURSES missing ${id}`).toContain(id);
        }
      }

      // Verify Math beginner foundation track walks through pre-algebra bridges before Grade 7 algebra
      const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01');
      expect(mathCourse?.foundationLessonIds).toEqual([
        'lesson_math_starter',
        'lesson_math_foundation_02',
        'lesson_math_prealgebra_bridge',
        'lesson_math_equations_bridge',
        'lesson_math_axes_bridge',
      ]);

      // course_it is retired; published 12-node Logic roadmap starts unlocked at node_logic_starter
      expect(SEED_ROADMAP_NODES['course_it']).toBeUndefined();
      expect(SEED_ROADMAP_NODES['course_logic']).toHaveLength(12);
      const nodeLogicStarter = SEED_ROADMAP_NODES['course_logic'].find((n) => n.id === 'node_logic_starter');
      expect(nodeLogicStarter?.prerequisites).toEqual([]);
    });
  });

  describe('FIX-P1-21: Logic formal soundness, Moser collision removal & disjoint lesson/placement banks', () => {
    it('eliminates 4-term 2,4,8,16 -> 30 vs 32 Moser cubic collisions across DemoAITutorService and Edge fallbacks', async () => {
      const demoService = new DemoAITutorService();
      const patLesson = await demoService.generateLesson({
        courseId: 'course_logic',
        skillId: 'skill_logic_patterns',
        topic: 'Ketma-ketliklar',
      });
      const puzLesson = await demoService.generateLesson({
        courseId: 'course_logic',
        skillId: 'skill_logic_puzzles',
        topic: 'Sillogizm',
      });
      const patQuestion = await demoService.generateQuestion({
        courseId: 'course_logic',
        skillId: 'skill_logic_patterns',
        difficulty: 'medium',
      });

      // Skill-specific templates must differ between puzzles and patterns
      expect(puzLesson.questions[0].text).not.toBe(patLesson.questions[0].text);

      // Zero 2, 4, 8, 16 Moser collisions
      const allFallbackTexts = [
        ...patLesson.questions.map((q) => ({ text: q.text, options: q.options })),
        { text: patQuestion.text, options: patQuestion.options },
      ];
      for (const item of allFallbackTexts) {
        expect(item.text).not.toMatch(/2,\s*4,\s*8,\s*16\s*,?\s*(?:\?|\.\.\.)/);
        if (item.text.includes('2, 4, 8, 16, 32')) {
          expect(item.options).toContain('64');
          expect(item.options).not.toContain('30');
          expect(item.options).not.toContain('62');
        }
      }

      // Check every 4-term numeric sequence in course_logic placement/lessons for cubic collisions
      const logicQuestions: Question[] = [
        ...PLACEMENT_QUESTIONS['course_logic'],
        ...Object.values(SEED_LESSONS)
          .filter((l) => l.courseId === 'course_logic')
          .flatMap((l) => [
            ...l.steps.map((s) => s.interactiveQuestion).filter((q): q is Question => Boolean(q)),
            l.reinforcementExercise,
          ]),
      ];

      for (const q of logicQuestions) {
        const match = q.text.match(/\b(\d+),\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d+))?/);
        if (match && !match[5]) {
          const terms: [number, number, number, number] = [
            Number(match[1]),
            Number(match[2]),
            Number(match[3]),
            Number(match[4]),
          ];
          const cubic = cubicExtrapolation5(terms);
          const correctOpt = q.options[q.correctIndex ?? -1];
          const wrongOpts = q.options.filter((opt) => opt !== correctOpt);
          expect(
            wrongOpts.includes(String(cubic)),
            `4-term sequence in ${q.id} (${terms.join(', ')}) has cubic polynomial collision ${cubic} in wrong options`,
          ).toBe(false);
        }
      }

      // Check Edge Function sources (index.ts + fallbacks.ts) for Moser collision, step_2 spoiler, and spelling defects
      const edgeSrc =
        fs.readFileSync(path.join(ROOT, 'supabase/functions/yolchi-tutor/index.ts'), 'utf8') +
        '\n' +
        fs.readFileSync(path.join(ROOT, 'supabase/functions/yolchi-tutor/fallbacks.ts'), 'utf8');
      expect(edgeSrc).not.toContain('16 × 2 = 32');
      expect(edgeSrc).not.toContain('qandai');
      expect(edgeSrc).not.toContain('barobiga');
      expect(edgeSrc).not.toContain('Barcha A → B');
      expect(edgeSrc).not.toMatch(/2,\s*4,\s*8,\s*16,\s*\.\.\./);
    });

    it('ensures zero stem overlap between SEED_LESSONS and PLACEMENT_QUESTIONS and eliminates foundation_02 clones & q_logic_puz_03 synonym', () => {
      const placementStems = new Set(
        Object.values(PLACEMENT_QUESTIONS)
          .flat()
          .map((q) => normalizeStem(q.text)),
      );

      for (const lesson of Object.values(SEED_LESSONS).filter((l) => l.courseId !== 'course_eng_01')) {
        const qs = [
          ...lesson.steps.map((s) => s.interactiveQuestion).filter((q): q is Question => Boolean(q)),
          lesson.reinforcementExercise,
        ];
        // No lesson quiz may clone its own reinforcement exercise
        const seenInLesson = new Set<string>();
        for (const q of qs) {
          const norm = normalizeStem(q.text);
          expect(
            placementStems.has(norm),
            `Lesson ${lesson.id} question ${q.id} clones a placement stem: "${q.text}"`,
          ).toBe(false);
          expect(
            seenInLesson.has(norm),
            `Lesson ${lesson.id} duplicates stem internally on ${q.id}: "${q.text}"`,
          ).toBe(false);
          seenInLesson.add(norm);
        }
      }

      // q_logic_puz_03 must not include synonym distractor "Ko‘cha quruq edi"
      const puz03 = PLACEMENT_QUESTIONS['course_logic'].find((q) => q.id === 'q_logic_puz_03');
      expect(puz03?.options).not.toContain('Ko‘cha quruq edi');
    });
  });

  describe('FIX-P1-22: Python 3 stdout execution, HTML5 void-tag accuracy, spelling & rational domain lint', () => {
    it('executes Python print(...) questions against real python3 stdout and checks PEP 285 / HTML5 / spelling / rational domain rules', () => {
      // 1. course_it is retired from runtime SEED_LESSONS; verify Python 3 stdout & AST checks using archived content/it/curriculum.json
      expect(SEED_LESSONS['lesson_it_python_01']).toBeUndefined();
      const archivedIt = loadArchivedItLessons();
      const stdout = execFileSync('python', ['-c', 'print(3 * "ab")'], { encoding: 'utf8' }).trim();
      expect(stdout).toBe('ababab');

      // 2. Python loop AST parse and archived lesson_it_python_02 / lesson_it_python_03 match real Python 3 stdout
      const pyLoopSnippet = 'for i in range(3):\n    print(i)\n';
      execFileSync('python', ['-c', `import ast; ast.parse(${JSON.stringify(pyLoopSnippet)})`]);

      for (const [lessonId, expectedStdout] of [
        ['lesson_it_python_02', '24'],
        ['lesson_it_python_03', '18'],
      ] as const) {
        const quiz = archivedIt[lessonId].steps.find((s) => s.interactiveQuestion)?.interactiveQuestion;
        const codeMatch = quiz?.text.match(/```python\r?\n([\s\S]*?)```/);
        expect(codeMatch, `${lessonId} quiz must have a fenced python block`).toBeTruthy();
        const actualStdout = execFileSync('python', ['-c', codeMatch![1]], { encoding: 'utf8' }).trim();
        expect(actualStdout).toBe(expectedStdout);
        expect(quiz?.acceptedAnswers).toContain(actualStdout);
      }

      // Execute inline print(...) lesson & starter questions against real Python 3 stdout
      for (const [lessonId, useReinf] of [
        ['lesson_it_starter', false],
        ['lesson_it_foundation_02', false],
        ['lesson_it_foundation_02', true],
        ['lesson_it_python_01', false],
      ] as const) {
        const l = archivedIt[lessonId];
        const q = useReinf ? l.reinforcementExercise : l.steps.find((s) => s.interactiveQuestion)?.interactiveQuestion;
        expect(q).toBeDefined();
        const printMatch = q!.text.match(/`(print\([^`]+\))`/);
        expect(printMatch, `${lessonId} (${useReinf ? 'reinf' : 'quiz'}) should match inline print(...)`).toBeTruthy();
        const actualStdout = execFileSync('python', ['-c', printMatch![1]], { encoding: 'utf8' }).trim();
        if (q!.acceptedAnswers?.length) {
          expect(q!.acceptedAnswers).toContain(actualStdout);
        } else {
          expect(q!.options[q!.correctIndex!]).toBe(actualStdout);
        }
      }

      // Anti-spoiler decoupling on archived IT worked examples vs reinforcement exercises
      const py01TeachBlob = JSON.stringify(archivedIt['lesson_it_python_01'].steps.slice(0, 2));
      expect(py01TeachBlob).not.toContain('"6" + "2"');
      const py03Reinf = archivedIt['lesson_it_python_03'].reinforcementExercise;
      expect(py03Reinf.text).toContain('range(6)');
      const web02TeachBlob = JSON.stringify(archivedIt['lesson_it_web_02'].steps.slice(0, 2));
      expect(web02TeachBlob).not.toContain('for="phone"');

      // 3. HTML5 void-tag rule & zero "Teqlar" / "teg’i" typos across Web, Mobile, and SQL seed
      const webLesson01Blob = JSON.stringify(archivedIt['lesson_it_web_01']);
      expect(webLesson01Blob).toMatch(/<img\b/i);
      expect(webLesson01Blob).not.toMatch(/har bir teg\s+<tagnom>/i);

      for (const rel of [
        'content/it/curriculum.json',
        'src/data/datasources/questions.ts',
        'mobile/lib/data/datasources/questions_data.dart',
        'mobile/lib/data/datasources/lessons_data.dart',
        'supabase/seed/seed.sql',
      ]) {
        const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        expect(text, `${rel} contains "Teqlar"`).not.toMatch(/\bteqlar\b/i);
        expect(text, `${rel} contains misspelled "teg’i"`).not.toMatch(/\bteg[’'`]i\b/i);
      }

      // 4. PEP 285: q_fallback_it_3 must not pit "True" against "42" as non-int (isinstance(True, int) == True!)
      const edgeSrc = fs.readFileSync(path.join(ROOT, 'supabase/functions/yolchi-tutor/fallbacks.ts'), 'utf8');
      const it3Idx = edgeSrc.indexOf('id: "q_fallback_it_3"');
      expect(it3Idx).toBeGreaterThan(0);
      const fallbackIt3Block = edgeSrc.slice(it3Idx, it3Idx + 450);
      expect(fallbackIt3Block).not.toContain('"True"');
      expect(fallbackIt3Block).toContain('"None"');

      // 5. Rational denominator domain lint: any question with variable denominator /(x - c) or \frac{...}{x - c}
      //    must explicitly declare domain exclusion (≠ or \neq) in stem or correct option
      const allQuestions: Question[] = [
        ...Object.values(PLACEMENT_QUESTIONS).flat(),
        ...Object.values(SEED_LESSONS).flatMap((l) => [
          ...l.steps.map((s) => s.interactiveQuestion).filter((q): q is Question => Boolean(q)),
          l.reinforcementExercise,
        ]),
      ];
      const varDenomRe = /\\frac\{[^}]+\}\{[^}]*[a-zA-Z][^}]*\}|\/\s*\([^)]*[a-zA-Z][^)]*\)/;
      const domainExclusionRe = /≠|\\neq|!=/;
      for (const q of allQuestions) {
        if (q.courseId !== 'course_math_01') continue;
        const exprBlob = `${q.text} ${q.formulaLatex ?? ''}`;
        if (varDenomRe.test(exprBlob)) {
          const correctText = q.options[q.correctIndex ?? -1] ?? '';
          expect(
            domainExclusionRe.test(`${q.text} ${correctText}`),
            `Rational question ${q.id} has variable denominator without domain exclusion (x ≠ c)`,
          ).toBe(true);
        }
      }
    });
  });
});
