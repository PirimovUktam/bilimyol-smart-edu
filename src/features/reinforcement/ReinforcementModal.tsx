import { useTranslation } from '@/core/locales/useTranslation';
import { AppLogger } from '@/core/runtime/appLogger';
import React, { useEffect, useRef, useState } from 'react';
import { shallow } from 'zustand/vanilla/shallow';

function useShallow<S, U>(selector: (state: S) => U): (state: S) => U {
  const prev = useRef<U>(undefined as unknown as U);
  return (state) => {
    const next = selector(state);
    return shallow(prev.current, next) ? prev.current : (prev.current = next);
  };
}
import { CheckCircle2, XCircle, Award, ArrowRight, Zap, X } from 'lucide-react';
import {
  Question,
  getLocalizedDialogueContext,
  getLocalizedQuestionOptions,
  type WordMatchPair,
} from '@/domain/entities/Question';
import { readApprovedLessonMedia } from '@/domain/entities/LessonMedia';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { deriveReinforcementNodeId } from './reinforcementNodeId';
import { Button } from '@/presentation/components/Button';
import { Formula, LearningText } from '@/presentation/components/LearningText';
import { Modal } from '@/presentation/components/Modal';
import { LessonMediaPlayer } from '../lesson/LessonMediaPlayer';
import { sounds } from '@/core/utils/soundEffects';

interface ReinforcementModalProps {
  isOpen: boolean;
  question: Question;
  courseId: string;
  skillId: string;
  lessonId?: string;
  reinforcementNodeId?: string;
  onSuccess: () => void;
  onClose: () => void;
}

export const ReinforcementModal: React.FC<ReinforcementModalProps> = ({
  isOpen,
  question,
  courseId,
  skillId,
  lessonId,
  reinforcementNodeId: explicitReinforcementNodeId,
  onSuccess,
  onClose,
}) => {
  const { language, t } = useTranslation();
  const account = useLearnerStore((state) => state.profile);
  const { completeReinforcement, isUpdating, roadmap, error: submissionError } = useRoadmapStore(
    useShallow((state) => ({
      completeReinforcement: state.completeReinforcement,
      isUpdating: state.isUpdating,
      roadmap: state.roadmap,
      error: state.error,
    })),
  );

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [textInput, setTextInput] = useState('');
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [selectedMatchLeft, setSelectedMatchLeft] = useState<string | null>(null);
  const [pickedTokenIndices, setPickedTokenIndices] = useState<number[]>([]);
  const [checkedRubricIds, setCheckedRubricIds] = useState<string[]>([]);
  const [feedbackState, setFeedbackState] = useState<'answering' | 'success' | 'incorrect'>('answering');
  const [scoreTransition, setScoreTransition] = useState<{ oldScore: number; newScore: number; xpAwarded?: number } | null>(null);
  const [failureFeedback, setFailureFeedback] = useState<{ correctOption?: string; explanation?: string } | null>(null);
  const [localSubmitError, setLocalSubmitError] = useState<string | null>(null);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const activeModalCycleRef = useRef(0);

  const clearUnlockTimer = React.useCallback(() => {
    if (unlockTimerRef.current !== null) {
      clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearUnlockTimer();
    };
  }, [clearUnlockTimer]);

  const qType = question.questionType ?? 'multiple_choice';
  const isTextMode = qType === 'text_input' || qType === 'fill_blank';
  const isMatchMode = qType === 'word_match';
  const isOrderMode = qType === 'sentence_order';
  const isSelfAssessed = qType === 'speaking_prompt' || qType === 'writing_prompt';
  const isChoiceMode = !isTextMode && !isOrderMode && !isMatchMode && !isSelfAssessed;
  const isServerSanitized =
    question.explanation === '' &&
    question.correctIndex === undefined &&
    !question.acceptedAnswers?.length;

  const shuffledRightPairs = React.useMemo<WordMatchPair[]>(() => {
    const pairs = question.matchPairs ?? [];
    if (pairs.length <= 1 || isServerSanitized) return [...pairs];
    const shift = Math.max(1, question.id.length % pairs.length);
    return [...pairs.slice(shift), ...pairs.slice(0, shift)];
  }, [question.id, question.matchPairs, isServerSanitized]);

  const shuffledOrder = React.useMemo(() => {
    const tokens = question.orderedTokens ?? [];
    if (tokens.length <= 1 || isServerSanitized) return tokens.map((token, idx) => ({ idx, token }));
    const copy = tokens.map((token, idx) => ({ idx, token }));
    const shift = Math.max(1, question.id.length % copy.length);
    return [...copy.slice(shift), ...copy.slice(0, shift)];
  }, [question.id, question.orderedTokens, isServerSanitized]);

  const clearFeedbackOnEdit = () => {
    setFeedbackState('answering');
    setFailureFeedback(null);
    setLocalSubmitError(null);
    if (useRoadmapStore.getState().error !== null) {
      useRoadmapStore.setState({ error: null });
    }
  };

  useEffect(() => {
    activeModalCycleRef.current += 1;
    clearUnlockTimer();
    if (isOpen) {
      setSelectedIdx(null);
      setTextInput('');
      setMatchedPairs({});
      setSelectedMatchLeft(null);
      setPickedTokenIndices([]);
      setCheckedRubricIds([]);
      setFeedbackState('answering');
      setScoreTransition(null);
      setFailureFeedback(null);
      setLocalSubmitError(null);
      if (useRoadmapStore.getState().error !== null) {
        useRoadmapStore.setState({ error: null });
      }
    }
    return () => {
      clearUnlockTimer();
    };
  }, [clearUnlockTimer, isOpen, question.id]);

  if (!isOpen) return null;

  const canSubmit = isChoiceMode
    ? selectedIdx !== null
    : isTextMode || isSelfAssessed
    ? textInput.trim().length > 0
    : isMatchMode
    ? (question.matchPairs?.length ?? 0) > 0 &&
      Object.keys(matchedPairs).length === (question.matchPairs?.length ?? 0)
    : pickedTokenIndices.length > 0;

  const handleSelectMatchLeft = (pairId: string) => {
    if (isUpdating) return;
    clearFeedbackOnEdit();
    setSelectedMatchLeft((prev) => (prev === pairId ? null : pairId));
  };

  const handleSelectMatchRight = (rightPairId: string) => {
    if (isUpdating) return;
    clearFeedbackOnEdit();
    if (!selectedMatchLeft) {
      const owner = Object.entries(matchedPairs).find(([, r]) => r === rightPairId)?.[0];
      if (owner) {
        const next = { ...matchedPairs };
        delete next[owner];
        setMatchedPairs(next);
      }
      return;
    }
    const next = { ...matchedPairs };
    for (const [k, v] of Object.entries(next)) {
      if (v === rightPairId) delete next[k];
    }
    next[selectedMatchLeft] = rightPairId;
    setMatchedPairs(next);
    setSelectedMatchLeft(null);
  };

  const handleSubmit = async () => {
    if (!canSubmit || isUpdating) return;
    setLocalSubmitError(null);

    const reinforcementNodeId =
      explicitReinforcementNodeId ||
      deriveReinforcementNodeId(roadmap, courseId, skillId, lessonId);
    const overrideAnswer = isTextMode
      ? textInput.trim()
      : isMatchMode
      ? JSON.stringify(
          Object.fromEntries(
            Object.entries(matchedPairs)
              .map(([leftId, rightVal]) => {
                const rightPair = question.matchPairs?.find((p) => p.id === rightVal);
                return [leftId, rightPair ? rightPair.right : rightVal] as const;
              })
              .sort(([a], [b]) => a.localeCompare(b)),
          ),
        )
      : isOrderMode
      ? JSON.stringify(pickedTokenIndices.map((idx) => shuffledOrder[idx]?.token ?? '').filter(Boolean))
      : isSelfAssessed
      ? JSON.stringify({ response: textInput.trim(), criteria: [...checkedRubricIds].sort() })
      : undefined;

    const submitCycle = activeModalCycleRef.current;
    const isStillActive = () =>
      isMountedRef.current && isOpenRef.current && activeModalCycleRef.current === submitCycle;

    let result: Awaited<ReturnType<typeof completeReinforcement>>;
    try {
      result = await completeReinforcement(
        courseId,
        skillId,
        reinforcementNodeId,
        question,
        selectedIdx ?? 0,
        overrideAnswer,
        language,
      );
    } catch (err: unknown) {
      AppLogger.warn('ReinforcementModal', 'Reinforcement submission failed or was cancelled', err);
      if (isStillActive()) {
        setFeedbackState('answering');
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const fallbackMessage = isAbort
          ? t('assessment.reinforcementCancelled')
          : `${t('assessment.notSaved').replace(/:+\s*$/, '')}${t('assessment.retrySuffix')}`;
        setLocalSubmitError(fallbackMessage);
      }
      return;
    }

    if (!isStillActive()) return;

    if (result.isCorrect) {
      sounds.playSuccess();
      clearUnlockTimer();
      unlockTimerRef.current = setTimeout(() => {
        unlockTimerRef.current = null;
        if (!isStillActive()) return;
        sounds.playUnlock();
      }, 300);

      // Trigger Confetti only when 2D canvas rendering is supported (prevents uncaught
      // rAF TypeError in canvas-restricted privacy browsers and headless/jsdom environments).
      const canRender2dCanvas = (() => {
        try {
          return (
            typeof document !== 'undefined' &&
            Boolean(document.createElement('canvas').getContext?.('2d'))
          );
        } catch {
          return false;
        }
      })();
      if (canRender2dCanvas) {
        void import('canvas-confetti')
          .then((mod) => {
            if (!isStillActive()) return undefined;
            return mod.default({
              particleCount: 80,
              spread: 70,
              origin: { y: 0.6 },
              disableForReducedMotion: true,
            });
          })
          .catch(() => {});
      }

      setScoreTransition({
        oldScore: result.oldScore,
        newScore: result.newScore,
        xpAwarded: result.xpAwarded ?? 0,
      });
      setFailureFeedback(null);
      setFeedbackState('success');
    } else {
      sounds.playMistake();
      setFailureFeedback({
        correctOption: result.correctOption,
        explanation: result.explanation,
      });
      setFeedbackState('incorrect');
    }
  };

  return (
    <Modal isOpen={isOpen} title={t('assessment.reinforcement')} maxWidth="lg" onClose={onClose}
      showClose={false} dismissable={!isUpdating}>
      <div>
          {feedbackState !== 'success' ? (
            <div className="space-y-6 pt-1">
              {/* Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-navy text-white flex items-center justify-center shrink-0 shadow-md">
                    <Zap className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <div className="editorial-kicker">
                      <span>{t('assessment.remediation')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t('assessment.reinforcementTitle')}</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-ink">{t('assessment.apply')}</h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('courses.close')}
                  disabled={isUpdating}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slatefine hover:text-ink hover:bg-sand transition-colors cursor-pointer"
                >
                  <X aria-hidden="true" className="w-5 h-5" />
                </button>
              </div>

              {/* Question */}
              <div className="p-5 rounded-xl bg-canvas border border-hairline space-y-3">
                {(() => {
                  const approvedMedia = question.media ? readApprovedLessonMedia(question.media) : undefined;
                  return approvedMedia ? (
                    <LessonMediaPlayer
                      key={question.id}
                      media={approvedMedia}
                      accountId={account?.id}
                      lessonId={lessonId ?? `reinf_${courseId}`}
                    />
                  ) : null;
                })()}
                <div role="heading" aria-level={4} className="font-display text-base sm:text-lg font-bold text-ink">
                  <LearningText text={(language === 'ru' && question.textRu) ? question.textRu : question.text} />
                </div>
                {(() => {
                  const snippet =
                    language === 'ru' && question.contextSnippetRu
                      ? question.contextSnippetRu
                      : question.contextSnippet;
                  return snippet && snippet.trim().length > 0 ? (
                    <div
                      data-context-snippet
                      className="rounded-lg border border-hairline bg-paper p-3 text-xs sm:text-sm leading-relaxed text-ink whitespace-pre-line"
                    >
                      {snippet}
                    </div>
                  ) : null;
                })()}
                {question.sentenceWithError && (
                  <p className="rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 font-mono text-xs font-bold text-ink">
                    {question.sentenceWithError}
                  </p>
                )}
                {(() => {
                  const dialogueLines = getLocalizedDialogueContext(question, language);
                  return dialogueLines.length > 0 ? (
                    <div className="space-y-1 rounded-lg border border-brand/25 bg-sand px-3 py-2 text-xs text-ink">
                      {dialogueLines.map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>
                  ) : null;
                })()}
                {question.blankTemplate && (
                  <p className="rounded-lg border border-brand/25 bg-sand px-3 py-2 text-xs font-semibold text-ink">
                    {question.blankTemplate}
                  </p>
                )}
                {question.formulaLatex && (
                  <div className="p-3 bg-paper rounded-lg border border-hairline text-center font-mono font-bold text-brand-dark text-sm">
                    <Formula source={question.formulaLatex} display />
                  </div>
                )}
              </div>

              {/* Input / Options */}
              {isTextMode ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    aria-label={t(
                      courseId === 'course_eng_01' ? 'lesson.typeAnswer' : 'lesson.typeAnswerGeneric',
                    )}
                    value={textInput}
                    onChange={(e) => {
                      setTextInput(e.target.value);
                      clearFeedbackOnEdit();
                    }}
                    placeholder={t(
                      courseId === 'course_eng_01' ? 'lesson.answerPlaceholder' : 'lesson.answerPlaceholderGeneric',
                    )}
                    disabled={isUpdating}
                    className="form-input min-h-11 w-full px-4 py-3"
                  />
                </div>
              ) : isSelfAssessed ? (
                <div className="space-y-3">
                  <textarea
                    rows={4}
                    aria-label={t('lesson.selfAssessedInputLabel')}
                    value={textInput}
                    onChange={(e) => {
                      setTextInput(e.target.value);
                      clearFeedbackOnEdit();
                    }}
                    placeholder={t(
                      courseId === 'course_eng_01'
                        ? 'lesson.selfAssessedPlaceholder'
                        : 'lesson.selfAssessedPlaceholderGeneric',
                    )}
                    disabled={isUpdating}
                    className="form-input w-full px-4 py-3"
                  />
                  {feedbackState !== 'answering' && question.sampleResponse && (
                    <p className="rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-slatefine">
                      {t('lesson.modelResponse')}: {question.sampleResponse}
                    </p>
                  )}
                  {question.rubricCriteria && question.rubricCriteria.length > 0 && (
                    <div className="space-y-1.5">
                      {question.rubricCriteria.map((crit) => {
                        const checked = checkedRubricIds.includes(crit.id);
                        return (
                          <label
                            key={crit.id}
                            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-xs font-medium text-ink"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isUpdating}
                              onChange={() => {
                                clearFeedbackOnEdit();
                                setCheckedRubricIds((prev) =>
                                  prev.includes(crit.id)
                                    ? prev.filter((id) => id !== crit.id)
                                    : [...prev, crit.id],
                                );
                              }}
                            />
                            <span>{language === 'ru' && crit.labelRu ? crit.labelRu : crit.labelUz}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : isMatchMode && question.matchPairs ? (
                <div className="space-y-3">
                  <p className="text-xs font-medium text-slatefine">{t('lesson.wordMatchSelectPrompt')}</p>
                  <div
                    role="group"
                    aria-label={t('lesson.wordMatchGroup')}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    <div data-match-side="left" className="space-y-2">
                      <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slatefine">
                        {t('lesson.wordMatchLeft')}
                      </span>
                      {question.matchPairs.map((pair) => {
                        const isSelectedLeft = selectedMatchLeft === pair.id;
                        const assignedRightId = matchedPairs[pair.id];
                        const assignedPair = question.matchPairs?.find((p) => p.id === assignedRightId);
                        return (
                          <button
                            key={pair.id}
                            type="button"
                            data-match-item
                            data-pair-id={pair.id}
                            aria-pressed={isSelectedLeft}
                            disabled={isUpdating}
                            onClick={() => handleSelectMatchLeft(pair.id)}
                            className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                              isSelectedLeft
                                ? 'border-brand bg-brand/15 text-brand-dark ring-2 ring-brand/30'
                                : assignedPair
                                ? 'border-mint/40 bg-mint/10 text-ink'
                                : 'border-hairline bg-canvas text-ink hover:bg-sand'
                            }`}
                          >
                            <span>{pair.left}</span>
                            {assignedPair && (
                              <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold text-brand-dark">
                                {(language === 'ru' && assignedPair.rightRu) ? assignedPair.rightRu : assignedPair.right}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div data-match-side="right" className="space-y-2">
                      <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slatefine">
                        {t('lesson.wordMatchRight')}
                      </span>
                      {shuffledRightPairs.map((pair) => {
                        const isUsed = Object.values(matchedPairs).includes(pair.id);
                        return (
                          <button
                            key={pair.id}
                            type="button"
                            data-match-item
                            data-pair-id={pair.id}
                            aria-pressed={isUsed}
                            disabled={isUpdating}
                            onClick={() => handleSelectMatchRight(pair.id)}
                            className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                              isUsed
                                ? 'border-brand/40 bg-sand text-brand-dark'
                                : 'border-hairline bg-canvas text-ink hover:bg-sand'
                            }`}
                          >
                            <span>{(language === 'ru' && pair.rightRu) ? pair.rightRu : pair.right}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {Object.keys(matchedPairs).length > 0 && (
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isUpdating}
                        onClick={() => {
                          setMatchedPairs({});
                          setSelectedMatchLeft(null);
                          clearFeedbackOnEdit();
                        }}
                        className="min-h-11"
                      >
                        {t('lesson.clearSelection')}
                      </Button>
                    </div>
                  )}
                </div>
              ) : isOrderMode ? (
                <div className="space-y-3">
                  <div className="flex min-h-12 flex-wrap gap-2 rounded-xl border border-hairline bg-canvas p-3">
                    {pickedTokenIndices.map((sIdx, pos) => (
                      <button
                        key={`${sIdx}-${pos}`}
                        type="button"
                        onClick={() => {
                          setPickedTokenIndices((prev) => prev.filter((_, i) => i !== pos));
                          clearFeedbackOnEdit();
                        }}
                        className="min-h-11 cursor-pointer rounded-lg border border-brand/40 bg-brand/15 px-3 py-1 text-xs font-bold text-brand-dark"
                      >
                        {shuffledOrder[sIdx]?.token}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {shuffledOrder.map((item, sIdx) => {
                      const picked = pickedTokenIndices.includes(sIdx);
                      return (
                        <button
                          key={`${item.idx}-${item.token}`}
                          type="button"
                          disabled={picked || isUpdating}
                          onClick={() => {
                            setPickedTokenIndices((prev) => [...prev, sIdx]);
                            clearFeedbackOnEdit();
                          }}
                          className={`min-h-11 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold ${
                            picked ? 'border-hairline bg-sand text-slatefine opacity-45' : 'border-hairline bg-paper text-ink hover:bg-sand'
                          }`}
                        >
                          {item.token}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (() => {
                const localizedOptions = getLocalizedQuestionOptions(question, language);
                const canonicalCorrectText = failureFeedback?.correctOption || '';
                const correctIdxFromCanonical = canonicalCorrectText
                  ? question.options.indexOf(canonicalCorrectText)
                  : -1;
                const displayCorrectText =
                  correctIdxFromCanonical >= 0 && localizedOptions[correctIdxFromCanonical]
                    ? localizedOptions[correctIdxFromCanonical]
                    : canonicalCorrectText;
                return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {question.options.map((opt, idx) => {
                    const displayOpt = localizedOptions[idx] ?? opt;
                    const isSelected = selectedIdx === idx;
                    const letter = String.fromCharCode(65 + idx);
                    const showResult = feedbackState === 'incorrect';
                    const isCorrectOption =
                      showResult &&
                      canonicalCorrectText !== '' &&
                      (opt === canonicalCorrectText || displayOpt === displayCorrectText);
                    const isWrongPick = showResult && isSelected && !isCorrectOption;

                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedIdx(idx);
                          clearFeedbackOnEdit();
                        }}
                        disabled={isUpdating}
                        className={`p-4 rounded-xl border text-left font-mono font-bold text-sm transition-all cursor-pointer flex items-center justify-between ${
                          isCorrectOption
                            ? 'border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] ring-2 ring-mint/30 text-[var(--status-emerald-fg)]'
                            : isWrongPick
                            ? 'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] ring-2 ring-coral/25 text-[var(--status-rose-fg)]'
                            : isSelected
                            ? 'border-brand ring-2 ring-brand/40 bg-sand shadow-xs text-ink'
                            : 'border-hairline bg-canvas hover:border-brand/40 hover:bg-paper text-graphite'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`w-6 h-6 rounded flex items-center justify-center text-xs ${
                            isCorrectOption
                              ? 'bg-[#047857] text-white'
                              : isWrongPick
                              ? 'bg-[#BE123C] text-white'
                              : isSelected
                              ? 'bg-[var(--cta-primary)] text-white'
                              : 'bg-hairline text-ink'
                          }`}>
                            {letter}
                          </span>
                          {displayOpt !== letter && <span>{displayOpt}</span>}
                        </div>
                        {isCorrectOption ? (
                          <CheckCircle2 className="w-4 h-4 text-mint" />
                        ) : isWrongPick ? (
                          <XCircle className="w-4 h-4 text-coral" />
                        ) : isSelected ? (
                          <CheckCircle2 className="w-4 h-4 text-brand" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                );
              })()}

              {feedbackState === 'incorrect' && (
                <div role="alert" className="p-3.5 bg-coral/10 border border-coral/30 rounded-xl space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    {isChoiceMode && selectedIdx !== null && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-coral/15 border border-coral/30 font-mono text-[11px] font-bold text-ink">
                        <XCircle className="w-3.5 h-3.5 text-coral" />{t('lesson.selectedAnswer')}{' '}{getLocalizedQuestionOptions(question, language)[selectedIdx] ?? question.options[selectedIdx]}
                      </span>
                    )}
                    {isChoiceMode && failureFeedback?.correctOption && (() => {
                      const localizedOpts = getLocalizedQuestionOptions(question, language);
                      const cIdx = question.options.indexOf(failureFeedback.correctOption);
                      const displayCorrect = cIdx >= 0 && localizedOpts[cIdx] ? localizedOpts[cIdx] : failureFeedback.correctOption;
                      return (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-mint/15 border border-mint/30 font-mono text-[11px] font-bold text-ink">
                        <CheckCircle2 className="w-3.5 h-3.5 text-mint" />{t('lesson.rightAnswer')}{' '}{displayCorrect}
                      </span>
                      );
                    })()}
                  </div>
                  <div className="text-xs font-medium text-ink leading-relaxed">
                    <LearningText text={failureFeedback?.explanation || t('assessment.incorrect')} />
                  </div>
                </div>
              )}
              {(localSubmitError || submissionError) && (
                <div role="alert" className="p-3 bg-coral/5 border border-coral/25 rounded-xl text-xs font-mono font-bold text-coral">
                  {localSubmitError
                    ? localSubmitError
                    : `${t('assessment.notSaved')} ${submissionError} ${t('assessment.retrySuffix')}`}
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-4 border-t border-hairline flex items-center justify-between">
                <Button variant="ghost" size="md" onClick={onClose} className="font-mono text-xs font-bold text-slatefine">{t('courses.cancel')}</Button>

                <Button
                  variant="primary"
                  size="md"
                  disabled={!canSubmit || isUpdating}
                  isLoading={isUpdating}
                  onClick={handleSubmit}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  className="font-bold uppercase tracking-wider text-xs px-6 py-2.5"
                >{t('assessment.check')}</Button>
              </div>
            </div>
          ) : (
            /* Success & Score Update Screen */
            <div className="fade-up text-center space-y-6 py-4 pt-2">
              <div className="w-16 h-16 rounded-2xl bg-navy text-white flex items-center justify-center mx-auto shadow-lg">
                <CheckCircle2 className="w-8 h-8 text-emerald-300 stroke-[2.5]" />
              </div>

              <div role="status" className="space-y-1">
                <div className="editorial-kicker justify-center text-[var(--status-emerald-fg)] bg-[var(--status-emerald-bg)] border-[var(--status-emerald-border)]">
                  <span>{t('assessment.confirmed')}</span>
                </div>
                <h3 className="font-display text-2xl font-extrabold text-ink mt-1">{t('assessment.reinforced')}</h3>
                <p className="text-xs sm:text-sm text-slatefine max-w-md mx-auto font-sans">{t('assessment.reinforcedDescription')}</p>
              </div>

              {/* Score Transition Banner */}
              <div className="p-6 bg-navy rounded-xl text-white space-y-4 max-w-md mx-auto shadow-xl border border-slate-800">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-slate-300">{t('assessment.mastery')}</span>
                  <span className="font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    +{scoreTransition ? Math.max(0, scoreTransition.newScore - scoreTransition.oldScore) : 0}{t('assessment.growth')}</span>
                </div>

                <div className="flex items-center justify-center gap-6">
                  <div className="text-center font-mono">
                    <span className="text-[10px] text-slate-300 block mb-0.5 uppercase tracking-wider">{t('assessment.previous')}</span>
                    <span className="text-2xl font-bold text-rose-300 line-through">
                      {scoreTransition?.oldScore}%
                    </span>
                  </div>

                  <ArrowRight className="w-5 h-5 text-slate-300" />

                  <div className="text-center font-mono">
                    <span className="text-[10px] text-slate-300 block mb-0.5 uppercase tracking-wider">{t('assessment.new')}</span>
                    <span className="text-3xl font-extrabold text-emerald-300">
                      {scoreTransition?.newScore}%
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between font-mono text-[11px] text-slate-200">
                  <span className="flex items-center gap-1.5 text-amber-300 font-bold">
                    <Award className="w-4 h-4" /> +{scoreTransition?.xpAwarded ?? 0}{t('assessment.xp')}</span>
                  <span className="flex items-center gap-1.5 text-emerald-300 font-bold">{t('assessment.saved')}</span>
                </div>
              </div>

              <p className="rounded-xl border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] px-3.5 py-2 text-xs font-bold text-[var(--status-emerald-fg)] max-w-md mx-auto">
                {t('adaptive.reinforceImpact')}
              </p>

              {isSelfAssessed && question.sampleResponse && (
                <div className="rounded-xl border border-hairline bg-canvas px-4 py-3 text-left text-xs sm:text-sm text-ink max-w-md mx-auto space-y-1">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-dark block">
                    {t('lesson.modelResponse')}
                  </span>
                  <p className="font-semibold">{question.sampleResponse}</p>
                </div>
              )}

              <div className="pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={onSuccess}
                  rightIcon={<ArrowRight className="w-5 h-5" />}
                  className="w-full sm:w-auto px-8 font-bold"
                >{t('courses.continue')}</Button>
              </div>
            </div>
          )}
      </div>
    </Modal>
  );
};
