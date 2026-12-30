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
  phys_m03: { ru: 'Молекулярная физика и термодинамика', en: 'Molecular physics & thermodynamics' },
  phys_m04: { ru: 'Электричество и магнетизм', en: 'Electricity & magnetism' },
  phys_m05: { ru: 'Колебания и волны', en: 'Oscillations & waves' },
  phys_m06: { ru: 'Оптика', en: 'Optics' },
  phys_m07: { ru: 'Специальная теория относительности', en: 'Special relativity' },
  phys_m08: { ru: 'Квантовая и ядерная физика', en: 'Quantum & nuclear physics' },
  skill_phys_01: { ru: 'Основы физики: единицы СИ, векторы и графики', en: 'Physics basics: SI units, vectors & graphs' },
  skill_phys_02: { ru: 'Механика: кинематика, динамика, законы сохранения и гравитация', en: 'Mechanics: kinematics, dynamics, conservation laws & gravity' },
  skill_phys_03: { ru: 'Молекулярная физика и термодинамика', en: 'Molecular physics & thermodynamics' },
  skill_phys_04: { ru: 'Электричество и магнетизм', en: 'Electricity & magnetism' },
  skill_phys_05: { ru: 'Колебания и волны', en: 'Oscillations & waves' },
  skill_phys_06: { ru: 'Оптика: отражение, преломление, линзы и волновая оптика', en: 'Optics: reflection, refraction, lenses & wave optics' },
  skill_phys_07: { ru: 'Основы специальной теории относительности', en: 'Foundations of special relativity' },
  skill_phys_08: { ru: 'Квантовая и ядерная физика', en: 'Quantum & nuclear physics' },
  skill_computer_00: { ru: 'Первый шаг к компьютерной грамотности', en: 'First step into computer literacy' },
  skill_computer_01: { ru: 'Устройство компьютера и его функции', en: 'Computer hardware & components' },
  skill_computer_02: { ru: 'Использование мыши и клавиатуры', en: 'Using mouse & keyboard' },
  skill_computer_03: { ru: 'Операционная система Windows 11', en: 'Windows 11 operating system' },
  skill_computer_04: { ru: 'Работа с файлами и папками', en: 'Working with files & folders' },
  skill_computer_05: { ru: 'Работа с программами и приложениями', en: 'Working with apps & programs' },
  skill_computer_06: { ru: 'Использование интернета и браузера', en: 'Internet & web browsers' },
  skill_computer_07: { ru: 'Электронная почта и онлайн-общение', en: 'Email & online communication' },
  skill_computer_08: { ru: 'Работа с офисными программами', en: 'Office productivity tools' },
  skill_computer_09: { ru: 'Компьютерная безопасность и цифровая грамотность', en: 'Cybersecurity & digital literacy' },
  skill_computer_10: { ru: 'Решение неполадок и итоговый проект', en: 'Troubleshooting & final project' },
  skill_tr_speaking: { ru: 'Говорение и живой диалог', en: 'Speaking & live dialogue' },
  skill_tr_listening: { ru: 'Аудирование и произношение', en: 'Listening & pronunciation' },
  skill_tr_vocab: { ru: 'Визуальный словарь и ложные друзья', en: 'Visual vocabulary & false friends' },
  skill_tr_grammar: { ru: 'Интерактивная грамматика и аффиксы', en: 'Interactive grammar & suffixes' },
  skill_tr_reading: { ru: 'Чтение и анализ текста', en: 'Reading & text analysis' },
  skill_tr_writing: { ru: 'Письмо и академический TYS', en: 'Writing & TYS academic expression' },
};

const MODULE_TITLE_EN_BY_ID: Record<string, string> = {
  phys_m01: 'Physics basics: SI units, math foundations, vectors & graphs',
  phys_m02: 'Mechanics: kinematics, dynamics, conservation laws, statics, gravity & fluids',
  phys_m03: 'Molecular physics, states of matter & thermodynamics',
  phys_m04: 'Electricity & magnetism: electrostatics, circuits, induction & AC',
  phys_m05: 'Oscillations & waves',
  phys_m06: 'Optics: reflection, refraction, mirrors, lenses & wave optics',
  phys_m07: 'Foundations of special relativity',
  phys_m08: 'Quantum physics, atoms, nuclear reactions & fusion energy',
  computer_m00: 'First step into computer literacy',
  computer_m01: 'Computer hardware & components',
  computer_m02: 'Using mouse & keyboard',
  computer_m03: 'Windows 11 operating system',
  computer_m04: 'Working with files & folders',
  computer_m05: 'Working with apps & programs',
  computer_m06: 'Internet & web browsers',
  computer_m07: 'Email & online communication',
  computer_m08: 'Office productivity tools',
  computer_m09: 'Cybersecurity & digital literacy',
  computer_m10: 'Troubleshooting & final project',
  tr_a1: 'A1 · First Steps & Everyday Greetings',
  tr_a1_b: 'A1.2 · Personal Info, Imperatives, Possessives & Getting Around',
  tr_a1_c: 'A1.3 · Daily Routine, Shopping, Home, Instrumental Suffix & Free Time',
  tr_a2: 'A2 · City Life, Past & Future Tenses',
  tr_a2_b: 'A2.2 · Ability (-(y)abil-), Past Copula (idi/imiş), Vowel Drop & Services',
  tr_a2_c: 'A2.3 · Indefinite Pronouns, Postpositions, Verb Government & Travel Practice',
  tr_b1: 'B1 · Independent Communication, Conjunctions & Workplace Turkish',
  tr_b1_b: 'B1.2 · Participles, Converbs, Verb Voices & Reported Speech',
  tr_b1_c: 'B1.3 · Compound Tenses (Hikâye/Rivayet), Conditionals, Culture & Career',
  tr_b1_d: 'B1.4 · Job Market, Podcasts, Comparative Reading & B1 Synthesis',
  tr_b2: 'B2 · Complex Syntax, Verb Voices & Professional Discourse',
  tr_b2_b: 'B2.2 · Complex Voices, Epistemic Modality, Economics & Formal Correspondence',
  tr_b2_c: 'B2.3 · Media Discourse, Panel Discussions, Science & Argumentative Essays',
  tr_b2_d: 'B2.4 · Law, Psychology, Graph Analysis, Presentations & B2→C1 Bridge',
  tr_c1: 'C1 · Academic Turkish, Idioms, Formal Register & Analytical Essays',
  tr_c1_b: 'C1.2 · Academic Syntax, Nominalization, Research Articles & TDK Spelling',
  tr_c1_c: 'C1.3 · Legal & Administrative Style, Macroeconomics, Diplomacy & Journalism',
  tr_c1_d: 'C1.4 · Inversion, Essays, Proverbs, Impromptu Speaking & Complex Predicates',
  tr_c1_e: 'C1.5 · Domain Academic Lexicon, Diplomacy, Appeals & C1 Final Synthesis',
  tr_c2: 'C2 · Stylistic Mastery, Literary Turkish & Formal Negotiation',
  tr_c2_b: 'C2.2 · Literary Prose, Pragmatics, Irony, Periodic Syntax & Rhetoric',
  tr_c2_c: 'C2.3 · Philosophy, Constitutional Law, Academic Papers & Scholarly Translation',
  tr_c2_d: 'C2.4 · Sociolinguistics, Historiography, Phraseology & Cultural Mediation',
  tr_c2_e: 'C2.5 · Advanced Lexical Mastery, Scholarly Synthesis & C2 Capstone',
  tr_tys: 'TYS B2–C1 · Exam Strategy & 4-Skill Preparation',
  tr_tys_b: 'TYS Practice Pack #2 · Graph Analysis, Multi-Speaker Listening & Full Mock #2',
  tr_tys_c: 'TYS Practice Pack #3 · C1 Essay, Error Clinic & Full Mock #3',
  mod_eng_a1_m1: 'Module 1: Introductions & greetings',
  mod_eng_a1_m2: 'Module 2: “To be” & Present Simple',
  mod_eng_a1_m3: 'Module 3: Home, prepositions of place & time',
  mod_eng_a1_m4: 'Module 4: Reading, writing & A1 review',
  mod_eng_a2_m1: 'Module 1: Transport & getting around town',
  mod_eng_a2_m2: 'Module 2: Shopping, prices & comparisons',
  mod_eng_a2_m3: 'Module 3: Invitations, past events & plans',
  mod_eng_a2_m4: 'Module 4: Short notices & meeting messages',
  mod_eng_b1_m1: 'Module 1: Travel & everyday experiences',
  mod_eng_b1_m2: 'Module 2: Study, work & solving problems',
  mod_eng_b1_m3: 'Module 3: Coherent storytelling & narration',
  mod_eng_b1_m4: 'Module 4: Discussion, advice & next steps',
  mod_eng_b2_m1: 'Module 1: Interviews & professional conversations',
  mod_eng_b2_m2: 'Module 2: Debate, arguments & counterarguments',
  mod_eng_b2_m3: 'Module 3: Comparing two sources & analysis',
  mod_eng_b2_m4: 'Module 4: Formal & informal writing styles',
  mod_eng_c1_m1: 'Module 1: Academic seminars & implicit stance',
  mod_eng_c1_m2: 'Module 2: Project proposals & source synthesis',
  mod_eng_c1_m3: 'Module 3: Adapting complex discourse for an audience',
  mod_eng_c2_m1: 'Module 1: Negotiation & subtle shades of meaning',
  mod_eng_c2_m2: 'Module 2: Irony, style & professional editing',
  mod_eng_c2_m3: 'Module 3: Accurately reframing opposing viewpoints',
};

const MODULE_TITLE_RU_BY_ID: Record<string, string> = {
  phys_m01: 'Основы физики: единицы СИ, математическая база, векторы и графики',
  phys_m02: 'Механика: кинематика, динамика, законы сохранения, статика, гравитация и жидкости',
  phys_m03: 'Молекулярная физика, свойства веществ и термодинамика',
  phys_m04: 'Электричество и магнетизм: электростатика, цепи, индукция и переменный ток',
  phys_m05: 'Колебания и волны',
  phys_m06: 'Оптика: отражение, преломление, зеркала, линзы и волновая оптика',
  phys_m07: 'Основы специальной теории относительности',
  phys_m08: 'Квантовая физика, атом, ядерные реакции и термоядерная энергетика',
};

const CEFR_LEVEL_TITLE_EN: Record<string, string> = {
  A1: 'Elementary',
  A2: 'Pre-Intermediate',
  B1: 'Intermediate',
  B2: 'Upper-Intermediate',
  C1: 'Advanced',
  C2: 'Proficiency',
};

export function getLocalizedModuleTitle(
  moduleId: string | null | undefined,
  moduleTitle: string | null | undefined,
  moduleTitleRu: string | null | undefined,
  language: Language,
): string {
  if (language === 'ru') {
    if (moduleTitleRu?.trim()) return moduleTitleRu;
    if (moduleId && MODULE_TITLE_RU_BY_ID[moduleId]) return MODULE_TITLE_RU_BY_ID[moduleId];
    return moduleTitle ?? '';
  }
  if (language === 'en') {
    if (moduleId && MODULE_TITLE_EN_BY_ID[moduleId]) return MODULE_TITLE_EN_BY_ID[moduleId];
    return moduleTitle ?? '';
  }
  return moduleTitle ?? '';
}

export function getLocalizedCefrLevelTitle(
  cefrLevel: string,
  titleUz: string,
  titleRu: string,
  language: Language,
): string {
  if (language === 'en' && CEFR_LEVEL_TITLE_EN[cefrLevel]) {
    return CEFR_LEVEL_TITLE_EN[cefrLevel];
  }
  const raw = language === 'ru' ? titleRu : titleUz;
  return raw.replace(new RegExp(`^${cefrLevel}\\s*[—-]\\s*`), '');
}

const SKILL_DESCRIPTION_BY_ID: Record<string, { ru: string; en: string }> = {
  skill_math_algebra: {
    ru: 'Формулы сокращённого умножения, многочлены и алгебраические выражения.',
    en: 'Algebraic expressions, polynomials, and short multiplication formulas.',
  },
  skill_math_equations: {
    ru: 'Правила решения линейных и квадратных уравнений и систем.',
    en: 'Rules for solving linear and quadratic equations and systems.',
  },
  skill_math_functions: {
    ru: 'Понятие функции, нахождение аргумента и значения.',
    en: 'Function concepts, inputs, outputs, and key properties.',
  },
  skill_math_graphs: {
    ru: 'Построение и чтение графиков функций на координатной плоскости.',
    en: 'Plotting and reading function graphs on the coordinate plane.',
  },
  skill_math_numbers: {
    ru: 'Счёт, разрядность, натуральные и десятичные числа.',
    en: 'Counting, place value, natural numbers, and decimals.',
  },
  skill_math_addition: {
    ru: 'Сложение и вычитание чисел с проверкой обратным действием.',
    en: 'Addition and subtraction with inverse-operation checks.',
  },
  skill_math_multiplication: {
    ru: 'Умножение, деление и порядок арифметических действий.',
    en: 'Multiplication, division, and order of operations.',
  },
  skill_math_fractions: {
    ru: 'Обыкновенные и десятичные дроби и действия с ними.',
    en: 'Fractions, equivalent forms, and operations.',
  },
  skill_math_percent: {
    ru: 'Проценты, доли и практические задачи на проценты.',
    en: 'Percentages, ratios of 100, and real-world percent problems.',
  },
  skill_math_ratio: {
    ru: 'Отношения, пропорции и масштаб в задачах.',
    en: 'Ratios, proportions, and scale modeling.',
  },
  skill_math_powers: {
    ru: 'Степени с натуральным показателем и свойства степеней.',
    en: 'Exponents and rules for multiplying and dividing powers.',
  },
  skill_math_roots: {
    ru: 'Квадратные корни и преобразование выражений с корнями.',
    en: 'Square roots and simplifying radical expressions.',
  },
  skill_math_probability: {
    ru: 'Комбинаторика, вероятность событий и основы статистики.',
    en: 'Combinatorics, probability rules, and introductory statistics.',
  },
  skill_math_geometry: {
    ru: 'Углы, треугольники, теорема Пифагора, четырёхугольники и окружность.',
    en: 'Angles, triangles, Pythagoras, quadrilaterals, and circles.',
  },
  skill_math_trigonometry: {
    ru: 'Тригонометрические отношения, тождества, графики и уравнения.',
    en: 'Trigonometric ratios, identities, graphs, and equations.',
  },
  skill_math_analysis: {
    ru: 'Производная, касательная, экстремумы и понятие интеграла.',
    en: 'Derivatives, tangent lines, extrema, and introductory integrals.',
  },
  skill_eng_vocab: {
    ru: 'Повседневная и академическая лексика английского языка.',
    en: 'Everyday and academic English vocabulary practice.',
  },
  skill_eng_grammar: {
    ru: 'Грамматические конструкции, времена и построение предложений.',
    en: 'English grammar structures, tenses, and sentence building.',
  },
  skill_eng_listening: {
    ru: 'Аудиодиалоги, понимание на слух и ключевые фразы.',
    en: 'Audio dialogues, listening comprehension, and key expressions.',
  },
  skill_eng_reading: {
    ru: 'Чтение текстов, анализ смысла и работа с контекстом.',
    en: 'Reading comprehension, inference, and context analysis.',
  },
  skill_logic_puzzles: {
    ru: 'Высказывания, истинность, отрицание и дедуктивные задачи.',
    en: 'Statements, truth values, negation, and deductive puzzles.',
  },
  skill_logic_patterns: {
    ru: 'Числовые и визуальные закономерности, ряды и алгоритмы.',
    en: 'Number and visual patterns, sequences, and structured reasoning.',
  },
  phys_m01: {
    ru: 'Физические величины, единицы СИ, векторы и графики.',
    en: 'Physical quantities, SI units, vectors, and motion graphs.',
  },
  phys_m02: {
    ru: 'Кинематика, законы Ньютона, законы сохранения и гравитация.',
    en: 'Kinematics, Newton’s laws, conservation laws, and gravity.',
  },
  phys_m03: {
    ru: 'Молекулярно-кинетическая теория и законы термодинамики.',
    en: 'Molecular kinetic theory and laws of thermodynamics.',
  },
  phys_m04: {
    ru: 'Электростатика, электрические цепи и электромагнитная индукция.',
    en: 'Electrostatics, electric circuits, and electromagnetic induction.',
  },
  phys_m05: {
    ru: 'Механические и электромагнитные колебания и волны.',
    en: 'Mechanical and electromagnetic oscillations and waves.',
  },
  phys_m06: {
    ru: 'Отражение, преломление, линзы и волновая оптика.',
    en: 'Reflection, refraction, lenses, and wave optics.',
  },
  phys_m07: {
    ru: 'Постулаты Эйнштейна и основы специальной теории относительности.',
    en: 'Einstein’s postulates and foundations of special relativity.',
  },
  phys_m08: {
    ru: 'Квантовая физика, строение атома и ядерные реакции.',
    en: 'Quantum physics, atomic models, and nuclear reactions.',
  },
  skill_phys_01: {
    ru: 'Физические величины, единицы СИ, векторы и графики.',
    en: 'Physical quantities, SI units, vectors, and motion graphs.',
  },
  skill_phys_02: {
    ru: 'Кинематика, динамика, законы сохранения и гравитация.',
    en: 'Kinematics, dynamics, conservation laws, and gravity.',
  },
  skill_phys_03: {
    ru: 'Молекулярная физика, состояния вещества и термодинамика.',
    en: 'Molecular physics, states of matter, and thermodynamics.',
  },
  skill_phys_04: {
    ru: 'Электростатика, цепи постоянного тока и магнетизм.',
    en: 'Electrostatics, circuits, and electromagnetism.',
  },
  skill_phys_05: {
    ru: 'Гармонические колебания, маятники и волновые явления.',
    en: 'Harmonic oscillations, pendulums, and wave phenomena.',
  },
  skill_phys_06: {
    ru: 'Законы геометрической и волновой оптики.',
    en: 'Geometric optics, mirrors, lenses, and wave optics.',
  },
  skill_phys_07: {
    ru: 'Основы специальной теории относительности.',
    en: 'Foundations of special relativity.',
  },
  skill_phys_08: {
    ru: 'Квантовые явления, физика атома и атомного ядра.',
    en: 'Quantum phenomena, atomic physics, and nuclear reactions.',
  },
  skill_computer_00: {
    ru: 'Введение в компьютерную грамотность и базовые навыки.',
    en: 'Introduction to computer literacy and core digital skills.',
  },
  skill_computer_01: {
    ru: 'Устройство компьютера, комплектующие и периферия.',
    en: 'Computer hardware, internal parts, and peripherals.',
  },
  skill_computer_02: {
    ru: 'Уверенная работа с мышью, клавиатурой и горячими клавишами.',
    en: 'Mouse controls, keyboard typing, and essential shortcuts.',
  },
  skill_computer_03: {
    ru: 'Интерфейс, настройки и базовые операции в Windows 11.',
    en: 'Windows 11 workspace, settings, and everyday workflows.',
  },
  skill_computer_04: {
    ru: 'Создание, сортировка, поиск и резервное копирование файлов и папок.',
    en: 'Creating, organizing, searching, and backing up files and folders.',
  },
  skill_computer_05: {
    ru: 'Установка, запуск и управление программами и приложениями.',
    en: 'Installing, launching, and managing everyday applications.',
  },
  skill_computer_06: {
    ru: 'Эффективный поиск информации и работа в веб-браузерах.',
    en: 'Effective web search and safe web browser navigation.',
  },
  skill_computer_07: {
    ru: 'Электронная почта, вложения и культура онлайн-общения.',
    en: 'Email workflows, attachments, and online communication etiquette.',
  },
  skill_computer_08: {
    ru: 'Документы, таблицы и презентации в офисных программах.',
    en: 'Documents, spreadsheets, and presentations in office tools.',
  },
  skill_computer_09: {
    ru: 'Надёжные пароли, защита от фишинга и цифровая безопасность.',
    en: 'Strong passwords, phishing protection, and digital safety.',
  },
  skill_computer_10: {
    ru: 'Диагностика типовых сбоев и итоговый практический проект.',
    en: 'Diagnosing common issues and completing the capstone project.',
  },
  skill_tr_speaking: {
    ru: 'Живые диалоги, произношение и разговорная практика турецкого.',
    en: 'Live Turkish dialogues, pronunciation, and speaking practice.',
  },
  skill_tr_listening: {
    ru: 'Понимание турецкой речи на слух и тренировка произношения.',
    en: 'Turkish listening comprehension and pronunciation training.',
  },
  skill_tr_vocab: {
    ru: 'Ключевая турецкая лексика и «ложные друзья» переводчика.',
    en: 'Core Turkish vocabulary and Uzbek–Turkish false friends.',
  },
  skill_tr_grammar: {
    ru: 'Гармония гласных, аффиксы и грамматические модели турецкого языка.',
    en: 'Vowel harmony, suffix patterns, and Turkish grammar structures.',
  },
  skill_tr_reading: {
    ru: 'Чтение и разбор текстов разного уровня CEFR.',
    en: 'Turkish reading passages and structured text analysis.',
  },
  skill_tr_writing: {
    ru: 'Письменная практика, деловой стиль и подготовка к TYS.',
    en: 'Turkish writing practice, formal register, and TYS preparation.',
  },
};

const UZ_TITLE_TO_SKILL_ID: Record<string, string> = {
  'algebra asoslari': 'skill_math_algebra',
  tenglamalar: 'skill_math_equations',
  funksiyalar: 'skill_math_functions',
  grafiklar: 'skill_math_graphs',
};

const REINFORCEMENT_PREFIX_RE = /^(?:Mustahkamla[şs]h?|Закрепление|Reinforcement)\s*:\s*/i;

function resolveNodeSkillId(node: { title?: string; skillId?: string }): string | undefined {
  if (node.skillId && SKILL_NAME_BY_ID[node.skillId]) return node.skillId;
  const key = node.title?.replace(REINFORCEMENT_PREFIX_RE, '').trim().toLowerCase();
  return key ? UZ_TITLE_TO_SKILL_ID[key] : undefined;
}

export function getLocalizedNodeTitle(
  node: { title: string; titleRu?: string; isReinforcement?: boolean; skillId?: string } | null | undefined,
  language: Language,
): string {
  if (!node) return '';
  const resolvedSkillId = resolveNodeSkillId(node);
  if (node.isReinforcement) {
    const explicitRuBase =
      language === 'ru' && node.titleRu?.trim()
        ? node.titleRu.replace(REINFORCEMENT_PREFIX_RE, '').trim()
        : '';
    const rawBase = node.title.replace(REINFORCEMENT_PREFIX_RE, '');
    const base = explicitRuBase
      || (language !== 'uz' && resolvedSkillId && SKILL_NAME_BY_ID[resolvedSkillId]?.[language]
        ? SKILL_NAME_BY_ID[resolvedSkillId][language]
        : rawBase);
    if (language === 'ru') return `Закрепление: ${base}`;
    if (language === 'en') return `Reinforcement: ${base}`;
    return `Mustahkamlaş: ${rawBase}`;
  }
  if (language === 'ru') {
    if (node.titleRu?.trim()) return node.titleRu;
    if (resolvedSkillId && SKILL_NAME_BY_ID[resolvedSkillId]?.ru) {
      return SKILL_NAME_BY_ID[resolvedSkillId].ru;
    }
    return node.title;
  }
  if (language === 'en') {
    if (resolvedSkillId && SKILL_NAME_BY_ID[resolvedSkillId]?.en) {
      return SKILL_NAME_BY_ID[resolvedSkillId].en;
    }
    return node.title;
  }
  return node.title;
}

export function getLocalizedNodeDescription(
  node: { title: string; titleRu?: string; description?: string; descriptionRu?: string; isReinforcement?: boolean; skillId?: string } | null | undefined,
  language: Language,
): string {
  if (!node) return '';
  const resolvedSkillId = resolveNodeSkillId(node);
  if (node.isReinforcement) {
    const explicitRuBase =
      language === 'ru' && node.titleRu?.trim()
        ? node.titleRu.replace(REINFORCEMENT_PREFIX_RE, '').trim()
        : '';
    const rawBase = node.title.replace(REINFORCEMENT_PREFIX_RE, '');
    const base = explicitRuBase
      || (language !== 'uz' && resolvedSkillId && SKILL_NAME_BY_ID[resolvedSkillId]?.[language]
        ? SKILL_NAME_BY_ID[resolvedSkillId][language]
        : rawBase);
    if (language === 'ru') return `Рекомендация Yölçi AI: закрепление темы «${base}»`;
    if (language === 'en') return `Yölçi AI recommendation: reinforcement practice for “${base}”`;
    return node.description ?? `Yölçi AI tavsiyasi: ${rawBase} böyiça tuşunçalarni mustahkamlaş maşqi`;
  }
  if (language === 'ru') {
    if (node.descriptionRu?.trim()) return node.descriptionRu;
    if (resolvedSkillId && SKILL_DESCRIPTION_BY_ID[resolvedSkillId]?.ru) {
      return SKILL_DESCRIPTION_BY_ID[resolvedSkillId].ru;
    }
    return node.description ?? '';
  }
  if (language === 'en') {
    if (resolvedSkillId && SKILL_DESCRIPTION_BY_ID[resolvedSkillId]?.en) {
      return SKILL_DESCRIPTION_BY_ID[resolvedSkillId].en;
    }
    return node.description ?? '';
  }
  return node.description ?? '';
}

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
