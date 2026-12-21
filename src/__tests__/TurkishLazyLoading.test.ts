import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Lesson, LessonFlashcard } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { CefrLevelId } from '@/domain/entities/Question';
import {
  inferTurkishCefrLevelFromLessonId,
  loadTurkishFlashcardsForLevels,
  loadTurkishLessonById,
  loadTurkishLessonBySkill,
  loadTurkishModuleChunk,
  loadTurkishQuestionById,
  loadTurkishRoadmap,
  loadTurkishRoadmapIndex,
} from '@/data/datasources/turkishLazy';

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

describe('Turkish CEFR-level & module-level lazy loading', () => {
  it('loads lightweight roadmap index without requiring monolithic curriculum payload', async () => {
    const index = await loadTurkishRoadmapIndex();
    const roadmap = await loadTurkishRoadmap();

    expect(roadmap).toHaveLength(TURKISH_ROADMAP.length);
    expect(Object.keys(index.lessonToChunk)).toHaveLength(Object.keys(TURKISH_LESSONS).length);
    expect(Object.keys(index.skillFirstLesson)).toHaveLength(6);

    // Every TYS mock must live in its own dedicated chunk separate from regular TYS strategy lessons
    expect(index.lessonToChunk.lesson_tr_tys_99).toBe('tr_tys_99');
    expect(index.lessonToChunk.lesson_tr_tys_01).toBe('tr_tys');
    expect(index.lessonToChunk.lesson_tr_a1_07).toBe('tr_a1_b');
    expect(index.lessonToChunk.lesson_tr_a1_99).toBe('cp_a1');
  });

  it('loads individual lessons, skills, and questions from their targeted module chunk only', async () => {
    const pilotLesson = await loadTurkishLessonById('lesson_tr_a1_07');
    expect(pilotLesson).not.toBeNull();
    expect(pilotLesson!.id).toBe('lesson_tr_a1_07');
    expect(pilotLesson!.steps).toHaveLength(17);

    const chunkA1b = await loadTurkishModuleChunk('tr_a1_b');
    expect(Object.keys(chunkA1b)).toHaveLength(8);
    expect(JSON.stringify(chunkA1b)).not.toContain('"provenance"');

    const speakingLesson = await loadTurkishLessonBySkill('skill_tr_speaking');
    expect(speakingLesson).not.toBeNull();
    expect(speakingLesson!.skillId).toBe('skill_tr_speaking');

    const listenQ = await loadTurkishQuestionById('q_tr_a1_07_listen');
    expect(listenQ).toBeDefined();
    expect(listenQ!.id).toBe('q_tr_a1_07_listen');

    const reinfQ = await loadTurkishQuestionById(pilotLesson!.reinforcementExercise.id);
    expect(reinfQ).toBeDefined();
    expect(reinfQ!.id).toBe(pilotLesson!.reinforcementExercise.id);
  });

  it('splits flashcards cleanly by CEFR level A1–C2 with exact total parity', async () => {
    const a1Only = await loadTurkishFlashcardsForLevels(['A1']);
    expect(a1Only.length).toBeGreaterThan(0);
    expect(a1Only.every((entry) => entry.cefrLevel === 'A1')).toBe(true);

    const allSixLevels = await loadTurkishFlashcardsForLevels(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    expect(allSixLevels).toHaveLength(TURKISH_ALL_FLASHCARD_ENTRIES.length);

    expect(inferTurkishCefrLevelFromLessonId('lesson_tr_a1_07')).toBe('A1');
    expect(inferTurkishCefrLevelFromLessonId('lesson_tr_b2_03')).toBe('B2');
    expect(inferTurkishCefrLevelFromLessonId('lesson_tr_c2_01')).toBe('C2');
    expect(inferTurkishCefrLevelFromLessonId('lesson_tr_tys_99')).toBe('C1');
  });
});
