import { useCallback } from 'react';
import { usePreferences, type Language } from '../preferences/preferences';
import { message, type MessageKey } from './messages';
import { formatCount, pluralNoun } from './pluralize';
import { updatedUzbekSpelling } from './uzbekAlphabet';

function ruCorrectAdjective(count: number): string {
  const mod100 = Math.abs(count) % 100;
  const mod10 = Math.abs(count) % 10;
  return mod10 === 1 && mod100 !== 11 ? 'верный' : 'верных';
}

function resolveLocalizedMessage(
  language: Language,
  key: MessageKey,
  values?: Record<string, string | number>,
): string {
  if (values && (language === 'ru' || language === 'en')) {
    if (typeof values.count === 'number') {
      if (key === 'dynamic.lessonCount') return formatCount(language, 'lesson', values.count);
      if (key === 'dynamic.masteredTopics') return formatCount(language, 'topic', values.count);
      if (key === 'dynamic.days') return formatCount(language, 'day', values.count);
      if (key === 'dynamic.courseSummary') {
        const prefix = language === 'ru' ? 'Курс' : 'Course';
        return `${prefix} · ${formatCount(language, 'lesson', values.count)}`;
      }
      if (key === 'path.srsDueCount') return formatCount(language, 'card', values.count);
      if (key === 'lesson.wordCount') return formatCount(language, 'word', values.count);
      if (key === 'profile.devicesDaysAgo') {
        return language === 'ru'
          ? `${formatCount('ru', 'day', values.count)} назад`
          : `${formatCount('en', 'day', values.count)} ago`;
      }
      if (key === 'shell.notificationsNew' && language === 'ru') {
        return formatCount('ru', 'newItem', values.count);
      }
      if (key === 'studyPlan.updated' && typeof values.minutes !== 'undefined') {
        return language === 'ru'
          ? `В плане ${formatCount('ru', 'session', values.count)}. Первое займёт ${values.minutes} мин.`
          : `Your plan has ${formatCount('en', 'session', values.count)}. First session: ${values.minutes} min.`;
      }
      if (key === 'studyPlan.laterSessions' && language === 'en') {
        return `Next ${formatCount('en', 'session', values.count)}`;
      }
      if (key === 'assessment.correctCount') {
        return language === 'ru'
          ? `${pluralNoun('ru', 'answer', values.count)} верно.`
          : `${pluralNoun('en', 'answer', values.count)} correct.`;
      }
    }
    if (
      key === 'progress.accuracySummary' &&
      typeof values.total === 'number' &&
      typeof values.correct === 'number'
    ) {
      return language === 'ru'
        ? `${formatCount('ru', 'answer', values.total)}, из них ${values.correct} ${ruCorrectAdjective(values.correct)}`
        : `${formatCount('en', 'answer', values.total)}, ${values.correct} correct`;
    }
    if (language === 'en') {
      if (key === 'dynamic.lessonCompletion' && typeof values.done === 'number' && typeof values.total === 'number') {
        return `${values.done} / ${formatCount('en', 'lesson', values.total)} completed`;
      }
      if (key === 'dynamic.activitySummary' && typeof values.days === 'number' && typeof values.minutes === 'number') {
        return `${values.minutes} min over the last ${formatCount('en', 'day', values.days)}`;
      }
    }
  }
  const formatted = format(message(language, key), values);
  return language === 'uz' ? updatedUzbekSpelling(formatted) : formatted;
}

export function translate(key: MessageKey, values?: Record<string, string | number>) {
  const language = usePreferences.getState().language;
  return resolveLocalizedMessage(language, key, values);
}
function format(text: string, values?: Record<string, string | number>) {
  return values ? text.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder)) : text;
}
export function useTranslation() {
  const language = usePreferences((state) => state.language);
  const t = useCallback(
    (key: MessageKey, values?: Record<string, string | number>) =>
      resolveLocalizedMessage(language, key, values),
    [language],
  );
  return { language, t };
}
