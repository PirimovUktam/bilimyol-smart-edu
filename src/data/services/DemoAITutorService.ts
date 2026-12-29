import {
  IAITutorService,
  AIExplanationRequest,
  AIExplanationResponse,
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
          tutorName: 'Yölçi AI',
          title: 'Не учтено отрицание во времени',
          explanation:
            'Вы верно услышали слово «four», но не обратили внимания на оборот «quarter to four» (без 15 минут четыре) и отрицание «not at four o\'clock».',
          remediationStep: 'Выражение «quarter to [hour]» всегда обозначает время на 15 минут раньше названного часа.',
          suggestedAction: 'Давайте закрепим эту тему коротким упражнением.',
          isDeterministicFallback: true,
        };
      }
      return {
        tutorName: 'Yölçi AI',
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

    if (request.courseId === 'course_turkish_01') {
      if (request.language === 'en') {
        const correctEn = request.correctOption ? request.correctOption : 'check the rule below';
        return {
          tutorName: 'Yölçi AI · Turkish Speaking Partner',
          title: '5-step Turkish mistake review',
          explanation:
            `1) Your choice: “${request.selectedOption}”.\n` +
            `2) Correct Turkish version: “${correctEn}”.\n` +
            `3) Why it was incorrect: Turkish relies on vowel harmony (Ünlü Uyumu), case suffixes (-de/-da, -den/-dan, -(y)e/-(y)a), and false friends (Yalancı Eş Değerler).\n` +
            `4) Natural spoken phrasing: “${correctEn}”.`,
          remediationStep: '5) Repeat the correct phrase aloud twice and build one similar short sentence about your day.',
          suggestedAction: 'Reinforce this form in the speaking studio and continue to the next exercise.',
          isDeterministicFallback: true,
        };
      }
      if (request.language === 'ru') {
        const correctRu = request.correctOption ? request.correctOption : 'проверьте правило ниже';
        return {
          tutorName: 'Yölçi AI · Turkça Suhbatdoş',
          title: '5-шаговый разбор турецкого выражения',
          explanation:
            `1) Ваш ответ: «${request.selectedOption}».\n` +
            `2) Правильный вариант: «${correctRu}».\n` +
            `3) Почему ошибка: в турецком важны гармония гласных (Ünlü Uyumu), падежные аффиксы (-de/-da, -den/-dan, -(y)e/-(y)a) и «ложные друзья» (Yalancı Eş Değerler).\n` +
            `4) Как говорят носители: «${correctRu}».`,
          remediationStep: '5) Повторите вслух верный вариант 2 раза и составьте ещё одну похожую фразу о своём дне.',
          suggestedAction: 'Закрепите форму в студии речи и переходите к следующему упражнению.',
          isDeterministicFallback: true,
        };
      }
      const correctUz = request.correctOption ? request.correctOption : 'quyidagi qoidaga mos variant';
      return {
        tutorName: 'Yölçi AI · Turkça Suhbatdoş',
        title: 'Turk tili 5 bosqiçli xato tahlili',
        explanation:
          `1) Siz aytgan/tanlagan variant: «${request.selectedOption}».\n` +
          `2) Töğri turkça variant: «${correctUz}».\n` +
          `3) Nima uçun xato: turk tilida unlilar uyğunligi (Ünlü Uyumu), kelişik qöşimçalari (-de/-da, -(y)e/-(y)a, -den/-dan) yoki özbekça–turkça soxta döstlar (Yalancı Eş Değer) farq qiladi.\n` +
          `4) Tabiiyroq jonli turkcha ifoda: «${correctUz}».`,
        remediationStep: '5) Qayta maşq: töğri variantni ovoz çiqarib 2 marta ayting va özingizga mos 1 ta yangi turkça gap tuzing.',
        suggestedAction: 'Gapiriş studiyasida 0.75× va 1.0× tezlikda shadowing qilib mustahkamlang.',
        isDeterministicFallback: true,
      };
    }

    if (request.courseId === 'course_physics_01') {
      if (request.language === 'en') {
        const correctEn = request.correctOption ? `Correct answer: ${request.correctOption}.` : '';
        return {
          tutorName: 'Yölçi AI',
          title: 'Physics law & SI units review',
          explanation: `Your selected answer (${request.selectedOption}) does not match the physical law or SI unit conversion. ${correctEn}`.trim(),
          remediationStep: 'Convert every quantity into base SI units (m, kg, s, A, K), check the formula dimensions, and recalculate.',
          suggestedAction: 'Explore the variable relationship in the virtual lab and solve a short follow-up problem.',
          isDeterministicFallback: true,
        };
      }
      if (request.language === 'ru') {
        const correctRu = request.correctOption ? `Верный ответ: ${request.correctOption}.` : '';
        return {
          tutorName: 'Yölçi AI',
          title: 'Физический разбор решения',
          explanation: `Выбранный вариант (${request.selectedOption}) не согласуется с физическим законом и единицами СИ. ${correctRu}`.trim(),
          remediationStep: 'Переведите все величины в базовые единицы СИ (м, кг, с, А, К), проверьте размерность формулы и подставьте данные повторно.',
          suggestedAction: 'Проверьте зависимость величин в виртуальной лаборатории урока и решите закрепляющую задачу.',
          isDeterministicFallback: true,
        };
      }
      const correctUz = request.correctOption ? `Töğri javob: ${request.correctOption}.` : '';
      return {
        tutorName: 'Yölçi AI',
        title: 'Fizik qonun va SI birliklari tahlili',
        explanation: `Siz tanlagan javob (${request.selectedOption}) fizik munosabat yoki ölçov birliklari ötkazişiga mos kelmadi. ${correctUz}`.trim(),
        remediationStep: 'Avval berilgan barça kattaliklarni SI asosiy birliklariga (m, kg, s, A, K) keltiring, söngra fizik qonun formulasida ölçamliklarni tekşirib qayta hisoblang.',
        suggestedAction: 'Virtual laboratoriyada parametrlarni özgartirib boğlanişni kuzating va mustahkamlaş masalasini işlang.',
        isDeterministicFallback: true,
      };
    }

    // Generic pedagogical fallback for any other question
    if (request.language === 'en') {
      const correctLineEn = request.correctOption
        ? `Correct answer: ${request.correctOption}.`
        : '';
      return {
        tutorName: 'Yölçi AI',
        title: 'Mistake review',
        explanation: `Your selected answer (${request.selectedOption}) is not correct. ${correctLineEn}`.trim(),
        remediationStep: 'Review the solution step by step to solidify this topic.',
        suggestedAction: 'Let’s reinforce this skill with a short practice exercise.',
        isDeterministicFallback: true,
      };
    }
    if (request.language === 'ru') {
      const correctLineRu = request.correctOption
        ? `Правильный ответ: ${request.correctOption}.`
        : '';
      return {
        tutorName: 'Yölçi AI',
        title: 'Разбор ошибки',
        explanation: `Выбранный ответ (${request.selectedOption}) неверный. ${correctLineRu}`.trim(),
        remediationStep: 'Проверьте решение шаг за шагом, чтобы закрепить тему.',
        suggestedAction: 'Давайте закрепим этот навык коротким упражнением.',
        isDeterministicFallback: true,
      };
    }
    const correctLine = request.correctOption
      ? `Töğri javob: ${request.correctOption}.`
      : '';
    return {
      tutorName: 'Yölçi AI',
      title: 'Xatoni tahlil qiliş',
      explanation: `Siz tanlagan javob (${request.selectedOption}) töğri emas. ${correctLine}`.trim(),
      remediationStep: 'Mavzuni töliq özlaştiriş uçun yeçimni qadamma-qadam tekşirib çiqing.',
      suggestedAction: 'Keling, uşbu könikmani mustahkamlaş maşqi bilan tekşiramiz.',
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
        title: `${topic} böyiça ingliz tili darsi`,
        summary: 'Ingliz tili könikmalarini mustahkamlaş: kalit iboralar, talaffuz va amaliy maşqlar.',
        objective: 'Tinglab tuşuniş, yangi sözlar va grammatika böyiça bilimni oşiriş.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. Asosiy Qoida va Luğat',
            content: 'Ingliz tilida mazmunni töliq tuşuniş uçun kalit sözlarga va kontekstga e’tibor beriş lozim.',
            highlightNotes: ['Kalit sözlarni ajratib oling', 'Gapdagi asosiy fe’l va ot munosabatiga qarang'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'visual_example',
            title: '2. Audio Xabar Tahlili',
            content: 'Quyidagi audio tölqin va talaffuz ifodasini tinglang:',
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
            title: '3. Amaliy Qöllaniş',
            content: 'Mavzuni kundalik suhbat va yozuvda mustahkamlaş qoidalari.',
          },
          {
            id: 'step_4',
            stepNumber: 4,
            type: 'interactive_question',
            title: '4. Sinov Savoli',
            content: 'Örgangan könikmangizni quyidagi savol bilan sinab köring.',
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
            explanation: 'Darsga köra, doimiy maşq söz boyligini mukammal egallaşga olib keladi.',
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
            explanation: 'Otdan oldin sifat keladi: "deep understanding" — "juda çuqur tuşunça".',
            difficulty: 'medium',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
        ]),
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    if (request.courseId === 'course_turkish_01') {
      return {
        lessonId: `lesson_fallback_${request.skillId}_turkish`,
        courseId: request.courseId,
        skillId: request.skillId,
        topic,
        level: request.level || 'intermediate',
        difficulty: normalizedDifficulty,
        title: `${topic} böyiça jonli turk tili maşqi`,
        summary: 'Jonli muloqot, unlilar uyğunligi (Ünlü Uyumu), özbekça L1 qiyos va talaffuz amaliyoti.',
        objective: 'Kundalik turkça suhbatda töğri qöşimça va tabiiy iboralarni qöllaş.',
        estimatedMinutes: 11,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. SEE & UNDERSTAND · Unlilar uyğunligi',
            content: 'Turk tilida -ler/-lar va -de/-da qöşimçalari sözning oxirgi unlisiga moslaşadi: ince (e, i, ö, ü) → -ler/-de, kalın (a, ı, o, u) → -lar/-da.',
            highlightNotes: ['ev → evler → evlerde', 'okul → okullar → okullarda'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'interactive_question',
            title: '2. PRACTICE · Qöşimça tekşiruvi',
            content: 'Katta unli uyğunligiga qarab töğri variantni tanlang.',
          },
        ],
        questions: publishAll([
          {
            id: 'q_demo_tr_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: '«Men İstanbulda yaşayman» gapining töğri turkça şaklini tanlang:',
            options: [
              'İstanbul’da yaşıyorum.',
              'İstanbul’de yaşıyorum.',
              'İstanbul’dan yaşıyorum.',
              'İstanbul’a yaşıyorum.',
            ],
            correctIndex: 0,
            explanation: 'İstanbul sözining oxirgi unlisi «u» (kalın), örin-payt kelişigi «-da» böladi: İstanbul’da yaşıyorum.',
            difficulty: 'easy',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
        ]),
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    if (request.courseId === 'course_physics_01') {
      return {
        lessonId: `lesson_fallback_${request.skillId}_physics`,
        courseId: request.courseId,
        skillId: request.skillId,
        topic,
        level: request.level || 'intermediate',
        difficulty: normalizedDifficulty,
        title: `${topic} böyiça interaktiv fizika darsi`,
        summary: 'Fizik hodisa, SI birliklar tahlili, matematik qonun va Milliy sertifikat masalalari.',
        objective: 'Fizik qonun mohiyatini tajriba, grafik va SI birliklarida mustaqil qöllaş.',
        estimatedMinutes: 15,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. Fizik hodisa va qonuniyat',
            content: 'Jismga ta’sir etuvçi natijaviy kuç uning massasi va olgan tezlanişi köpaytmasiga teng bölib, barça hisoblaşlar SI tizimida (m, kg, s, N) bajariladi.',
            highlightNotes: ['Barça kattaliklarni SI tizimiga ötkazing', 'Kuç va tezlaniş vektorlari bir yönalişda böladi'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'formula',
            title: '2. Asosiy fizik formula',
            content: 'Nyutonning ikkinçi qonuni va SI birliklari ölçamligi.',
            formulaData: {
              latex: '\\vec{a} = \\frac{\\vec{F}_{\\text{nat}}}{m}, \\qquad 1\\text{ N} = 1\\text{ kg}\\cdot\\text{m/s}^2',
              description: 'Tezlaniş natijaviy kuçga töğri va massaga teskari proporsional.',
              variables: [
                { symbol: 'F_nat', meaning: 'Natijaviy kuç (N)' },
                { symbol: 'm', meaning: 'Jism massasi (kg)' },
                { symbol: 'a', meaning: 'Tezlaniş (m/s²)' },
              ],
            },
          },
          {
            id: 'step_3',
            stepNumber: 3,
            type: 'interactive_question',
            title: '3. Fizik bilim tekşiruvi',
            content: 'SI birliklarida hisoblab töğri javobni belgilang.',
          },
        ],
        questions: publishAll([
          {
            id: 'q_demo_phys_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: 'Massasi m = 4 kg bölgan jismga F = 20 N natijaviy kuç ta’sir etsa, jism qanday tezlaniş oladi?',
            formulaLatex: 'a = \\frac{F}{m}',
            options: ['5 m/s²', '80 m/s²', '0,2 m/s²', '16 m/s²'],
            correctIndex: 0,
            explanation: 'Nyutonning II qonuniga köra a = F / m = 20 N / 4 kg = 5 m/s².',
            difficulty: 'medium',
            isAiGenerated: false,
            isDeterministicFallback: true,
          },
        ]),
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    if (request.courseId === 'course_logic') {
      return {
        lessonId: `lesson_fallback_${request.skillId}_logic`,
        courseId: request.courseId,
        skillId: request.skillId,
        topic,
        level: request.level || 'intermediate',
        difficulty: normalizedDifficulty,
        title: `${topic} böyiça mantiqiy fikrlaş darsi`,
        summary: 'Deduktiv mantiq, naqşlar va tahliliy xulosalar çiqariş.',
        objective: 'Mantiqiy ketma-ketliklarni töğri topiş va qaror qabul qiliş.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. Mantiqiy Qonuniyat',
            content: 'Ketma-ketlikdagi har bir keyingi son oldingi hadlarning özaro qonuniyati asosida şakllanadi.',
            highlightNotes: ['Farqlar orasidagi oraliqni örganing', 'Köpaytiriş yoki qöşiş mantiqini tekşiring'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'interactive_question',
            title: '2. Mantiqiy Boşqotirma',
            content: 'Ketma-ketlikdagi keyingi sonni toping.',
          },
        ],
        questions: publishAll([
          {
            id: 'q_demo_logic_1',
            courseId: request.courseId,
            skillId: request.skillId,
            text: 'Ketma-ketlikni davom ettiring: 2, 4, 8, 16, ?',
            options: ['32', '24', '30', '64'],
            correctIndex: 0,
            explanation: 'Har bir had oldingisidan 2 baravar katta: 16 × 2 = 32.',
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
      title: `${topic} böyiça interaktiv dars`,
      summary: 'Asosiy nazariy qoidalar va amaliy namunalar jamlanmasi.',
      objective: 'Mavzu böyiça tuşunçalarni mustahkamlaş.',
      estimatedMinutes: 15,
      steps: [
        {
          id: 'step_1',
          stepNumber: 1,
          type: 'concept',
          title: 'Asosiy tuşunça',
          content: 'Çiziqli funksiya f(x) = kx + b körinişida ifodalanadi.',
          highlightNotes: ['k — burçak koeffitsiyenti', 'b — ozod had'],
        },
        {
          id: 'step_2',
          stepNumber: 2,
          type: 'formula',
          title: 'Hisoblaş qoidasi',
          content: 'x ning berilgan qiymatini formulaga qöyib hisoblaş.',
          formulaData: {
            latex: 'f(x) = 2x + 3',
            description: 'Çiziqli funksiya formulasi',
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
          content: 'Agar x = 4 bölsa, f(4) = 2(4) + 3 = 11 böladi.',
        },
        {
          id: 'step_4',
          stepNumber: 4,
          type: 'interactive_question',
          title: 'Mustahkamlaş',
          content: 'Örganganlaringizni sinab köring.',
        },
      ],
      questions: publishAll([
        {
          id: 'q_demo_1',
          courseId: request.courseId,
          skillId: request.skillId,
          text: 'f(x) = 2x + 3 funksiya berilgan. x = 4 bölganda f(4) neçaga teng?',
          formulaLatex: 'f(4) = 2(4) + 3',
          options: ['11', '8', '14', '9'],
          correctIndex: 0,
          explanation: 'Argument örniga qöyamiz: f(4) = 2×4 + 3 = 8 + 3 = 11.',
          difficulty: 'medium',
          isAiGenerated: false,
          isDeterministicFallback: true,
        },
        {
          id: 'q_demo_2',
          courseId: request.courseId,
          skillId: request.skillId,
          text: 'f(x) = 3x - 1 funksiya berilgan. x = 3 bölganda f(3) neçaga teng?',
          formulaLatex: 'f(3) = 3(3) - 1',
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

  async askTutor(request: AskTutorRequest): Promise<AskTutorResponse> {
    const lang = request.language === 'ru' ? 'ru' : request.language === 'en' ? 'en' : 'uz';
    const userLine = (request.message ?? '').trim();
    const demoPrefix =
      lang === 'ru'
        ? '[Демо-режим — офлайн-подсказка]'
        : lang === 'en'
        ? '[Demo mode — offline sample guidance]'
        : '[Namuna rejimi — oflayn maslahat]';
    const signInFooter =
      lang === 'ru'
        ? 'Для полноценного живого ИИ-наставника войдите в аккаунт.'
        : lang === 'en'
        ? 'Sign in to unlock full live Yölçi AI tutoring.'
        : 'Töliq jonli Yölçi AI ustozidan foydalaniş uçun hisobingizga kiring.';

    // Safe step-by-step arithmetic parser for direct math expressions like "5 + 7" or "18 / 3"
    const mathMatch = userLine.match(/(-?\d+(?:\.\d+)?)\s*([+\-−*×/÷])\s*(-?\d+(?:\.\d+)?)/);
    if (mathMatch) {
      const a = Number(mathMatch[1]);
      const op = mathMatch[2];
      const b = Number(mathMatch[3]);
      if ((op === '/' || op === '÷') && b === 0) {
        const answer =
          lang === 'ru'
            ? `${demoPrefix}\nРазбор выражения «${userLine}»: деление на 0 в математике не определено — ни одно число при умножении на 0 не даёт ${a === 0 ? 'однозначный результат' : a}.\n${signInFooter}`
            : lang === 'en'
            ? `${demoPrefix}\nBreakdown for "${userLine}": division by 0 is undefined in mathematics because no single number multiplied by 0 yields ${a === 0 ? 'a unique result' : a}.\n${signInFooter}`
            : `${demoPrefix}\n«${userLine}» misoli tahlili: matematikada 0 ga böliş aniqlanmagan — heç qaysi sonni 0 ga köpaytirib ${a === 0 ? 'yagona natija' : a} olib bölmaydi.\n${signInFooter}`;
        return { tutorName: 'Yölçi AI', answer, isAiGenerated: false, isDeterministicFallback: true };
      }
      let result: number | null = null;
      let opSymbol = op;
      if (op === '+') result = a + b;
      else if (op === '-' || op === '−') { result = a - b; opSymbol = '−'; }
      else if (op === '*' || op === '×') { result = a * b; opSymbol = '×'; }
      else if ((op === '/' || op === '÷') && b !== 0) { result = Number((a / b).toFixed(4)); opSymbol = '÷'; }

      if (result !== null) {
        const answer =
          lang === 'ru'
            ? `${demoPrefix}\nДавайте разберём вопрос по шагам: «${userLine}».\n1) Выделяем числа: ${a} и ${b}, действие: ${opSymbol}.\n2) Вычисляем: ${a} ${opSymbol} ${b} = ${result}.\n3) Проверка: убедитесь, что знак и порядок действий верны.\n${signInFooter}`
            : lang === 'en'
            ? `${demoPrefix}\nLet's solve "${userLine}" step by step:\n1) Identify the values: ${a} and ${b} with operation ${opSymbol}.\n2) Compute: ${a} ${opSymbol} ${b} = ${result}.\n3) Quick check: verify the sign and operation.\n${signInFooter}`
            : `${demoPrefix}\n«${userLine}» misolini qadamma-qadam yeçamiz:\n1) Sonlarni ajratamiz: ${a} va ${b}, amal: ${opSymbol}.\n2) Hisoblaymiz: ${a} ${opSymbol} ${b} = ${result}.\n3) Tekşiruv: amal işorasi va natijani teskari amal bilan tekşiring.\n${signInFooter}`;
        return { tutorName: 'Yölçi AI', answer, isAiGenerated: false, isDeterministicFallback: true };
      }
    }

    if (request.courseId === 'course_eng_01') {
      const reply = await buildEnglishTutorReply(request);
      return {
        ...reply,
        answer: `${demoPrefix}\n${reply.answer}\n\n${signInFooter}`,
      };
    }

    if (request.courseId === 'course_turkish_01') {
      const topic = request.topic || 'Kundalik muloqot';
      return {
        tutorName: 'Yölçi AI · Turkça Suhbatdoş',
        answer:
          lang === 'ru'
            ? `${demoPrefix}\nРазбираем ваш запрос по теме «${topic}»:\n` +
              `1) Ваша фраза: «${userLine}»\n` +
              `2) Ориентир по-турецки: проверьте падежный аффикс (-de/-da/-te/-ta) и основу слова.\n` +
              `3) Гармония гласных (Ünlü Uyumu): подбирайте гласную аффикса к последнему слогу корня.\n` +
              `4) Естественный порядок слов: подлежащее + дополнение + глагол в конце.\n` +
              `5) Ваш ход: перепишите фразу в 1–2 простых турецких предложениях.\n${signInFooter}`
            : lang === 'en'
            ? `${demoPrefix}\nSample 5-step guidance for "${topic}":\n` +
              `1) Your phrase: "${userLine}"\n` +
              `2) Turkish check: verify case suffixes (-de/-da/-te/-ta) and consonant softening.\n` +
              `3) Vowel harmony (Ünlü Uyumu): match the suffix vowel to the last vowel of the stem.\n` +
              `4) Natural word order: subject + object/place + verb at the end.\n` +
              `5) Your turn: rewrite your sentence in 1–2 short Turkish lines.\n${signInFooter}`
            : `${demoPrefix}\n«${topic}» mavzusi böyiça 5 bosqiçli namunaviy tahlil:\n` +
              `1) Siz yozgan gap: «${userLine}»\n` +
              `2) Tekşiruv: kelişik qöşimçalari (-de/-da/-te/-ta) va tildagi jarangsizlaşuvni tekşiring.\n` +
              `3) Unlilar uyğunligi (Ünlü Uyumu): qöşimça unlisini özakning oxirgi böğiniga moslang.\n` +
              `4) Tabiiy söz tartibi: ega + töldiruvçi/hol + fe’l (gap oxirida).\n` +
              `5) Qayta maşq: şu qolipda 1–2 ta qisqa turkça gap tuzib köring.\n${signInFooter}`,
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    if (request.courseId === 'course_physics_01') {
      const topic = request.topic || (lang === 'ru' ? 'физическое явление' : lang === 'en' ? 'this physics topic' : 'fizik hodisa');
      const promptRefRu = userLine ? `ваш вопрос «${userLine}» ` : '';
      const promptRefEn = userLine ? `"${userLine}" (${topic})` : topic;
      const promptRefUz = userLine ? `«${userLine}» savolini ` : '';
      return {
        tutorName: 'Yölçi AI',
        answer:
          lang === 'ru'
            ? `${demoPrefix}\nРазберём ${promptRefRu}по теме «${topic}»:\n1) Определите физическое явление и переведите данные в СИ (м, кг, с).\n2) Запишите связывающий закон и проверьте размерность ответа.\n${signInFooter}`
            : lang === 'en'
            ? `${demoPrefix}\nSample physics breakdown for ${promptRefEn}:\n1) Identify the physical law and convert all given values to SI units (m, kg, s).\n2) Substitute step by step and check the resulting unit.\n${signInFooter}`
            : `${demoPrefix}\n${promptRefUz}«${topic}» böyiça bosqiçma-bosqiç tahlil qilamiz:\n1) Kattaliklarni SI birliklariga (m, kg, s) ötkazing.\n2) Tegişli fizik qonunni yozib, ölçamlikni tekşiring.\n${signInFooter}`,
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    if (!userLine) {
      const answer =
        lang === 'ru'
          ? `${demoPrefix}\nНапишите конкретный вопрос или пример (например, «5 + 7» или правило по теме), и я покажу разбор по шагам.\n${signInFooter}`
          : lang === 'en'
          ? `${demoPrefix}\nEnter a specific question or example (such as "5 + 7" or a topic rule) for step-by-step sample guidance.\n${signInFooter}`
          : `${demoPrefix}\nAniq savol yoki misol yozing (masalan, «5 + 7» yoki mavzu qoidasi) — qadamma-qadam namunaviy izoh beraman.\n${signInFooter}`;
      return { tutorName: 'Yölçi AI', answer, isAiGenerated: false, isDeterministicFallback: true };
    }

    const lower = userLine.toLowerCase();
    const topic = request.topic || (lang === 'ru' ? 'выбранная тема' : lang === 'en' ? 'this topic' : 'bu mavzu');
    const isSquareOrAlgebra = /kvadrat|квадрат|square|\(a|x\^2|tenglama|уравнен|equation/.test(lower);
    const isFractionOrPercent = /kasr|дроб|fraction|foiz|процент|%/.test(lower);

    const specificHint = isSquareOrAlgebra
      ? lang === 'ru'
        ? 'Используйте формулу (a ± b)² = a² ± 2ab + b²: сначала возведите в квадрат оба члена, затем добавьте удвоенное произведение.'
        : lang === 'en'
        ? 'Use the identity (a ± b)² = a² ± 2ab + b² (or isolate the variable step by step on both sides).'
        : '(a ± b)² = a² ± 2ab + b² qoidasini qöllang yoki tenglamaning ikki tomonida bir xil amalni bajaring.'
      : isFractionOrPercent
      ? lang === 'ru'
        ? 'Приведите дроби к общему знаменателю или переведите проценты в долю от 100 перед вычислением.'
        : lang === 'en'
        ? 'Find a common denominator for fractions, or convert percentages to parts per 100 first.'
        : 'Kasrlarni umumiy maxrajga keltiring yoki foizni 100 ga bölib onlik kasr körinişiga ötkazing.'
      : lang === 'ru'
      ? `Выделите ключевое правило по теме «${topic}» и проверьте его на одном простом численном примере.`
      : lang === 'en'
      ? `Identify the core rule in "${topic}" and test it on one small concrete example first.`
      : `«${topic}» böyiça asosiy qoidani ajratib oling va uni bitta kichik misolda tekşirib köring.`;

    return {
      tutorName: 'Yölçi AI',
      answer:
        lang === 'ru'
          ? `${demoPrefix}\nДавайте разберём вопрос по шагам: «${userLine}».\n${specificHint}\n${signInFooter}`
          : lang === 'en'
          ? `${demoPrefix}\nHere is sample guidance for "${userLine}":\n${specificHint}\n${signInFooter}`
          : `${demoPrefix}\n«${userLine}» savolingiz böyiça namunaviy yöl-yöriq:\n${specificHint}\n${signInFooter}`,
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  getFallbackQuestion(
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

    switch (request.courseId) {
      case 'course_eng_01':
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlaş: “Şe is reading a book” gapida fe’l qaysi zamonida işlatilgan?',
          options: ['Present Continuous', 'Past Simple', 'Future Simple', 'Present Perfect'],
          correctIndex: 0,
          explanation: '“is reading” — hozirgi davomiy zamon (Present Continuous).',
        });
      case 'course_logic':
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlaş: 2, 4, 8, 16, ... ketma-ketligidagi keyingi son qaysi?',
          options: ['24', '30', '32', '34'],
          correctIndex: 2,
          explanation: 'Har bir had 2 baravar oşadi: 16 × 2 = 32.',
        });
      case 'course_physics_01':
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlaş: Massasi m = 5 kg bölgan jismga F = 15 N natijaviy kuç ta’sir etganda u qanday tezlaniş oladi?',
          formulaLatex: 'a = \\frac{F}{m}',
          options: ['3 m/s²', '75 m/s²', '0,33 m/s²', '10 m/s²'],
          correctIndex: 0,
          explanation: 'Nyutonning II qonuniga köra a = F / m = 15 N / 5 kg = 3 m/s².',
        });
      case 'course_math_01':
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlaş: f(x) = 3x + 2 funksiya berilgan. Agar x = 2 bölsa, f(2) neçaga teng?',
          formulaLatex: 'f(2) = 3(2) + 2',
          options: ['8', '6', '7', '5'],
          correctIndex: 0,
          explanation: 'f(2) = 3×2 + 2 = 6 + 2 = 8.',
        });
      default:
        return publishQuestionWithRegisteredKey({
          ...base,
          text: 'Mustahkamlaş: uşbu mavzuni qayta körib çiqiş va misollar yeçiş tavsiya etiladi.',
          options: ['Tuşundim', 'Qayta köriş kerak', 'Savollarim bor', 'Yana maşq qilaman'],
          correctIndex: 0,
          explanation: 'Mavzuni mustahkamlaş uçun qöşimça misollar yeçib köring.',
        });
    }
  }
}

export const demoAITutorService = new DemoAITutorService();
