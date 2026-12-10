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
            tutorName: 'Yölçi AI',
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
            tutorName: 'Yölçi AI',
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
            tutorName: 'Yölçi AI',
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
        tutorName: 'Yölçi AI',
        title: isRu ? matched.misconceptionTitleRu : matched.misconceptionTitle,
        explanation: isRu ? matched.explanationRu : matched.explanation,
        remediationStep: isRu ? matched.remediationStepRu : matched.remediationStep,
        suggestedAction: isRu ? matched.suggestedActionRu : matched.suggestedAction,
        ...DEMO_TELEMETRY,
      };
    }

    if (request.questionId === 'q_eng_lesson_interactive') {
      return {
        tutorName: 'Yölçi AI',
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
          tutorName: 'Yölçi AI',
          title: isRu ? 'Разбор ошибки' : 'Xatoni tahlil qiliş',
          explanation,
          remediationStep:
            coaching ||
            (isRu
              ? 'Проверьте решение шаг за шагом и закрепите правило на новом примере.'
              : 'Yechimni qadamma-qadam tekshiring va qoidani yangi misolda mustahkamlang.'),
          suggestedAction: isRu
            ? 'Давайте закрепим этот навык коротким упражнением.'
            : 'Keling, uşbu könikmani mustahkamlaş maşqi bilan tekşiramiz.',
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
        tutorName: 'Yölçi AI',
        title: 'Разбор ошибки',
        explanation: `Выбранный ответ (${request.selectedOption}) неверный. ${correctLineRu}`.trim(),
        remediationStep: 'Проверьте решение шаг за шагом, чтобы закрепить тему.',
        suggestedAction: 'Давайте закрепим этот навык коротким упражнением.',
        ...DEMO_TELEMETRY,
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
          : `${topic} böyiça ingliz tili darsi`,
        summary: isRu
          ? 'Закрепление навыков английского: ключевые выражения, произношение и практика.'
          : 'Ingliz tili könikmalarini mustahkamlaş: kalit iboralar, talaffuz va amaliy maşqlar.',
        objective: isRu
          ? 'Развитие аудирования, словарного запаса и грамматики.'
          : 'Tinglab tuşuniş, yangi sözlar va grammatika böyiça bilimni oşiriş.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: isRu ? '1. Основное правило и лексика' : '1. Asosiy Qoida va Luğat',
            content: isRu
              ? 'Для точного понимания текста и речи на английском обращайте внимание на ключевые слова и контекст.'
              : 'Ingliz tilida mazmunni töliq tuşuniş uçun kalit sözlarga va kontekstga e’tibor beriş lozim.',
            highlightNotes: isRu
              ? ['Выделяйте ключевые слова', 'Проверяйте связь подлежащего и глагола']
              : ['Kalit sözlarni ajratib oling', 'Gapdagi asosiy fe’l va ot munosabatiga qarang'],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'visual_example',
            title: isRu ? '2. Разбор аудиофразы' : '2. Audio Xabar Tahlili',
            content: isRu
              ? 'Прослушайте следующую аудиофразу и обратите внимание на произношение:'
              : 'Quyidagi audio tölqin va talaffuz ifodasini tinglang:',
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
            title: isRu ? '3. Практическое применение' : '3. Amaliy Qöllaniş',
            content: isRu
              ? 'Закрепление изученных фраз в повседневной речи и письме.'
              : 'Mavzuni kundalik suhbat va yozuvda mustahkamlaş qoidalari.',
          },
          {
            id: 'step_4',
            stepNumber: 4,
            type: 'interactive_question',
            title: isRu ? '4. Проверочный вопрос' : '4. Sinov Savoli',
            content: isRu
              ? 'Проверьте усвоенный материал с помощью следующего вопроса.'
              : 'Örgangan könikmangizni quyidagi savol bilan sinab köring.',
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
              : 'Darsga köra, doimiy maşq söz boyligini mukammal egallaşga olib keladi.',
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
              : 'Otdan oldin sifat keladi: "deep understanding" — "juda çuqur tuşunça".',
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
        : `${topic} böyiça interaktiv dars`,
      summary: isRu
        ? 'Основные теоретические правила и практические примеры по теме.'
        : 'Asosiy nazariy qoidalar va amaliy namunalar jamlanmasi.',
      objective: isRu
        ? 'Закрепить ключевые понятия и вычисления по теме.'
        : 'Mavzu böyiça tuşunçalarni mustahkamlaş.',
      estimatedMinutes: 15,
      steps: [
        {
          id: 'step_1',
          stepNumber: 1,
          type: 'concept',
          title: isRu ? 'Основное понятие' : 'Asosiy tuşunça',
          content: isRu
            ? 'Линейная функция задаётся формулой f(x) = kx + b.'
            : 'Çiziqli funksiya f(x) = kx + b körinişida ifodalanadi.',
          highlightNotes: isRu
            ? ['k — угловой коэффициент', 'b — свободный член']
            : ['k — burçak koeffitsiyenti', 'b — ozod had'],
        },
        {
          id: 'step_2',
          stepNumber: 2,
          type: 'formula',
          title: isRu ? 'Правило вычисления' : 'Hisoblaş qoidasi',
          content: isRu
            ? 'Подстановка заданного значения x в формулу функции.'
            : 'x ning berilgan qiymatini formulaga qöyib hisoblaş.',
          formulaData: {
            latex: 'f(x) = 2x + 3',
            description: isRu ? 'Формула линейной функции' : 'Çiziqli funksiya formulasi',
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
          title: isRu ? 'Закрепление' : 'Mustahkamlaş',
          content: isRu
            ? 'Проверьте себя на интерактивном вопросе.'
            : 'Örganganlaringizni sinab köring.',
        },
      ],
      questions: publishAll([
        {
          id: 'q_demo_1',
          courseId: request.courseId,
          skillId: request.skillId,
          text: isRu
            ? 'Дана функция f(x) = 2x + 3. Чему равно f(4)?'
            : 'f(x) = 2x + 3 funksiya berilgan. x = 4 bölganda f(4) neçaga teng?',
          formulaLatex: 'f(x) = 2x + 3',
          options: ['11', '8', '14', '9'],
          correctIndex: 0,
          explanation: isRu
            ? 'Подставляем аргумент: f(4) = 2×4 + 3 = 8 + 3 = 11.'
            : 'Argument örniga qöyamiz: f(4) = 2×4 + 3 = 8 + 3 = 11.',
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
            : 'f(x) = 3x - 1 funksiya berilgan. x = 3 bölganda f(3) neçaga teng?',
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
            : 'Mustahkamlaş: “She is reading a book” gapida fe’l qaysi zamonida ishlatilgan?',
          options: ['Present Continuous', 'Past Simple', 'Future Simple', 'Present Perfect'],
          correctIndex: 0,
          explanation: isRu
            ? '“is reading” — настоящее длительное время (Present Continuous).'
            : '“is reading” — hozirgi davomiy zamon (Present Continuous).',
        });
      case 'course_logic':
        if (request.skillId === 'skill_logic_puzzles') {
          return permuteFallbackQuestion({
            ...base,
            text: isRu
              ? 'Закрепление: если верны условия A → B и B → C, какой вывод обязательно верен?'
              : 'Mustahkamlaş: Agar A → B va B → C rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?',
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
            : 'Mustahkamlaş: 2, 4, 8, 16, 32, ... ketma-ketligidagi keyingi son qaysi?',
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
            : 'Mustahkamlaş: f(x) = 3x + 2 funksiya berilgan. Agar x = 2 bo‘lsa, f(2) nechaga teng?',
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
            : 'Mustahkamlaş: ushbu mavzuni qayta ko‘rib chiqish va misollar yechish tavsiya etiladi.',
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
      tutorName: 'Yölçi AI',
      answer: await buildNonEnglishDemoTutorReply(request.message, request),
      isAiGenerated: false,
      ...DEMO_TELEMETRY,
    };
  }
}

export const demoAITutorService = new DemoAITutorService();
