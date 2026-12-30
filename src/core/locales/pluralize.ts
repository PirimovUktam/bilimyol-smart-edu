import type { Language } from '../preferences/preferences';

export type PluralUnit =
  | 'lesson'
  | 'topic'
  | 'day'
  | 'minute'
  | 'minuteAgo'
  | 'hour'
  | 'session'
  | 'card'
  | 'word'
  | 'answer'
  | 'newItem';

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
    minuteAgo: { one: 'daqiqa', other: 'daqiqa' },
    hour: { one: 'soat', other: 'soat' },
    session: { one: 'ta maşğulot', other: 'ta maşğulot' },
    card: { one: 'ta kartoçka', other: 'ta kartoçka' },
    word: { one: 'söz', other: 'söz' },
    answer: { one: 'javob', other: 'javob' },
    newItem: { one: 'yangi', other: 'yangi' },
  },
  ru: {
    lesson: { one: 'урок', few: 'урока', many: 'уроков', other: 'уроков' },
    topic: { one: 'тема', few: 'темы', many: 'тем', other: 'тем' },
    day: { one: 'день', few: 'дня', many: 'дней', other: 'дней' },
    minute: { one: 'минута', few: 'минуты', many: 'минут', other: 'минут' },
    minuteAgo: { one: 'минуту', few: 'минуты', many: 'минут', other: 'минут' },
    hour: { one: 'час', few: 'часа', many: 'часов', other: 'часов' },
    session: { one: 'занятие', few: 'занятия', many: 'занятий', other: 'занятий' },
    card: { one: 'карточка', few: 'карточки', many: 'карточек', other: 'карточек' },
    word: { one: 'слово', few: 'слова', many: 'слов', other: 'слов' },
    answer: { one: 'ответ', few: 'ответа', many: 'ответов', other: 'ответов' },
    newItem: { one: 'новое', few: 'новых', many: 'новых', other: 'новых' },
  },
  en: {
    lesson: { one: 'lesson', other: 'lessons' },
    topic: { one: 'topic', other: 'topics' },
    day: { one: 'day', other: 'days' },
    minute: { one: 'min', other: 'min' },
    minuteAgo: { one: 'minute', other: 'minutes' },
    hour: { one: 'hour', other: 'hours' },
    session: { one: 'session', other: 'sessions' },
    card: { one: 'card', other: 'cards' },
    word: { one: 'word', other: 'words' },
    answer: { one: 'answer', other: 'answers' },
    newItem: { one: 'new', other: 'new' },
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
