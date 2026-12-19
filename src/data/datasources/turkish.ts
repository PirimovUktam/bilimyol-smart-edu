import curriculum from '../../../content/turkish/published.json';
import type { Lesson } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';

interface PublishedTurkishCurriculum {
  lessons: Lesson[];
  roadmap: LearningPathNode[];
}

const published = curriculum as unknown as PublishedTurkishCurriculum;

export const TURKISH_LESSONS: Record<string, Lesson> = Object.fromEntries(
  published.lessons.map((lesson) => [lesson.id, lesson]),
);

export const TURKISH_ROADMAP: LearningPathNode[] = published.roadmap;
