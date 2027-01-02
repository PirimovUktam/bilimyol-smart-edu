import { useTranslation } from '@/core/locales/useTranslation';
import { ArrowRight, MessageSquare, Sparkles, Trophy } from 'lucide-react';
import { Button } from '@/presentation/components/Button';
import { Modal } from '@/presentation/components/Modal';
import { Progress } from '@/presentation/components/Progress';

interface LessonCompletionModalProps {
  isOpen: boolean;
  correctCount: number;
  totalCount: number;
  lessonTitle: string;
  skill?: { name: string; score: number };
  mastery?: boolean;
  onProceedToNext: () => void;
  onNextLesson?: () => void;
  onReviewWithTutor?: () => void;
}

const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function LessonCompletionModal({
  isOpen,
  correctCount,
  totalCount,
  lessonTitle,
  skill,
  mastery,
  onProceedToNext,
  onNextLesson,
  onReviewWithTutor,
}: LessonCompletionModalProps) {
  const { t } = useTranslation();
  const accuracyPct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 100;
  const clampedAccuracy = Math.max(0, Math.min(100, accuracyPct));
  const ringOffset = RING_CIRCUMFERENCE * (1 - clampedAccuracy / 100);
  const earnedXp = Math.max(10, correctCount * 10 + (mastery ? 20 : 0));
  const showTutorReview = Boolean(onReviewWithTutor && totalCount > 0 && correctCount < totalCount);

  return (
    <Modal isOpen={isOpen} title={t('lesson.completed')} maxWidth="sm" showClose={false} dismissable={false}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-canvas p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative grid size-16 shrink-0 place-items-center" aria-label={`${t('elevation.accuracyLabel')}: ${clampedAccuracy}%`}>
              <svg className="size-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="6"
                  className="stroke-hairline"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  className={clampedAccuracy >= 80 ? 'stroke-mint' : 'stroke-brand'}
                />
              </svg>
              <span className="absolute font-mono text-sm font-extrabold text-ink">{clampedAccuracy}%</span>
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slatefine">
                <Trophy aria-hidden="true" className="size-4 shrink-0 text-amber-600 dark:text-amber-300" />
                <span>{t('elevation.accuracyLabel')}</span>
              </div>
              <span className="xp-pop-badge inline-flex items-center gap-1 rounded-full border border-mint/40 bg-mint/15 px-2.5 py-0.5 font-mono text-xs font-extrabold text-ink">
                <Sparkles aria-hidden="true" className="size-3.5 text-mint" />
                <span>{t('elevation.xpEarned', { xp: earnedXp })}</span>
              </span>
            </div>
          </div>
        </div>
        <p className="break-words font-bold text-ink">{lessonTitle}</p>
        <p className="text-sm text-slatefine">
          {mastery ? t('path.mastered') : `${correctCount} / ${totalCount} ${t('lesson.resultSaved')}`}
        </p>
        <p className="rounded-xl border border-brand/25 bg-sand px-3 py-2 text-xs font-bold text-brand-dark">
          {t(mastery ? 'lesson.masterySaved' : 'adaptive.completionCycleNote')}
        </p>
        {skill && <Progress value={skill.score} showLabel ariaLabel={skill.name} tone="emerald" />}
        {showTutorReview && (
          <Button
            className="min-h-11 w-full"
            variant="outline"
            onClick={onReviewWithTutor}
            leftIcon={<MessageSquare aria-hidden="true" className="size-4 text-brand" />}
          >
            {t('elevation.reviewWithTutor')}
          </Button>
        )}
        <Button className="min-h-11 w-full" onClick={onProceedToNext} rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>{t('lesson.openPath')}</Button>
        {onNextLesson && <Button className="min-h-11 w-full" variant="outline" onClick={onNextLesson} rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>{t('lesson.nextLesson')}</Button>}
      </div>
    </Modal>
  );
}
