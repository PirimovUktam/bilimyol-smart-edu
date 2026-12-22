import { useCallback } from 'react';
import { usePreferences } from '../preferences/preferences';
import { message, type MessageKey } from './messages';
import { updatedUzbekSpelling } from './uzbekAlphabet';

export function translate(key: MessageKey, values?: Record<string, string | number>) {
  const language = usePreferences.getState().language;
  const formatted = format(message(language, key), values);
  return language === 'uz' ? updatedUzbekSpelling(formatted) : formatted;
}
function format(text: string, values?: Record<string, string | number>) {
  return values ? text.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder)) : text;
}
export function useTranslation() {
  const language = usePreferences((state) => state.language);
  const t = useCallback(
    (key: MessageKey, values?: Record<string, string | number>) => {
      const formatted = format(message(language, key), values);
      return language === 'uz' ? updatedUzbekSpelling(formatted) : formatted;
    },
    [language],
  );
  return { language, t };
}
