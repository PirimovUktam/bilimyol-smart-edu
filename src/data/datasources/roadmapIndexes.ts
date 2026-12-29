import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { normalizeUzbekData, updatedCourseText } from '@/core/locales/uzbekAlphabet';

function normalizeMathNode(raw: Record<string, unknown>): LearningPathNode {
  const courseId = String(raw.courseId ?? 'course_math_01');
  return {
    id: String(raw.id),
    courseId,
    skillId: String(raw.skillId ?? 'skill_math_algebra'),
    title: updatedCourseText(String(raw.title ?? ''), courseId),
    ...(typeof raw.titleRu === 'string' ? { titleRu: raw.titleRu } : {}),
    description: updatedCourseText(String(raw.description ?? ''), courseId),
    ...(typeof raw.descriptionRu === 'string' ? { descriptionRu: raw.descriptionRu } : {}),
    prerequisites: Array.isArray(raw.prerequisites)
      ? raw.prerequisites.filter((item): item is string => typeof item === 'string')
      : [],
    requiredScore: typeof raw.requiredScore === 'number' ? raw.requiredScore : 80,
    status: 'available',
    isReinforcement: false,
    targetLessonId: typeof raw.targetLessonId === 'string' ? raw.targetLessonId : undefined,
    estimatedMinutes: typeof raw.estimatedMinutes === 'number' ? raw.estimatedMinutes : 9,
    order: typeof raw.order === 'number' ? raw.order : 100,
  };
}

let mathRoadmapPromise: Promise<LearningPathNode[]> | null = null;
let clRoadmapPromise: Promise<LearningPathNode[]> | null = null;
let physicsRoadmapPromise: Promise<LearningPathNode[]> | null = null;
let turkishRoadmapPromise: Promise<LearningPathNode[]> | null = null;

export function loadMathRoadmapIndex(): Promise<LearningPathNode[]> {
  if (!mathRoadmapPromise) {
    const pending = import('../../../content/math/roadmap-index.json')
      .then((mod) =>
        ((mod.default ?? mod) as unknown as Array<Record<string, unknown>>).map(normalizeMathNode),
      )
      .catch((error) => {
        if (mathRoadmapPromise === pending) {
          mathRoadmapPromise = null;
        }
        throw error;
      });
    mathRoadmapPromise = pending;
  }
  return mathRoadmapPromise;
}

export function loadComputerLiteracyRoadmapIndex(): Promise<LearningPathNode[]> {
  if (!clRoadmapPromise) {
    const pending = import('../../../content/computer-literacy/roadmap-index.json')
      .then((mod) =>
        normalizeUzbekData(
          (mod.default ?? mod) as unknown as LearningPathNode[],
          'course_computer_literacy_01',
        ),
      )
      .catch((error) => {
        if (clRoadmapPromise === pending) {
          clRoadmapPromise = null;
        }
        throw error;
      });
    clRoadmapPromise = pending;
  }
  return clRoadmapPromise;
}

export function loadPhysicsRoadmapIndex(): Promise<LearningPathNode[]> {
  if (!physicsRoadmapPromise) {
    const pending = import('../../../content/physics/roadmap-index.json')
      .then((mod) =>
        normalizeUzbekData(
          (mod.default ?? mod) as unknown as LearningPathNode[],
          'course_physics_01',
        ),
      )
      .catch((error) => {
        if (physicsRoadmapPromise === pending) {
          physicsRoadmapPromise = null;
        }
        throw error;
      });
    physicsRoadmapPromise = pending;
  }
  return physicsRoadmapPromise;
}

export function loadTurkishRoadmapOnly(): Promise<LearningPathNode[]> {
  if (!turkishRoadmapPromise) {
    const pending = import('../../../content/turkish/roadmap-index.json')
      .then((mod) => {
        const payload = (mod.default ?? mod) as unknown as { roadmap: LearningPathNode[] };
        return normalizeUzbekData(payload.roadmap, 'course_turkish_01');
      })
      .catch((error) => {
        if (turkishRoadmapPromise === pending) {
          turkishRoadmapPromise = null;
        }
        throw error;
      });
    turkishRoadmapPromise = pending;
  }
  return turkishRoadmapPromise;
}
