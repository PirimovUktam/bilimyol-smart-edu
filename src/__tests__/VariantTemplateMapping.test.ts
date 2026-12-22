import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { SEED_LESSONS } from '@/data/datasources/lessons';
import { PHYSICS_LESSONS } from '@/data/datasources/physics';
import type { Question } from '@/domain/entities/Question';
import generatorKinds from '../../content/variants/generator-kinds.json';
import questionTemplates from '../../content/variants/question-templates.json';
import { formatOptionValue, solveParametricKind } from '@/domain/variants/generators';

interface LocalQuestionEntry {
  question: Question;
  lessonId: string;
  courseId: string;
}

function buildLocalMathAndPhysicsCatalog(): Map<string, LocalQuestionEntry> {
  const byId = new Map<string, LocalQuestionEntry>();

  const addQuestion = (q: Question | undefined, lessonId: string, courseId: string) => {
    if (!q?.id) return;
    if (!byId.has(q.id)) {
      byId.set(q.id, { question: q, lessonId, courseId });
    }
  };

  for (const lesson of Object.values(SEED_LESSONS)) {
    for (const step of lesson.steps) {
      addQuestion(step.interactiveQuestion, lesson.id, lesson.courseId);
    }
    addQuestion(lesson.reinforcementExercise, lesson.id, lesson.courseId);
    addQuestion(lesson.alternateExercise, lesson.id, lesson.courseId);
  }

  for (const lesson of Object.values(PHYSICS_LESSONS)) {
    for (const step of lesson.steps) {
      addQuestion(step.interactiveQuestion, lesson.id, lesson.courseId);
    }
    addQuestion(lesson.reinforcementExercise, lesson.id, lesson.courseId);
    addQuestion(lesson.alternateExercise, lesson.id, lesson.courseId);
  }

  const mathDir = path.resolve(process.cwd(), 'content/math');
  const mathFiles = fs
    .readdirSync(mathDir)
    .filter((f) => f.startsWith('published') && f.endsWith('.json'))
    .sort();
  for (const file of mathFiles) {
    const raw = JSON.parse(fs.readFileSync(path.join(mathDir, file), 'utf8')) as {
      lessons?: Array<{
        id: string;
        courseId?: string;
        skillId?: string;
        steps?: Array<{ interactiveQuestion?: Question }>;
        reinforcementExercise?: Question;
      }>;
    };
    for (const lesson of raw.lessons ?? []) {
      const courseId = lesson.courseId ?? 'course_math_01';
      for (const step of lesson.steps ?? []) {
        if (step.interactiveQuestion) {
          addQuestion(
            {
              ...step.interactiveQuestion,
              courseId,
              skillId: step.interactiveQuestion.skillId ?? lesson.skillId ?? 'skill_math_algebra',
            },
            lesson.id,
            courseId,
          );
        }
      }
      if (lesson.reinforcementExercise) {
        addQuestion(
          {
            ...lesson.reinforcementExercise,
            courseId,
            skillId: lesson.reinforcementExercise.skillId ?? lesson.skillId ?? 'skill_math_algebra',
          },
          lesson.id,
          courseId,
        );
      }
    }
  }

  return byId;
}

describe('VariantTemplateMapping', () => {
  const kindsByName = new Map(generatorKinds.map((k) => [k.kind, k]));
  const catalog = buildLocalMathAndPhysicsCatalog();

  it('defines 22 unique generator kinds (8 math, 14 physics)', () => {
    expect(generatorKinds).toHaveLength(22);
    expect(kindsByName.size).toBe(22);
    expect(generatorKinds.filter((k) => k.courseId === 'course_math_01')).toHaveLength(8);
    expect(generatorKinds.filter((k) => k.courseId === 'course_physics_01')).toHaveLength(14);
  });

  it('maps at least 5 math and at least 5 physics questions cleanly', () => {
    const mathCount = questionTemplates.filter((t) => t.courseId === 'course_math_01').length;
    const physCount = questionTemplates.filter((t) => t.courseId === 'course_physics_01').length;
    expect(mathCount).toBeGreaterThanOrEqual(5);
    expect(physCount).toBeGreaterThanOrEqual(5);
  });

  it('verifies every mapped question exists in local catalog, is multiple_choice, matches course, and equals solve(kind, baseParams)', () => {
    const seenIds = new Set<string>();
    for (const entry of questionTemplates) {
      expect(seenIds.has(entry.questionId), `duplicate template ${entry.questionId}`).toBe(false);
      seenIds.add(entry.questionId);

      const kindSpec = kindsByName.get(entry.kind);
      expect(kindSpec, `unknown kind ${entry.kind}`).toBeDefined();
      expect(kindSpec!.courseId).toBe(entry.courseId);

      const found = catalog.get(entry.questionId);
      expect(found, `missing local catalog question ${entry.questionId}`).toBeDefined();
      expect(found!.courseId).toBe(entry.courseId);

      const q = found!.question;
      expect(q.questionType ?? 'multiple_choice').toBe('multiple_choice');
      expect(typeof q.correctIndex).toBe('number');

      const expectedCorrectOption = q.options[q.correctIndex!];
      const solvedValue = solveParametricKind(entry.kind, entry.baseParams as Record<string, number>);
      const formattedSolved = formatOptionValue(solvedValue, kindSpec!.unitUz);
      expect(
        formattedSolved,
        `baseParams solver mismatch for ${entry.questionId} (${entry.kind}): expected ${expectedCorrectOption}, got ${formattedSolved}`,
      ).toBe(expectedCorrectOption);
    }
  });
});
