import { create } from 'zustand';
import { loadEnglish, loadRussian } from '../locales/messages';

export type Theme = 'light' | 'dark';
export type Language = 'uz' | 'ru' | 'en';
export type ContentLanguage = 'uz' | 'ru';
export const preferenceKeys = { theme: 'bilimyol.theme', language: 'bilimyol.language' } as const;

export function toContentLanguage(language: Language): ContentLanguage {
  return language === 'ru' ? 'ru' : 'uz';
}

export function readPreference<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = globalThis.localStorage?.getItem(key);
    return allowed.includes(value as T) ? value as T : fallback;
  } catch { return fallback; }
}

function save(key: string, value: string) {
  try { globalThis.localStorage?.setItem(key, value); } catch { /* In-memory preference still works. */ }
}

let languageSelection = 0;

export const usePreferences = create<{
  theme: Theme;
  language: Language;
  setTheme: (theme: Theme) => void;
  setLanguage: (language: Language, persist?: boolean) => Promise<void>;
}>((set) => ({
  theme: readPreference(preferenceKeys.theme, ['light', 'dark'], 'light'),
  language: readPreference(preferenceKeys.language, ['uz', 'ru', 'en'], 'uz'),
  setTheme: (theme) => { save(preferenceKeys.theme, theme); set({ theme }); },
  setLanguage: async (language, persist = true) => {
    const selection = ++languageSelection;
    if (language === 'ru') await loadRussian();
    else if (language === 'en') await loadEnglish();
    if (selection !== languageSelection) return;
    if (persist) save(preferenceKeys.language, language);
    set({ language });
  },
}));

const DOCUMENT_TITLES: Record<Language, string> = {
  uz: 'BilimYöl Smart Edu — Şaxsiylaştirilgan Ta’lim Platformasi',
  ru: 'BilimYöl Smart Edu — Персонализированная образовательная платформа',
  en: 'BilimYöl Smart Edu — Personalized Learning Platform',
};

export function syncPreferenceDocument(theme: Theme, language: Language) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.lang = language;
  document.documentElement.style.colorScheme = theme;
  document.title = DOCUMENT_TITLES[language];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151521' : '#F6F7F9');
}
