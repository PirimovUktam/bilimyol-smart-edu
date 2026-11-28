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
  buildEnglishMistakeExplanation,
  buildEnglishTutorReply,
} from '../datasources/demoAiResponses';
import { publishQuestionWithRegisteredKey } from '@/core/runtime/questionAnswerKeys';

/** An authored AI question: the answer key is registered server-side, then stripped. */
type AuthoredQuestion = GeneratedQuestionResponse & { correctIndex: number; explanation: string };

const publishAll = (questions: AuthoredQuestion[]): GeneratedQuestionResponse[] =>
  questions.map((question) => publishQuestionWithRegisteredKey(question));

export class DemoAITutorService implements IAITutorService {
  /**
   * Deterministic, zero-network offline explanation provider
   */
  async explainMistake(request: AIExplanationRequest): Promise<AIExplanationResponse> {
    // Artificial minimal latency (150ms) to feel natural without slowing down testing
    await new Promise((resolve) => setTimeout(resolve, 150));

    const matched = DEMO_AI_RESPONSES[request.questionId];

    if (matched) {
      if (request.questionId === 'q_eng_lesson_interactive' && request.language === 'ru') {
        return {
          tutorName: 'Yo‘lchi AI',
          title: 'Не учтено отрицание во времени',
          explanation:
            'Вы верно услышали слово «four», но не обратили внимания на оборот «quarter to four» (без 15 минут четыре) и отрицание «not at four o\'clock».',
          remediationStep: 'Выражение «quarter to [hour]» всегда обозначает время на 15 минут раньше названного часа.',
          suggestedAction: 'Давайте закрепим эту тему коротким упражнением.',
          isDeterministicFallback: true,
        };
      }
      return {
        tutorName: 'Yo‘lchi AI',
        title: matched.misconceptionTitle,
        explanation: matched.explanation,
        remediationStep: matched.remediationStep,
        suggestedAction: matched.suggestedAction,
        isDeterministicFallback: true,
      };
    }

    if (request.courseId === 'course_eng_01') {
      return await buildEnglishMistakeExplanation(request);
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
        isDeterministicFallback: true,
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
      isDeterministicFallback: true,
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
        isDeterministicFallback: true,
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
        isDeterministicFallback: true,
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
          isDeterministicFallback: true,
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
        isDeterministicFallback: true,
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
      isDeterministicFallback: true,
    };
  }

  async generateQuestion(request: GenerateQuestionRequest): Promise<GeneratedQuestionResponse> {
    return this.buildFallbackQuestion(request, request.difficulty);
  }

  async generateReinforcement(request: GenerateReinforcementRequest): Promise<GeneratedQuestionResponse> {
    return this.buildFallbackQuestion(request, 'easy');
  }

  private buildFallbackQuestion(
    request: { courseId: string; skillId: string },
    difficulty: 'easy' | 'medium' | 'hard',
  ): GeneratedQuestionResponse {
    const base = {
      id: `q_fallback_${request.skillId}_${difficulty}`,
      courseId: request.courseId,
      skillId: request.skillId,
      difficulty,
      isAiGenerated: false,
      isDeterministicFallback: true,
    } as const;

    // Subject-scoped deterministic fallbacks — a math question must never be
    // served for English / IT / logic courses (and vice versa). The answer key
    // is registered server-side (demo) and stripped from the client payload.
    switch (request.courseId) {
      case 'course_eng_01':
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlash: “She is reading a book” gapida fe’l qaysi zamonida ishlatilgan?',
          options: ['Present Continuous', 'Past Simple', 'Future Simple', 'Present Perfect'],
          correctIndex: 0,
          explanation: '“is reading” — hozirgi davomiy zamon (Present Continuous).',
        });
      case 'course_it':
        if (request.skillId === 'skill_it_web') {
          return publishQuestionWithRegisteredKey({
            ...base,
            text: 'Mustahkamlash: HTML’da `<img src="pic.png" alt="Rasm">` kabi yopiluvchi tegsiz elementlar qanday ataladi?',
            options: ['Toq (void) elementlar', 'Sarlavha elementlari', 'CSS selektorlar', 'Sikl bloklari'],
            correctIndex: 0,
            explanation: 'HTML5 standartida `<img>`, `<br>` va `<input>` toq (void) elementlar bo‘lib, ularning yopiluvchi tegi bo‘lmaydi.',
          });
        }
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlash: Python’dagi `for` sikli qachon yakunlanadi?',
          options: [
            'Berilgan ketma-ketlik elementlari tugaganda',
            'Faqat 1-qadamdan keyin',
            'Doim 10 marta ishlagach',
            'Faqat dastur xato berganda',
          ],
          correctIndex: 0,
          explanation: 'Python’da `for` sikli berilgan ketma-ketlik (masalan, `range()` yoki ro‘yxat) elementlari tugaganda avtomatik yakunlanadi.',
        });
      case 'course_logic':
        if (request.skillId === 'skill_logic_puzzles') {
          return publishQuestionWithRegisteredKey({
            ...base,
            text: 'Mustahkamlash: Agar A → B va B → C rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?',
            options: ['C → A', 'B → A', 'A → C', 'C → B'],
            correctIndex: 2,
            explanation: 'Tranzitivlik qoidasiga ko‘ra A → B va B → C shartlaridan A → C kelib chiqadi.',
          });
        }
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlash: 2, 4, 8, 16, 32, ... ketma-ketligidagi keyingi son qaysi?',
          options: ['48', '56', '64', '72'],
          correctIndex: 2,
          explanation: 'Har bir had oldingisidan 2 barobar katta: 32 × 2 = 64.',
        });
      case 'course_math_01':
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlash: f(x) = 3x + 2 funksiya berilgan. Agar x = 2 bo‘lsa, f(2) nechaga teng?',
          formulaLatex: 'f(x) = 3x + 2',
          options: ['8', '6', '7', '5'],
          correctIndex: 0,
          explanation: 'f(2) = 3×2 + 2 = 6 + 2 = 8.',
        });
      default:
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlash: ushbu mavzuni qayta ko‘rib chiqish va misollar yechish tavsiya etiladi.',
          options: ['Tushundim', 'Qayta ko‘rish kerak', 'Savollarim bor', 'Yana mashq qilaman'],
          correctIndex: 0,
          explanation: 'Mavzuni mustahkamlash uchun qo‘shimcha misollar yechib ko‘ring.',
        });
    }
  }

  async askTutor(request: AskTutorRequest): Promise<AskTutorResponse> {
    if (request.courseId === 'course_eng_01') {
      return await buildEnglishTutorReply(request);
    }
    const topic = request.topic || 'bu mavzu';
    return {
      tutorName: 'Yo‘lchi AI',
      answer: request.language === 'ru'
        ? 'Давайте разберём вопрос по шагам. Какое правило здесь подходит? Попробуйте применить его к простому примеру.'
        : `${topic} bo‘yicha savolingiz juda yaxshi! Keling, birgalikda qadam-baqadam ko‘rib chiqamiz: avval asosiy qoidani eslaysizmi? Uni birgalikda misolda qo‘llab ko‘ramiz.`,
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }
}

export const demoAITutorService = new DemoAITutorService();
