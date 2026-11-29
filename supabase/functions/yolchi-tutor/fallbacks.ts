// Pure deterministic fallback lesson & question builders for yolchi-tutor.
// Exported separately from index.ts so Deno unit tests can execute and verify
// returned payloads and server-side answer keys directly without starting serve().

export const FALLBACK_CORRECT_INDEX: Record<string, number> = {
  q_fallback_eng_1: 1,
  q_fallback_eng_2: 2,
  q_fallback_eng_3: 3,
  q_fallback_it_1: 1,
  q_fallback_it_2: 2,
  q_fallback_it_3: 3,
  q_fallback_it_web_1: 1,
  q_fallback_it_web_2: 0,
  q_fallback_it_web_3: 2,
  q_fallback_logic_1: 2,
  q_fallback_logic_2: 3,
  q_fallback_logic_3: 0,
  q_fallback_logic_puz_1: 1,
  q_fallback_logic_puz_2: 3,
  q_fallback_logic_puz_3: 2,
  q_fallback_1: 0,
  q_fallback_2: 1,
  q_fallback_3: 3,
};

export const FALLBACK_QUESTION_CORRECT_INDEX: Record<string, number> = {
  course_eng_01: 1,
  course_it: 3,
  course_logic: 2,
  course_math_01: 0,
};

export function permuteMcqOptions<T>(
  options: readonly T[],
  correctIndex: number,
  seed: string,
): { options: T[]; correctIndex: number } {
  if (!Array.isArray(options) || options.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
    return { options: [...options], correctIndex };
  }

  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;

  const indices = options.map((_, i) => i);
  let state = (hash >>> 0) || 1;
  for (let i = indices.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  return {
    options: indices.map((idx) => options[idx]),
    correctIndex: indices.indexOf(correctIndex),
  };
}

export function getDeterministicLessonFallback(
  courseId: string,
  skillId: string,
  topic: string,
  difficulty: string,
) {
  if (courseId === "course_eng_01") {
    return {
      lessonId: `lesson_fallback_${skillId}`,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: `${topic || "Ingliz tili"} bo‘yicha interaktiv dars`,
      summary: "Ingliz tili ko‘nikmalari: kalit iboralar, talaffuz tahlili va interaktiv mashqlar.",
      objective: "Ingliz tilida tinglab tushunish va so‘z boyligini mustahkamlash.",
      estimatedMinutes: 12,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: "Asosiy qoidalar",
          content: "Ingliz tilida tinglashda har bir so‘zni alohida emas, kalit so‘zlarni va kontekstni umumiy anglash lozim.",
          highlightNotes: ["Kalit so‘zlarni ajrating", "Intonatsiyaga e’tibor qarating"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "visual_example",
          title: "Audio Xabar Tahlili",
          content: "Quyidagi audio to‘lqin va talaffuz ifodasini tinglang:",
          visualModelData: {
            type: "audio_wave",
            speakerName: "Sarah (Speaker)",
            audioTranscript: "Consistent daily practice is the key to mastering English vocabulary.",
          },
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "concept",
          title: "Amaliy Qo‘llanish",
          content: "O‘rganilgan iboralarni jonli muloqotda qo‘llash orqali nutq ravonligiga erishiladi.",
        },
        {
          id: "step_4",
          stepNumber: 4,
          type: "interactive_question",
          title: "O‘zlashtirishni tekshirish",
          content: "Quyidagi savolga to‘g‘ri javob berib, darsni yakunlang.",
        },
      ],
      questions: [
        {
          id: "q_fallback_eng_1",
          courseId,
          skillId,
          text: "What does 'consistent daily practice' lead to according to the lesson?",
          formulaLatex: null,
          options: ["Forgetting words", "Mastering vocabulary", "Reducing fluency", "Changing grammar rules"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_eng_2",
          courseId,
          skillId,
          text: "Choose the correct word: 'She has a very ___ understanding of the topic.'",
          formulaLatex: null,
          options: ["deeply", "depth", "deep", "deepness"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_eng_3",
          courseId,
          skillId,
          text: "What is the synonym of 'crucial'?",
          formulaLatex: null,
          options: ["Simple", "Unnecessary", "Small", "Extremely important"],
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  if (courseId === "course_it") {
    if (skillId === "skill_it_web") {
      return {
        lessonId: `lesson_fallback_${skillId}`,
        courseId,
        skillId,
        topic,
        level: "intermediate",
        difficulty,
        title: `${topic || "Veb dasturlash"} bo‘yicha interaktiv dars`,
        summary: "HTML semantik teglari, toq (void) elementlar, giperhavolalar va CSS uslublash asoslari.",
        objective: "HTML sahifa tuzilmasi, atributlar va CSS xossalarini to‘g‘ri qo‘llash.",
        estimatedMinutes: 14,
        steps: [
          {
            id: "step_1",
            stepNumber: 1,
            type: "concept",
            title: "Semantik HTML teglar, havolalar va CSS asoslari",
            content:
              "HTML teglari sahifa tuzilmasini bildiradi: `<main>`, `<h1>`, `<p>` juft teglar bo‘lsa, `<img>`, `<br>`, `<input>` toq (void) elementlar bo‘lib, yopiluvchi tegsiz yoziladi. Giperhavola `<a>` tegida `href` atributi orqali manzil ko‘rsatiladi; CSS’da esa matn rangi `color` xossasi bilan boshqariladi.",
            highlightNotes: [
              "`<main>` — sahifaning asosiy mazmuni, `<img>` / `<br>` / `<input>` — toq (void) elementlar",
              "`<a href=\"...\">` — giperhavola manzilini belgilaydi",
              "CSS `color` xossasi matn rangini, `padding` esa ichki masofani boshqaradi",
            ],
          },
          {
            id: "step_2",
            stepNumber: 2,
            type: "visual_example",
            title: "HTML va CSS namunasi",
            content:
              "Quyidagi HTML tuzilmasi va CSS qoidasini taqqoslang:\n```html\n<main>\n  <h1>Mening sahifam</h1>\n  <a href=\"/kurslar\">Kurslar</a>\n  <img src=\"rasm.png\" alt=\"Namuna\">\n</main>\n```\n```css\nh1 {\n  color: #0F172A;\n  padding: 12px;\n}\n```",
          },
          {
            id: "step_3",
            stepNumber: 3,
            type: "interactive_question",
            title: "Amaliy test",
            content: "Veb dasturlash savollariga javob bering.",
          },
        ],
        questions: [
          {
            id: "q_fallback_it_web_1",
            courseId,
            skillId,
            text: "HTML5 standartida qaysi teg toq (void) element hisoblanadi va yopiluvchi tegsiz yoziladi?",
            formulaLatex: null,
            options: ["<h1>", "<img>", "<main>", "<p>"],
            explanation: "`<img>`, `<br>` va `<input>` toq (void) elementlardir.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_it_web_2",
            courseId,
            skillId,
            text: "CSS’da matn rangini belgilovchi xossa qaysi?",
            formulaLatex: null,
            options: ["color", "font-color", "text-color", "background"],
            explanation: "CSS’da matn rangi `color` xossasi bilan beriladi.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_it_web_3",
            courseId,
            skillId,
            text: "HTML’da giperhavola manzili qaysi atribut orqali ko‘rsatiladi?",
            formulaLatex: null,
            options: ["alt", "id", "href", "class"],
            explanation: "`<a>` tegida manzil `href` atributi orqali beriladi.",
            difficulty,
            isAiGenerated: false,
          },
        ],
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    return {
      lessonId: `lesson_fallback_${skillId}`,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: `${topic || "IT"} bo‘yicha interaktiv dars`,
      summary: "Dasturlash asoslari, o‘zgaruvchilar, ma’lumot turlari va algoritmlash mantiqi.",
      objective: "Python sintaksisi va kompyuter fanlari tushunchalarini o‘zlashtirish.",
      estimatedMinutes: 15,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: "Algoritm nima?",
          content: "Algoritm — bu belgilangan maqsadga erishish uchun kompyuter bajarishi kerak bo‘lgan qadamma-qadam ko‘rsatmalar ketma-ketligidir.",
          highlightNotes: ["Ketma-ketlik buzilmasligi shart", "Har bir qadam aniq bo‘lishi lozim"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "visual_example",
          title: "O‘zgaruvchilar va turlar",
          content: "Python’da o‘zgaruvchi qiymatni saqlaydi:\n```python\nage = 15\nname = \"Ali\"\nprint(name)\n```\n`15` — butun son (`int`), `\"Ali\"` esa matn (`str`).",
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "interactive_question",
          title: "Amaliy test",
          content: "Dasturlash savoliga javob bering.",
        },
      ],
      questions: [
        {
          id: "q_fallback_it_1",
          courseId,
          skillId,
          text: "Python tilida matnli qiymat qaysi belgilar ichida yoziladi?",
          formulaLatex: null,
          options: ["Kvadrat qavslar", "Qo‘shtirnoq yoki bittalik tirnoq", "Burchakli qavslar", "Belgisiz"],
          explanation: "Python’da satrlar qo‘shtirnoq (`\"...\"`) yoki bittalik tirnoq (`'...'`) ichida yoziladi.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_it_2",
          courseId,
          skillId,
          text: "O‘zgaruvchiga qiymat berish uchun qaysi belgi ishlatiladi?",
          formulaLatex: null,
          options: ["==", ":=", "=", "->"],
          explanation: "`=` o‘zgaruvchiga qiymat yuklaydi, `==` esa tenglikni tekshiradi.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_it_3",
          courseId,
          skillId,
          text: "Quyidagilardan qaysi biri butun son (`int`) turiga kiradi?",
          formulaLatex: null,
          options: ["'42'", "42.5", "None", "42"],
          explanation: "`42` — butun son (`int`); `'42'` satr (`str`), `42.5` kasr (`float`), `None` esa bo‘sh qiymat (`NoneType`).",
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  if (courseId === "course_logic") {
    if (skillId === "skill_logic_puzzles") {
      return {
        lessonId: `lesson_fallback_${skillId}`,
        courseId,
        skillId,
        topic,
        level: "intermediate",
        difficulty,
        title: `${topic || "Mantiqiy boshqotirmalar"} bo‘yicha interaktiv dars`,
        summary: "Deduktiv xulosalar, shartli mulohazalar va mantiqiy jadvallar bilan ishlash.",
        objective: "Berilgan shartlardan xatosiz deduktiv xulosa chiqarish ko‘nikmasini rivojlantirish.",
        estimatedMinutes: 13,
        steps: [
          {
            id: "step_1",
            stepNumber: 1,
            type: "concept",
            title: "Shartli xulosa qoidasi",
            content: "Agar «A → B» sharti rost va A rost bo‘lsa, B ham albatta rost bo‘ladi. Faqat B rost bo‘lishi esa A ning rostligini isbotlamaydi.",
            highlightNotes: ["A → B va A ⇒ B", "A → B va ¬B ⇒ ¬A (modus tollens)"],
          },
          {
            id: "step_2",
            stepNumber: 2,
            type: "visual_example",
            title: "Ishlangan misol: tranzitivlik",
            content: "Agar barcha to‘g‘ri burchakli uchburchaklar ko‘pburchak bo‘lsa va X — to‘g‘ri burchakli uchburchak bo‘lsa, X albatta ko‘pburchakdir.",
          },
          {
            id: "step_3",
            stepNumber: 3,
            type: "interactive_question",
            title: "O‘zlashtirishni tekshirish",
            content: "Quyidagi mantiqiy savollarga javob berib, darsni yakunlang.",
          },
        ],
        questions: [
          {
            id: "q_fallback_logic_puz_1",
            courseId,
            skillId,
            text: "Agar A → B va B → C bo‘lsa, quyidagilardan qaysi biri mantiqan to‘g‘ri?",
            formulaLatex: null,
            options: ["C → A", "A → C", "B → A", "C → B"],
            explanation: "Tranzitivlik qoidasiga ko‘ra A → B va B → C shartlaridan A → C kelib chiqadi.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_logic_puz_2",
            courseId,
            skillId,
            text: "Agar barcha kvadratlar ko‘pburchak bo‘lsa va K shakli kvadrat bo‘lsa, qanday xulosa chiqariladi?",
            formulaLatex: null,
            options: ["K shakli doira", "Ma’lum emas", "Xulosa chiqarib bo‘lmaydi", "K shakli ko‘pburchak"],
            explanation: "Umumiy qoida har bir kvadratga tegishli bo‘lgani uchun K shakli ham ko‘pburchakdir.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_logic_puz_3",
            courseId,
            skillId,
            text: "«Agar yomg‘ir yog‘sa, yo‘l nam bo‘ladi.» Yo‘l nam. Yomg‘ir haqida qaysi xulosa to‘g‘ri?",
            formulaLatex: null,
            options: [
              "Yomg‘ir albatta yog‘di",
              "Yomg‘ir hech qachon yog‘madi",
              "Yomg‘ir yog‘gan-yog‘maganini aniqlab bo‘lmaydi",
              "Yo‘l faqat yomg‘irdan nam bo‘ladi",
            ],
            explanation: "Yo‘l boshqa sababdan (masalan, sug‘orilgani uchun) ham nam bo‘lishi mumkin.",
            difficulty,
            isAiGenerated: false,
          },
        ],
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    return {
      lessonId: `lesson_fallback_${skillId}`,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: `${topic || "Mantiqiy fikrlash"} bo‘yicha interaktiv dars`,
      summary: "Naqshlar (patterns), mantiqiy ketma-ketliklar va xulosalar chiqarish asoslari.",
      objective: "Mantiqiy naqshlarni tanib, asoslangan xulosalar chiqarish ko‘nikmasini rivojlantirish.",
      estimatedMinutes: 13,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: "Naqsh (pattern) nima?",
          content: "Naqsh — tartibli ravishda takrorlanayotgan elementlar ketma-ketligi. Naqshni topish uchun har bir qadam orasidagi bog‘lanishni kamida 4–5 had ustida tekshirish kerak.",
          highlightNotes: ["Har bir element orasidagi farqni hisoblang", "Farq o‘zgarmasa — arifmetik naqsh"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "visual_example",
          title: "Misol: ko‘payish naqshi",
          content: "3, 9, 27, 81, ... ketma-ketligida har keyingi son oldingisining 3 barobariga teng. Demak, keyingi son 81 × 3 = 243 bo‘ladi.",
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "concept",
          title: "Shartli xulosa",
          content: "Agar barcha A guruhiga oid narsalar B xossaga ega bo‘lsa, A guruhidagi har bir narsa B xossaga ega deyilishi mantiqiy jihatdan to‘g‘ri (sillogizm).",
        },
        {
          id: "step_4",
          stepNumber: 4,
          type: "interactive_question",
          title: "O‘zlashtirishni tekshirish",
          content: "Quyidagi savolga to‘g‘ri javob berib, darsni yakunlang.",
        },
      ],
      questions: [
        {
          id: "q_fallback_logic_1",
          courseId,
          skillId,
          text: "2, 4, 8, 16, 32, ... ketma-ketligidagi keyingi son qaysi?",
          formulaLatex: null,
          options: ["48", "56", "64", "72"],
          explanation: "Har bir had oldingisidan 2 barobar katta: 32 × 2 = 64.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_logic_2",
          courseId,
          skillId,
          text: "Agar A → B va B → C bo‘lsa, quyidagilardan qaysi biri to‘g‘ri?",
          formulaLatex: null,
          options: ["C → A", "B → A", "C → B", "A → C"],
          explanation: "Tranzitivlik qoidasiga ko‘ra A → B va B → C dan A → C kelib chiqadi.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_logic_3",
          courseId,
          skillId,
          text: "Agar barcha kvadratlar ko‘pburchak bo‘lsa va K shakli kvadrat bo‘lsa, unda qanday xulosa chiqariladi?",
          formulaLatex: null,
          options: ["K shakli ko‘pburchak", "K shakli doira", "Ma’lum emas", "Bu noto‘g‘ri xulosa"],
          explanation: "Umumiy qoida har bir kvadratga tegishli bo‘lgani uchun K shakli ham ko‘pburchakdir.",
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  return {
    lessonId: `lesson_fallback_${skillId}`,
    courseId,
    skillId,
    topic,
    level: "intermediate",
    difficulty,
    title: `${topic || "Mavzu"} bo‘yicha interaktiv dars`,
    summary: "Asosiy matematik qoidalar, tushunchalar va amaliy misollar jamlanmasi.",
    objective: "Mavzu bo‘yicha nazariy qoidalarni tushunish va amaliy misollar bilan mustahkamlash.",
    estimatedMinutes: 15,
    steps: [
      {
        id: "step_1",
        stepNumber: 1,
        type: "concept",
        title: "Asosiy tushuncha",
        content: "Chiziqli funksiya f(x) = kx + b ko‘rinishida ifodalanadi. Bu yerda k — burchak koeffitsiyenti, b esa ozod haddir.",
        highlightNotes: ["Har doim avval ko‘paytirish amali bajariladi", "Ozod had grafikning Y o‘qini kesish nuqtasini ko‘rsatadi"],
      },
      {
        id: "step_2",
        stepNumber: 2,
        type: "formula",
        title: "Hisoblash formulasi",
        content: "Agar f(x) = 2x + 3 va x = 1 bo‘lsa, f(1) = 2(1) + 3 = 5 bo‘ladi.",
        formulaData: {
          latex: "f(x) = 2x + 3",
          description: "Chiziqli bog‘lanish formulasiga son qo‘yish",
          variables: [
            { symbol: "x", meaning: "Erkli o‘zgaruvchi (argument)" },
            { symbol: "f(x)", meaning: "Funksiya qiymati" },
          ],
        },
      },
      {
        id: "step_3",
        stepNumber: 3,
        type: "concept",
        title: "Amaliy namunalar",
        content: "Kundalik hayotda masofa, vaqt va tezlik munosabatlari to‘g‘ri chiziqli funksiyalar yordamida oson ifodalanadi.",
      },
      {
        id: "step_4",
        stepNumber: 4,
        type: "visual_example",
        title: "Grafik tasviri",
        content: "To‘g‘ri chiziq grafigi koordinata o‘qlarida bitta aniq to‘g‘ri chiziqni hosil qiladi.",
        visualModelData: {
          type: "function_graph",
          functionExpr: "2x + 3",
        },
      },
      {
        id: "step_5",
        stepNumber: 5,
        type: "interactive_question",
        title: "O‘zlashtirishni tekshirish",
        content: "Quyidagi savolga to‘g‘ri javob berib, darsni yakunlang.",
      },
    ],
    questions: [
      {
        id: "q_fallback_1",
        courseId,
        skillId,
        text: "f(x) = 2x + 3 funksiya berilgan. Agar x = 4 bo‘lsa, f(4) ning qiymatini toping:",
        formulaLatex: "f(x) = 2x + 3",
        options: ["11", "8", "14", "9"],
        difficulty,
        isAiGenerated: false,
      },
      {
        id: "q_fallback_2",
        courseId,
        skillId,
        text: "f(x) = 3x - 1 funksiya berilgan. x = 3 bo‘lganda f(3) nechaga teng?",
        formulaLatex: "f(x) = 3x - 1",
        options: ["10", "8", "6", "9"],
        difficulty,
        isAiGenerated: false,
      },
      {
        id: "q_fallback_3",
        courseId,
        skillId,
        text: "Chiziqli funksiya f(x) = kx + b da burchak koeffitsiyenti qaysi harf bilan belgilanadi?",
        formulaLatex: null,
        options: ["b", "x", "f", "k"],
        difficulty,
        isAiGenerated: false,
      },
    ],
    isAiGenerated: false,
    isDeterministicFallback: true,
  };
}

export function getDeterministicQuestionFallback(courseId: string, skillId: string, difficulty: string) {
  const base = {
    id: `q_fallback_${skillId}_${difficulty}`,
    courseId,
    skillId,
    difficulty,
    isAiGenerated: false,
    isDeterministicFallback: true,
  } as const;

  // Subject-scoped deterministic fallback — must match the requested course.
  switch (courseId) {
    case "course_eng_01":
      return {
        ...base,
        text: "Choose the correct word: 'She has a very ___ understanding of the topic.'",
        formulaLatex: null,
        options: ["deeply", "deep", "depth", "deepness"],
      };
    case "course_it":
      if (skillId === "skill_it_web") {
        return {
          ...base,
          text: "HTML5 standartida qaysi teg yopiluvchi tegsiz (void) yoziladi?",
          formulaLatex: null,
          options: ["<h1>", "<main>", "<p>", "<img>"],
        };
      }
      return {
        ...base,
        text: "Python tilida matnli qiymat qaysi belgilar ichida yoziladi?",
        formulaLatex: null,
        options: ["Kvadrat qavslar", "Burchakli qavslar", "Belgisiz", "Qo‘shtirnoq yoki bittalik tirnoq"],
      };
    case "course_logic":
      if (skillId === "skill_logic_puzzles") {
        return {
          ...base,
          text: "Agar A → B va B → C rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?",
          formulaLatex: null,
          options: ["C → A", "B → A", "A → C", "C → B"],
        };
      }
      return {
        ...base,
        text: "2, 4, 8, 16, 32, ... ketma-ketligidagi keyingi son qaysi?",
        formulaLatex: null,
        options: ["48", "56", "64", "72"],
      };
    case "course_math_01":
      return {
        ...base,
        text: "f(x) = 3x + 2 funksiyasi berilgan. Agar x = 2 bo‘lsa, f(2) ning qiymatini toping:",
        formulaLatex: "f(x) = 3x + 2",
        options: ["8", "6", "7", "5"],
      };
    default:
      return {
        ...base,
        text: "Ushbu mavzuni qayta ko‘rib chiqish va misollar yechish tavsiya etiladi.",
        formulaLatex: null,
        options: ["Tushundim", "Qayta ko‘rish kerak", "Savollarim bor", "Yana mashq qilaman"],
      };
  }
}
