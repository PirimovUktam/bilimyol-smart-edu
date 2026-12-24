import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SkillScoringEngine } from '@/domain/personalization/SkillScoringEngine';
import { computeEnglishPlacementCefr } from '@/domain/personalization/EnglishCefrPlacement';
import { computeTurkishPlacementCefr } from '@/domain/personalization/TurkishCefrPlacement';
import type { Question } from '@/domain/entities/Question';

type FixtureAnswer = {
  questionId: string;
  skillId: string | null;
  cefrLevel: Question['cefrLevel'] | null;
  difficulty: Question['difficulty'];
  isCorrect: boolean;
};

type Fixture = {
  courseId: string;
  answers: FixtureAnswer[];
  expectedOverall: number;
  expectedSkills: Record<string, number>;
  expectedCefr: string | null;
};

const fixtures = JSON.parse(
  readFileSync(new URL('../../content/placement-parity-fixtures.json', import.meta.url), 'utf8'),
) as Record<string, Fixture>;

function scoreFixture(fixture: Fixture) {
  const questions: Question[] = fixture.answers.flatMap((answer) => {
    if (!answer.skillId) return [];
    return [{
      id: answer.questionId,
      courseId: fixture.courseId,
      skillId: answer.skillId,
      cefrLevel: answer.cefrLevel ?? undefined,
      difficulty: answer.difficulty,
      text: '',
      options: [],
      explanation: '',
    }];
  });
  const submissions = fixture.answers.map((answer) => ({
    questionId: answer.questionId,
    selectedIndex: answer.isCorrect ? 0 : 1,
    isCorrect: answer.isCorrect,
    timeSpentSeconds: 4,
  }));
  const computedScores = SkillScoringEngine.computePlacementScores(fixture.courseId, questions, submissions);
  const overallScore = SkillScoringEngine.computeOverallAccuracy(
    submissions.filter((item) => item.isCorrect).length,
    submissions.length,
  );
  const cefrQuestions = fixture.answers.flatMap((answer) => {
    if (!answer.cefrLevel) return [];
    return [{
      id: answer.questionId,
      courseId: fixture.courseId,
      skillId: answer.skillId ?? '',
      cefrLevel: answer.cefrLevel,
      difficulty: answer.difficulty,
      text: '',
      options: [],
      explanation: '',
    }];
  });
  const placementCefr = fixture.courseId === 'course_eng_01' && cefrQuestions.length > 0
    ? computeEnglishPlacementCefr(cefrQuestions, submissions)
    : fixture.courseId === 'course_turkish_01' && cefrQuestions.length > 0
      ? computeTurkishPlacementCefr(cefrQuestions, submissions)
      : null;
  return { computedScores, overallScore, placementCefr };
}

describe('shared Web and Flutter placement parity fixtures', () => {
  it.each(Object.entries(fixtures))('scores %s with the confirmed Web formulas', (_name, fixture) => {
    const scored = scoreFixture(fixture);
    expect(scored.overallScore).toBe(fixture.expectedOverall);
    expect(Object.fromEntries(
      Object.entries(scored.computedScores).map(([skillId, score]) => [skillId, score.score]),
    )).toEqual(fixture.expectedSkills);
    expect(scored.placementCefr).toBe(fixture.expectedCefr);
  });
});
