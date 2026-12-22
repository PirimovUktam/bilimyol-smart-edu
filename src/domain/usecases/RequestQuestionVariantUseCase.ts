import type {
  ILearnerRepository,
  LessonQuestionVariantState,
  RequestQuestionVariantResult,
} from '../repositories/ILearnerRepository';

export class RequestQuestionVariantUseCase {
  constructor(private readonly learnerRepo: ILearnerRepository) {}

  async execute(
    lessonId: string,
    baseQuestionId: string,
    requestKey: string,
    context?: { courseId?: string; skillId?: string },
  ): Promise<RequestQuestionVariantResult> {
    if (typeof this.learnerRepo.requestQuestionVariant !== 'function') {
      return { status: 'exhausted' };
    }
    return this.learnerRepo.requestQuestionVariant(lessonId, baseQuestionId, requestKey, context);
  }
}

export class GetLessonVariantStateUseCase {
  constructor(private readonly learnerRepo: ILearnerRepository) {}

  async execute(lessonId: string): Promise<LessonQuestionVariantState[]> {
    if (typeof this.learnerRepo.getLessonVariantState !== 'function') {
      return [];
    }
    return this.learnerRepo.getLessonVariantState(lessonId);
  }
}
