import type { Course } from '@/domain/entities/Course';
import type { Language } from '@/core/preferences/preferences';
import type { MessageKey } from './messages';

type TranslateFn = (key: MessageKey, values?: Record<string, string | number>) => string;

const PLACEHOLDER_FIRST_NAMES = new Set(['foydalanuvchi', 'foydalanuvçi', '']);

export function formatLearnerDisplayName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  fallback: string,
): string {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();
  if (!last && PLACEHOLDER_FIRST_NAMES.has(first.toLowerCase())) {
    return fallback;
  }
  return [first, last].filter(Boolean).join(' ') || fallback;
}

const SKILL_NAME_BY_ID: Record<string, { ru: string; en: string }> = {
  skill_math_algebra: { ru: 'Основы алгебры', en: 'Algebra basics' },
  skill_math_equations: { ru: 'Уравнения', en: 'Equations' },
  skill_math_functions: { ru: 'Функции', en: 'Functions' },
  skill_math_graphs: { ru: 'Графики', en: 'Graphs' },
  skill_math_numbers: { ru: 'Числа и разряды', en: 'Numbers & place value' },
  skill_math_addition: { ru: 'Сложение и вычитание', en: 'Addition & subtraction' },
  skill_math_multiplication: { ru: 'Умножение и деление', en: 'Multiplication & division' },
  skill_math_fractions: { ru: 'Дроби', en: 'Fractions' },
  skill_math_percent: { ru: 'Проценты', en: 'Percentages' },
  skill_math_ratio: { ru: 'Отношения и пропорции', en: 'Ratios & proportions' },
  skill_math_powers: { ru: 'Степени', en: 'Exponents' },
  skill_math_roots: { ru: 'Квадратный корень', en: 'Square roots' },
  skill_math_probability: { ru: 'Вероятность и статистика', en: 'Probability & statistics' },
  skill_math_geometry: { ru: 'Геометрия', en: 'Geometry' },
  skill_math_trigonometry: { ru: 'Тригонометрия', en: 'Trigonometry' },
  skill_math_analysis: { ru: 'Математический анализ', en: 'Calculus basics' },
  skill_eng_vocab: { ru: 'Словарный запас', en: 'Vocabulary' },
  skill_eng_grammar: { ru: 'Грамматика', en: 'Grammar' },
  skill_eng_listening: { ru: 'Аудирование', en: 'Listening' },
  skill_eng_reading: { ru: 'Чтение', en: 'Reading' },
  skill_logic_puzzles: { ru: 'Логические задачи', en: 'Logic puzzles' },
  skill_logic_patterns: { ru: 'Закономерности и последовательности', en: 'Patterns & sequences' },
  phys_m01: { ru: 'Основы физики', en: 'Physics basics' },
  phys_m02: { ru: 'Механика', en: 'Mechanics' },
  phys_m03: { ru: 'Молекулярная физика и термодинамика', en: 'Thermodynamics' },
  phys_m04: { ru: 'Электричество и магнетизм', en: 'Electricity & magnetism' },
  phys_m05: { ru: 'Колебания и волны', en: 'Oscillations & waves' },
  phys_m06: { ru: 'Оптика', en: 'Optics' },
  phys_m07: { ru: 'Теория относительности', en: 'Relativity' },
  phys_m08: { ru: 'Квантовая и ядерная физика', en: 'Quantum & nuclear physics' },
};

export function getLocalizedSkillName(
  skill: { id: string; name: string } | null | undefined,
  language: Language,
): string {
  if (!skill) return '';
  if (language === 'uz') return skill.name;
  return SKILL_NAME_BY_ID[skill.id]?.[language] ?? skill.name;
}

interface CourseLocaleKeys {
  titleKey: MessageKey;
  descriptionKey: MessageKey;
  categoryKey: MessageKey;
}

const COURSE_KEYS_BY_ID: Record<string, CourseLocaleKeys> = {
  course_math_01: {
    titleKey: 'courses.titleMath',
    descriptionKey: 'courses.descMath',
    categoryKey: 'courses.science',
  },
  course_eng_01: {
    titleKey: 'courses.titleEnglish',
    descriptionKey: 'courses.descEnglish',
    categoryKey: 'courses.foreign',
  },
  course_computer_literacy_01: {
    titleKey: 'courses.titleComputerLiteracy',
    descriptionKey: 'courses.descComputerLiteracy',
    categoryKey: 'courses.digitalSkills',
  },
  course_logic: {
    titleKey: 'courses.titleLogic',
    descriptionKey: 'courses.descLogic',
    categoryKey: 'shell.thinking',
  },
  course_physics_01: {
    titleKey: 'courses.titlePhysics',
    descriptionKey: 'courses.descPhysics',
    categoryKey: 'courses.science',
  },
  course_turkish_01: {
    titleKey: 'courses.titleTurkish',
    descriptionKey: 'courses.descTurkish',
    categoryKey: 'courses.foreign',
  },
};

const COURSE_KEYS_BY_SUBJECT: Partial<Record<Course['subject'], CourseLocaleKeys>> = {
  mathematics: COURSE_KEYS_BY_ID.course_math_01,
  english: COURSE_KEYS_BY_ID.course_eng_01,
  it: COURSE_KEYS_BY_ID.course_computer_literacy_01,
  logic: COURSE_KEYS_BY_ID.course_logic,
  physics: COURSE_KEYS_BY_ID.course_physics_01,
  turkish: COURSE_KEYS_BY_ID.course_turkish_01,
};

function resolveCourseKeys(
  course: Pick<Course, 'id' | 'subject'> | null | undefined,
): CourseLocaleKeys | undefined {
  if (!course) return undefined;
  return COURSE_KEYS_BY_ID[course.id] ?? COURSE_KEYS_BY_SUBJECT[course.subject];
}

export function getLocalizedCourseTitle(
  course: Pick<Course, 'id' | 'subject' | 'title'> | null | undefined,
  t: TranslateFn,
): string {
  if (!course) return '';
  const keys = resolveCourseKeys(course);
  return keys ? t(keys.titleKey) : course.title;
}

export function getLocalizedCourseDescription(
  course: Pick<Course, 'id' | 'subject' | 'description'> | null | undefined,
  t: TranslateFn,
): string {
  if (!course) return '';
  const keys = resolveCourseKeys(course);
  return keys ? t(keys.descriptionKey) : course.description;
}

export function getLocalizedCourseCategory(
  course: Pick<Course, 'id' | 'subject'> | null | undefined,
  t: TranslateFn,
): string {
  const keys = resolveCourseKeys(course);
  return t(keys ? keys.categoryKey : 'courses.general');
}
