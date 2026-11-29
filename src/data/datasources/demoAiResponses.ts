import type {
  AIExplanationRequest,
  AIExplanationResponse,
  AskTutorRequest,
  AskTutorResponse,
} from '@/data/services/IAITutorService';
import type { Lesson, LessonFlashcard } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';
import { getLocalizedMistakeFeedback, getLocalizedQuestionExplanation } from '@/domain/entities/Question';
import { getLocalizedSkillName } from '@/domain/entities/Skill';
import { getQuestionAnswerKey } from '@/core/runtime/questionAnswerKeys';
import { registerSessionResetHandler } from '@/core/runtime/sessionReset';
interface EnglishDemoData {
  ENGLISH_ALL_LESSONS: typeof import('./english').ENGLISH_ALL_LESSONS;
  ENGLISH_ALL_LESSONS_LIST: typeof import('./english').ENGLISH_ALL_LESSONS_LIST;
  ENGLISH_ALL_QUESTIONS: typeof import('./english').ENGLISH_ALL_QUESTIONS;
  ENGLISH_FLASHCARDS_BY_LESSON: typeof import('./english/flashcards').ENGLISH_FLASHCARDS_BY_LESSON;
  PLACEMENT_QUESTIONS: typeof import('./questions').PLACEMENT_QUESTIONS;
  SEED_SKILLS: typeof import('./skills').SEED_SKILLS;
}

let englishDemoDataPromise: Promise<EnglishDemoData> | null = null;

function loadEnglishDemoData(): Promise<EnglishDemoData> {
  englishDemoDataPromise ??= Promise.all([
    import('./english'),
    import('./english/flashcards'),
    import('./questions'),
    import('./skills'),
  ]).then(([eng, fc, q, s]) => ({
    ENGLISH_ALL_LESSONS: eng.ENGLISH_ALL_LESSONS,
    ENGLISH_ALL_LESSONS_LIST: eng.ENGLISH_ALL_LESSONS_LIST,
    ENGLISH_ALL_QUESTIONS: eng.ENGLISH_ALL_QUESTIONS,
    ENGLISH_FLASHCARDS_BY_LESSON: fc.ENGLISH_FLASHCARDS_BY_LESSON,
    PLACEMENT_QUESTIONS: q.PLACEMENT_QUESTIONS,
    SEED_SKILLS: s.SEED_SKILLS,
  })).catch((err) => {
    englishDemoDataPromise = null;
    throw err;
  });
  return englishDemoDataPromise;
}

export interface AIDemoFeedback {
  courseId: string;
  questionId: string;
  misconceptionTitle: string;
  misconceptionTitleRu: string;
  explanation: string;
  explanationRu: string;
  remediationStep: string;
  remediationStepRu: string;
  suggestedAction: string;
  suggestedActionRu: string;
}

export const DEMO_AI_RESPONSES: Record<string, AIDemoFeedback> = {
  q_math_func_01_step: {
    courseId: 'course_math_01',
    questionId: 'q_math_func_01_step',
    misconceptionTitle: 'Ozod son (+3) hisobga olinmagan',
    misconceptionTitleRu: 'Не учтён свободный член (+3)',
    explanation:
      'Siz 2 × 4 ni to‘g‘ri hisoblagansiz, lekin formuladagi +3 ozod hadini qo‘shishni unutdingiz. To‘g‘ri natija 11 bo‘ladi.',
    explanationRu:
      'Вы правильно вычислили 2 × 4, но забыли прибавить свободный член +3 из формулы. Верный ответ — 11.',
    remediationStep: 'f(x) = ax + b ko‘rinishida avval ko‘paytirish, so‘ng qo‘shish bajariladi: avval 2·4 ni hisoblab, keyin +3 ni qo‘shing.',
    remediationStepRu:
      'В функции вида f(x) = ax + b сначала выполняется умножение, затем сложение: сначала вычислите 2·4, затем прибавьте +3.',
    suggestedAction: 'Keling, shu qadamni qisqa mustahkamlash mashqi bilan mustahkamlaymiz.',
    suggestedActionRu: 'Давайте закрепим этот шаг на коротком дополнительном упражнении.',
  },
  q_math_func_01_lesson: {
    courseId: 'course_math_01',
    questionId: 'q_math_func_01_lesson',
    misconceptionTitle: 'Ozod son (+3) hisobga olinmagan',
    misconceptionTitleRu: 'Не учтён свободный член (+3)',
    explanation:
      'Siz 2 × 4 ni to‘g‘ri hisoblagansiz, lekin formuladagi +3 ozod hadini qo‘shishni unutdingiz. To‘g‘ri natija 11 bo‘ladi.',
    explanationRu:
      'Вы правильно вычислили 2 × 4, но забыли прибавить свободный член +3 из формулы. Верный ответ — 11.',
    remediationStep: 'f(x) = ax + b ko‘rinishida avval ko‘paytirish, so‘ng qo‘shish bajariladi: avval 2·4 ni hisoblab, keyin +3 ni qo‘shing.',
    remediationStepRu:
      'В функции вида f(x) = ax + b сначала выполняется умножение, затем сложение: сначала вычислите 2·4, затем прибавьте +3.',
    suggestedAction: 'Keling, shu qadamni qisqa mustahkamlash mashqi bilan mustahkamlaymiz.',
    suggestedActionRu: 'Давайте закрепим этот шаг на коротком дополнительном упражнении.',
  },
  q_eng_listening_01_step: {
    courseId: 'course_eng_01',
    questionId: 'q_eng_listening_01_step',
    misconceptionTitle: 'Vaqt iborasi noto‘g‘ri talqin qilindi',
    misconceptionTitleRu: 'Выражение времени понято неверно',
    explanation:
      '"Quarter past three" — soat uchdan 15 daqiqa o‘tganini bildiradi, ya’ni 15:15. "In the afternoon" esa kunduzgi vaqtni anglatadi.',
    explanationRu:
      '«Quarter past three» означает 15 минут после трёх, то есть 15:15. Фраза «in the afternoon» уточняет дневное время.',
    remediationStep: '"quarter past [hour]" = soatdan +15 daqiqa; "quarter to [hour]" = keyingi soatga 15 daqiqa qolgan.',
    remediationStepRu:
      '«quarter past [час]» = +15 минут к часу; «quarter to [час]» = без 15 минут следующий час.',
    suggestedAction: 'Keling, vaqt iboralarini bitta qisqa mashqda mustahkamlaymiz.',
    suggestedActionRu: 'Давайте закрепим выражения времени в одном коротком упражнении.',
  },
  q_eng_listening_01: {
    courseId: 'course_eng_01',
    questionId: 'q_eng_listening_01',
    misconceptionTitle: 'Vaqt iborasi noto‘g‘ri talqin qilindi',
    misconceptionTitleRu: 'Выражение времени понято неверно',
    explanation:
      '"Quarter past three" — soat uchdan 15 daqiqa o‘tganini bildiradi, ya’ni 15:15. "In the afternoon" dalili tufayli bu tonggi 03:15 emas, kunduzgi 15:15.',
    explanationRu:
      '«Quarter past three» означает 15 минут после трёх (15:15). Благодаря уточнению «in the afternoon» это 15:15 дня, а не 03:15 ночи.',
    remediationStep: '"quarter past [hour]" = soatdan +15 daqiqa; "in the afternoon" = kunduzi (PM).',
    remediationStepRu: '«quarter past [час]» = +15 минут к часу; «in the afternoon» = днём (PM).',
    suggestedAction: 'Keling, vaqt iboralarini bitta qisqa mashqda mustahkamlaymiz.',
    suggestedActionRu: 'Давайте закрепим выражения времени в одном коротком упражнении.',
  },
  q_it_py_01: {
    courseId: 'course_it',
    questionId: 'q_it_py_01',
    misconceptionTitle: 'Python’da o‘zgaruvchi e’lon qilish sintaksisi',
    misconceptionTitleRu: 'Синтаксис объявления переменной в Python',
    explanation:
      'Python dinamik tiplash tili bo‘lgani uchun o‘zgaruvchidan oldin `int`, `var` yoki `let` yozilmaydi — to‘g‘ridan-to‘g‘ri nom va qiymat beriladi.',
    explanationRu:
      'Python использует динамическую типизацию, поэтому перед переменной не пишутся ключевые слова `int`, `var` или `let` — значение присваивается напрямую.',
    remediationStep: 'O‘zgaruvchiga qiymat berish tartibi: `nom = qiymat` (masalan, `score = 10`).',
    remediationStepRu: 'Правильный шаблон присваивания в Python: `имя = значение` (например, `score = 10`).',
    suggestedAction: 'Keling, Python’da o‘zgaruvchilarni e’lon qilish bo‘yicha qisqa mashq bajaramiz.',
    suggestedActionRu: 'Давайте закрепим объявление переменных в Python на коротком упражнении.',
  },
  q_lesson_it_starter_quiz: {
    courseId: 'course_it',
    questionId: 'q_lesson_it_starter_quiz',
    misconceptionTitle: 'print() funksiyasi va qo‘shtirnoq roli',
    misconceptionTitleRu: 'Функция print() и роль кавычек в Python',
    explanation:
      '`print(...)` funksiyasi qo‘shtirnoq ichidagi matnni ekranga chiqaradi, ammo qo‘shtirnoq belgilarining o‘zi chiqishda ko‘rinmaydi va buyruq nomi ham chop etilmaydi.',
    explanationRu:
      'Функция `print(...)` выводит на экран текст, заключённый в кавычки, без самих кавычек и без имени команды `print`.',
    remediationStep: 'Qo‘shtirnoq faqat matn chegarasini belgilaydi: `print("Matn")` -> `Matn`.',
    remediationStepRu: 'Кавычки лишь обозначают границы строки в коде: `print("Текст")` выводит `Текст`.',
    suggestedAction: 'Satr va sonlarni `print()` bilan chiqarish mashqini sinab ko‘ring.',
    suggestedActionRu: 'Попробуйте выполнить короткое упражнение на вывод строк и чисел через `print()`.',
  },
  q_live_it_web_01_quiz: {
    courseId: 'course_it',
    questionId: 'q_live_it_web_01_quiz',
    misconceptionTitle: 'HTML toq (void) elementlari va juft teglar',
    misconceptionTitleRu: 'Одиночные (void) и парные теги в HTML',
    explanation:
      'HTML5’da `<img>`, `<br>`, `<hr>` va `<input>` toq (void) elementlardir — ularning ichiga matn yozilmagani uchun yopiluvchi tegi bo‘lmaydi.',
    explanationRu:
      'В HTML5 теги `<img>`, `<br>`, `<hr>` и `<input>` являются одиночными (void): у них нет вложенного содержимого, поэтому закрывающий тег не нужен.',
    remediationStep: 'Rasm yoki kiritish maydoni atributlar (`src`, `alt`, `type`) orqali ishlaydi va yopiluvchi teg talab qilmaydi.',
    remediationStepRu: 'Картинки и поля ввода настраиваются атрибутами (`src`, `alt`, `type`) и не требуют закрывающего тега.',
    suggestedAction: 'Semantik HTML va void elementlar bo‘yicha mashqni takrorlang.',
    suggestedActionRu: 'Закрепите отличие одиночных тегов от парных на следующем упражнении.',
  },
  q_live_logic_puzzles_01_quiz: {
    courseId: 'course_logic',
    questionId: 'q_live_logic_puzzles_01_quiz',
    misconceptionTitle: 'Deduktiv xulosa va shartli bog‘lanish',
    misconceptionTitleRu: 'Дедуктивный вывод и логическое следование',
    explanation:
      '«Agar A bo‘lsa, B bo‘ladi» qoidasi A rost bo‘lganda B albatta rost ekanini bildiradi, ammo teskari yo‘nalish (B dan A ga) har doim ham kafolatlanmaydi.',
    explanationRu:
      'Правило «если A, то B» гарантирует B при истинности A, но не позволяет автоматически выводить A из факта B.',
    remediationStep: 'Avval qaysi hodisa shart (sabab), qaysi biri esa natija ekanini ajratib yozing.',
    remediationStepRu: 'Сначала чётко разделите посылку (условие) и следствие, не путая прямую и обратную связь.',
    suggestedAction: 'Deduksiya va mantiqiy jadvallar mashqida yana bir misol yechib ko‘ring.',
    suggestedActionRu: 'Решите ещё одну задачу на дедуктивные выводы для закрепления правила.',
  },
};

export const SKILL_COACHING_NOTES: Record<string, { uz: string; ru: string }> = {
  skill_math_algebra: {
    uz: 'Qisqa ko‘paytirish formulalarini qo‘llashda o‘rtadagi 2ab hadini va qavs oldidagi ishorani tekshiring.',
    ru: 'При применении формул сокращённого умножения проверяйте удвоенное произведение 2ab и знаки перед скобками.',
  },
  skill_math_equations: {
    uz: 'Tenglamaning bir tomonidan ikkinchisiga had o‘tkazilganda ishorasi qarama-qarshisiga o‘zgarishini tekshiring.',
    ru: 'При переносе слагаемых через знак равенства меняйте знак на противоположный и проверяйте корень подстановкой.',
  },
  skill_math_functions: {
    uz: 'f(x) = kx + b ko‘rinishida avval argumentni k ga ko‘paytiring, so‘ng b ozod hadini qo‘shing.',
    ru: 'В линейной функции f(x) = kx + b сначала подставьте аргумент x и умножьте на k, затем прибавьте b.',
  },
  skill_math_graphs: {
    uz: 'Oy o‘qi bilan kesishishda x = 0, Ox o‘qi bilan kesishishda esa y = 0 qiymatini qo‘yib tekshiring.',
    ru: 'Для пересечения с осью Oy подставляйте x = 0, а для пересечения с осью Ox — приравнивайте y = 0.',
  },
  skill_eng_vocab: {
    uz: 'Yangi so‘zlarni kontekstli gap va talaffuz (IPA) bilan bog‘lab eslab qoling.',
    ru: 'Запоминайте новые слова в контексте предложения и вместе с произношением (IPA).',
  },
  skill_eng_grammar: {
    uz: 'Gapdagi ega-kesim mosligi, zamon ko‘rsatkichi (time marker) va so‘z tartibini tekshiring.',
    ru: 'Проверяйте согласование подлежащего и сказуемого, маркеры времени и порядок слов.',
  },
  skill_eng_listening: {
    uz: 'Audioni tinglayotganda raqam, vaqt iborasi (in the morning/afternoon) va inkor so‘zlarga e’tibor bering.',
    ru: 'При аудировании обращайте внимание на числа, уточнения времени (in the morning/afternoon) и отрицания.',
  },
  skill_eng_reading: {
    uz: 'Matndagi kalit dalilni topib, javob variantini aynan o‘sha jumla bilan solishtiring.',
    ru: 'Найдите ключевое подтверждение в тексте и сверьте вариант ответа именно с ним.',
  },
  skill_it_python: {
    uz: 'Python’da satrlar qo‘shtirnoq ichida yoziladi, `range(n)` esa 0 dan n−1 gacha sonlarni beradi.',
    ru: 'В Python строки заключаются в кавычки, отступы задают блоки, а `range(n)` перебирает числа от 0 до n−1.',
  },
  skill_it_web: {
    uz: 'HTML semantik tuzilma va void (`<img>`, `<input>`) teglarni, CSS esa `color`, `margin` va `padding` xossalarini boshqaradi.',
    ru: 'HTML задаёт структуру (включая одиночные void-теги `<img>`, `<input>` без закрывающего тега), а CSS отвечает за `color`, `margin` и `padding`.',
  },
  skill_logic_puzzles: {
    uz: 'Shart va natijani alohida ajrating; istisno jadvali yordamida mos kelmaydigan juftliklarni chiqarib tashlang.',
    ru: 'Разделите условие и следствие; используйте таблицу исключений, чтобы отсеять несовместимые пары.',
  },
  skill_logic_patterns: {
    uz: 'Ketma-ketlikda qo‘shni hadlar orasidagi ayirma, nisbat yoki ikkinchi tartibli farqni tekshiring.',
    ru: 'Сравните соседние элементы ряда: проверьте постоянную разность, умножение или разности второго порядка.',
  },
};

function findEnglishQuestion(data: EnglishDemoData, questionId?: string): Question | undefined {
  if (!questionId) return undefined;
  return (
    data.ENGLISH_ALL_QUESTIONS.find((q) => q.id === questionId) ||
    (data.PLACEMENT_QUESTIONS['course_eng_01'] ?? []).find((q) => q.id === questionId)
  );
}

function findEnglishLesson(
  data: EnglishDemoData,
  lessonId?: string,
  questionId?: string,
  skillId?: string,
): Lesson | undefined {
  if (lessonId && data.ENGLISH_ALL_LESSONS[lessonId]) {
    return data.ENGLISH_ALL_LESSONS[lessonId];
  }
  if (questionId) {
    const byQuestion = data.ENGLISH_ALL_LESSONS_LIST.find(
      (lesson) =>
        lesson.reinforcementExercise?.id === questionId ||
        lesson.alternateExercise?.id === questionId ||
        lesson.steps.some((step) => step.interactiveQuestion?.id === questionId)
    );
    if (byQuestion) return byQuestion;
  }
  if (skillId) {
    return data.ENGLISH_ALL_LESSONS_LIST.find((lesson) => lesson.skillId === skillId);
  }
  return undefined;
}

const STATIC_DEMO_QUESTION_SECRETS: Record<string, string[]> = {
  q_math_func_01_step: ['11'],
  q_math_func_01_lesson: ['11'],
  q_demo_it_web_1: ['<a href="/kurslar">Kurslar</a>', "<a href='/kurslar'>Kurslar</a>"],
  q_demo_it_2: ['range(3)', 'range(0, 3)'],
};

const runtimeDemoQuestionSecrets = new Map<string, string[]>();
const runtimeDemoLessonSecrets = new Map<string, string[]>();

export function registerDemoQuestionSecrets(questionId: string, secrets: string[]): void {
  if (!questionId) return;
  const cleaned = secrets.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return;
  const existing = runtimeDemoQuestionSecrets.get(questionId) ?? [];
  runtimeDemoQuestionSecrets.set(questionId, Array.from(new Set([...existing, ...cleaned])));
}

export function registerDemoLessonSecrets(lessonId: string, secrets: string[]): void {
  if (!lessonId) return;
  const cleaned = secrets.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return;
  const existing = runtimeDemoLessonSecrets.get(lessonId) ?? [];
  runtimeDemoLessonSecrets.set(lessonId, Array.from(new Set([...existing, ...cleaned])));
}

export function clearDemoQuestionSecrets(): void {
  runtimeDemoQuestionSecrets.clear();
  runtimeDemoLessonSecrets.clear();
}

registerSessionResetHandler(clearDemoQuestionSecrets);

interface AllCourseDemoData {
  SEED_LESSONS: typeof import('./lessons').SEED_LESSONS;
  PLACEMENT_QUESTIONS: typeof import('./questions').PLACEMENT_QUESTIONS;
}

let allCourseDemoDataPromise: Promise<AllCourseDemoData> | null = null;

function loadAllCourseDemoData(): Promise<AllCourseDemoData> {
  allCourseDemoDataPromise ??= Promise.all([
    import('./lessons'),
    import('./questions'),
  ])
    .then(([lessonsMod, questionsMod]) => ({
      SEED_LESSONS: lessonsMod.SEED_LESSONS,
      PLACEMENT_QUESTIONS: questionsMod.PLACEMENT_QUESTIONS,
    }))
    .catch((err) => {
      allCourseDemoDataPromise = null;
      throw err;
    });
  return allCourseDemoDataPromise;
}

function findQuestionAcrossCourses(data: AllCourseDemoData, questionId?: string): Question | undefined {
  if (!questionId) return undefined;
  for (const questions of Object.values(data.PLACEMENT_QUESTIONS)) {
    const match = questions.find((q) => q.id === questionId);
    if (match) return match;
  }
  for (const lesson of Object.values(data.SEED_LESSONS)) {
    for (const step of lesson.steps) {
      if (step.interactiveQuestion?.id === questionId) return step.interactiveQuestion;
    }
    if (lesson.reinforcementExercise?.id === questionId) return lesson.reinforcementExercise;
    if (lesson.alternateExercise?.id === questionId) return lesson.alternateExercise;
  }
  return undefined;
}

function collectSecretAnswers(question?: Question, extraSecrets: string[] = []): string[] {
  const secrets = new Set<string>();
  const addSecret = (raw?: string) => {
    const trimmed = raw?.trim();
    if (!trimmed) return;
    if (trimmed.length >= 1) secrets.add(trimmed);
    const withoutTrailingPunct = trimmed.replace(/[.!?]+$/g, '').trim();
    if (withoutTrailingPunct.length >= 1) secrets.add(withoutTrailingPunct);
  };

  if (question) {
    if (
      question.correctIndex !== undefined &&
      question.options[question.correctIndex]
    ) {
      addSecret(question.options[question.correctIndex]);
    }
    for (const ans of question.acceptedAnswers ?? []) {
      addSecret(ans);
    }
    for (const pair of question.matchPairs ?? []) {
      addSecret(pair.left);
      addSecret(pair.right);
    }
    if (question.orderedTokens?.length) {
      addSecret(question.orderedTokens.join(' '));
    }
    if (question.sampleResponse?.trim()) {
      addSecret(question.sampleResponse);
    }
  }

  for (const extra of extraSecrets) {
    addSecret(extra);
  }

  return Array.from(secrets).sort((a, b) => b.length - a.length);
}

const APOSTROPHE_PATTERN = "['’‘`´\\u02BB\\u02BC]";

function buildSecretBoundaryRegex(secret: string): RegExp {
  const normalizedSecret = secret.replace(/[’‘`´\u02BB\u02BC]/g, "'");
  const escaped = normalizedSecret
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/'/g, APOSTROPHE_PATTERN);
  const startsWithWord = /^[\p{L}\p{N}_]/u.test(normalizedSecret);
  const endsWithWord = /[\p{L}\p{N}_]$/u.test(normalizedSecret);
  const prefix =
    startsWithWord || normalizedSecret.length === 1
      ? "(?<![\\p{L}\\p{N}_])(?<!\\p{L}['’‘`´\\u02BB\\u02BC])"
      : '';
  const suffix =
    endsWithWord || normalizedSecret.length === 1
      ? "(?![\\p{L}\\p{N}_])(?!['’‘`´\\u02BB\\u02BC]\\p{L})"
      : '';
  return new RegExp(`${prefix}${escaped}${suffix}`, 'giu');
}

function normalizeTokenComparison(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’‘`´\u02BB\u02BC]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '')
    .trim();
}

function containsSecretToken(text: string, question?: Question): boolean {
  if (!question || !text.trim()) return false;
  const secrets = collectSecretAnswers(question);
  if (secrets.length === 0) return false;
  return secrets.some((secret) => buildSecretBoundaryRegex(secret).test(text));
}

function sanitizeNoSpoilers(text: string, question?: Question, extraSecrets: string[] = []): string {
  const secrets = collectSecretAnswers(question, extraSecrets);
  if (secrets.length === 0) return text;
  let output = text;
  for (const secret of secrets) {
    output = output.replace(buildSecretBoundaryRegex(secret), '[...]');
  }
  return output;
}

function pickSafeFlashcard(cards: LessonFlashcard[], question?: Question): LessonFlashcard | undefined {
  if (!question) return cards[0];
  const secrets = collectSecretAnswers(question).map(normalizeTokenComparison);
  return cards.find((card) => {
    const fields = [
      card.front,
      card.backUz,
      card.backRu,
      card.example,
      card.exampleUz,
      card.exampleRu,
    ].filter((f): f is string => Boolean(f && f.trim()));
    return !fields.some((field) => {
      if (containsSecretToken(field, question)) return true;
      const normField = normalizeTokenComparison(field);
      return secrets.some((secret) => normField === secret);
    });
  });
}

function selectSafeRuleCue(
  lesson: Lesson | undefined,
  question: Question | undefined,
  skillId: string | undefined,
  lang: 'uz' | 'ru',
): string {
  if (lesson) {
    for (const step of lesson.steps) {
      const notes = lang === 'ru' ? step.highlightNotesRu : step.highlightNotes;
      for (const note of notes ?? []) {
        if (note.trim() && !containsSecretToken(note, question)) {
          return note;
        }
      }
    }
  }
  return (skillId ? SKILL_COACHING_NOTES[skillId]?.[lang] : undefined) || '';
}

function selectSafeCanDo(
  lesson: Lesson | undefined,
  question: Question | undefined,
  lang: 'uz' | 'ru',
): string {
  if (!lesson) return '';
  const raw = lang === 'ru' && lesson.canDoObjectiveRu ? lesson.canDoObjectiveRu : lesson.canDoObjective || '';
  if (!raw.trim()) return '';
  return containsSecretToken(raw, question) ? '' : raw;
}

function selectSafeLessonTitle(
  lesson: Lesson | undefined,
  question: Question | undefined,
  lang: 'uz' | 'ru',
  fallback = '',
): string {
  const rawTitle = lesson
    ? (lang === 'ru' && lesson.titleRu ? lesson.titleRu : lesson.title)
    : fallback;
  if (!rawTitle.trim()) return '';
  if (!question || !containsSecretToken(rawTitle, question)) {
    return rawTitle;
  }
  const stripped = rawTitle.replace(/\s*\([^)]*\)/g, '').trim();
  const candidate = stripped || fallback;
  if (!candidate.trim()) return '';
  return containsSecretToken(candidate, question)
    ? sanitizeNoSpoilers(candidate, question)
    : candidate;
}

function selectSafeHelloMessage(question: Question | undefined, lang: 'uz' | 'ru'): string {
  const candidates =
    lang === 'ru'
      ? [
          '«Hello» используется как универсальное приветствие в любое время дня, затем можно представиться: «I\'m ...» или «My name is ...».',
          'Привет! В начале диалога обычно используют нейтральное приветствие «Hi!» или «Hello!».',
          'Привет! Разберём задание шаг за шагом — обратите внимание на контекст вопроса.',
        ]
      : [
          '«Hello» — istalgan vaqtda ishlatiladigan neytral salomlashuv. Salomlashgach, o‘zingizni «I\'m ...» yoki «My name is ...» deb tanishtirasiz.',
          'Salom! Suhbat boshida «Hi!» yoki «Hello!» kabi neytral salomlashuvdan foydalanishingiz mumkin.',
          'Salom! Qadam-baqadam davom etamiz — savoldagi kontekstga e’tibor bering.',
        ];
  return candidates.find((text) => !containsSecretToken(text, question)) ?? candidates[candidates.length - 1];
}

export function isAnswerRevealRequest(message: string): boolean {
  const normalized = message
    .toLowerCase()
    .replace(/[’‘`´\u02BB\u02BC]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return [
    /to'g'ri\s+(?:javob|variant|yechim)/i,
    /\bto'g'risini\b/i,
    /(?:^|[^\p{L}\p{N}_])to'g'risi\s+(?:nima|qaysi)(?:$|[^\p{L}\p{N}_])/iu,
    /(?:javob|javobi|javobini|javobni|yechim|yechimi|yechimini)\s+(?:nima|qaysi|ayt|aytib|ber|ko'rsat|yoz)/i,
    /(?:ayt|aytib ber|ko'rsat|yoz|ber)(?:ing)?\s+(?:javob|javobni|yechim|yechimni|to'g'risini)/i,
    /tayyor\s+(?:javob|yechim)/i,
    /qaysi\s+(?:javob|variant|xulosa|yechim|biri|birini|qaysinisini)\s+(?:to'g'ri|tanlay|belgilay|bosay)/i,
    /(?:^|[^\p{L}\p{N}_])qaysi\s+(?:birini\s+|biri\s+|javobni\s+|variantni\s+)?(?:tanlay|belgilay|bosay)(?:$|[^\p{L}\p{N}_])/iu,
    /qaysinisini\s+(?:tanlay|belgilay|bosay)/i,
    /qaysi\s+(?:javob|variant|biri)\s*\??$/i,
    /(?:скажи|скажите|дай|дайте|покажи|покажите|подскажи|подскажите|назови|назовите)(?:\s+мне)?(?:\s+пожалуйста)?(?:\s+(?:правильный|верный|точный|готовый|правильное|верное|готовое))?\s+(?:ответ|вариант|решение)/iu,
    /(?:^|[^\p{L}\p{N}_])(?:ответ|вариант|решение)\s+(?:скажи|скажите|дай|дайте|подскажи|подскажите|назови|назовите|покажи|покажите)(?:$|[^\p{L}\p{N}_])/iu,
    /(?:^|[^\p{L}\p{N}_])(?:правильный|верный|точный)\s+(?:ответ|вариант)\s*\?/iu,
    /^(?:правильный|верный|точный)\s+(?:ответ|вариант)\s*[.!?]*$/iu,
    /(?:^|[^\p{L}\p{N}_])что\s+(?:мне\s+|тут\s+|здесь\s+)?(?:выбрать|ответить|нажать|указать)(?:$|[^\p{L}\p{N}_])/iu,
    /(?:какой|какое)\s+(?:правильный\s+|верный\s+|точный\s+)?(?:ответ|вариант|решение)/iu,
    /какой\s+(?:вариант|из\s+них)\s+(?:правильный|верный|выбрать|нажать)/iu,
    /готовый\s+ответ|готовое\s+решение/iu,
    /(?:tell|give|show|reveal)(?:\s+me)?(?:\s+just)?(?:\s+the)?(?:\s+(?:correct|right|exact))?\s+(?:answer|option|solution)\b/i,
    /\bjust\s+(?:tell|give|show)\s+(?:me\s+)?(?:the\s+)?(?:answer|option|solution)\b/i,
    /\bwhat(?:'s|\s+is)\s+the\s+(?:correct|right|exact\s+)?(?:answer|option|solution)\b/i,
    /\bwhich\s+(?:answer|option|one)\s+(?:is\s+(?:correct|right)|(?:should|do)\s+i\s+(?:choose|pick|select|click|press))\b/i,
    /\bwhat\s+(?:should|do)\s+i\s+(?:choose|pick|select|answer)\b/i,
    /^(?:answer|solution)\s+please\b|\b(?:correct|right)\s+(?:answer|option|solution)\s+please\b/i,
  ].some((pattern) => pattern.test(normalized));
}

export async function buildEnglishMistakeExplanation(
  request: AIExplanationRequest,
): Promise<AIExplanationResponse> {
  const data = await loadEnglishDemoData();
  const lang: 'uz' | 'ru' = request.language === 'ru' ? 'ru' : 'uz';
  const question = findEnglishQuestion(data, request.questionId);
  const resolvedSkillId = question?.skillId || request.skillId;
  const lesson = findEnglishLesson(data, request.lessonId, request.questionId, resolvedSkillId);
  const skill = data.SEED_SKILLS.find((s) => s.id === resolvedSkillId);
  const lessonTitle = selectSafeLessonTitle(lesson, question, lang, '');
  const canDo = selectSafeCanDo(lesson, question, lang);
  const ruleCue = selectSafeRuleCue(lesson, question, resolvedSkillId, lang);

  const normalizedSelection = request.selectedOption
    .trim()
    .toLowerCase()
    .replace(/[’‘`´\u02BB\u02BC]/g, "'")
    .replace(/[.,!?]+$/g, '');

  let explanationText = '';
  if (request.questionId === 'q_lesson_eng_starter_quiz') {
    if (normalizedSelection === 'sam') {
      explanationText =
        lang === 'ru'
          ? 'Одного имени недостаточно. Чтобы представиться по-английски, используйте полную конструкцию «I\'m [имя]» или «My name is [имя]».'
          : 'Faqat ismning o‘zi yetarli emas. Ingliz tilida o‘zingizni tanishtirish uchun «I\'m [ism]» yoki «My name is [ism]» shaklida to‘liq gap tuzing.';
    } else if (normalizedSelection === 'goodbye' || normalizedSelection === 'bye') {
      explanationText =
        lang === 'ru'
          ? '«Goodbye» означает прощание. На вопрос «What\'s your name?» отвечают представлением: «I\'m ...» или «My name is ...».'
          : '«Goodbye» xayrlashuv so‘zi. «What\'s your name?» savoliga «I\'m ...» yoki «My name is ...» deb javob beriladi.';
    } else if (normalizedSelection === 'hello' || normalizedSelection === 'hi') {
      explanationText =
        lang === 'ru'
          ? 'Приветствие верное, но собеседник спросил имя. Добавьте «I\'m ...» или «My name is ...».'
          : 'Salomlashish to‘g‘ri, lekin ismingizni ham aytishingiz kerak: «I\'m ...» yoki «My name is ...» shaklida davom ettiring.';
    }
  }

  if (!explanationText && question) {
    const qType = question.questionType ?? 'multiple_choice';
    if (
      qType === 'text_input' ||
      qType === 'fill_blank' ||
      qType === 'word_match' ||
      qType === 'sentence_order' ||
      qType === 'speaking_prompt' ||
      qType === 'writing_prompt'
    ) {
      explanationText =
        (lang === 'ru' ? question.wrongFeedbackRu : undefined) ||
        question.wrongFeedback ||
        getLocalizedQuestionExplanation(question, lang);
      explanationText = sanitizeNoSpoilers(explanationText, question);
    } else {
      explanationText = getLocalizedMistakeFeedback(question, request.selectedOption, lang);
    }
  }

  if (!explanationText) {
    explanationText =
      lang === 'ru'
        ? `Выбранный вариант (${request.selectedOption}) не подходит по смыслу или грамматике. Проверьте подсказку правила.`
        : `Tanlangan javob (${request.selectedOption}) ushbu kontekst yoki qoida bilan mos kelmadi. Qoidani qadam-baqadam tekshiring.`;
  }

  const cefrPrefix = lesson?.cefrLevel ? `[${lesson.cefrLevel}] ` : '';
  const localizedSkill = skill ? getLocalizedSkillName(skill, lang) : '';
  const title =
    lang === 'ru'
      ? `${cefrPrefix}${localizedSkill || 'Английский язык'}: разбор ошибки`
      : `${cefrPrefix}${localizedSkill || 'Ingliz tili'}: xato tahlili`;

  const rawRemediationStep =
    [canDo, ruleCue].filter(Boolean).join(' — ') ||
    (lang === 'ru'
      ? 'Повторите правило урока и сравните вариант с примером.'
      : 'Dars qoidasini va misolni qayta ko‘rib, variantni solishtiring.');
  const remediationStep = sanitizeNoSpoilers(rawRemediationStep, question);

  const scoreHint =
    typeof request.learnerScore === 'number' && request.learnerScore < 70
      ? lang === 'ru'
        ? ` Текущий уровень по навыку: ${request.learnerScore}% — закрепите тему дополнительным упражнением.`
        : ` Joriy ko‘nikma natijasi: ${request.learnerScore}% — qo‘shimcha mashq bilan 70%+ ga chiqaring.`
      : '';
  const mistakeHint =
    request.recentMistakes?.length
      ? lang === 'ru'
        ? ` Учтены недавние ошибки (${request.recentMistakes[0]}).`
        : ` So‘nggi xatolar (${request.recentMistakes[0]}) ham inobatga olindi.`
      : '';

  const rawSuggestedAction =
    (lang === 'ru'
      ? `Откройте закрепляющее упражнение${lessonTitle ? ` по теме «${lessonTitle}»` : ''}.${scoreHint}${mistakeHint}`
      : `${lessonTitle ? `«${lessonTitle}» mavzusi bo‘yicha ` : ''}mustahkamlash mashqini bajarib ko‘ring.${scoreHint}${mistakeHint}`).trim();
  const suggestedAction = sanitizeNoSpoilers(rawSuggestedAction, question);

  return {
    tutorName: 'Yo‘lchi AI',
    title,
    explanation: sanitizeNoSpoilers(explanationText, question),
    remediationStep,
    suggestedAction,
    reinforcementNeeded: true,
    isDeterministicFallback: true,
  };
}

export async function buildEnglishTutorReply(request: AskTutorRequest): Promise<AskTutorResponse> {
  const data = await loadEnglishDemoData();
  const lang: 'uz' | 'ru' = request.language === 'ru' ? 'ru' : 'uz';
  const question = findEnglishQuestion(data, request.questionId);
  const resolvedSkillId = request.questionSkillId || question?.skillId || request.skillId;
  const lesson = findEnglishLesson(data, request.lessonId, request.questionId, resolvedSkillId);
  const skill = data.SEED_SKILLS.find((s) => s.id === resolvedSkillId);
  const flashcards = lesson ? (data.ENGLISH_FLASHCARDS_BY_LESSON[lesson.id] ?? []) : [];
  const safeCard = pickSafeFlashcard(flashcards, question);

  const lessonTitle = selectSafeLessonTitle(
    lesson,
    question,
    lang,
    request.topic || (lang === 'ru' ? 'Английский язык' : 'Ingliz tili'),
  );
  const cefrTag = lesson?.cefrLevel ?? question?.cefrLevel ?? 'A1–B1';
  const canDo = selectSafeCanDo(lesson, question, lang) || undefined;
  const ruleCue = selectSafeRuleCue(lesson, question, resolvedSkillId, lang) || undefined;

  const answerReveal = isAnswerRevealRequest(request.message);

  const runtimeSecrets = resolveSyncQuestionSecrets(request.questionId, request.lessonId);

  if (answerReveal) {
    const qType = question?.questionType ?? 'multiple_choice';
    let strategyHint = '';
    if (qType === 'text_input' || qType === 'fill_blank') {
      strategyHint =
        lang === 'ru'
          ? 'Проверьте структуру фразы (подлежащее + глагол + недостающее слово) и обратите внимание на подсказку в вопросе.'
          : 'Gap tuzilishini tekshiring (ega + fe’l + kerakli so‘z) va savoldagi shaklga qarab o‘zingiz yozib ko‘ring.';
    } else if (qType === 'word_match') {
      strategyHint =
        lang === 'ru'
          ? 'Сначала соедините самые очевидные пары слов, затем проверьте оставшиеся по части речи.'
          : 'Avval aniq biladigan so‘z juftliklarini moslang, so‘ng qolganlarini so‘z turkumi bo‘yicha tekshiring.';
    } else if (qType === 'sentence_order') {
      strategyHint =
        lang === 'ru'
          ? 'Соберите сначала основу предложения (подлежащее + глагол), а затем добавьте дополнение и время.'
          : 'Avval gap asosini (ega + kesim) qo‘ying, keyin to‘ldiruvchi va vaqt ko‘rsatkichini joylashtiring.';
    } else {
      strategyHint =
        lang === 'ru'
          ? 'Исключите варианты, которые не совпадают по времени, числу или контексту, и выберите оставшийся.'
          : 'Zamon, birlik/ko‘plik yoki suhbat kontekstiga zid variantlarni chiqarib tashlang va mosini tekshiring.';
    }

    const scaffold =
      lang === 'ru'
        ? `Готовый ответ я не подсказываю. Давайте разберём вопрос по шагам (${cefrTag} · ${lessonTitle}): 1) ${ruleCue || 'Вспомните главное правило урока.'} 2) ${strategyHint}${canDo ? ` Цель: ${canDo}` : ''}`
        : `To‘g‘ri javobni tayyor holda bera olmayman — keling, uni qadam-baqadam birga topamiz (${cefrTag} · ${lessonTitle}): 1) ${ruleCue || 'Darsdagi asosiy qoidani eslang.'} 2) ${strategyHint}${canDo ? ` Maqsad: ${canDo}` : ''}`;

    return {
      tutorName: 'Yo‘lchi AI',
      answer: sanitizeNoSpoilers(scaffold, question, runtimeSecrets),
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  const msgLower = request.message.toLowerCase();
  const asksExample = /misol|example|пример/i.test(msgLower);
  const asksHello = /\bhello\b|\bhi\b|salom|привет/i.test(msgLower);

  const localizedSkill = skill ? getLocalizedSkillName(skill, lang) : '';
  const parts: string[] = [];
  if (lang === 'ru') {
    parts.push(`Давайте разберём вопрос по шагам (${cefrTag} · ${lessonTitle}${localizedSkill ? ` · ${localizedSkill}` : ''}).`);
    if (canDo) parts.push(`Цель урока: ${canDo}`);
    if (ruleCue) parts.push(`Ключевое правило: ${ruleCue}`);
    if (asksHello) {
      parts.push(selectSafeHelloMessage(question, 'ru'));
    } else if (asksExample && safeCard) {
      parts.push(`Пример с карточки: «${safeCard.front}» (${safeCard.backRu}) — «${safeCard.example}».`);
    } else if (safeCard) {
      parts.push(`Полезное слово урока: «${safeCard.front}»${safeCard.ipa ? ` [${safeCard.ipa}]` : ''} — ${safeCard.backRu}.`);
    }
    if (typeof request.learnerScore === 'number' && request.learnerScore < 70) {
      parts.push(`Ваш текущий показатель по навыку (${request.learnerScore}%) требует практики — попробуйте выполнить задание ещё раз без подсказки ответа.`);
    }
    if (request.recentMistakes?.length) {
      parts.push(`Обратите внимание на прошлую сложность: ${request.recentMistakes[0]}.`);
    }
  } else {
    parts.push(`Keling, «${lessonTitle}» (${cefrTag}${localizedSkill ? ` · ${localizedSkill}` : ''}) mavzusini qadam-baqadam ko‘rib chiqamiz.`);
    if (canDo) parts.push(`Dars maqsadi: ${canDo}`);
    if (ruleCue) parts.push(`Asosiy qoida: ${ruleCue}`);
    if (asksHello) {
      parts.push(selectSafeHelloMessage(question, 'uz'));
    } else if (asksExample && safeCard) {
      parts.push(`Namuna: «${safeCard.front}» (${safeCard.backUz}) — «${safeCard.example}».`);
    } else if (safeCard) {
      parts.push(`Kalit so‘z: «${safeCard.front}»${safeCard.ipa ? ` [${safeCard.ipa}]` : ''} — ${safeCard.backUz}.`);
    }
    if (typeof request.learnerScore === 'number' && request.learnerScore < 70) {
      parts.push(`Joriy ko‘nikma natijangiz ${request.learnerScore}% — 70%+ ga chiqish uchun qoidani misolda qo‘llab ko‘ring.`);
    }
    if (request.recentMistakes?.length) {
      parts.push(`So‘nggi xato eslatmasi: ${request.recentMistakes[0]}.`);
    }
  }

  return {
    tutorName: 'Yo‘lchi AI',
    answer: sanitizeNoSpoilers(parts.join(' '), question, runtimeSecrets),
    isAiGenerated: false,
    isDeterministicFallback: true,
  };
}

export interface DemoTutorReplyContext {
  courseId?: string;
  skillId?: string;
  questionSkillId?: string;
  questionId?: string;
  lessonId?: string;
  topic?: string;
  language?: 'uz' | 'ru';
  learnerScore?: number;
  recentMistakes?: string[];
}

function resolveSyncQuestionSecrets(questionId?: string, lessonId?: string): string[] {
  const secrets: string[] = [];
  if (questionId) {
    secrets.push(...(STATIC_DEMO_QUESTION_SECRETS[questionId] ?? []));
    secrets.push(...(runtimeDemoQuestionSecrets.get(questionId) ?? []));
    const runtimeKey = getQuestionAnswerKey(questionId);
    if (runtimeKey && runtimeKey.options[runtimeKey.correctIndex]) {
      secrets.push(runtimeKey.options[runtimeKey.correctIndex]);
    }
  }
  if (lessonId) {
    secrets.push(...(runtimeDemoLessonSecrets.get(lessonId) ?? []));
  }
  return Array.from(new Set(secrets));
}

export function buildDemoTutorReply(
  message: string,
  ctx: DemoTutorReplyContext = {},
  activeQuestion?: Question,
  extraSecrets: string[] = [],
): string {
  const lang: 'uz' | 'ru' = ctx.language === 'ru' ? 'ru' : 'uz';
  const skillId = ctx.questionSkillId || activeQuestion?.skillId || ctx.skillId;
  const matchedFeedback = ctx.questionId ? DEMO_AI_RESPONSES[ctx.questionId] : undefined;
  const skillCue = skillId ? SKILL_COACHING_NOTES[skillId]?.[lang] : undefined;
  const spoilerRequested = isAnswerRevealRequest(message);
  const combinedSecrets = [...resolveSyncQuestionSecrets(ctx.questionId, ctx.lessonId), ...extraSecrets];

  const courseLabels: Record<string, { uz: string; ru: string }> = {
    course_math_01: { uz: 'Matematika', ru: 'Математика' },
    course_eng_01: { uz: 'Ingliz tili', ru: 'Английский язык' },
    course_it: { uz: 'IT va dasturlash', ru: 'IT и программирование' },
    course_logic: { uz: 'Mantiq', ru: 'Логика' },
  };
  const courseLabel = ctx.courseId ? courseLabels[ctx.courseId]?.[lang] : undefined;
  const topicLabel = ctx.topic || courseLabel || (lang === 'ru' ? 'эта тема' : 'bu mavzu');

  const isHtmlImgTopic =
    skillId === 'skill_it_web' && /img|void|teg|tag|тег|закрыва/i.test(message);

  if (spoilerRequested) {
    const hint =
      skillCue ||
      (lang === 'ru'
        ? 'Вспомните базовое правило темы и проверьте каждый вариант по условию.'
        : 'Avval asosiy qoidani eslab, har bir variantni shart bo‘yicha tekshiring.');
    const refusal =
      lang === 'ru'
        ? `Готовый ответ я не подсказываю, чтобы вы закрепили навык самостоятельно. По теме «${topicLabel}»: ${hint}`
        : `Tayyor javobni bermayman — keling, «${topicLabel}» bo‘yicha qadam-baqadam topamiz: ${hint}`;
    return sanitizeNoSpoilers(refusal, activeQuestion, combinedSecrets);
  }

  const parts: string[] = [];
  if (lang === 'ru') {
    parts.push(`Давайте разберём вопрос по шагам по теме «${topicLabel}».`);
    if (isHtmlImgTopic) {
      parts.push(
        'Тег `<img>` относится к одиночным (void) элементам HTML: он не оборачивает внутренний текст, а получает путь и описание через атрибуты `src` и `alt`, поэтому закрывающий тег не требуется.',
      );
    } else if (skillCue) {
      parts.push(skillCue);
    } else if (matchedFeedback) {
      parts.push(matchedFeedback.remediationStepRu);
    } else {
      parts.push('Выделите главное правило или ключевые данные в условии и проверьте их на простом примере.');
    }
    if (typeof ctx.learnerScore === 'number' && ctx.learnerScore < 70) {
      parts.push(`Текущий уровень по навыку: ${ctx.learnerScore}% — короткая практика поможет поднять результат выше 70%.`);
    }
    if (ctx.recentMistakes?.length) {
      parts.push(`Учтите недавнюю ошибку: ${ctx.recentMistakes[0]}.`);
    }
  } else {
    parts.push(`Keling, «${topicLabel}» mavzusini qadam-baqadam ko‘rib chiqamiz.`);
    if (isHtmlImgTopic) {
      parts.push(
        '`<img>` tegi HTML’da toq (void) element hisoblanadi: u ichida matn saqlamaydi, rasm manzili va izohi `src` hamda `alt` atributlari orqali beriladi, shu sababli yopiluvchi tegi bo‘lmaydi.',
      );
    } else if (skillCue) {
      parts.push(skillCue);
    } else if (matchedFeedback) {
      parts.push(matchedFeedback.remediationStep);
    } else {
      parts.push('Avval asosiy qoidani va shartdagi muhim ma’lumotlarni ajratib olib, sodda misolda tekshiring.');
    }
    if (typeof ctx.learnerScore === 'number' && ctx.learnerScore < 70) {
      parts.push(`Joriy ko‘nikma natijangiz ${ctx.learnerScore}% — qisqa mashq uni 70%+ ga chiqarishga yordam beradi.`);
    }
    if (ctx.recentMistakes?.length) {
      parts.push(`So‘nggi xato eslatmasi: ${ctx.recentMistakes[0]}.`);
    }
  }

  return sanitizeNoSpoilers(parts.join(' '), activeQuestion, combinedSecrets);
}

export async function buildNonEnglishDemoTutorReply(
  message: string,
  ctx: DemoTutorReplyContext = {},
): Promise<string> {
  let activeQuestion: Question | undefined;
  const extraSecrets: string[] = [];
  try {
    if (ctx.questionId || ctx.lessonId) {
      const data = await loadAllCourseDemoData();
      if (ctx.questionId) {
        activeQuestion = findQuestionAcrossCourses(data, ctx.questionId);
      }
      if (!activeQuestion && ctx.lessonId && data.SEED_LESSONS[ctx.lessonId]) {
        const seedLesson = data.SEED_LESSONS[ctx.lessonId];
        const lessonQuestions = [
          ...seedLesson.steps.map((s) => s.interactiveQuestion).filter(Boolean),
          seedLesson.reinforcementExercise,
          seedLesson.alternateExercise,
        ];
        for (const q of lessonQuestions) {
          extraSecrets.push(...collectSecretAnswers(q));
        }
      }
    }
  } catch {
    // Continue with runtime key + static secret fallbacks
  }
  return buildDemoTutorReply(message, ctx, activeQuestion, extraSecrets);
}
