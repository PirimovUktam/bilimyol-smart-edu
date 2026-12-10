import { translate as t } from '@/core/locales/useTranslation';
import { useTranslation } from '@/core/locales/useTranslation';
import React, { useEffect, useRef, useState } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { Sparkles, AlertCircle, RefreshCw, ArrowLeft, Loader2, Target, Lightbulb, Zap } from 'lucide-react';
import { Card } from '@/presentation/components/Card';
import { Button } from '@/presentation/components/Button';

interface AILessonGeneratingCardProps {
  topic?: string;
  courseTitle?: string;
  error?: string | null;
  onRetry?: () => void;
  onCancel?: () => void;
  onTimeout?: () => void;
  timeoutMs?: number;
}

export const AILessonGeneratingCard: React.FC<AILessonGeneratingCardProps> = ({
  topic = t('lesson.topic'),
  courseTitle = t('admin.subject'),
  error,
  onRetry,
  onCancel,
  onTimeout,
  timeoutMs = 25000,
}) => {
  const { t } = useTranslation();
  const [isTimedOut, setIsTimedOut] = useState(false);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  useEffect(() => {
    if (error) {
      setIsTimedOut(false);
      return;
    }

    setIsTimedOut(false);
    const timer = setTimeout(() => {
      setIsTimedOut(true);
      onTimeoutRef.current?.();
    }, timeoutMs);

    return () => clearTimeout(timer);
  }, [error, timeoutMs]);

  const hasError = Boolean(error || isTimedOut);
  const displayErrorMessage =
    error ||
    t('lesson.timeout');

  const handleRetry = () => {
    setIsTimedOut(false);
    if (onRetry) {
      onRetry();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="max-w-md w-full"
      >
        <Card className="p-6 sm:p-8 shadow-2xl border-hairline/90 bg-paper relative overflow-hidden space-y-6">
          {/* Subtle gradient accent header */}
          <div
            className={`absolute top-0 left-0 right-0 h-1.5 ${
              hasError
                ? 'bg-coral'
                : 'bg-gradient-to-r from-blue-600 via-brand to-path'
            }`}
          />

          {hasError ? (
            /* Error & Timeout State */
            <div className="space-y-6 text-center pt-2">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-coral/5 text-coral border border-coral/25 flex items-center justify-center shadow-lg shadow-rose-500/10">
                <AlertCircle className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-black text-ink tracking-tight">{t('lesson.openFailed')}</h2>
                <p className="text-xs font-semibold text-slatefine">
                  {courseTitle} • <span className="text-ink">{topic}</span>
                </p>
                <div className="p-3.5 rounded-2xl bg-[var(--status-rose-bg)] border border-[var(--status-rose-border)] text-[var(--status-rose-fg)] text-xs font-medium text-left leading-relaxed">
                  {displayErrorMessage}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                {onRetry && (
                  <Button
                    variant="primary"
                    onClick={handleRetry}
                    leftIcon={<RefreshCw className="w-4 h-4" />}
                    className="flex-1 font-bold justify-center"
                  >{t('courses.retry')}</Button>
                )}
                {onCancel && (
                  <Button
                    variant="outline"
                    onClick={onCancel}
                    leftIcon={<ArrowLeft className="w-4 h-4" />}
                    className="flex-1 font-bold justify-center"
                  >{t('courses.back')}</Button>
                )}
              </div>
            </div>
          ) : (
            /* Indeterminate Real Loading State (Never stuck at fake 85%) */
            <div className="space-y-6">
              {/* Top Robot / AI Sparkle Icon */}
              <div className="text-center space-y-3 pt-2">
                <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-tr from-blue-600 via-brand to-path text-white flex items-center justify-center shadow-xl shadow-blue-500/25 relative">
                  <Sparkles className="w-8 h-8 animate-pulse text-amber-200" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-ink tracking-tight">{t('lesson.generating')}</h2>
                  <p className="text-xs font-semibold text-slatefine mt-1">
                    {courseTitle} • <span className="text-brand font-bold">{topic}</span>
                  </p>
                </div>
              </div>

              {/* Indeterminate Animated Progress Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slatefine">
                  <span className="flex items-center gap-1.5 text-brand">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />{t('lesson.analyzing')}</span>
                  <span className="text-slatefine font-semibold text-[11px]">{t('lesson.wait')}</span>
                </div>
                <div className="h-2.5 w-full bg-sand rounded-full overflow-hidden relative">
                  <motion.div
                    className="absolute top-0 bottom-0 left-0 w-1/3 will-change-transform bg-gradient-to-r from-blue-600 via-brand to-path rounded-full"
                    animate={{
                      x: ['-105%', '305%'],
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.6,
                      ease: 'easeInOut',
                    }}
                  />
                </div>
                <p className="text-[11px] text-slatefine text-center italic pt-1">{t('lesson.generatingDescription')}</p>
              </div>

              {/* Pedagogical Feature Pills */}
              <div className="pt-4 border-t border-hairline grid grid-cols-1 gap-2 text-xs font-semibold text-ink">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-mint shrink-0" />
                  <span>{t('lesson.matched')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber shrink-0" />
                  <span>{t('lesson.examples')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-brand shrink-0" />
                  <span>{t('lesson.finalQuiz')}</span>
                </div>
              </div>

              {/* Cancel button so user is never trapped */}
              {onCancel && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="text-xs text-slatefine hover:text-ink font-semibold transition-colors cursor-pointer"
                  >{t('lesson.cancelWait')}</button>
                </div>
              )}
            </div>
          )}
        </Card>
      </motion.div>
    </div>
    </MotionConfig>
  );
};
