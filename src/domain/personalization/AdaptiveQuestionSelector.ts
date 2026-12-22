import { Question } from '../entities/Question';
import { englishQuestionCefrRank } from './EnglishCefrPlacement';

export interface AnswerHistoryItem {
  questionId: string;
  skillId: string;
  difficulty: 'easy' | 'medium' | 'hard';
  isCorrect: boolean;
}

export const getPlacementQuestionsPerSkill = (courseId?: string): number =>
  courseId === 'course_eng_01' ? 3 : 2;

export class AdaptiveQuestionSelector {
  /**
   * Selects the next adaptive question based on balanced skill coverage and dynamic difficulty adjustment
   */
  public static getNextQuestion(
    questionBank: Question[],
    targetSkillIds: string[],
    history: AnswerHistoryItem[],
    targetQuestionsPerSkill?: number,
    initialDifficulty?: 'easy' | 'medium' | 'hard'
  ): Question | null {
    const isEnglishBank =
      questionBank.length > 0 && questionBank.every((q) => q.courseId === 'course_eng_01');
    const effectivePerSkill = targetQuestionsPerSkill ?? (isEnglishBank ? 3 : 2);

    const answeredIds = new Set(history.map((h) => h.questionId));
    const unasked = questionBank.filter((q) => !answeredIds.has(q.id));

    if (unasked.length === 0) return null;

    // 1. Find which skill currently has the fewest questions answered
    const skillCounts: Record<string, number> = {};
    targetSkillIds.forEach((sid) => {
      skillCounts[sid] = history.filter((h) => h.skillId === sid).length;
    });

    // Sort skills by least answered
    const sortedSkills = targetSkillIds.filter((id) =>
      skillCounts[id] < effectivePerSkill && unasked.some((question) => question.skillId === id)
    ).sort(
      (a, b) => (skillCounts[a] || 0) - (skillCounts[b] || 0)
    );

    const candidateSkillId = sortedSkills[0];
    if (!candidateSkillId) return null;

    // English-only A1..C2 CEFR ladder (rank 1..6; starts at rank 2, +2 on correct, -1 on wrong)
    if (isEnglishBank) {
      const bankById = new Map(questionBank.map((q) => [q.id, q]));
      const skillHistory = history.filter((h) => h.skillId === candidateSkillId);
      let desiredRank = 2;
      if (skillHistory.length > 0) {
        const last = skillHistory[skillHistory.length - 1];
        const lastQ = bankById.get(last.questionId);
        const lastRank = lastQ ? englishQuestionCefrRank(lastQ) : 2;
        desiredRank = Math.min(6, Math.max(1, lastRank + (last.isCorrect ? 2 : -1)));
      }
      const candidates = unasked.filter((q) => q.skillId === candidateSkillId);
      candidates.sort((a, b) => {
        const ra = englishQuestionCefrRank(a);
        const rb = englishQuestionCefrRank(b);
        const da = Math.abs(ra - desiredRank);
        const db = Math.abs(rb - desiredRank);
        if (da !== db) return da - db;
        if (ra !== rb) return ra - rb;
        return a.id.localeCompare(b.id);
      });
      return candidates[0] ?? null;
    }

    // 2. Determine target difficulty for candidateSkillId based on recent performance
    const skillHistory = history.filter((h) => h.skillId === candidateSkillId);
    const defaultInitial: 'easy' | 'medium' | 'hard' = initialDifficulty ?? 'medium';
    let targetDifficulty: 'easy' | 'medium' | 'hard' = defaultInitial;

    if (skillHistory.length > 0) {
      const recent = skillHistory.slice(-2);
      const correctCount = recent.filter((r) => r.isCorrect).length;

      if (correctCount === recent.length && recent.length >= 1) {
        // Performing well -> increase difficulty
        const lastDiff = recent[recent.length - 1].difficulty;
        if (lastDiff === 'easy') targetDifficulty = 'medium';
        else if (lastDiff === 'medium') targetDifficulty = 'hard';
        else targetDifficulty = 'hard';
      } else if (correctCount === 0) {
        // Struggling -> decrease difficulty
        const lastDiff = recent[recent.length - 1].difficulty;
        if (lastDiff === 'hard') targetDifficulty = 'medium';
        else if (lastDiff === 'medium') targetDifficulty = 'easy';
        else targetDifficulty = 'easy';
      } else {
        targetDifficulty = 'medium';
      }
    }

    // 3. Find matching question in unasked pool with difficulty-proximity fallback
    const proximityOrder: Record<'easy' | 'medium' | 'hard', Array<'easy' | 'medium' | 'hard'>> = {
      easy: ['easy', 'medium', 'hard'],
      medium: ['medium', 'easy', 'hard'],
      hard: ['hard', 'medium', 'easy'],
    };

    let match: Question | undefined;
    for (const diff of proximityOrder[targetDifficulty]) {
      match = unasked.find((q) => q.skillId === candidateSkillId && q.difficulty === diff);
      if (match) break;
    }

    return match || null;
  }
}
