import { useTranslation } from '@/core/locales/useTranslation';
import { ArrowRight, Trophy } from 'lucide-react';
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
  formativeOnly?: boolean;
  onProceedToNext: () => void;
  onNextLesson?: () => void;
}

export function LessonCompletionModal({ isOpen, correctCount, totalCount, lessonTitle, skill, mastery, formativeOnly = false, onProceedToNext, onNextLesson }: LessonCompletionModalProps) {
  const { language, t } = useTranslation();
  return (
    <Modal isOpen={isOpen} title={t('lesson.completed')} maxWidth="sm" showClose={false} dismissable={false}>
      <div className="space-y-4">
        <span className="grid size-12 place-items-center rounded-xl bg-amber-100 text-amber-800">
          <Trophy aria-hidden="true" className="size-6" />
        </span>
        <p className="break-words font-bold">{lessonTitle}</p>
        <p className="text-sm text-slatefine">
          {formativeOnly
            ? `${correctCount} / ${totalCount} · ${t('lesson.formativeXpBadge')}`
            : mastery
              ? t('path.mastered')
              : `${correctCount} / ${totalCount} ${t('lesson.resultSaved')}`}
        </p>
        <p className="rounded-xl border border-brand/25 bg-sand px-3 py-2 text-xs font-bold text-brand-dark">
          {t(formativeOnly ? 'lesson.formativeCompletedNote' : mastery ? 'lesson.masterySaved' : 'adaptive.completionCycleNote')}
        </p>
        {!formativeOnly && skill && <Progress value={skill.score} showLabel ariaLabel={skill.name} tone="emerald" />}
        <Button className="w-full" onClick={onProceedToNext} rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>{t('lesson.openPath')}</Button>
        {onNextLesson && <Button className="w-full" variant="outline" onClick={onNextLesson} rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>{language === 'ru' ? 'Следующий урок' : 'Keyingi dars'}</Button>}
      </div>
    </Modal>
  );
}
