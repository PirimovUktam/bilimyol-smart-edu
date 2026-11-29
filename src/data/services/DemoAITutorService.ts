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
  buildDemoTutorReply,
  buildEnglishMistakeExplanation,
  buildEnglishTutorReply,
} from '../datasources/demoAiResponses';
import { getLocalizedMistakeFeedback } from '@/domain/entities/Question';
import { publishQuestionWithRegisteredKey } from '@/core/runtime/questionAnswerKeys';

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
    const topic = request.topic || request.skillId || 'Mavzu';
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
        title: `${topic} bo‘yicha ingliz tili darsi`,
        summary: 'Ingliz tili ko‘nikmalarini mustahkamlash: kalit iboralar, talaffuz va amaliy mashqlar.',
        objective: 'Tinglab tushunish, yangi so‘zlar va grammatika bo‘yicha bilimni oshirish.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. Asosiy Qoida va Lug‘at',
            content: 'Ingliz tilida mazmunni to‘liq tushunish uchun kalit so‘zlarga va kontekstga e’tibor berish lozim.',
            highlightNotes: ['Kalit so‘zlarni ajratib oling', 'Gapdagi asosiy fe’l va ot munosabatiga qarang'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'visual_example',
            title: '2. Audio Xabar Tahlili',
            content: 'Quyidagi audio to‘lqin va talaffuz ifodasini tinglang:',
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
            title: '3. Amaliy Qo‘llanish',
            content: 'Mavzuni kundalik suhbat va yozuvda mustahkamlash qoidalari.',
          },
          {
            id: 'step_4',
            stepNumber: 4,
            type: 'interactive_question',
            title: '4. Sinov Savoli',
            content: 'O‘rgangan ko‘nikmangizni quyidagi savol bilan sinab ko‘ring.',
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
            explanation: 'Darsga ko‘ra, doimiy mashq so‘z boyligini mukammal egallashga olib keladi.',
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
            explanation: 'Otdan oldin sifat keladi: "deep understanding" — "juda chuqur tushuncha".',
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
      return {
        lessonId: `lesson_fallback_${request.skillId}_it`,
        courseId: request.courseId,
        skillId: request.skillId,
        topic,
        level: request.level || 'intermediate',
        difficulty: normalizedDifficulty,
        title: `${topic} bo‘yicha IT va dasturlash darsi`,
        summary: 'Dasturlash asoslari, o‘zgaruvchilar va algoritmlash mantiqi.',
        objective: 'Kod yozish va kompyuter fanlari tushunchalarini o‘zlashtirish.',
        estimatedMinutes: 15,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. Algoritm nima?',
            content: 'Algoritm — bu belgilangan maqsadga erishish uchun kompyuter bajarishi kerak bo‘lgan qadamma-qadam ko‘rsatmalar ketma-ketligidir.',
            highlightNotes: ['Ketma-ketlik buzilmasligi shart', 'Har bir qadam aniq va tushunarli bo‘lishi lozim'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'concept',
            title: '2. O‘zgaruvchilar va ma’lumot turlari',
            content: 'Dasturda ma’lumotlarni saqlash uchun o‘zgaruvchilardan (variables) foydalaniladi: sonlar, matnlar va mantiqiy qiymatlar.',
          },
          {
            id: 'step_3',
            stepNumber: 3,
            type: 'interactive_question',
            title: '3. Amaliy Test',
            content: 'Quyidagi kod natijasini aniqlang.',
          },
        ],
        questions: publishAll([
          {
            id: 'q_demo_it_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: 'Python tilida matnli qiymat (string) qaysi belgilar ichida yoziladi?',
            options: ['Qo‘shtirnoq yoki bittalik tirnoq', 'Kvadrat qavslar', 'Katta-kichik belgilari', 'Hech qanday belgisiz'],
            correctIndex: 0,
            explanation: 'Python’da satr (string) qo‘shtirnoq ("...") yoki bittalik tirnoq (\'...\') ichida yoziladi.',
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
          title: `${topic} bo‘yicha mantiqiy deduksiya darsi`,
          summary: 'Shartli mulohazalar, sillogizmlar va istisno jadvallari orqali asoslangan xulosalar chiqarish.',
          objective: 'Berilgan shartlardan yagona mantiqiy xulosani ajrata olish.',
          estimatedMinutes: 12,
          steps: [
            {
              id: 'step_1',
              stepNumber: 1,
              type: 'concept',
              title: '1. Deduktiv xulosa qoidasi',
              content: 'Agar barcha A to‘plamidagi elementlar B xossaga ega bo‘lsa va x obyekt A ga tegishli bo‘lsa, u holda x ham albatta B xossaga ega bo‘ladi.',
              highlightNotes: ['Shartni va natijani aralashtirib yubormang', 'Teskari shart har doim ham rost bo‘lavermaydi'],
            },
            {
              id: 'step_2',
              stepNumber: 2,
              type: 'interactive_question',
              title: '2. Mantiqiy sinov',
              content: 'Berilgan shartlardan to‘g‘ri xulosani tanlang.',
            },
          ],
          questions: publishAll([
            {
              id: 'q_demo_logic_puz_1',
              courseId: request.courseId,
              skillId: request.skillId,
              text: 'Agar A → B va B → C shartlari rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?',
              options: ['A → C', 'C → A', 'B → A', 'C → B'],
              correctIndex: 0,
              explanation: 'Tranzitivlik qoidasiga ko‘ra A → B va B → C dan A → C kelib chiqadi.',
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
        title: `${topic} bo‘yicha mantiqiy qonuniyatlar darsi`,
        summary: 'Sonli va shakl qonuniyatlarini farq hamda nisbat orqali aniqlash.',
        objective: 'Mantiqiy ketma-ketliklarni bir qiymatli qonuniyat asosida davom ettirish.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. Mantiqiy qonuniyat',
            content: 'Ketma-ketlikdagi har bir keyingi had oldingi hadlar orasidagi barqaror ayirma yoki ko‘paytma qonuniyati asosida shakllanadi. Masalan, 3, 9, 27, 81 qatorida har bir had 3 ga ko‘paytirilmoqda.',
            highlightNotes: ['Farqlar orasidagi oraliqni o‘rganing', 'Ko‘paytirish yoki qo‘shish mantiqini kamida 4–5 had ustida tekshiring'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'interactive_question',
            title: '2. Mantiqiy boshqotirma',
            content: 'Ketma-ketlikdagi keyingi sonni toping.',
          },
        ],
        questions: publishAll([
          {
            id: 'q_demo_logic_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: 'Ketma-ketlikni davom ettiring: 2, 4, 8, 16, 32, ?',
            options: ['64', '48', '56', '72'],
            correctIndex: 0,
            explanation: 'Har bir had oldingisidan 2 barobar katta: 32 × 2 = 64.',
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

    // Default: Mathematics
    return {
      lessonId: `lesson_fallback_${request.skillId}`,
      courseId: request.courseId,
      skillId: request.skillId,
      topic,
      level: request.level || 'intermediate',
      difficulty: normalizedDifficulty,
      title: `${topic} bo‘yicha interaktiv dars`,
      summary: 'Asosiy nazariy qoidalar va amaliy namunalar jamlanmasi.',
      objective: 'Mavzu bo‘yicha tushunchalarni mustahkamlash.',
      estimatedMinutes: 15,
      steps: [
        {
          id: 'step_1',
          stepNumber: 1,
          type: 'concept',
          title: 'Asosiy tushuncha',
          content: 'Chiziqli funksiya f(x) = kx + b ko‘rinishida ifodalanadi.',
          highlightNotes: ['k — burchak koeffitsiyenti', 'b — ozod had'],
        },
        {
          id: 'step_2',
          stepNumber: 2,
          type: 'formula',
          title: 'Hisoblash qoidasi',
          content: 'x ning berilgan qiymatini formulaga qo‘yib hisoblash.',
          formulaData: {
            latex: 'f(x) = 2x + 3',
            description: 'Chiziqli funksiya formulasi',
            variables: [
              { symbol: 'x', meaning: 'Argument' },
              { symbol: 'f(x)', meaning: 'Funksiya qiymati' },
            ],
          },
        },
        {
          id: 'step_3',
          stepNumber: 3,
          type: 'concept',
          title: 'Misol tahlili',
          content: 'Agar x = 1 bo‘lsa, f(1) = 2(1) + 3 = 5; x = 2 bo‘lsa, f(2) = 2(2) + 3 = 7 bo‘ladi.',
        },
        {
          id: 'step_4',
          stepNumber: 4,
          type: 'interactive_question',
          title: 'Mustahkamlash',
          content: 'O‘rganganlaringizni sinab ko‘ring.',
        },
      ],
      questions: publishAll([
        {
          id: 'q_demo_1',
          courseId: request.courseId,
          skillId: request.skillId,
          text: 'f(x) = 2x + 3 funksiya berilgan. x = 4 bo‘lganda f(4) nechaga teng?',
          formulaLatex: 'f(x) = 2x + 3',
          options: ['11', '8', '14', '9'],
          correctIndex: 0,
          explanation: 'Argument o‘rniga qo‘yamiz: f(4) = 2×4 + 3 = 8 + 3 = 11.',
          difficulty: 'medium',
          isAiGenerated: false,
          isDeterministicFallback: true,
        },
        {
          id: 'q_demo_2',
          courseId: request.courseId,
          skillId: request.skillId,
          text: 'f(x) = 3x - 1 funksiya berilgan. x = 3 bo‘lganda f(3) nechaga teng?',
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
        return publishQuestionWithRegisteredKey({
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
          return publishQuestionWithRegisteredKey({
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
        return publishQuestionWithRegisteredKey({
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
          return publishQuestionWithRegisteredKey({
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
        return publishQuestionWithRegisteredKey({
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
        return publishQuestionWithRegisteredKey({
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
        return publishQuestionWithRegisteredKey({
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
      answer: buildDemoTutorReply(request.message, request),
      isAiGenerated: false,
      ...DEMO_TELEMETRY,
    };
  }
}

export const demoAITutorService = new DemoAITutorService();
