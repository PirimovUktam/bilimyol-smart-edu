import { useCallback } from 'react';
import { usePreferences, type Language } from '../preferences/preferences';
import { message, type MessageKey } from './messages';
import { formatCount } from './pluralize';
import { updatedUzbekSpelling } from './uzbekAlphabet';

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
