import { useTranslation } from '@/core/locales/useTranslation';
import { getLocalizedCourseTitle, getLocalizedSkillName } from '@/core/locales/courseLocalization';
import { useEffect, useState } from 'react';
import { ArrowRight, Check, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/core/context/useAuth';
import { useCourseStore } from '@/app/store/useCourseStore';
import { usePlacementStore } from '@/app/store/usePlacementStore';
import { readApprovedLessonMedia } from '@/domain/entities/LessonMedia';
import { Badge } from '@/presentation/components/Badge';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { Formula } from '@/presentation/components/FormulaView';
import { Modal } from '@/presentation/components/Modal';
import { PageHeader } from '@/presentation/components/PageHeader';
import { Progress } from '@/presentation/components/Progress';
import { SectionState } from '@/presentation/components/SectionState';
import { AudioSimWave } from '@/features/lesson/AudioSimWave';
import { LessonMediaPlayer } from '@/features/lesson/LessonMediaPlayer';
import { usesMathMastery } from '@/domain/personalization/learningStart';

export function PlacementTestView({ onComplete, onChooseCourse, onStartLearning, onSignUp, onSignIn }: {
  onComplete: () => void;
  onChooseCourse: () => void;
  onStartLearning: () => void;
  onSignUp?: () => void;
  onSignIn?: () => void;
}) {
  const { language, t } = useTranslation();
  const { profile: account, isDemoMode } = useAuth();
  const course = useCourseStore((state) => state.activeCourse);
  const skills = useCourseStore((state) => state.activeCourseSkills);
  const question = usePlacementStore((state) => state.currentQuestion);
  const number = usePlacementStore((state) => state.questionNumber);
  const total = usePlacementStore((state) => state.totalQuestionsToAsk);
  const submitting = usePlacementStore((state) => state.isSubmitting);
  const loading = usePlacementStore((state) => state.isLoading);
  const error = usePlacementStore((state) => state.error);
  const result = usePlacementStore((state) => state.assessmentResult);
  const canRetake = usePlacementStore((state) => state.canRetake);
  const [selection, setSelection] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const courseId = course?.id;
  const mathPilot = usesMathMastery(courseId);
  const finalQuestion = number >= total;
  const init = (id: string, restart = false) => {
    setSelection(null);
    setConfirm(false);
    void usePlacementStore.getState().initPlacement(id, restart);
  };

  const demoPlacementGated = Boolean(isDemoMode && import.meta.env.MODE === 'production');

  useEffect(() => {
    if (courseId && !demoPlacementGated) init(courseId);
    return () => usePlacementStore.getState().resetPlacement();
  }, [courseId, demoPlacementGated]);

  const submit = async () => {
    if (selection == null || submitting) return;
    setConfirm(false);
    const before = usePlacementStore.getState();
    await before.submitAnswer(selection);
    const after = usePlacementStore.getState();
    if (after.currentQuestion?.id !== before.currentQuestion?.id || after.sessionId !== before.sessionId) setSelection(null);
  };

  return (
    <div className="learning-page max-w-200! space-y-4">
      <PageHeader
        title={t('assessment.initial')}
        highlightWord={t('assessment.initialHighlight')}
        eyebrow={course ? getLocalizedCourseTitle(course, t) : t('assessment.level')}
        description={t('assessment.optional')}
        action={course && !result && !demoPlacementGated ? <Button variant="outline" onClick={onStartLearning}>{t('assessment.lessonFirst')}</Button> : undefined}
      />
      {!courseId ? (
        <Card className="space-y-4">
          <SectionState title={t('courses.chooseFirst')} />
          <Button onClick={onChooseCourse}>{t('courses.subjects')}</Button>
        </Card>
      ) : demoPlacementGated ? (
        <Card className="space-y-4 text-center" padding="md">
          <h2 className="heading text-xl font-extrabold">{t('auth.demoPlacementGateTitle')}</h2>
          <p className="text-sm leading-relaxed text-slatefine">{t('auth.demoPlacementGateDescription')}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            {onSignUp && <Button onClick={onSignUp}>{t('auth.demoLessonGateRegister')}</Button>}
            {onSignIn && <Button variant="outline" onClick={onSignIn}>{t('auth.demoLessonGateLogin')}</Button>}
            <Button variant="ghost" onClick={onStartLearning}>{t('assessment.lessonFirst')}</Button>
          </div>
        </Card>
      ) : loading ? (
        <SectionState kind="loading" title={t('assessment.loading')} />
      ) : result ? (
        <Card className="fade-up space-y-5" padding="md">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-mint">
              <ClipboardCheck aria-hidden="true" className="size-7" />
            </span>
            <div>
              <span className="highlight">{t('assessment.resultReady')}</span>
              <h2 className="heading mt-1 text-2xl font-extrabold">{t('assessment.completed')}</h2>
            </div>
          </div>
          {(() => {
            const correctTotal = result.submissions.filter((answer) => answer.isCorrect).length;
            return (
              <p className="text-sm font-semibold text-slatefine">
                {correctTotal} / {result.submissions.length}{' '}
                {t('assessment.correctCount', { count: correctTotal })}
              </p>
            );
          })()}
          {courseId === 'course_eng_01' && result.placementCefr && (
            <div className="space-y-2 rounded-2xl border border-brand/25 bg-sand/70 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="indigo" size="sm">
                  {t('assessment.cefrResultBadge', { level: result.placementCefr })}
                </Badge>
              </div>
              <p className="text-xs font-semibold text-ink">{t('assessment.cefrB2DeferredNote')}</p>
              <p className="flex items-start gap-1.5 text-xs text-slatefine">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
                <span>{t('assessment.cefrScopeNote')}</span>
              </p>
            </div>
          )}
          <p className="rounded-xl border border-brand/25 bg-sand px-3.5 py-2 text-xs font-bold text-brand-dark">
            {t(mathPilot ? 'assessment.pilotHandoff' : 'adaptive.placementHandoff')}
          </p>
          {!mathPilot && <ul className="space-y-3" aria-label={t('assessment.bySkill')}>
            {Object.values(result.computedScores).map((score) => {
              const matchedSkill = skills.find((skill) => skill.id === score.skillId);
              return (
                <li key={score.skillId}>
                  <Progress
                    showLabel
                    value={score.score}
                    ariaLabel={matchedSkill ? getLocalizedSkillName(matchedSkill, language) : t('assessment.skill')}
                    tone={score.score < 50 ? 'amber' : 'emerald'}
                  />
                </li>
              );
            })}
          </ul>}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Button onClick={onComplete} rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>{t('assessment.viewPath')}</Button>
            {canRetake && (
              <Button variant="outline" onClick={() => init(courseId, true)}>{t('assessment.retry')}</Button>
            )}
          </div>
          {!!result.review?.length && (
            <details className="rounded-2xl border border-hairline bg-canvas/60 p-4">
              <summary className="cursor-pointer font-bold text-brand">{t('assessment.analysis')}</summary>
              <ol className="mt-3 space-y-3">
                {result.review.map((answer, index) => {
                  const reviewPrompt =
                    language === 'ru' && answer.questionTextRu ? answer.questionTextRu : answer.questionText;
                  const reviewExplanation =
                    language === 'ru' && answer.explanationRu ? answer.explanationRu : answer.explanation;
                  return (
                  <li key={answer.questionId} className="space-y-1 rounded-2xl border border-hairline bg-paper p-3.5 text-sm leading-relaxed">
                    <p className={'font-bold ' + (answer.isCorrect ? 'text-mint' : 'text-coral')}>
                      {answer.isCorrect ? t('assessment.correct') : t('assessment.wrongLabel')}
                    </p>
                    <p className="break-words font-bold">{index + 1}. {reviewPrompt}</p>
                    <p className="break-words">{t('assessment.youSelected')}{' '}{answer.selectedOption}</p>
                    {!answer.isCorrect && <p className="break-words font-semibold text-mint">{t('assessment.rightAnswer')}{' '}{answer.correctOption}</p>}
                    {reviewExplanation && <p className="break-words text-slatefine">{reviewExplanation}</p>}
                  </li>
                  );
                })}
              </ol>
            </details>
          )}
        </Card>
      ) : !question ? (
        <SectionState
          kind={error ? 'error' : 'empty'}
          title={error ? t('assessment.failed') : t('assessment.preparing')}
          description={error ?? undefined}
          onRetry={() => init(courseId)}
        />
      ) : (
        <>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <span className="font-mono text-sm font-bold text-brand-dark">
              {number} / {total}{' '}{t('assessment.question')}</span>
            <Progress value={(100 * number) / total} ariaLabel={t('assessment.process')} size="sm" />
          </div>
          <Card className="fade-up space-y-5 p-5 sm:p-7">
            {(() => {
              const promptText = language === 'ru' && question.textRu ? question.textRu : question.text;
              const approvedMedia = question.media ? readApprovedLessonMedia(question.media) : undefined;
              const localizedMedia = approvedMedia
                ? {
                    ...approvedMedia,
                    title:
                      (language === 'ru' ? approvedMedia.titleRu : approvedMedia.titleUz) ||
                      approvedMedia.title,
                  }
                : undefined;
              return (
                <>
                  <h2 className="heading break-words text-xl font-extrabold sm:text-2xl">{promptText}</h2>
                  {question.contextSnippet && (
                    <p className="rounded-2xl bg-canvas p-4 text-sm leading-relaxed text-slatefine">{question.contextSnippet}</p>
                  )}
                  {question.formulaLatex && <Formula source={question.formulaLatex} display />}
                  {localizedMedia && (
                    <LessonMediaPlayer
                      key={question.id}
                      media={localizedMedia}
                      accountId={account?.id}
                      lessonId={`placement_${courseId}`}
                    />
                  )}
                  {!localizedMedia && question.audioSimText && (
                    <AudioSimWave transcript={question.audioSimText} speakerName={question.audioSimSpeaker ?? t('assessment.audio')} />
                  )}
                </>
              );
            })()}
            <fieldset className="space-y-2.5" disabled={submitting}>
              <legend className="sr-only">{t('assessment.options')}</legend>
              {question.options.map((option, index) => (
                <label
                  key={index}
                  className={
                    'flex min-h-13 cursor-pointer items-center gap-3.5 rounded-2xl border px-4 py-3 text-sm transition-all ' +
                    (selection === index
                      ? 'border-brand bg-sand font-bold ring-2 ring-brand/20'
                      : 'border-hairline bg-paper hover:border-brand/50')
                  }
                >
                  <input
                    type="radio"
                    name="placement-option"
                    checked={selection === index}
                    className="size-4 shrink-0 accent-brand"
                    onChange={() => setSelection(index)}
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {language === 'ru' && question.optionsRu?.[index] ? question.optionsRu[index] : option}
                  </span>
                  {selection === index && <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />}
                </label>
              ))}
            </fieldset>
            {error && (
              <div role="alert" className="space-y-2 rounded-2xl bg-rose-50 dark:bg-rose-950/35 p-3.5 text-sm text-coral">
                <p>{error}</p>
                <Button variant="ghost" size="sm" onClick={() => init(courseId)}>{t('assessment.reload')}</Button>
              </div>
            )}
            <div className="flex justify-end pt-1">
              <Button
                isLoading={submitting}
                disabled={selection == null}
                onClick={() => {
                  if (finalQuestion) setConfirm(true);
                  else void submit();
                }}
                rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
              >
                {finalQuestion ? t('assessment.viewResult') : t('lesson.nextQuestion')}
              </Button>
            </div>
          </Card>
          <Modal isOpen={confirm} onClose={() => setConfirm(false)} title={t('assessment.confirm')} maxWidth="sm">
            <p className="mb-4 text-sm text-slatefine">{t('assessment.confirmDescription')}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirm(false)}>{t('assessment.back')}</Button>
              <Button onClick={() => void submit()}>{t('assessment.submit')}</Button>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
