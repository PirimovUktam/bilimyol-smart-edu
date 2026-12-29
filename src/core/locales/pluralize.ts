import type { Language } from '../preferences/preferences';

export type PluralUnit = 'lesson' | 'topic' | 'day' | 'minute';

interface PluralForms {
  one: string;
  few?: string;
  many?: string;
  other: string;
}

const FORMS: Record<Language, Record<PluralUnit, PluralForms>> = {
  uz: {
    lesson: { one: 'dars', other: 'dars' },
    topic: { one: 'ta mavzu', other: 'ta mavzu' },
    day: { one: 'kun', other: 'kun' },
    minute: { one: 'daqiqa', other: 'daqiqa' },
  },
  ru: {
    lesson: { one: 'урок', few: 'урока', many: 'уроков', other: 'уроков' },
    topic: { one: 'тема', few: 'темы', many: 'тем', other: 'тем' },
    day: { one: 'день', few: 'дня', many: 'дней', other: 'дней' },
    minute: { one: 'минута', few: 'минуты', many: 'минут', other: 'минут' },
  },
  en: {
    lesson: { one: 'lesson', other: 'lessons' },
    topic: { one: 'topic', other: 'topics' },
    day: { one: 'day', other: 'days' },
    minute: { one: 'min', other: 'min' },
  },
};

const pluralRulesCache = new Map<Language, Intl.PluralRules>();

function getPluralRules(language: Language): Intl.PluralRules {
  let rules = pluralRulesCache.get(language);
  if (!rules) {
    rules = new Intl.PluralRules(language);
    pluralRulesCache.set(language, rules);
  }
  return rules;
}

export function pluralNoun(language: Language, unit: PluralUnit, count: number): string {
  const safeCount = Number.isFinite(count) ? Math.abs(count) : 0;
  const category = getPluralRules(language).select(safeCount);
  const forms = FORMS[language]?.[unit] ?? FORMS.uz[unit];
  if (category === 'one') return forms.one;
  if (category === 'few' && forms.few) return forms.few;
  if (category === 'many' && forms.many) return forms.many;
  return forms.other;
}

export function formatCount(language: Language, unit: PluralUnit, count: number): string {
  return `${count} ${pluralNoun(language, unit, count)}`;
}
