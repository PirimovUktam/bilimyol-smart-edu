import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEMO_STARTER_LESSON_BY_COURSE,
  loadDemoStarterLessonById,
} from '@/data/datasources/demoStarterLessons';
import { loadMathRoadmap } from '@/data/datasources/mathLazy';
import { loadPlacementMetadataByCourse } from '@/data/datasources/placementMetadata';
import { PLACEMENT_QUESTIONS } from '@/data/datasources/questions';
import { InMemoryLessonRepository } from '@/data/repositories/InMemoryLessonRepository';

const ROOT = resolve(process.cwd());

describe('Wave 4 bundle & answer-key integrity contracts', () => {
  it('guarantees zero answer keys in all lightweight catalog, roadmap, flashcard, and placement metadata artifacts', () => {
    const zeroKeyArtifacts = [
      'content/math/roadmap-index.json',
      'content/english/roadmap-index.json',
      'content/english/flashcards.json',
      'content/english/flashcards-index.json',
      'content/computer-literacy/roadmap-index.json',
      'content/physics/roadmap-index.json',
      'content/logic/roadmap-index.json',
      'content/placement-metadata.json',
      'mobile/lib/data/datasources/flashcards_catalog.g.dart',
      'mobile/lib/data/datasources/placement_metadata.g.dart',
    ];

    for (const rel of zeroKeyArtifacts) {
      const content = readFileSync(resolve(ROOT, rel), 'utf8');
      expect(content, `${rel} must not contain correctIndex`).not.toContain('correctIndex');
      expect(content, `${rel} must not contain correct_index`).not.toContain('correct_index');
    }
  });

  it('keeps all 6 demo starter JSONs aligned with canonical lessons', async () => {
    const repo = new InMemoryLessonRepository();
    const entries = Object.entries(DEMO_STARTER_LESSON_BY_COURSE);
    expect(entries).toHaveLength(6);

    for (const [courseId, lessonId] of entries) {
      const starter = await loadDemoStarterLessonById(lessonId);
      const canonical = await repo.getLessonById(lessonId);
      expect(starter, `Missing demo starter for ${courseId}`).not.toBeNull();
      expect(canonical, `Missing canonical lesson for ${lessonId}`).not.toBeNull();
      expect(starter!.id).toBe(canonical!.id);
      expect(starter!.courseId).toBe(courseId);
      expect(starter!.skillId).toBe(canonical!.skillId);
      expect(starter!.steps.length).toBe(canonical!.steps.length);
      expect(starter!.reinforcementExercise.id).toBe(canonical!.reinforcementExercise.id);
    }

    expect(await loadDemoStarterLessonById('lesson_phys_08_05')).toBeNull();
  });

  it('loads all 72 math roadmap nodes from lightweight roadmap-index.json', async () => {
    const nodes = await loadMathRoadmap();
    expect(nodes.length).toBe(72);
    expect(nodes[0]?.courseId).toBe('course_math_01');
    expect(nodes.every((n) => typeof n.id === 'string' && typeof n.targetLessonId === 'string')).toBe(true);
  });

  it('covers all placement question IDs in placement-metadata.json without spoilers', async () => {
    const metaByCourse = await loadPlacementMetadataByCourse();
    for (const [courseId, questions] of Object.entries(PLACEMENT_QUESTIONS)) {
      const metaList = metaByCourse[courseId] ?? [];
      expect(metaList.length, `Placement metadata count mismatch for ${courseId}`).toBe(questions.length);
      const metaIds = new Set(metaList.map((m) => m.id));
      for (const q of questions) {
        expect(metaIds.has(q.id), `Missing placement metadata for ${q.id}`).toBe(true);
      }
      for (const meta of metaList) {
        expect('correctIndex' in meta).toBe(false);
        expect('explanation' in meta).toBe(false);
        expect('options' in meta).toBe(false);
      }
    }
  });
});
