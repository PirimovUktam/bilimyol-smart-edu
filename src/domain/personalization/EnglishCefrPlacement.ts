import type { CefrLevelId, Question, QuestionAnswerSubmission } from '../entities/Question';

export type PlacementCefrLevel = 'Pre-A1' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

const CEFR_RANK_TO_LEVEL: readonly PlacementCefrLevel[] = [
  'Pre-A1',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
];

export function englishQuestionCefrRank(question: Question): number {
  switch (question.cefrLevel) {
    case 'C2':
      return 6;
    case 'C1':
      return 5;
    case 'B2':
      return 4;
    case 'B1':
      return 3;
    case 'A2':
      return 2;
    case 'A1':
    case 'Pre-A1':
      return 1;
    default:
      if (question.difficulty === 'hard') return 3;
      if (question.difficulty === 'medium') return 2;
      return 1;
  }
}

/**
 * Expert-estimated (not empirically calibrated via IRT/Rasch) English CEFR
 * placement tier (`Pre-A1`..`C2`). Never manufactures completed lessons/nodes,
 * though previously earned exit nodes act as a floor.
 */
export function computeEnglishPlacementCefr(
  questions: Question[],
  submissions: QuestionAnswerSubmission[],
  completedNodeIds: string[] = [],
): PlacementCefrLevel {
  const questionsById = new Map(questions.map((q) => [q.id, q]));
  const deduped = new Map<string, QuestionAnswerSubmission>();
  for (const sub of submissions) {
    if (questionsById.has(sub.questionId)) {
      deduped.set(sub.questionId, sub);
    }
  }

  const skillMaxRank = new Map<string, number>();
  deduped.forEach((sub) => {
    const q = questionsById.get(sub.questionId)!;
    const prev = skillMaxRank.get(q.skillId) ?? 0;
    const rank = sub.isCorrect ? englishQuestionCefrRank(q) : 0;
    skillMaxRank.set(q.skillId, Math.max(prev, rank));
  });

  let placedRank = 0;
  if (skillMaxRank.size > 0) {
    const sorted = Array.from(skillMaxRank.values()).sort((a, b) => a - b);
    placedRank = sorted.length >= 4 ? sorted[1] : sorted[0];
  }

  let floorRank = 0;
  if (completedNodeIds.includes('node_eng_c1_exit')) floorRank = Math.max(floorRank, 6);
  else if (completedNodeIds.includes('node_eng_b2_exit')) floorRank = Math.max(floorRank, 5);
  else if (completedNodeIds.includes('node_eng_b1_exit')) floorRank = Math.max(floorRank, 4);
  else if (completedNodeIds.includes('node_eng_a2_exit')) floorRank = Math.max(floorRank, 3);
  else if (completedNodeIds.includes('node_eng_a1_exit')) floorRank = Math.max(floorRank, 2);

  const finalRank = Math.max(placedRank, floorRank);
  return CEFR_RANK_TO_LEVEL[Math.min(6, Math.max(0, finalRank))];
}

export function getEnglishPlacementEntryNodeId(cefr: CefrLevelId | PlacementCefrLevel): string {
  switch (cefr) {
    case 'C2':
      return 'node_eng_c2_m1_negotiation';
    case 'C1':
      return 'node_eng_c1_m1_seminar';
    case 'B2':
      return 'node_eng_b2_m1_interview';
    case 'B1':
      return 'node_eng_b1_m1_travel';
    case 'A2':
      return 'node_eng_a2_m1_directions';
    default:
      return 'node_eng_a1_m1_greetings';
  }
}

export function getEnglishPlacementUnlockedNodeIds(cefr?: string): string[] {
  switch (cefr?.trim().toUpperCase()) {
    case 'C2':
      return [
        'node_eng_a2_m1_directions',
        'node_eng_b1_m1_travel',
        'node_eng_b2_m1_interview',
        'node_eng_c1_m1_seminar',
        'node_eng_c2_m1_negotiation',
      ];
    case 'C1':
      return [
        'node_eng_a2_m1_directions',
        'node_eng_b1_m1_travel',
        'node_eng_b2_m1_interview',
        'node_eng_c1_m1_seminar',
      ];
    case 'B2':
      return [
        'node_eng_a2_m1_directions',
        'node_eng_b1_m1_travel',
        'node_eng_b2_m1_interview',
      ];
    case 'B1':
      return ['node_eng_a2_m1_directions', 'node_eng_b1_m1_travel'];
    case 'A2':
      return ['node_eng_a2_m1_directions'];
    default:
      return [];
  }
}
