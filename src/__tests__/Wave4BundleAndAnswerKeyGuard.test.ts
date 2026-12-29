import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  DEMO_STARTER_LESSON_BY_COURSE,
  loadDemoStarterLessonById,
} from '@/data/datasources/demoStarterLessons';
import { COMPUTER_LITERACY_ROADMAP } from '@/data/datasources/computerLiteracy';
import { ENGLISH_ALL_ROADMAP_NODES } from '@/data/datasources/english';
import { ENGLISH_ALL_FLASHCARD_ENTRIES } from '@/data/datasources/english/flashcards';
import { loadMathRoadmap } from '@/data/datasources/mathLazy';
import { PHYSICS_ROADMAP } from '@/data/datasources/physics';
import { loadPlacementMetadataByCourse } from '@/data/datasources/placementMetadata';
import { PLACEMENT_QUESTIONS } from '@/data/datasources/questions';
import {
  loadComputerLiteracyRoadmapIndex,
  loadPhysicsRoadmapIndex,
} from '@/data/datasources/roadmapIndexes';
import { SEED_ROADMAP_NODES } from '@/data/datasources/roadmaps';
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
      'mobile/assets/catalogs/flashcards_english.json',
      'mobile/assets/catalogs/flashcards_physics.json',
      'mobile/assets/catalogs/flashcards_turkish.json',
      'mobile/lib/data/datasources/placement_metadata.g.dart',
    ];

    for (const rel of zeroKeyArtifacts) {
      const content = readFileSync(resolve(ROOT, rel), 'utf8');
      expect(content, `${rel} must not contain correctIndex`).not.toContain('correctIndex');
      expect(content, `${rel} must not contain correct_index`).not.toContain('correct_index');
      expect(content, `${rel} must not contain acceptedAnswers`).not.toContain('acceptedAnswers');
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

  it('keeps lightweight roadmap indexes and English flashcards aligned with canonical sources', async () => {
    const mathNodes = await loadMathRoadmap();
    expect(mathNodes.length).toBe(72);
    expect(mathNodes[0]?.courseId).toBe('course_math_01');
    expect(mathNodes.every((n) => typeof n.id === 'string' && typeof n.targetLessonId === 'string')).toBe(true);

    expect(SEED_ROADMAP_NODES.course_eng_01.length).toBe(ENGLISH_ALL_ROADMAP_NODES.length);
    const clNodes = await loadComputerLiteracyRoadmapIndex();
    expect(clNodes.length).toBe(COMPUTER_LITERACY_ROADMAP.length);
    const physNodes = await loadPhysicsRoadmapIndex();
    expect(physNodes.length).toBe(PHYSICS_ROADMAP.length);

    const engFlashcards = JSON.parse(
      readFileSync(resolve(ROOT, 'content/english/flashcards.json'), 'utf8'),
    ) as unknown[];
    const engFlashcardsIndex = JSON.parse(
      readFileSync(resolve(ROOT, 'content/english/flashcards-index.json'), 'utf8'),
    ) as unknown[];
    expect(engFlashcards.length).toBe(ENGLISH_ALL_FLASHCARD_ENTRIES.length);
    expect(engFlashcardsIndex.length).toBe(ENGLISH_ALL_FLASHCARD_ENTRIES.length);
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

  it('infers course bucket from canonical lessonId prefix so cross-course demo starters are not blocked', async () => {
    vi.resetModules();
    const { canStartDemoLesson, markDemoLessonStarted } = await import('@/core/runtime/demoLessonAccess');
    expect(markDemoLessonStarted('lesson_math_starter', 'course_math_01')).toBe(true);
    // Even if caller passes stale activeCourseId = course_math_01, another course's
    // canonical starter lesson resolves to its own course bucket and remains accessible.
    expect(canStartDemoLesson('lesson_eng_starter', 'course_math_01')).toBe(true);
    expect(canStartDemoLesson('lesson_phys_01_01', 'course_math_01')).toBe(true);
    expect(canStartDemoLesson('lesson_tr_a1_01', 'course_math_01')).toBe(true);
    expect(canStartDemoLesson('lesson_computer_00_01', 'course_math_01')).toBe(true);
    expect(canStartDemoLesson('lesson_logic_starter', 'course_math_01')).toBe(true);
    // Non-starter math lesson is still blocked after lesson_math_starter started.
    expect(canStartDemoLesson('lesson_math_foundation_02', 'course_math_01')).toBe(false);
  });
});
