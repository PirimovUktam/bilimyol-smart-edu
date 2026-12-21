import type { CefrLevelId, Question, QuestionAnswerSubmission } from '../entities/Question';

export type TurkishPlacementCefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

function resolveTurkishQuestionTier(question: Question): TurkishPlacementCefrLevel {
  if (question.cefrLevel === 'C2') return 'C2';
  if (question.cefrLevel === 'C1') return 'C1';
  if (question.cefrLevel === 'B2') return 'B2';
  if (question.cefrLevel === 'B1') return 'B1';
  if (question.cefrLevel === 'A2') return 'A2';
  if (question.cefrLevel === 'A1' || question.cefrLevel === 'Pre-A1') return 'A1';
  if (question.difficulty === 'hard') return 'B2';
  if (question.difficulty === 'medium') return 'B1';
  return 'A1';
}

/**
 * Expert-estimated (not empirically normed via IRT/Rasch) Turkish CEFR placement tier (`A1`..`C2`).
 * Never manufactures completed lessons/nodes, though earned level exit nodes act as a floor.
 */
export function computeTurkishPlacementCefr(
  questions: Question[],
  submissions: QuestionAnswerSubmission[],
  completedNodeIds: string[] = [],
): TurkishPlacementCefrLevel {
  const questionsById = new Map(questions.map((q) => [q.id, q]));
  const deduped = new Map<string, QuestionAnswerSubmission>();
  for (const sub of submissions) {
    if (questionsById.has(sub.questionId)) {
      deduped.set(sub.questionId, sub);
    }
  }

  let answered = 0;
  let correct = 0;
  const tierStats: Record<TurkishPlacementCefrLevel, { total: number; correct: number }> = {
    A1: { total: 0, correct: 0 },
    A2: { total: 0, correct: 0 },
    B1: { total: 0, correct: 0 },
    B2: { total: 0, correct: 0 },
    C1: { total: 0, correct: 0 },
    C2: { total: 0, correct: 0 },
  };

  deduped.forEach((sub) => {
    const q = questionsById.get(sub.questionId)!;
    answered += 1;
    if (sub.isCorrect) correct += 1;
    const tier = resolveTurkishQuestionTier(q);
    tierStats[tier].total += 1;
    if (sub.isCorrect) tierStats[tier].correct += 1;
  });

  const acc = (t: TurkishPlacementCefrLevel, fallback: number) =>
    tierStats[t].total > 0 ? tierStats[t].correct / tierStats[t].total : fallback;

  const overall = answered > 0 ? correct / answered : 0;
  const a1Acc = acc('A1', overall);
  const a2Acc = acc('A2', overall);
  const b1Acc = acc('B1', overall);
  const b2Acc = acc('B2', overall);
  const c1Acc = acc('C1', overall);
  const c2Acc = acc('C2', overall);

  const order: TurkishPlacementCefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const upToAcc = (maxTier: TurkishPlacementCefrLevel): number => {
    const maxIdx = order.indexOf(maxTier);
    let tierTotal = 0;
    let tierCorrect = 0;
    for (let i = 0; i <= maxIdx; i += 1) {
      tierTotal += tierStats[order[i]].total;
      tierCorrect += tierStats[order[i]].correct;
    }
    return tierTotal > 0 ? tierCorrect / tierTotal : overall;
  };

  let placed: TurkishPlacementCefrLevel = 'A1';
  if (answered > 0) {
    if (tierStats.C2.total > 0 && overall >= 0.9 && c1Acc >= 0.7 && c2Acc >= 0.67) {
      placed = 'C2';
    } else if (upToAcc('C1') >= 0.88 && a1Acc >= 0.75 && b2Acc >= 0.65 && c1Acc >= 0.6) {
      placed = 'C1';
    } else if (upToAcc('B2') >= 0.75 && a1Acc >= 0.65 && b1Acc >= 0.6 && b2Acc >= 0.5) {
      placed = 'B2';
    } else if (upToAcc('B1') >= 0.6 && a1Acc >= 0.6 && a2Acc >= 0.5 && b1Acc >= 0.45) {
      placed = 'B1';
    } else if (upToAcc('A2') >= 0.5 && a1Acc >= 0.5) {
      placed = 'A2';
    } else {
      placed = 'A1';
    }
  }

  const atLeast = (current: TurkishPlacementCefrLevel, floor: TurkishPlacementCefrLevel) =>
    order.indexOf(current) >= order.indexOf(floor) ? current : floor;

  if (completedNodeIds.includes('node_tr_c1_99')) return atLeast(placed, 'C2');
  if (completedNodeIds.includes('node_tr_b2_99')) return atLeast(placed, 'C1');
  if (completedNodeIds.includes('node_tr_b1_99')) return atLeast(placed, 'B2');
  if (completedNodeIds.includes('node_tr_a2_99')) return atLeast(placed, 'B1');
  if (completedNodeIds.includes('node_tr_a1_99')) return atLeast(placed, 'A2');
  return placed;
}

export function getTurkishPlacementEntryNodeId(cefr: CefrLevelId | TurkishPlacementCefrLevel): string {
  if (cefr === 'C2') return 'node_tr_c2_01';
  if (cefr === 'C1') return 'node_tr_c1_01';
  if (cefr === 'B2') return 'node_tr_b2_01';
  if (cefr === 'B1') return 'node_tr_b1_01';
  if (cefr === 'A2') return 'node_tr_a2_01';
  return 'node_tr_a1_01';
}

export function getTurkishPlacementUnlockedNodeIds(cefr?: string): string[] {
  switch (cefr?.trim().toUpperCase()) {
    case 'C2':
      return ['node_tr_a2_01', 'node_tr_b1_01', 'node_tr_b2_01', 'node_tr_c1_01', 'node_tr_c2_01'];
    case 'C1':
      return ['node_tr_a2_01', 'node_tr_b1_01', 'node_tr_b2_01', 'node_tr_c1_01'];
    case 'B2':
      return ['node_tr_a2_01', 'node_tr_b1_01', 'node_tr_b2_01'];
    case 'B1':
      return ['node_tr_a2_01', 'node_tr_b1_01'];
    case 'A2':
      return ['node_tr_a2_01'];
    default:
      return [];
  }
}
