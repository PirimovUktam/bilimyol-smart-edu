import {
  IAITutorService,
  AIExplanationRequest,
  AIExplanationResponse,
  GenerateQuestionRequest,
  GenerateReinforcementRequest,
  GenerateLessonRequest,
  GeneratedLessonResponse,
  GeneratedQuestionResponse,
  AskTutorRequest,
  AskTutorResponse,
} from './IAITutorService';
import {
  DEMO_AI_RESPONSES,
  SKILL_COACHING_NOTES,
  buildEnglishMistakeExplanation,
  buildEnglishTutorReply,
  buildNonEnglishDemoTutorReply,
  registerDemoLessonSecrets,
  registerDemoQuestionSecrets,
} from '../datasources/demoAiResponses';
import { getLocalizedMistakeFeedback } from '@/domain/entities/Question';
import {
  getQuestionAnswerKey,
  publishQuestionWithRegisteredKey,
  registerQuestionAnswerKey,
} from '@/core/runtime/questionAnswerKeys';

/** An authored AI question: the answer key is registered server-side, then stripped. */
type AuthoredQuestion = GeneratedQuestionResponse & { correctIndex: number; explanation: string };

const DEMO_TELEMETRY = {
  provider: 'deterministic-fallback',
  model: 'deterministic-fallback',
  isFallback: true,
  isDeterministicFallback: true,
  status: 200,
  latencyMs: 0,
  errorCategory: 'unconfigured',
} as const;

const publishAll = (questions: AuthoredQuestion[]): GeneratedQuestionResponse[] =>
  questions.map((question) => ({
    ...publishQuestionWithRegisteredKey(question),
    practiceItemId: question.id,
    isFormativeOnly: true,
    ...DEMO_TELEMETRY,
  }));

const publishTextInput = (question: GeneratedQuestionResponse): GeneratedQuestionResponse => {
  if (question.id && Array.isArray(question.acceptedAnswers) && question.acceptedAnswers.length > 0) {
    registerDemoQuestionSecrets(question.id, question.acceptedAnswers);
  }
  return {
    ...question,
    practiceItemId: question.id,
    isFormativeOnly: true,
    ...DEMO_TELEMETRY,
  };
};

function permuteFallbackQuestion(
  raw: AuthoredQuestion,
): Omit<AuthoredQuestion, 'correctIndex' | 'explanation'> {
  const options = Array.isArray(raw.options) ? raw.options : [];
  const current = raw.correctIndex;
  if (
    options.length < 2 ||
    typeof current !== 'number' ||
    !Number.isInteger(current) ||
    current < 0 ||
    current >= options.length
  ) {
    registerQuestionAnswerKey(raw);
    const clone: Partial<AuthoredQuestion> = { ...raw };
    delete clone.correctIndex;
    delete clone.explanation;
    return clone as Omit<AuthoredQuestion, 'correctIndex' | 'explanation'>;
  }

  const seed = `${raw.courseId}:${raw.skillId}:${raw.difficulty}:demo`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  const nextUint = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };

  const indices = options.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = nextUint() % (i + 1);
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  const permuted: AuthoredQuestion = {
    ...raw,
    options: indices.map((idx) => options[idx]),
    correctIndex: indices.indexOf(current),
  };
  registerQuestionAnswerKey(permuted);
  const clone: Partial<AuthoredQuestion> = { ...permuted };
  delete clone.correctIndex;
  delete clone.explanation;
  return clone as Omit<AuthoredQuestion, 'correctIndex' | 'explanation'>;
}

function registerDemoLessonQuestionSecrets(lesson: GeneratedLessonResponse): GeneratedLessonResponse {
  const lessonSecrets: string[] = [];
  for (const q of lesson.questions) {
    const qSecrets: string[] = [];
    if (Array.isArray(q.acceptedAnswers)) {
      qSecrets.push(...q.acceptedAnswers);
    }
    const key = getQuestionAnswerKey(q.id);
    if (key && key.options[key.correctIndex]) {
      qSecrets.push(key.options[key.correctIndex]);
    }
    if (qSecrets.length > 0) {
      registerDemoQuestionSecrets(q.id, qSecrets);
      lessonSecrets.push(...qSecrets);
    }
  }
  if (lessonSecrets.length > 0) {
    registerDemoLessonSecrets(lesson.lessonId, lessonSecrets);
  }
  return lesson;
}

export class DemoAITutorService implements IAITutorService {
  /**
   * Deterministic, zero-network offline explanation provider
   */
  async explainMistake(request: AIExplanationRequest): Promise<AIExplanationResponse> {
    // Artificial minimal latency (150ms) to feel natural without slowing down testing
    await new Promise((resolve) => setTimeout(resolve, 150));

    const isRu = request.language === 'ru';
    const lang: 'uz' | 'ru' = isRu ? 'ru' : 'uz';
    const matched = DEMO_AI_RESPONSES[request.questionId];

    if (matched) {
      if (request.questionId === 'q_math_func_01_step' || request.questionId === 'q_math_func_01_lesson') {
        const picked = request.selectedOption.trim();
        if (picked === '14') {
          return {
            tutorName: 'Yo‘lchi AI',
            title: isRu ? 'Нарушен порядок действий' : 'Amallar tartibi chalkashgan',
            explanation: isRu
              ? 'Вы сначала сложили 4 + 3 = 7 и умножили на 2 (получив 14), но в f(x) = 2x + 3 сначала выполняется умножение: 2·4 = 8, затем +3, верный ответ — 11.'
              : 'Siz avval 4 + 3 = 7 ni qo‘shib 2 ga ko‘paytirgansiz (14), ammo f(x) = 2x + 3 da avval ko‘paytirish bajariladi: 2·4 = 8, so‘ng +3 qo‘shiladi va natija 11 bo‘ladi.',
            remediationStep: isRu ? matched.remediationStepRu : matched.remediationStep,
            suggestedAction: isRu ? matched.suggestedActionRu : matched.suggestedAction,
            ...DEMO_TELEMETRY,
          };
        }
        if (picked === '9') {
          return {
            tutorName: 'Yo‘lchi AI',
            title: isRu ? 'Ошибка в умножении 2 × 4' : '2 × 4 ko‘paytmasida xato',
            explanation: isRu
              ? 'Проверьте умножение: 2 × 4 равно 8, а не 6. После прибавления свободного члена +3 получаем f(4) = 8 + 3 = 11.'
              : 'Ko‘paytirishni tekshiring: 2 × 4 ning natijasi 6 emas, 8 ga teng. So‘ng +3 ozod hadini qo‘shsak, f(4) = 8 + 3 = 11 chiqadi.',
            remediationStep: isRu ? matched.remediationStepRu : matched.remediationStep,
            suggestedAction: isRu ? matched.suggestedActionRu : matched.suggestedAction,
            ...DEMO_TELEMETRY,
          };
        }
        if (picked && picked !== '8' && picked !== '11') {
          return {
            tutorName: 'Yo‘lchi AI',
            title: isRu ? 'Проверка подстановки x = 4' : 'x = 4 qiymatini tekshirish',
            explanation: isRu
              ? `Выбранный ответ (${picked}) неверный. Подставьте x = 4 в f(x) = 2x + 3: сначала 2 × 4 = 8, затем 8 + 3 = 11.`
              : `Tanlangan javob (${picked}) noto‘g‘ri. f(x) = 2x + 3 formulasiga x = 4 ni qo‘ying: avval 2 × 4 = 8, so‘ng 8 + 3 = 11.`,
            remediationStep: isRu ? matched.remediationStepRu : matched.remediationStep,
            suggestedAction: isRu ? matched.suggestedActionRu : matched.suggestedAction,
            ...DEMO_TELEMETRY,
          };
        }
      }
      return {
        tutorName: 'Yo‘lchi AI',
        title: isRu ? matched.misconceptionTitleRu : matched.misconceptionTitle,
        explanation: isRu ? matched.explanationRu : matched.explanation,
        remediationStep: isRu ? matched.remediationStepRu : matched.remediationStep,
        suggestedAction: isRu ? matched.suggestedActionRu : matched.suggestedAction,
        ...DEMO_TELEMETRY,
      };
    }

    if (request.questionId === 'q_eng_lesson_interactive') {
      return {
        tutorName: 'Yo‘lchi AI',
        title: isRu
          ? 'Не учтено отрицание во времени'
          : 'Vaqt inkor iborasi e’tibordan chetda qolgan',
        explanation: isRu
          ? 'Вы верно услышали слово «four», но не обратили внимания на оборот «quarter to four» (без 15 минут четыре) и отрицание «not at four o\'clock».'
          : 'Siz asosiy "four" so‘zini to‘g‘ri eshitdingiz, ammo "quarter to four" (to‘rtga 15 daqiqa qoldi) va "not at four o\'clock" degan inkor iborasini noto‘g‘ri talqin qildingiz.',
        remediationStep: isRu
          ? 'Выражение «quarter to [hour]» всегда обозначает время на 15 минут раньше названного часа.'
          : '"quarter to [hour]" har doim aytilgan soatdan 15 daqiqa oldingi vaqtni bildiradi.',
        suggestedAction: isRu
          ? 'Давайте закрепим эту тему коротким упражнением.'
          : 'Keling, yana bitta qisqa mustahkamlash mashqini bajaramiz.',
        ...DEMO_TELEMETRY,
      };
    }

    if (request.courseId === 'course_eng_01') {
      const englishExplanation = await buildEnglishMistakeExplanation(request);
      return { ...englishExplanation, ...DEMO_TELEMETRY };
    }

    try {
      const [{ SEED_LESSONS }, { PLACEMENT_QUESTIONS }] = await Promise.all([
        import('../datasources/lessons'),
        import('../datasources/questions'),
      ]);
      const allStemQuestions = [
        ...Object.values(SEED_LESSONS).flatMap((l) => [
          ...l.steps.map((s) => s.interactiveQuestion).filter(Boolean),
          l.reinforcementExercise,
          l.alternateExercise,
        ]),
        ...(PLACEMENT_QUESTIONS[request.courseId] ?? []),
      ];
      const stemQuestion = allStemQuestions.find((q) => q?.id === request.questionId);
      if (stemQuestion) {
        const explanation = getLocalizedMistakeFeedback(stemQuestion, request.selectedOption, lang);
        const coaching = SKILL_COACHING_NOTES[stemQuestion.skillId || request.skillId]?.[lang];
        return {
          tutorName: 'Yo‘lchi AI',
          title: isRu ? 'Разбор ошибки' : 'Xatoni tahlil qilish',
          explanation,
          remediationStep:
            coaching ||
            (isRu
              ? 'Проверьте решение шаг за шагом и закрепите правило на новом примере.'
              : 'Yechimni qadamma-qadam tekshiring va qoidani yangi misolda mustahkamlang.'),
          suggestedAction: isRu
            ? 'Давайте закрепим этот навык коротким упражнением.'
            : 'Keling, ushbu ko‘nikmani mustahkamlash mashqi bilan tekshiramiz.',
          reinforcementNeeded: true,
          ...DEMO_TELEMETRY,
        };
      }
    } catch {
      // Fall through to deterministic generic fallback
    }

    // Generic pedagogical fallback for any other question
    if (request.language === 'ru') {
      const correctLineRu = request.correctOption
        ? `Правильный ответ: ${request.correctOption}.`
        : '';
      return {
        tutorName: 'Yo‘lchi AI',
        title: 'Разбор ошибки',
        explanation: `Выбранный ответ (${request.selectedOption}) неверный. ${correctLineRu}`.trim(),
        remediationStep: 'Проверьте решение шаг за шагом, чтобы закрепить тему.',
        suggestedAction: 'Давайте закрепим этот навык коротким упражнением.',
        ...DEMO_TELEMETRY,
      };
    }
    const correctLine = request.correctOption
      ? `To‘g‘ri javob: ${request.correctOption}.`
      : '';
    return {
      tutorName: 'Yo‘lchi AI',
      title: 'Xatoni tahlil qilish',
      explanation: `Siz tanlagan javob (${request.selectedOption}) to‘g‘ri emas. ${correctLine}`.trim(),
      remediationStep: 'Mavzuni to‘liq o‘zlashtirish uchun yechimni qadamma-qadam tekshirib chiqing.',
      suggestedAction: 'Keling, ushbu ko‘nikmani mustahkamlash mashqi bilan tekshiramiz.',
      ...DEMO_TELEMETRY,
    };
  }

  async generateLesson(request: GenerateLessonRequest): Promise<GeneratedLessonResponse> {
    return registerDemoLessonQuestionSecrets(this.buildDemoLesson(request));
  }

  private buildDemoLesson(request: GenerateLessonRequest): GeneratedLessonResponse {
    const topic = request.topic || request.skillId || 'Mavzu';
    const isRu = request.language === 'ru';
    const difficulty = request.difficulty || 'medium';
    const normalizedDifficulty = typeof difficulty === 'number'
      ? (difficulty <= 2 ? 'easy' : difficulty >= 4 ? 'hard' : 'medium')
      : difficulty;

    if (request.courseId === 'course_eng_01') {
      return {
        lessonId: `lesson_fallback_${request.skillId}_eng`,
        courseId: request.courseId,
        skillId: request.skillId,
        topic,
        level: request.level || 'intermediate',
        difficulty: normalizedDifficulty,
        title: isRu
          ? `Урок английского языка: ${topic}`
          : `${topic} bo‘yicha ingliz tili darsi`,
        summary: isRu
          ? 'Закрепление навыков английского: ключевые выражения, произношение и практика.'
          : 'Ingliz tili ko‘nikmalarini mustahkamlash: kalit iboralar, talaffuz va amaliy mashqlar.',
        objective: isRu
          ? 'Развитие аудирования, словарного запаса и грамматики.'
          : 'Tinglab tushunish, yangi so‘zlar va grammatika bo‘yicha bilimni oshirish.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: isRu ? '1. Основное правило и лексика' : '1. Asosiy Qoida va Lug‘at',
            content: isRu
              ? 'Для точного понимания текста и речи на английском обращайте внимание на ключевые слова и контекст.'
              : 'Ingliz tilida mazmunni to‘liq tushunish uchun kalit so‘zlarga va kontekstga e’tibor berish lozim.',
            highlightNotes: isRu
              ? ['Выделяйте ключевые слова', 'Проверяйте связь подлежащего и глагола']
              : ['Kalit so‘zlarni ajratib oling', 'Gapdagi asosiy fe’l va ot munosabatiga qarang'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'visual_example',
            title: isRu ? '2. Разбор аудиофразы' : '2. Audio Xabar Tahlili',
            content: isRu
              ? 'Прослушайте следующую аудиофразу и обратите внимание на произношение:'
              : 'Quyidagi audio to‘lqin va talaffuz ifodasini tinglang:',
            visualModelData: {
              type: 'audio_wave',
              speakerName: 'Sarah (Speaker)',
              audioTranscript: 'Consistent daily practice is the key to mastering English vocabulary.',
            },
          },
          {
            id: 'step_3',
            stepNumber: 3,
            type: 'concept',
            title: isRu ? '3. Практическое применение' : '3. Amaliy Qo‘llanish',
            content: isRu
              ? 'Закрепление изученных фраз в повседневной речи и письме.'
              : 'Mavzuni kundalik suhbat va yozuvda mustahkamlash qoidalari.',
          },
          {
            id: 'step_4',
            stepNumber: 4,
            type: 'interactive_question',
            title: isRu ? '4. Проверочный вопрос' : '4. Sinov Savoli',
            content: isRu
              ? 'Проверьте усвоенный материал с помощью следующего вопроса.'
              : 'O‘rgangan ko‘nikmangizni quyidagi savol bilan sinab ko‘ring.',
          },
        ],
        questions: publishAll([
          {
            id: 'q_demo_eng_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: 'What does "consistent daily practice" lead to according to the lesson?',
            options: ['Mastering vocabulary', 'Forgetting words', 'Reducing fluency', 'Changing grammar rules'],
            correctIndex: 0,
            explanation: isRu
              ? 'Согласно уроку, регулярная практика ведёт к уверенному владению словарным запасом.'
              : 'Darsga ko‘ra, doimiy mashq so‘z boyligini mukammal egallashga olib keladi.',
            difficulty: 'medium',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
          {
            id: 'q_demo_eng_2',
            courseId: request.courseId,
            skillId: request.skillId,
            text: 'Choose the correct word: "She has a very ___ understanding of the topic."',
            options: ['deep', 'deeply', 'depth', 'deepness'],
            correctIndex: 0,
            explanation: isRu
              ? 'Перед существительным используется прилагательное: «deep understanding».'
              : 'Otdan oldin sifat keladi: "deep understanding" — "juda chuqur tushuncha".',
            difficulty: 'medium',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
        ]),
        isAiGenerated: false,
        isFormativeOnly: true,
        ...DEMO_TELEMETRY,
      };
    }

    if (request.courseId === 'course_it') {
      if (request.skillId === 'skill_it_web') {
        const webQuestions: GeneratedQuestionResponse[] = [
          publishTextInput({
            id: 'q_demo_it_web_1',
            courseId: request.courseId,
            skillId: request.skillId,
            questionType: 'text_input',
            evaluationMode: 'code_exact',
            text: isRu
              ? 'Напишите HTML-тег ссылки с текстом `Kurslar`, ведущей на `/kurslar` (например: `<a href="...">...</a>`).'
              : 'HTML’da `/kurslar` manziliga olib boruvchi `Kurslar` yozuvli havola tegini yozing (masalan: `<a href="...">...</a>`).',
            options: [],
            acceptedAnswers: ['<a href="/kurslar">Kurslar</a>', "<a href='/kurslar'>Kurslar</a>"],
            wrongFeedback:
              'Giperhavola `<a>` tegi va `href="/kurslar"` atributi bilan yoziladi: `<a href="/kurslar">Kurslar</a>`.',
            wrongFeedbackRu:
              'Ссылка записывается тегом `<a>` с атрибутом `href="/kurslar"`: `<a href="/kurslar">Kurslar</a>`.',
            difficulty: normalizedDifficulty === 'hard' ? 'medium' : 'easy',
            isAiGenerated: false,
          }),
          ...publishAll([
            {
              id: 'q_demo_it_web_2',
              courseId: request.courseId,
              skillId: request.skillId,
              text: isRu
                ? 'Какой тег HTML5 является одиночным (void) и не требует закрывающего тега?'
                : 'HTML5 standartida qaysi teg toq (void) element hisoblanadi va yopiluvchi tegsiz yoziladi?',
              options: ['<img>', '<section>', '<a>', '<p>'],
              correctIndex: 0,
              explanation: isRu
                ? 'Теги `<img>`, `<br>` и `<input>` — одиночные (void) элементы без закрывающего тега.'
                : 'HTML5’da `<img>`, `<br>` va `<input>` toq (void) elementlar bo‘lib, yopiluvchi tegga ega emas.',
              difficulty: 'easy',
              isAiGenerated: false,
              isDeterministicFallback: true,
            },
          ]),
        ];
        return {
          lessonId: `lesson_fallback_${request.skillId}_it`,
          courseId: request.courseId,
          skillId: request.skillId,
          topic,
          level: request.level || 'intermediate',
          difficulty: normalizedDifficulty,
          title: isRu
            ? `Веб-разработка (HTML/CSS): ${topic}`
            : `${topic} bo‘yicha veb-dasturlash (HTML/CSS) darsi`,
          summary: isRu
            ? 'Семантическая структура HTML (`<section>`, `<main>`, `<a>`), одиночные теги (`<img>`) и базовые свойства CSS.'
            : 'HTML5 semantik teglari (`<section>`, `<main>`, `<a>`), toq (`<img>`) elementlar va CSS uslublash asoslari.',
          objective: isRu
            ? 'Научиться строить семантическую разметку HTML и оформлять её с помощью CSS.'
            : 'Semantik HTML tuzilmasini yozish, havola yaratish va CSS xossalarini to‘g‘ri qo‘llash.',
          estimatedMinutes: 15,
          steps: [
            {
              id: 'step_1',
              stepNumber: 1,
              type: 'concept',
              title: isRu ? '1. Семантические теги HTML и ссылки' : '1. Semantik HTML teglar va havolalar',
              content: isRu
                ? 'В HTML5 теги `<main>` и `<section>` задают логическую структуру страницы, `<a href="...">` создаёт ссылку, а одиночный тег `<img>` вставляет изображение без закрывающего тега.'
                : 'HTML5’da `<main>` va `<section>` sahifaning mantiqiy bo‘limlarini belgilaydi, `<a href="...">` giperhavola yaratadi, `<img>` esa yopiluvchi tegsiz (void) rasm elementidir.',
              highlightNotes: isRu
                ? [
                    '`<section>` группирует тематический блок страницы',
                    '`<a href="/kurslar">...</a>` задаёт адрес перехода',
                    '`<img>` и `<br>` — одиночные (void) теги без `</img>`',
                  ]
                : [
                    '`<section>` mavzuga oid sahifa bo‘limini ajratadi',
                    '`<a href="/kurslar">...</a>` o‘tish manzilini belgilaydi',
                    '`<img>` va `<br>` yopiluvchi tegsiz (void) elementlardir',
                  ],
            },
            {
              id: 'step_2',
              stepNumber: 2,
              type: 'visual_example',
              title: isRu ? '2. Пример HTML и CSS' : '2. HTML va CSS kod namunasi',
              content: isRu
                ? 'Изучите пример разметки и стилей:\n```html\n<section>\n  <h2>Veb dasturlash</h2>\n  <a href="/kurslar">Kurslar</a>\n  <img src="banner.png" alt="Web">\n</section>\n```\n```css\nh2 {\n  color: #4F46E5;\n  padding: 8px;\n}\n```'
                : 'Quyidagi HTML tuzilmasi va CSS qoidasini ko‘rib chiqing:\n```html\n<section>\n  <h2>Veb dasturlash</h2>\n  <a href="/kurslar">Kurslar</a>\n  <img src="banner.png" alt="Web">\n</section>\n```\n```css\nh2 {\n  color: #4F46E5;\n  padding: 8px;\n}\n```',
            },
            {
              id: 'step_3',
              stepNumber: 3,
              type: 'concept',
              title: isRu ? '3. Атрибуты и свойства CSS' : '3. Teg atributlari va CSS xossalari',
              content: isRu
                ? 'Атрибут `href` всегда указывается внутри открывающего тега `<a>`, а в CSS цвет текста задаётся свойством `color`, внутренние отступы — `padding`.'
                : '`href` atributi doimo ochiluvchi `<a>` tegi ichida yoziladi; CSS’da matn rangi `color`, ichki masofa esa `padding` bilan beriladi.',
            },
            {
              id: 'step_4',
              stepNumber: 4,
              type: 'interactive_question',
              title: isRu ? '4. Практическое задание' : '4. Amaliy kodlash topshirig‘i',
              content: isRu
                ? 'Напишите рабочий HTML-тег ссылки по заданным параметрам.'
                : 'Berilgan shart asosida HTML havola tegini yozing.',
            },
          ],
          questions: webQuestions,
          isAiGenerated: false,
          isFormativeOnly: true,
          ...DEMO_TELEMETRY,
        };
      }

      const pythonQuestions: GeneratedQuestionResponse[] = [
        ...publishAll([
          {
            id: 'q_demo_it_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: isRu
              ? 'В какие кавычки или символы заключается строковое значение (`str`) в Python?'
              : 'Python tilida matnli qiymat (string) qaysi belgilar ichida yoziladi?',
            options: isRu
              ? ['Двойные или одинарные кавычки', 'Квадратные скобки', 'Угловые скобки', 'Без символов']
              : ['Qo‘shtirnoq yoki bittalik tirnoq', 'Kvadrat qavslar', 'Katta-kichik belgilari', 'Hech qanday belgisiz'],
            correctIndex: 0,
            explanation: isRu
              ? 'В Python строки (`str`) пишутся в двойных (`"..."`) или одинарных (`\'...\'`) кавычках.'
              : 'Python’da satr (string) qo‘shtirnoq ("...") yoki bittalik tirnoq (\'...\') ichida yoziladi.',
            difficulty: 'easy',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
        ]),
        publishTextInput({
          id: 'q_demo_it_2',
          courseId: request.courseId,
          skillId: request.skillId,
          questionType: 'text_input',
          evaluationMode: 'code_exact',
          text: isRu
            ? 'Заполните пропуск в цикле Python, чтобы вывести числа `0, 1, 2`: `for i in ___:`'
            : 'Python’da `0, 1, 2` sonlarini chiqarish uchun `for i in ___:` bo‘sh joyiga mos funksiyani yozing.',
          options: [],
          acceptedAnswers: ['range(3)', 'range(0, 3)'],
          wrongFeedback:
            '`range(3)` funksiyasi `0, 1, 2` ketma-ketligini beradi (`3` kirmaydi).',
          wrongFeedbackRu:
            'Функция `range(3)` генерирует последовательность `0, 1, 2` (число `3` не включается).',
          difficulty: 'medium',
          isAiGenerated: false,
        }),
      ];
      return {
        lessonId: `lesson_fallback_${request.skillId}_it`,
        courseId: request.courseId,
        skillId: request.skillId,
        topic,
        level: request.level || 'intermediate',
        difficulty: normalizedDifficulty,
        title: isRu
          ? `Урок по Python: ${topic}`
          : `${topic} — Python dasturlash darsi`,
        summary: isRu
          ? 'Основы Python 3: переменные, типы данных и циклы `for`.'
          : 'Dasturlash asoslari, o‘zgaruvchilar, Python 3 turlari va `for` sikli mantiqi.',
        objective: isRu
          ? 'Освоить синтаксис Python 3, типы данных и написание циклов `for`.'
          : 'Python 3’da kod yozish, turlar va `for` sikli tushunchalarini o‘zlashtirish.',
        estimatedMinutes: 15,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: isRu ? '1. Что такое алгоритм?' : '1. Algoritm nima?',
            content: isRu
              ? 'Алгоритм — это точная последовательность шагов, которую программа выполняет для достижения цели.'
              : 'Algoritm — bu belgilangan maqsadga erishish uchun kompyuter bajarishi kerak bo‘lgan qadamma-qadam ko‘rsatmalar ketma-ketligidir.',
            highlightNotes: isRu
              ? ['Порядок шагов важен', 'Каждый шаг должен быть однозначным']
              : ['Ketma-ketlik buzilmasligi shart', 'Har bir qadam aniq va tushunarli bo‘lishi lozim'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'visual_example',
            title: isRu ? '2. Пример цикла `for` в Python' : '2. Python’da `for` sikli namunasi',
            content: isRu
              ? 'Изучите, как `for` и `range(3)` перебирают числа от `0` до `2`:\n```python\nname = "Ali"\nfor i in range(3):\n    print(i, name)\n```'
              : 'Quyidagi Python 3 kodida `for` sikli va `range(3)` qanday ishlashini ko‘ring:\n```python\nname = "Ali"\nfor i in range(3):\n    print(i, name)\n```',
          },
          {
            id: 'step_3',
            stepNumber: 3,
            type: 'concept',
            title: isRu ? '3. Переменные и типы данных' : '3. O‘zgaruvchilar va ma’lumot turlari',
            content: isRu
              ? 'В Python числа без кавычек имеют тип `int`, текст в кавычках — `str`, а логические значения — `bool` (`True`/`False`).'
              : 'Dasturda ma’lumotlarni saqlash uchun o‘zgaruvchilardan foydalaniladi: butun sonlar (`int`), matnlar (`str`) va mantiqiy qiymatlar (`bool`).',
          },
          {
            id: 'step_4',
            stepNumber: 4,
            type: 'interactive_question',
            title: isRu ? '4. Практический тест' : '4. Amaliy Test',
            content: isRu
              ? 'Проверьте знание синтаксиса Python.'
              : 'Quyidagi Python savoliga javob bering.',
          },
        ],
        questions: pythonQuestions,
        isAiGenerated: false,
        isFormativeOnly: true,
        ...DEMO_TELEMETRY,
      };
    }

    if (request.courseId === 'course_logic') {
      const isPuzzles = request.skillId === 'skill_logic_puzzles';
      if (isPuzzles) {
        return {
          lessonId: `lesson_fallback_${request.skillId}_logic`,
          courseId: request.courseId,
          skillId: request.skillId,
          topic,
          level: request.level || 'intermediate',
          difficulty: normalizedDifficulty,
          title: isRu
            ? `Логическая дедукция: ${topic}`
            : `${topic} bo‘yicha mantiqiy deduksiya darsi`,
          summary: isRu
            ? 'Условные суждения, силлогизмы и таблицы исключений для достоверных выводов.'
            : 'Shartli mulohazalar, sillogizmlar va istisno jadvallari orqali asoslangan xulosalar chiqarish.',
          objective: isRu
            ? 'Выводить единственно верное логическое следствие из заданных условий.'
            : 'Berilgan shartlardan yagona mantiqiy xulosani ajrata olish.',
          estimatedMinutes: 12,
          steps: [
            {
              id: 'step_1',
              stepNumber: 1,
              type: 'concept',
              title: isRu ? '1. Правило дедуктивного вывода' : '1. Deduktiv xulosa qoidasi',
              content: isRu
                ? 'Если все элементы множества A обладают свойством B, а объект x принадлежит A, то x обязательно обладает свойством B.'
                : 'Agar barcha A to‘plamidagi elementlar B xossaga ega bo‘lsa va x obyekt A ga tegishli bo‘lsa, u holda x ham albatta B xossaga ega bo‘ladi.',
              highlightNotes: isRu
                ? ['Не путайте условие и следствие', 'Обратное утверждение не всегда истинно']
                : ['Shartni va natijani aralashtirib yubormang', 'Teskari shart har doim ham rost bo‘lavermaydi'],
            },
            {
              id: 'step_2',
              stepNumber: 2,
              type: 'visual_example',
              title: isRu ? '2. Разбор условной цепочки' : '2. Shartli zanjir misoli',
              content: isRu
                ? 'Если идёт дождь → дорога мокрая. Дождь идёт, значит дорога мокрая. Но из мокрой дороги не следует, что шёл именно дождь (её могли полить).'
                : 'Agar yomg‘ir yog‘sa → yo‘l ho‘l bo‘ladi. Yomg‘ir yog‘moqda — demak yo‘l ho‘l. Ammo yo‘l ho‘l bo‘lishining o‘zidan albatta yomg‘ir yog‘gani kelib chiqmaydi.',
            },
            {
              id: 'step_3',
              stepNumber: 3,
              type: 'interactive_question',
              title: isRu ? '3. Логическая проверка' : '3. Mantiqiy sinov',
              content: isRu
                ? 'Выберите достоверный вывод по заданным условиям.'
                : 'Berilgan shartlardan to‘g‘ri xulosani tanlang.',
            },
          ],
          questions: publishAll([
            {
              id: 'q_demo_logic_puz_1',
              courseId: request.courseId,
              skillId: request.skillId,
              text: isRu
                ? 'Если условия A → B и B → C истинны, какой вывод обязательно верен?'
                : 'Agar A → B va B → C shartlari rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?',
              options: ['A → C', 'C → A', 'B → A', 'C → B'],
              correctIndex: 0,
              explanation: isRu
                ? 'По правилу транзитивности из A → B и B → C следует A → C.'
                : 'Tranzitivlik qoidasiga ko‘ra A → B va B → C dan A → C kelib chiqadi.',
              difficulty: 'medium',
              isAiGenerated: false,
              isDeterministicFallback: true,
            },
            {
              id: 'q_demo_logic_puz_2',
              courseId: request.courseId,
              skillId: request.skillId,
              text: isRu
                ? 'Дано «Если P, то Q» истинно и Q ложно. Что можно точно сказать о P?'
                : '«Agar P bo‘lsa, Q» rost va Q yolg‘on bo‘lsa, P haqida qaysi xulosa aniq?',
              options: isRu
                ? ['P ложно', 'P истинно', 'Данных недостаточно', 'Q истинно']
                : ['P yolg‘on', 'P rost', 'Ma’lumot yetarli emas', 'Q rost'],
              correctIndex: 0,
              explanation: isRu
                ? 'По закону контрапозиции (modus tollens), если следствие Q ложно, посылка P тоже ложна.'
                : 'Kontrapozitsiya (modus tollens) qoidasiga ko‘ra natija Q yolg‘on bo‘lsa, shart P ham yolg‘on bo‘ladi.',
              difficulty: 'medium',
              isAiGenerated: false,
              isDeterministicFallback: true,
            },
          ]),
          isAiGenerated: false,
          isFormativeOnly: true,
          ...DEMO_TELEMETRY,
        };
      }

      return {
        lessonId: `lesson_fallback_${request.skillId}_logic`,
        courseId: request.courseId,
        skillId: request.skillId,
        topic,
        level: request.level || 'intermediate',
        difficulty: normalizedDifficulty,
        title: isRu
          ? `Логические закономерности: ${topic}`
          : `${topic} bo‘yicha mantiqiy qonuniyatlar darsi`,
        summary: isRu
          ? 'Определение числовых и графических закономерностей по разности и отношению.'
          : 'Sonli va shakl qonuniyatlarini farq hamda nisbat orqali aniqlash.',
        objective: isRu
          ? 'Продолжать числовые последовательности по однозначному правилу.'
          : 'Mantiqiy ketma-ketliklarni bir qiymatli qonuniyat asosida davom ettirish.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: isRu ? '1. Логическая закономерность' : '1. Mantiqiy qonuniyat',
            content: isRu
              ? 'Каждый следующий член последовательности строится по устойчивой разности или отношению. Например, в ряду 3, 9, 27, 81 каждый элемент умножается на 3.'
              : 'Ketma-ketlikdagi har bir keyingi had oldingi hadlar orasidagi barqaror ayirma yoki ko‘paytma qonuniyati asosida shakllanadi. Masalan, 3, 9, 27, 81 qatorida har bir had 3 ga ko‘paytirilmoqda.',
            highlightNotes: isRu
              ? ['Проверьте разность или множитель между соседними членами', 'Сверьте правило минимум на 4–5 элементах']
              : ['Farqlar orasidagi oraliqni o‘rganing', 'Ko‘paytirish yoki qo‘shish mantiqini kamida 4–5 had ustida tekshiring'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'visual_example',
            title: isRu ? '2. Разбор числового ряда' : '2. Sonli qator tahlili',
            content: isRu
              ? 'В ряду 5, 11, 17, 23, 29 разность между соседями постоянна (+6), поэтому следующий элемент равен 29 + 6 = 35.'
              : '5, 11, 17, 23, 29 qatorida qo‘shni hadlar farqi o‘zgarmas (+6), shuning uchun keyingi had 29 + 6 = 35 bo‘ladi.',
          },
          {
            id: 'step_3',
            stepNumber: 3,
            type: 'interactive_question',
            title: isRu ? '3. Логическая задача' : '3. Mantiqiy boshqotirma',
            content: isRu
              ? 'Найдите следующее число в последовательности.'
              : 'Ketma-ketlikdagi keyingi sonni toping.',
          },
        ],
        questions: publishAll([
          {
            id: 'q_demo_logic_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: isRu
              ? 'Продолжите последовательность: 2, 4, 8, 16, 32, ?'
              : 'Ketma-ketlikni davom ettiring: 2, 4, 8, 16, 32, ?',
            options: ['64', '48', '56', '72'],
            correctIndex: 0,
            explanation: isRu
              ? 'Каждый элемент в 2 раза больше предыдущего: 32 × 2 = 64.'
              : 'Har bir had oldingisidan 2 barobar katta: 32 × 2 = 64.',
            difficulty: 'medium',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
          {
            id: 'q_demo_logic_2',
            courseId: request.courseId,
            skillId: request.skillId,
            text: isRu
              ? 'Найдите следующий элемент ряда: 4, 9, 14, 19, 24, ?'
              : 'Qatordagi keyingi sonni toping: 4, 9, 14, 19, 24, ?',
            options: ['29', '28', '30', '34'],
            correctIndex: 0,
            explanation: isRu
              ? 'К каждому следующему члену прибавляется 5: 24 + 5 = 29.'
              : 'Har bir keyingi hadga 5 qo‘shib boriladi: 24 + 5 = 29.',
            difficulty: 'easy',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
        ]),
        isAiGenerated: false,
        isFormativeOnly: true,
        ...DEMO_TELEMETRY,
      };
    }

    // Default: Mathematics
    return {
      lessonId: `lesson_fallback_${request.skillId}`,
      courseId: request.courseId,
      skillId: request.skillId,
      topic,
      level: request.level || 'intermediate',
      difficulty: normalizedDifficulty,
      title: isRu
        ? `Интерактивный урок: ${topic}`
        : `${topic} bo‘yicha interaktiv dars`,
      summary: isRu
        ? 'Основные теоретические правила и практические примеры по теме.'
        : 'Asosiy nazariy qoidalar va amaliy namunalar jamlanmasi.',
      objective: isRu
        ? 'Закрепить ключевые понятия и вычисления по теме.'
        : 'Mavzu bo‘yicha tushunchalarni mustahkamlash.',
      estimatedMinutes: 15,
      steps: [
        {
          id: 'step_1',
          stepNumber: 1,
          type: 'concept',
          title: isRu ? 'Основное понятие' : 'Asosiy tushuncha',
          content: isRu
            ? 'Линейная функция задаётся формулой f(x) = kx + b.'
            : 'Chiziqli funksiya f(x) = kx + b ko‘rinishida ifodalanadi.',
          highlightNotes: isRu
            ? ['k — угловой коэффициент', 'b — свободный член']
            : ['k — burchak koeffitsiyenti', 'b — ozod had'],
        },
        {
          id: 'step_2',
          stepNumber: 2,
          type: 'formula',
          title: isRu ? 'Правило вычисления' : 'Hisoblash qoidasi',
          content: isRu
            ? 'Подстановка заданного значения x в формулу функции.'
            : 'x ning berilgan qiymatini formulaga qo‘yib hisoblash.',
          formulaData: {
            latex: 'f(x) = 2x + 3',
            description: isRu ? 'Формула линейной функции' : 'Chiziqli funksiya formulasi',
            variables: [
              { symbol: 'x', meaning: isRu ? 'Аргумент' : 'Argument' },
              { symbol: 'f(x)', meaning: isRu ? 'Значение функции' : 'Funksiya qiymati' },
            ],
          },
        },
        {
          id: 'step_3',
          stepNumber: 3,
          type: 'concept',
          title: isRu ? 'Разбор примера' : 'Misol tahlili',
          content: isRu
            ? 'При x = 1 получаем f(1) = 2(1) + 3 = 5; при x = 2 получаем f(2) = 2(2) + 3 = 7.'
            : 'Agar x = 1 bo‘lsa, f(1) = 2(1) + 3 = 5; x = 2 bo‘lsa, f(2) = 2(2) + 3 = 7 bo‘ladi.',
        },
        {
          id: 'step_4',
          stepNumber: 4,
          type: 'interactive_question',
          title: isRu ? 'Закрепление' : 'Mustahkamlash',
          content: isRu
            ? 'Проверьте себя на интерактивном вопросе.'
            : 'O‘rganganlaringizni sinab ko‘ring.',
        },
      ],
      questions: publishAll([
        {
          id: 'q_demo_1',
          courseId: request.courseId,
          skillId: request.skillId,
          text: isRu
            ? 'Дана функция f(x) = 2x + 3. Чему равно f(4)?'
            : 'f(x) = 2x + 3 funksiya berilgan. x = 4 bo‘lganda f(4) nechaga teng?',
          formulaLatex: 'f(x) = 2x + 3',
          options: ['11', '8', '14', '9'],
          correctIndex: 0,
          explanation: isRu
            ? 'Подставляем аргумент: f(4) = 2×4 + 3 = 8 + 3 = 11.'
            : 'Argument o‘rniga qo‘yamiz: f(4) = 2×4 + 3 = 8 + 3 = 11.',
          difficulty: 'medium',
          isAiGenerated: false,
          isDeterministicFallback: true,
        },
        {
          id: 'q_demo_2',
          courseId: request.courseId,
          skillId: request.skillId,
          text: isRu
            ? 'Дана функция f(x) = 3x - 1. Чему равно f(3)?'
            : 'f(x) = 3x - 1 funksiya berilgan. x = 3 bo‘lganda f(3) nechaga teng?',
          formulaLatex: 'f(x) = 3x - 1',
          options: ['8', '10', '6', '9'],
          correctIndex: 0,
          explanation: 'f(3) = 3×3 − 1 = 9 − 1 = 8.',
          difficulty: 'medium',
          isAiGenerated: false,
          isDeterministicFallback: true,
        },
      ]),
      isAiGenerated: false,
      isFormativeOnly: true,
      ...DEMO_TELEMETRY,
    };
  }

  async generateQuestion(request: GenerateQuestionRequest): Promise<GeneratedQuestionResponse> {
    return this.buildFallbackQuestion(request, request.difficulty);
  }

  async generateReinforcement(request: GenerateReinforcementRequest): Promise<GeneratedQuestionResponse> {
    return this.buildFallbackQuestion(request, 'easy');
  }

  private buildFallbackQuestion(
    request: { courseId: string; skillId: string; language?: 'uz' | 'ru' },
    difficulty: 'easy' | 'medium' | 'hard',
  ): GeneratedQuestionResponse {
    const isRu = request.language === 'ru';
    const qId = `q_fallback_${request.skillId}_${difficulty}`;
    const base = {
      id: qId,
      practiceItemId: qId,
      courseId: request.courseId,
      skillId: request.skillId,
      difficulty,
      isAiGenerated: false,
      isFormativeOnly: true,
      ...DEMO_TELEMETRY,
    } as const;

    // Subject-scoped deterministic fallbacks — a math question must never be
    // served for English / IT / logic courses (and vice versa). The answer key
    // is registered server-side (demo) and stripped from the client payload.
    switch (request.courseId) {
      case 'course_eng_01':
        return permuteFallbackQuestion({
          ...base,
          text: isRu
            ? 'Закрепление: какое время использовано в предложении “She is reading a book”?'
            : 'Mustahkamlash: “She is reading a book” gapida fe’l qaysi zamonida ishlatilgan?',
          options: ['Present Continuous', 'Past Simple', 'Future Simple', 'Present Perfect'],
          correctIndex: 0,
          explanation: isRu
            ? '“is reading” — настоящее длительное время (Present Continuous).'
            : '“is reading” — hozirgi davomiy zamon (Present Continuous).',
        });
      case 'course_it':
        if (request.skillId === 'skill_it_web') {
          return permuteFallbackQuestion({
            ...base,
            text: isRu
              ? 'Закрепление: как называются теги HTML без закрывающего тега, например `<img src="pic.png" alt="Фото">`?'
              : 'Mustahkamlash: HTML’da `<img src="pic.png" alt="Rasm">` kabi yopiluvchi tegsiz elementlar qanday ataladi?',
            options: isRu
              ? ['Одиночные (void) элементы', 'Заголовочные элементы', 'CSS-селекторы', 'Блоки циклов']
              : ['Toq (void) elementlar', 'Sarlavha elementlari', 'CSS selektorlar', 'Sikl bloklari'],
            correctIndex: 0,
            explanation: isRu
              ? 'В стандарте HTML5 `<img>`, `<br>` и `<input>` — это одиночные (void) элементы, у которых нет закрывающего тега.'
              : 'HTML5 standartida `<img>`, `<br>` va `<input>` toq (void) elementlar bo‘lib, ularning yopiluvchi tegi bo‘lmaydi.',
          });
        }
        return permuteFallbackQuestion({
          ...base,
          text: isRu
            ? 'Закрепление: когда завершается цикл `for` в Python?'
            : 'Mustahkamlash: Python’dagi `for` sikli qachon yakunlanadi?',
          options: isRu
            ? [
                'Когда элементы последовательности заканчиваются',
                'Всегда после первого шага',
                'Всегда после 10 повторений',
                'Только при ошибке программы',
              ]
            : [
                'Berilgan ketma-ketlik elementlari tugaganda',
                'Faqat 1-qadamdan keyin',
                'Doim 10 marta ishlagach',
                'Faqat dastur xato berganda',
              ],
          correctIndex: 0,
          explanation: isRu
            ? 'Цикл `for` в Python автоматически завершается после перебора всех элементов последовательности (например, `range()` или списка).'
            : 'Python’da `for` sikli berilgan ketma-ketlik (masalan, `range()` yoki ro‘yxat) elementlari tugaganda avtomatik yakunlanadi.',
        });
      case 'course_logic':
        if (request.skillId === 'skill_logic_puzzles') {
          return permuteFallbackQuestion({
            ...base,
            text: isRu
              ? 'Закрепление: если верны условия A → B и B → C, какой вывод обязательно верен?'
              : 'Mustahkamlash: Agar A → B va B → C rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?',
            options: ['C → A', 'B → A', 'A → C', 'C → B'],
            correctIndex: 2,
            explanation: isRu
              ? 'По правилу транзитивности из A → B и B → C следует A → C.'
              : 'Tranzitivlik qoidasiga ko‘ra A → B va B → C shartlaridan A → C kelib chiqadi.',
          });
        }
        return permuteFallbackQuestion({
          ...base,
          text: isRu
            ? 'Закрепление: какое число продолжает ряд 2, 4, 8, 16, 32, ...?'
            : 'Mustahkamlash: 2, 4, 8, 16, 32, ... ketma-ketligidagi keyingi son qaysi?',
          options: ['48', '56', '64', '72'],
          correctIndex: 2,
          explanation: isRu
            ? 'Каждый следующий элемент в 2 раза больше предыдущего: 32 × 2 = 64.'
            : 'Har bir had oldingisidan 2 barobar katta: 32 × 2 = 64.',
        });
      case 'course_math_01':
        return permuteFallbackQuestion({
          ...base,
          text: isRu
            ? 'Закрепление: дана функция f(x) = 3x + 2. Чему равно f(2)?'
            : 'Mustahkamlash: f(x) = 3x + 2 funksiya berilgan. Agar x = 2 bo‘lsa, f(2) nechaga teng?',
          formulaLatex: 'f(x) = 3x + 2',
          options: ['8', '6', '7', '5'],
          correctIndex: 0,
          explanation: isRu ? 'f(2) = 3×2 + 2 = 6 + 2 = 8.' : 'f(2) = 3×2 + 2 = 6 + 2 = 8.',
        });
      default:
        return permuteFallbackQuestion({
          ...base,
          text: isRu
            ? 'Закрепление: повторите правило темы и проверьте понимание на ещё одном примере.'
            : 'Mustahkamlash: ushbu mavzuni qayta ko‘rib chiqish va misollar yechish tavsiya etiladi.',
          options: isRu
            ? ['Понятно', 'Нужно повторить', 'Есть вопросы', 'Потренируюсь ещё']
            : ['Tushundim', 'Qayta ko‘rish kerak', 'Savollarim bor', 'Yana mashq qilaman'],
          correctIndex: 0,
          explanation: isRu
            ? 'Решите ещё несколько похожих заданий для закрепления темы.'
            : 'Mavzuni mustahkamlash uchun qo‘shimcha misollar yechib ko‘ring.',
        });
    }
  }

  async askTutor(request: AskTutorRequest): Promise<AskTutorResponse> {
    if (request.courseId === 'course_eng_01') {
      const englishReply = await buildEnglishTutorReply(request);
      return { ...englishReply, ...DEMO_TELEMETRY };
    }
    return {
      tutorName: 'Yo‘lchi AI',
      answer: await buildNonEnglishDemoTutorReply(request.message, request),
      isAiGenerated: false,
      ...DEMO_TELEMETRY,
    };
  }
}

export const demoAITutorService = new DemoAITutorService();
