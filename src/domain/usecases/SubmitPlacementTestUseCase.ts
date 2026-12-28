import { ICourseRepository } from '../repositories/ICourseRepository';
import { ILearnerRepository } from '../repositories/ILearnerRepository';
import { QuestionAnswerSubmission } from '../entities/Question';
import { AssessmentResult } from '../entities/Assessment';
import { SkillScoringEngine } from '../personalization/SkillScoringEngine';
import {
  computeEnglishPlacementCefr,
  getEnglishPlacementEntryNodeId,
} from '../personalization/EnglishCefrPlacement';
import {
  computeTurkishPlacementCefr,
  getTurkishPlacementEntryNodeId,
} from '../personalization/TurkishCefrPlacement';

export class SubmitPlacementTestUseCase {
  constructor(
    private courseRepo: ICourseRepository,
    private learnerRepo: ILearnerRepository
  ) {}

  async execute(courseId: string, submissions: QuestionAnswerSubmission[], isCurrent = () => true): Promise<AssessmentResult> {
    const assertCurrent = () => {
      if (!isCurrent()) throw new Error('Diagnostika sessiyasi yopilgan.');
    };
    if (submissions.length === 0) throw new Error('Placement javoblari böş bölişi mumkin emas.');
    const questions = await this.courseRepo.getPlacementQuestions(courseId);
    assertCurrent();
    const questionsById = new Map(questions.map((question) => [question.id, question]));
    const submittedIds = new Set<string>();
    // Validate the entire adaptive submission before evaluating or writing any
    // answers. A partial bank is valid; unknown or repeated questions are not.
    for (const submission of submissions) {
      const question = questionsById.get(submission.questionId);
      if (!question || question.courseId !== courseId) {
        throw new Error(`Placement savoli kursda topilmadi: ${submission.questionId}`);
      }
      if (submittedIds.has(submission.questionId)) {
        throw new Error(`Placement savoli takrorlangan: ${submission.questionId}`);
      }
      if (!Number.isInteger(submission.selectedIndex) || submission.selectedIndex < 0 || submission.selectedIndex >= question.options.length) {
        throw new Error(`Tanlangan javob indeksi notöğri: ${submission.questionId}`);
      }
      submittedIds.add(submission.questionId);
    }

    // The repository returns the authoritative result in production; never
    // score placement from a client-supplied isCorrect flag. Production uses a
    // read-only evaluation followed by one atomic placement persistence RPC;
    // demo repositories retain the local audit-write path.
    const verifiedSubmissions = submissions.map((submission) => ({ ...submission, isCorrect: false }));
    for (const sub of verifiedSubmissions) {
      assertCurrent();
      const q = questionsById.get(sub.questionId)!;
      if (this.learnerRepo.supportsServerPlacementPersistence) {
        const evaluation = await this.learnerRepo.evaluatePlacementAnswer(courseId, q.id, sub.selectedIndex);
        sub.isCorrect = evaluation.isCorrect;
      } else {
        const isCorrect = q.correctIndex !== undefined
          ? sub.selectedIndex === q.correctIndex
          : (await this.learnerRepo.evaluatePlacementAnswer(courseId, q.id, sub.selectedIndex)).isCorrect;
        assertCurrent();
        const attempt = await this.learnerRepo.recordAnswerAttempt({
          courseId,
          skillId: q.skillId,
          lessonId: 'placement_test',
          questionId: q.id,
          selectedIndex: sub.selectedIndex,
          selectedAnswer: q.options[sub.selectedIndex] || '',
          isCorrect,
        });
        sub.isCorrect = attempt.isCorrect;
      }
    }

    // Compute real scores strictly from actual submissions
    let computedScores = SkillScoringEngine.computePlacementScores(courseId, questions, verifiedSubmissions);
    const overallScore = SkillScoringEngine.computeOverallAccuracy(
      verifiedSubmissions.filter((submission) => submission.isCorrect).length,
      verifiedSubmissions.length,
    );

    // Find weakest skill dynamically
    const findWeakestSkillId = (scores: typeof computedScores): string =>
      Object.values(scores).reduce(
        (weakest, score) => score.score < weakest.score ? score : weakest,
        { score: 101, skillId: '' }
      ).skillId;
    let weakestSkillId = findWeakestSkillId(computedScores);

    // Save placement attempt & individual answers to Supabase / repository
    assertCurrent();
    const attemptId = await this.learnerRepo.savePlacementAttempt({
      courseId,
      score: overallScore,
      weakestSkillId,
      submissions: verifiedSubmissions.map((s) => ({
        questionId: s.questionId,
        selectedIndex: s.selectedIndex,
        isCorrect: s.isCorrect,
      })),
    });

    // The production placement RPC already awards completion/answer XP and
    // records activity atomically. Keep the local path for demo mode only.
    assertCurrent();
    const profileSnapshot = await this.learnerRepo.getProfile();
    assertCurrent();
    const isCefrPlacementCourse = courseId === 'course_eng_01' || courseId === 'course_turkish_01';
    const placementCefr = courseId === 'course_eng_01'
      ? computeEnglishPlacementCefr(questions, verifiedSubmissions, profileSnapshot.completedNodeIds ?? [])
      : courseId === 'course_turkish_01'
      ? computeTurkishPlacementCefr(questions, verifiedSubmissions, profileSnapshot.completedNodeIds ?? [])
      : undefined;
    const recommendedNodeId = placementCefr
      ? (courseId === 'course_turkish_01'
          ? getTurkishPlacementEntryNodeId(placementCefr)
          : getEnglishPlacementEntryNodeId(placementCefr))
      : undefined;

    if (this.learnerRepo.supportsServerPlacementPersistence) {
      if (!isCefrPlacementCourse) {
        computedScores = profileSnapshot.scoresByCourse[courseId] || {};
        weakestSkillId = findWeakestSkillId(computedScores);
      } else {
        await this.learnerRepo.updateProfile({
          placementScoreByCourse: { ...(profileSnapshot.placementScoreByCourse ?? {}), [courseId]: overallScore },
          ...(placementCefr
            ? { placementCefrByCourse: { ...(profileSnapshot.placementCefrByCourse ?? {}), [courseId]: placementCefr } }
            : {}),
          placementSkillScoresByCourse: { ...(profileSnapshot.placementSkillScoresByCourse ?? {}), [courseId]: computedScores },
        });
      }
    } else {
      await this.learnerRepo.updateProfile({
        placementScoreByCourse: { ...(profileSnapshot.placementScoreByCourse ?? {}), [courseId]: overallScore },
        ...(placementCefr
          ? { placementCefrByCourse: { ...(profileSnapshot.placementCefrByCourse ?? {}), [courseId]: placementCefr } }
          : {}),
        placementSkillScoresByCourse: { ...(profileSnapshot.placementSkillScoresByCourse ?? {}), [courseId]: computedScores },
      });
      // Isolate CEFR language placement scores from independent lesson/module mastery
      if (!isCefrPlacementCourse) {
        await this.learnerRepo.saveSkillScores(courseId, computedScores);
      }
      await this.learnerRepo.addXp(20, `placement_completed_${courseId}`);
      await this.learnerRepo.recordDailyActivity();
    }

    return {
      assessmentId: attemptId || `placement_${courseId}`,
      courseId,
      submissions: verifiedSubmissions,
      computedScores,
      overallScore,
      ...(placementCefr ? { placementCefr } : {}),
      ...(recommendedNodeId ? { recommendedNodeId } : {}),
      weakestSkillId,
      timestamp: Date.now(),
      review: verifiedSubmissions.flatMap((answer) => {
        const question = questionsById.get(answer.questionId)!;
        if (question.correctIndex === undefined) return [];
        return [{
          ...answer,
          questionText: question.text,
          questionTextRu: question.textRu,
          selectedOption: question.options[answer.selectedIndex],
          correctOption: question.options[question.correctIndex],
          explanation: question.explanation,
          explanationRu: question.explanationRu,
        }];
      }),
    };
  }
}
