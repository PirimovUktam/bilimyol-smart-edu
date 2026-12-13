import placementJson from '../../../content/physics/placement-questions.json';
import type { PhysicsAssessmentTier, Question } from '@/domain/entities/Question';

interface AuthoredPhysicsPlacementQuestion {
  id: string;
  skillId?: string;
  tier: PhysicsAssessmentTier;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanations: string[];
  explanationsRu?: string[];
}

const rawPlacement = placementJson as unknown as AuthoredPhysicsPlacementQuestion[];

export const PHYSICS_PLACEMENT_QUESTIONS: Question[] = rawPlacement.map((q) => ({
  id: q.id,
  courseId: 'course_physics_01',
  skillId: q.skillId ?? 'skill_phys_01',
  text: q.prompt,
  options: q.options,
  correctIndex: q.correctIndex,
  difficulty: q.difficulty,
  physicsTier: q.tier,
  explanation: q.explanations[q.correctIndex],
  ...(q.explanationsRu?.[q.correctIndex] ? { explanationRu: q.explanationsRu[q.correctIndex] } : {}),
  mistakeFeedbackByOption: Object.fromEntries(
    q.options.flatMap((option, index) => {
      if (index === q.correctIndex) return [];
      return [
        [
          option,
          {
            uz: q.explanations[index],
            ru: q.explanationsRu?.[index] ?? q.explanations[index],
          },
        ],
      ];
    }),
  ),
  topic: 'placement_physics',
}));
