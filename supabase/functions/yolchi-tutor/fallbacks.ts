// Pure deterministic fallback lesson & question builders for yolchi-tutor.
// Exported separately from index.ts so Deno unit tests can execute and verify
// returned payloads and server-side answer keys directly without starting serve().

export type FallbackLanguage = "uz" | "ru" | "en";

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
  language: FallbackLanguage = "uz",
) {
  const isRu = language === "ru";
  const isEn = language === "en";

  if (courseId === "course_eng_01") {
    return {
      lessonId: `lesson_fallback_${skillId}`,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: isRu
        ? `Интерактивный урок по теме «${topic || "Английский язык"}»`
        : isEn
        ? `Interactive lesson: ${topic || "English"}`
        : `${topic || "Ingliz tili"} bo‘yicha interaktiv dars`,
      summary: isRu
        ? "Навыки английского языка: ключевые выражения, разбор произношения и интерактивные упражнения."
        : isEn
        ? "English skills: key phrases, pronunciation analysis, and interactive practice."
        : "Ingliz tili ko‘nikmalari: kalit iboralar, talaffuz tahlili va interaktiv mashqlar.",
      objective: isRu
        ? "Укрепить восприятие английской речи на слух и расширить словарный запас."
        : isEn
        ? "Strengthen listening comprehension and English vocabulary."
        : "Ingliz tilida tinglab tushunish va so‘z boyligini mustahkamlash.",
      estimatedMinutes: 12,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isRu ? "Основные правила" : isEn ? "Core principles" : "Asosiy qoidalar",
          content: isRu
            ? "При аудировании на английском важно улавливать ключевые слова и общий контекст, а не переводить каждое слово по отдельности."
            : isEn
            ? "When listening in English, focus on key words and overall context rather than translating every single word."
            : "Ingliz tilida tinglashda har bir so‘zni alohida emas, kalit so‘zlarni va kontekstni umumiy anglash lozim.",
          highlightNotes: isRu
            ? ["Выделяйте ключевые слова", "Обращайте внимание на интонацию"]
            : isEn
            ? ["Identify key words", "Pay attention to intonation"]
            : ["Kalit so‘zlarni ajrating", "Intonatsiyaga e’tibor qarating"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "visual_example",
          title: isRu ? "Разбор аудиопримера" : isEn ? "Audio message analysis" : "Audio Xabar Tahlili",
          content: isRu
            ? "Прослушайте аудиоволну и обратите внимание на произношение:"
            : isEn
            ? "Listen to the audio wave and pronunciation below:"
            : "Quyidagi audio to‘lqin va talaffuz ifodasini tinglang:",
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
          title: isRu ? "Практическое применение" : isEn ? "Practical application" : "Amaliy Qo‘llanish",
          content: isRu
            ? "Использование изученных выражений в живом диалоге помогает развить беглость речи."
            : isEn
            ? "Using learned phrases in live conversation builds speaking fluency."
            : "O‘rganilgan iboralarni jonli muloqotda qo‘llash orqali nutq ravonligiga erishiladi.",
        },
        {
          id: "step_4",
          stepNumber: 4,
          type: "interactive_question",
          title: isRu ? "Проверка понимания" : isEn ? "Check your understanding" : "O‘zlashtirishni tekshirish",
          content: isRu
            ? "Ответьте на следующие вопросы, чтобы завершить урок."
            : isEn
            ? "Answer the questions below to complete the lesson."
            : "Quyidagi savolga to‘g‘ri javob berib, darsni yakunlang.",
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
        title: isRu
          ? `Интерактивный урок по теме «${topic || "Веб-разработка"}»`
          : isEn
          ? `Interactive lesson: ${topic || "Web development"}`
          : `${topic || "Veb dasturlash"} bo‘yicha interaktiv dars`,
        summary: isRu
          ? "Семантические теги HTML, одиночные (void) элементы, гиперссылки и основы стилизации CSS."
          : isEn
          ? "Semantic HTML tags, void elements, hyperlinks, and CSS styling fundamentals."
          : "HTML semantik teglari, toq (void) elementlar, giperhavolalar va CSS uslublash asoslari.",
        objective: isRu
          ? "Грамотно применять структуру HTML-страницы, атрибуты и свойства CSS."
          : isEn
          ? "Apply HTML document structure, attributes, and CSS properties accurately."
          : "HTML sahifa tuzilmasi, atributlar va CSS xossalarini to‘g‘ri qo‘llash.",
        estimatedMinutes: 14,
        steps: [
          {
            id: "step_1",
            stepNumber: 1,
            type: "concept",
            title: isRu
              ? "Семантические HTML-теги, ссылки и основы CSS"
              : isEn
              ? "Semantic HTML tags, links, and CSS basics"
              : "Semantik HTML teglar, havolalar va CSS asoslari",
            content: isRu
              ? "HTML-теги задают структуру страницы: `<main>`, `<h1>`, `<p>` — парные теги, а `<img>`, `<br>`, `<input>` — одиночные (void) элементы без закрывающего тега. Адрес гиперссылки `<a>` задаётся атрибутом `href`; в CSS цвет текста управляется свойством `color`."
              : isEn
              ? "HTML tags define document structure: `<main>`, `<h1>`, `<p>` are paired tags, whereas `<img>`, `<br>`, `<input>` are void elements without a closing tag. The `<a>` link target is specified via `href`, and CSS text color is set with `color`."
              : "HTML teglari sahifa tuzilmasini bildiradi: `<main>`, `<h1>`, `<p>` juft teglar bo‘lsa, `<img>`, `<br>`, `<input>` toq (void) elementlar bo‘lib, yopiluvchi tegsiz yoziladi. Giperhavola `<a>` tegida `href` atributi orqali manzil ko‘rsatiladi; CSS’da esa matn rangi `color` xossasi bilan boshqariladi.",
            highlightNotes: isRu
              ? [
                  "`<main>` — основное содержимое страницы, `<img>` / `<br>` / `<input>` — одиночные (void) элементы",
                  "`<a href=\"...\">` задаёт адрес гиперссылки",
                  "Свойство CSS `color` задаёт цвет текста, а `padding` — внутренний отступ",
                ]
              : isEn
              ? [
                  "`<main>` is main page content; `<img>` / `<br>` / `<input>` are void elements",
                  "`<a href=\"...\">` defines the hyperlink destination",
                  "CSS `color` sets text color and `padding` controls inner spacing",
                ]
              : [
                  "`<main>` — sahifaning asosiy mazmuni, `<img>` / `<br>` / `<input>` — toq (void) elementlar",
                  "`<a href=\"...\">` — giperhavola manzilini belgilaydi",
                  "CSS `color` xossasi matn rangini, `padding` esa ichki masofani boshqaradi",
                ],
          },
          {
            id: "step_2",
            stepNumber: 2,
            type: "visual_example",
            title: isRu ? "Пример HTML и CSS" : isEn ? "HTML and CSS example" : "HTML va CSS namunasi",
            content: isRu
              ? "Сравните следующую HTML-разметку и CSS-правило:\n```html\n<main>\n  <h1>Моя страница</h1>\n  <a href=\"/kurslar\">Курсы</a>\n  <img src=\"rasm.png\" alt=\"Пример\">\n</main>\n```\n```css\nh1 {\n  color: #0F172A;\n  padding: 12px;\n}\n```"
              : isEn
              ? "Compare the HTML markup and CSS rule below:\n```html\n<main>\n  <h1>My page</h1>\n  <a href=\"/kurslar\">Courses</a>\n  <img src=\"rasm.png\" alt=\"Example\">\n</main>\n```\n```css\nh1 {\n  color: #0F172A;\n  padding: 12px;\n}\n```"
              : "Quyidagi HTML tuzilmasi va CSS qoidasini taqqoslang:\n```html\n<main>\n  <h1>Mening sahifam</h1>\n  <a href=\"/kurslar\">Kurslar</a>\n  <img src=\"rasm.png\" alt=\"Namuna\">\n</main>\n```\n```css\nh1 {\n  color: #0F172A;\n  padding: 12px;\n}\n```",
          },
          {
            id: "step_3",
            stepNumber: 3,
            type: "interactive_question",
            title: isRu ? "Практический тест" : isEn ? "Practice check" : "Amaliy test",
            content: isRu
              ? "Ответьте на вопросы по веб-разработке."
              : isEn
              ? "Answer the web development questions."
              : "Veb dasturlash savollariga javob bering.",
          },
        ],
        questions: [
          {
            id: "q_fallback_it_web_1",
            courseId,
            skillId,
            text: isRu
              ? "Какой тег в стандарте HTML5 является одиночным (void) элементом и пишется без закрывающего тега?"
              : isEn
              ? "In HTML5, which tag is a void element written without a closing tag?"
              : "HTML5 standartida qaysi teg toq (void) element hisoblanadi va yopiluvchi tegsiz yoziladi?",
            formulaLatex: null,
            options: ["<h1>", "<img>", "<main>", "<p>"],
            explanation: isRu
              ? "`<img>`, `<br>` и `<input>` — одиночные (void) элементы."
              : isEn
              ? "`<img>`, `<br>`, and `<input>` are void elements."
              : "`<img>`, `<br>` va `<input>` toq (void) elementlardir.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_it_web_2",
            courseId,
            skillId,
            text: isRu
              ? "Какое свойство в CSS задаёт цвет текста?"
              : isEn
              ? "Which CSS property specifies the text color?"
              : "CSS’da matn rangini belgilovchi xossa qaysi?",
            formulaLatex: null,
            options: ["color", "font-color", "text-color", "background"],
            explanation: isRu
              ? "В CSS цвет текста задаётся свойством `color`."
              : isEn
              ? "In CSS, text color is specified using `color`."
              : "CSS’da matn rangi `color` xossasi bilan beriladi.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_it_web_3",
            courseId,
            skillId,
            text: isRu
              ? "Через какой атрибут в HTML указывается адрес гиперссылки?"
              : isEn
              ? "Which HTML attribute specifies the hyperlink destination?"
              : "HTML’da giperhavola manzili qaysi atribut orqali ko‘rsatiladi?",
            formulaLatex: null,
            options: ["alt", "id", "href", "class"],
            explanation: isRu
              ? "В теге `<a>` адрес ссылки задаётся через атрибут `href`."
              : isEn
              ? "On an `<a>` tag, the destination is specified via `href`."
              : "`<a>` tegida manzil `href` atributi orqali beriladi.",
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
      title: isRu
        ? `Интерактивный урок по теме «${topic || "IT и программирование"}»`
        : isEn
        ? `Interactive lesson: ${topic || "IT"}`
        : `${topic || "IT"} bo‘yicha interaktiv dars`,
      summary: isRu
        ? "Основы программирования, переменные, типы данных и алгоритмическая логика."
        : isEn
        ? "Programming basics, variables, data types, and algorithmic thinking."
        : "Dasturlash asoslari, o‘zgaruvchilar, ma’lumot turlari va algoritmlash mantiqi.",
      objective: isRu
        ? "Освоить синтаксис Python и ключевые понятия информатики."
        : isEn
        ? "Master Python syntax and core computer science concepts."
        : "Python sintaksisi va kompyuter fanlari tushunchalarini o‘zlashtirish.",
      estimatedMinutes: 15,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isRu ? "Что такое алгоритм?" : isEn ? "What is an algorithm?" : "Algoritm nima?",
          content: isRu
            ? "Алгоритм — это пошаговая последовательность точных инструкций, которую компьютер выполняет для достижения заданной цели."
            : isEn
            ? "An algorithm is a step-by-step sequence of clear instructions a computer follows to reach a goal."
            : "Algoritm — bu belgilangan maqsadga erishish uchun kompyuter bajarishi kerak bo‘lgan qadamma-qadam ko‘rsatmalar ketma-ketligidir.",
          highlightNotes: isRu
            ? ["Порядок шагов должен строго соблюдаться", "Каждый шаг должен быть однозначным"]
            : isEn
            ? ["Order of steps matters", "Each step must be unambiguous"]
            : ["Ketma-ketlik buzilmasligi shart", "Har bir qadam aniq bo‘lishi lozim"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "visual_example",
          title: isRu ? "Переменные и типы данных" : isEn ? "Variables and data types" : "O‘zgaruvchilar va turlar",
          content: isRu
            ? "В Python переменная хранит значение:\n```python\nage = 15\nname = \"Ali\"\nprint(name)\n```\n`15` — целое число (`int`), а `\"Ali\"` — строка (`str`)."
            : isEn
            ? "In Python, variables store values:\n```python\nage = 15\nname = \"Ali\"\nprint(name)\n```\n`15` is an integer (`int`), and `\"Ali\"` is a string (`str`)."
            : "Python’da o‘zgaruvchi qiymatni saqlaydi:\n```python\nage = 15\nname = \"Ali\"\nprint(name)\n```\n`15` — butun son (`int`), `\"Ali\"` esa matn (`str`).",
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "interactive_question",
          title: isRu ? "Практический тест" : isEn ? "Practice check" : "Amaliy test",
          content: isRu
            ? "Ответьте на вопросы по программированию."
            : isEn
            ? "Answer the programming questions."
            : "Dasturlash savoliga javob bering.",
        },
      ],
      questions: [
        {
          id: "q_fallback_it_1",
          courseId,
          skillId,
          text: isRu
            ? "В какие символы в языке Python заключаются текстовые значения (строки)?"
            : isEn
            ? "Which characters wrap string (text) literals in Python?"
            : "Python tilida matnli qiymat qaysi belgilar ichida yoziladi?",
          formulaLatex: null,
          options: isRu
            ? ["Квадратные скобки", "Двойные или одинарные кавычки", "Угловые скобки", "Без символов"]
            : isEn
            ? ["Square brackets", "Double or single quotes", "Angle brackets", "No delimiters"]
            : ["Kvadrat qavslar", "Qo‘shtirnoq yoki bittalik tirnoq", "Burchakli qavslar", "Belgisiz"],
          explanation: isRu
            ? "В Python строки записываются в двойных (`\"...\"`) или одинарных (`'...'`) кавычках."
            : isEn
            ? "In Python, strings are written inside double (`\"...\"`) or single (`'...'`) quotes."
            : "Python’da satrlar qo‘shtirnoq (`\"...\"`) yoki bittalik tirnoq (`'...'`) ichida yoziladi.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_it_2",
          courseId,
          skillId,
          text: isRu
            ? "Какой оператор используется для присваивания значения переменной?"
            : isEn
            ? "Which operator assigns a value to a variable?"
            : "O‘zgaruvchiga qiymat berish uchun qaysi belgi ishlatiladi?",
          formulaLatex: null,
          options: ["==", ":=", "=", "->"],
          explanation: isRu
            ? "`=` присваивает значение переменной, а `==` проверяет равенство."
            : isEn
            ? "`=` assigns a value to a variable, whereas `==` compares equality."
            : "`=` o‘zgaruvchiga qiymat yuklaydi, `==` esa tenglikni tekshiradi.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_it_3",
          courseId,
          skillId,
          text: isRu
            ? "Какое из приведённых значений относится к целому числу (`int`)?"
            : isEn
            ? "Which of the following values is an integer (`int`)?"
            : "Quyidagilardan qaysi biri butun son (`int`) turiga kiradi?",
          formulaLatex: null,
          options: ["'42'", "42.5", "None", "42"],
          explanation: isRu
            ? "`42` — целое число (`int`), `'42'` — строка (`str`), `42.5` — дробное число (`float`), а `None` — пустое значение (`NoneType`)."
            : isEn
            ? "`42` is `int`, `'42'` is `str`, `42.5` is `float`, and `None` is `NoneType`."
            : "`42` — butun son (`int`); `'42'` satr (`str`), `42.5` kasr (`float`), `None` esa bo‘sh qiymat (`NoneType`).",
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
        title: isRu
          ? `Интерактивный урок по теме «${topic || "Логические головоломки"}»`
          : isEn
          ? `Interactive lesson: ${topic || "Logic puzzles"}`
          : `${topic || "Mantiqiy boshqotirmalar"} bo‘yicha interaktiv dars`,
        summary: isRu
          ? "Дедуктивные рассуждения, условные высказывания и работа с логическими таблицами."
          : isEn
          ? "Deductive reasoning, conditional statements, and truth tables."
          : "Deduktiv xulosalar, shartli mulohazalar va mantiqiy jadvallar bilan ishlash.",
        objective: isRu
          ? "Развить навык безошибочного дедуктивного вывода из заданных условий."
          : isEn
          ? "Build accurate deductive reasoning from given conditions."
          : "Berilgan shartlardan xatosiz deduktiv xulosa chiqarish ko‘nikmasini rivojlantirish.",
        estimatedMinutes: 13,
        steps: [
          {
            id: "step_1",
            stepNumber: 1,
            type: "concept",
            title: isRu ? "Правило условного вывода" : isEn ? "Conditional inference rule" : "Shartli xulosa qoidasi",
            content: isRu
              ? "Если условие «A → B» истинно и A истинно, то B обязательно истинно. Однако истинность одного только B не доказывает истинность A."
              : isEn
              ? "If 'A → B' is true and A is true, then B must be true. However, B being true alone does not prove A."
              : "Agar «A → B» sharti rost va A rost bo‘lsa, B ham albatta rost bo‘ladi. Faqat B rost bo‘lishi esa A ning rostligini isbotlamaydi.",
            highlightNotes: isRu
              ? ["A → B и A ⇒ B", "A → B и ¬B ⇒ ¬A (modus tollens)"]
              : isEn
              ? ["A → B and A ⇒ B", "A → B and ¬B ⇒ ¬A (modus tollens)"]
              : ["A → B va A ⇒ B", "A → B va ¬B ⇒ ¬A (modus tollens)"],
          },
          {
            id: "step_2",
            stepNumber: 2,
            type: "visual_example",
            title: isRu ? "Разобранный пример: транзитивность" : isEn ? "Worked example: transitivity" : "Ishlangan misol: tranzitivlik",
            content: isRu
              ? "Если все прямоугольные треугольники являются многоугольниками, а X — прямоугольный треугольник, то X обязательно является многоугольником."
              : isEn
              ? "If all right triangles are polygons and X is a right triangle, then X is definitely a polygon."
              : "Agar barcha to‘g‘ri burchakli uchburchaklar ko‘pburchak bo‘lsa va X — to‘g‘ri burchakli uchburchak bo‘lsa, X albatta ko‘pburchakdir.",
          },
          {
            id: "step_3",
            stepNumber: 3,
            type: "interactive_question",
            title: isRu ? "Проверка понимания" : isEn ? "Check your understanding" : "O‘zlashtirishni tekshirish",
            content: isRu
              ? "Ответьте на следующие логические вопросы, чтобы завершить урок."
              : isEn
              ? "Answer the logic questions below to finish the lesson."
              : "Quyidagi mantiqiy savollarga javob berib, darsni yakunlang.",
          },
        ],
        questions: [
          {
            id: "q_fallback_logic_puz_1",
            courseId,
            skillId,
            text: isRu
              ? "Если A → B и B → C, какое из следующих утверждений логически верно?"
              : isEn
              ? "If A → B and B → C, which statement is logically valid?"
              : "Agar A → B va B → C bo‘lsa, quyidagilardan qaysi biri mantiqan to‘g‘ri?",
            formulaLatex: null,
            options: ["C → A", "A → C", "B → A", "C → B"],
            explanation: isRu
              ? "По правилу транзитивности из A → B и B → C следует A → C."
              : isEn
              ? "By transitivity, A → B and B → C imply A → C."
              : "Tranzitivlik qoidasiga ko‘ra A → B va B → C shartlaridan A → C kelib chiqadi.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_logic_puz_2",
            courseId,
            skillId,
            text: isRu
              ? "Если все квадраты — многоугольники, а фигура K — квадрат, какой вывод можно сделать?"
              : isEn
              ? "If all squares are polygons and shape K is a square, what follows?"
              : "Agar barcha kvadratlar ko‘pburchak bo‘lsa va K shakli kvadrat bo‘lsa, qanday xulosa chiqariladi?",
            formulaLatex: null,
            options: isRu
              ? ["Фигура K — круг", "Неизвестно", "Невозможно сделать вывод", "Фигура K — многоугольник"]
              : isEn
              ? ["Shape K is a circle", "Unknown", "No conclusion possible", "Shape K is a polygon"]
              : ["K shakli doira", "Ma’lum emas", "Xulosa chiqarib bo‘lmaydi", "K shakli ko‘pburchak"],
            explanation: isRu
              ? "Общее правило распространяется на каждый квадрат, значит фигура K также является многоугольником."
              : isEn
              ? "The universal rule applies to every square, so shape K is a polygon."
              : "Umumiy qoida har bir kvadratga tegishli bo‘lgani uchun K shakli ham ko‘pburchakdir.",
            difficulty,
            isAiGenerated: false,
          },
          {
            id: "q_fallback_logic_puz_3",
            courseId,
            skillId,
            text: isRu
              ? "«Если идёт дождь, дорога мокрая.» Дорога мокрая. Какой вывод о дожде является верным?"
              : isEn
              ? "'If it rains, the road gets wet.' The road is wet. Which conclusion about rain is valid?"
              : "«Agar yomg‘ir yog‘sa, yo‘l nam bo‘ladi.» Yo‘l nam. Yomg‘ir haqida qaysi xulosa to‘g‘ri?",
            formulaLatex: null,
            options: isRu
              ? [
                  "Дождь точно шёл",
                  "Дождь никогда не шёл",
                  "Невозможно определить, шёл ли дождь",
                  "Дорога бывает мокрой только от дождя",
                ]
              : isEn
              ? [
                  "It definitely rained",
                  "It never rained",
                  "Cannot determine whether it rained",
                  "The road only gets wet from rain",
                ]
              : [
                  "Yomg‘ir albatta yog‘di",
                  "Yomg‘ir hech qachon yog‘madi",
                  "Yomg‘ir yog‘gan-yog‘maganini aniqlab bo‘lmaydi",
                  "Yo‘l faqat yomg‘irdan nam bo‘ladi",
                ],
            explanation: isRu
              ? "Дорога может быть мокрой и по другой причине (например, её полили)."
              : isEn
              ? "The road could be wet for another reason (for instance, street watering)."
              : "Yo‘l boshqa sababdan (masalan, sug‘orilgani uchun) ham nam bo‘lishi mumkin.",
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
      title: isRu
        ? `Интерактивный урок по теме «${topic || "Логическое мышление"}»`
        : isEn
        ? `Interactive lesson: ${topic || "Logical thinking"}`
        : `${topic || "Mantiqiy fikrlash"} bo‘yicha interaktiv dars`,
      summary: isRu
        ? "Закономерности (паттерны), логические последовательности и основы построения выводов."
        : isEn
        ? "Patterns, logical sequences, and fundamentals of valid inference."
        : "Naqshlar (patterns), mantiqiy ketma-ketliklar va xulosalar chiqarish asoslari.",
      objective: isRu
        ? "Научиться распознавать логические закономерности и делать обоснованные выводы."
        : isEn
        ? "Recognize logical patterns and draw valid conclusions."
        : "Mantiqiy naqshlarni tanib, asoslangan xulosalar chiqarish ko‘nikmasini rivojlantirish.",
      estimatedMinutes: 13,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isRu ? "Что такое закономерность (паттерн)?" : isEn ? "What is a pattern?" : "Naqsh (pattern) nima?",
          content: isRu
            ? "Закономерность — это упорядоченная последовательность элементов. Чтобы её определить, нужно проверить связь между соседними членами как минимум на 4–5 элементах."
            : isEn
            ? "A pattern is an ordered sequence of elements. Verify the step relation across at least 4–5 terms before concluding."
            : "Naqsh — tartibli ravishda takrorlanayotgan elementlar ketma-ketligi. Naqshni topish uchun har bir qadam orasidagi bog‘lanishni kamida 4–5 had ustida tekshirish kerak.",
          highlightNotes: isRu
            ? ["Вычислите разность или отношение соседних членов", "Если разность постоянна — это арифметическая закономерность"]
            : isEn
            ? ["Compute the difference between terms", "Constant difference indicates an arithmetic pattern"]
            : ["Har bir element orasidagi farqni hisoblang", "Farq o‘zgarmasa — arifmetik naqsh"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "visual_example",
          title: isRu ? "Пример: геометрическая прогрессия" : isEn ? "Example: multiplication pattern" : "Misol: ko‘payish naqshi",
          content: isRu
            ? "В последовательности 3, 9, 27, 81, ... каждый следующий элемент в 3 раза больше предыдущего. Следовательно, следующее число: 81 × 3 = 243."
            : isEn
            ? "In 3, 9, 27, 81, ..., each term is 3 times the previous one, so the next number is 81 × 3 = 243."
            : "3, 9, 27, 81, ... ketma-ketligida har keyingi son oldingisining 3 barobariga teng. Demak, keyingi son 81 × 3 = 243 bo‘ladi.",
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "concept",
          title: isRu ? "Условный вывод" : isEn ? "Conditional inference" : "Shartli xulosa",
          content: isRu
            ? "Если все элементы группы A обладают свойством B, то утверждение, что каждый элемент из A обладает свойством B, логически верно (силлогизм)."
            : isEn
            ? "If every member of group A has property B, then any specific member of A has property B (syllogism)."
            : "Agar barcha A guruhiga oid narsalar B xossaga ega bo‘lsa, A guruhidagi har bir narsa B xossaga ega deyilishi mantiqiy jihatdan to‘g‘ri (sillogizm).",
        },
        {
          id: "step_4",
          stepNumber: 4,
          type: "interactive_question",
          title: isRu ? "Проверка понимания" : isEn ? "Check your understanding" : "O‘zlashtirishni tekshirish",
          content: isRu
            ? "Ответьте на следующие вопросы, чтобы завершить урок."
            : isEn
            ? "Answer the questions below to complete the lesson."
            : "Quyidagi savolga to‘g‘ri javob berib, darsni yakunlang.",
        },
      ],
      questions: [
        {
          id: "q_fallback_logic_1",
          courseId,
          skillId,
          text: isRu
            ? "Какое число продолжает последовательность 2, 4, 8, 16, 32, ...?"
            : isEn
            ? "What is the next number in the sequence 2, 4, 8, 16, 32, ...?"
            : "2, 4, 8, 16, 32, ... ketma-ketligidagi keyingi son qaysi?",
          formulaLatex: null,
          options: ["48", "56", "64", "72"],
          explanation: isRu
            ? "Каждый член в 2 раза больше предыдущего: 32 × 2 = 64."
            : isEn
            ? "Each term is double the previous term: 32 × 2 = 64."
            : "Har bir had oldingisidan 2 barobar katta: 32 × 2 = 64.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_logic_2",
          courseId,
          skillId,
          text: isRu
            ? "Если A → B и B → C, какое из утверждений верно?"
            : isEn
            ? "If A → B and B → C, which statement holds?"
            : "Agar A → B va B → C bo‘lsa, quyidagilardan qaysi biri to‘g‘ri?",
          formulaLatex: null,
          options: ["C → A", "B → A", "C → B", "A → C"],
          explanation: isRu
            ? "По правилу транзитивности из A → B и B → C следует A → C."
            : isEn
            ? "By transitivity, A → B and B → C imply A → C."
            : "Tranzitivlik qoidasiga ko‘ra A → B va B → C dan A → C kelib chiqadi.",
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_logic_3",
          courseId,
          skillId,
          text: isRu
            ? "Если все квадраты являются многоугольниками, а фигура K — квадрат, какой вывод верный?"
            : isEn
            ? "If all squares are polygons and shape K is a square, what can we conclude?"
            : "Agar barcha kvadratlar ko‘pburchak bo‘lsa va K shakli kvadrat bo‘lsa, unda qanday xulosa chiqariladi?",
          formulaLatex: null,
          options: isRu
            ? ["Фигура K — многоугольник", "Фигура K — круг", "Неизвестно", "Это неверный вывод"]
            : isEn
            ? ["Shape K is a polygon", "Shape K is a circle", "Unknown", "Invalid conclusion"]
            : ["K shakli ko‘pburchak", "K shakli doira", "Ma’lum emas", "Bu noto‘g‘ri xulosa"],
          explanation: isRu
            ? "Общее правило относится ко всем квадратам, поэтому фигура K — многоугольник."
            : isEn
            ? "The rule applies to every square, so shape K is a polygon."
            : "Umumiy qoida har bir kvadratga tegishli bo‘lgani uchun K shakli ham ko‘pburchakdir.",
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
    title: isRu
      ? `Интерактивный урок по теме «${topic || "Тема"}»`
      : isEn
      ? `Interactive lesson: ${topic || "Topic"}`
      : `${topic || "Mavzu"} bo‘yicha interaktiv dars`,
    summary: isRu
      ? "Основные математические правила, определения и практические примеры."
      : isEn
      ? "Core mathematical rules, concepts, and worked examples."
      : "Asosiy matematik qoidalar, tushunchalar va amaliy misollar jamlanmasi.",
    objective: isRu
      ? "Понять теоретические правила по теме и закрепить их на практических примерах."
      : isEn
      ? "Understand the theoretical rules and reinforce them with worked examples."
      : "Mavzu bo‘yicha nazariy qoidalarni tushunish va amaliy misollar bilan mustahkamlash.",
    estimatedMinutes: 15,
    steps: [
      {
        id: "step_1",
        stepNumber: 1,
        type: "concept",
        title: isRu ? "Основное понятие" : isEn ? "Core concept" : "Asosiy tushuncha",
        content: isRu
          ? "Линейная функция записывается в виде f(x) = kx + b, где k — угловой коэффициент, а b — свободный член."
          : isEn
          ? "A linear function is written as f(x) = kx + b, where k is the slope and b is the y-intercept."
          : "Chiziqli funksiya f(x) = kx + b ko‘rinishida ifodalanadi. Bu yerda k — burchak koeffitsiyenti, b esa ozod haddir.",
        highlightNotes: isRu
          ? ["Сначала выполняется операция умножения", "Свободный член показывает точку пересечения графика с осью Y"]
          : isEn
          ? ["Always perform multiplication first", "The constant term shows the Y-axis intercept"]
          : ["Har doim avval ko‘paytirish amali bajariladi", "Ozod had grafikning Y o‘qini kesish nuqtasini ko‘rsatadi"],
      },
      {
        id: "step_2",
        stepNumber: 2,
        type: "formula",
        title: isRu ? "Формула вычисления" : isEn ? "Calculation formula" : "Hisoblash formulasi",
        content: isRu
          ? "Если f(x) = 2x + 3 и x = 1, то f(1) = 2(1) + 3 = 5."
          : isEn
          ? "If f(x) = 2x + 3 and x = 1, then f(1) = 2(1) + 3 = 5."
          : "Agar f(x) = 2x + 3 va x = 1 bo‘lsa, f(1) = 2(1) + 3 = 5 bo‘ladi.",
        formulaData: {
          latex: "f(x) = 2x + 3",
          description: isRu
            ? "Подстановка числа в линейную формулу"
            : isEn
            ? "Substituting a value into a linear function"
            : "Chiziqli bog‘lanish formulasiga son qo‘yish",
          variables: [
            { symbol: "x", meaning: isRu ? "Независимая переменная (аргумент)" : isEn ? "Independent variable (argument)" : "Erkli o‘zgaruvchi (argument)" },
            { symbol: "f(x)", meaning: isRu ? "Значение функции" : isEn ? "Function value" : "Funksiya qiymati" },
          ],
        },
      },
      {
        id: "step_3",
        stepNumber: 3,
        type: "concept",
        title: isRu ? "Практические примеры" : isEn ? "Practical examples" : "Amaliy namunalar",
        content: isRu
          ? "В повседневной жизни зависимости расстояния, времени и скорости удобно описывать с помощью линейных функций."
          : isEn
          ? "In daily life, relationships between distance, time, and speed are modeled cleanly with linear functions."
          : "Kundalik hayotda masofa, vaqt va tezlik munosabatlari to‘g‘ri chiziqli funksiyalar yordamida oson ifodalanadi.",
      },
      {
        id: "step_4",
        stepNumber: 4,
        type: "visual_example",
        title: isRu ? "Графическое представление" : isEn ? "Graph representation" : "Grafik tasviri",
        content: isRu
          ? "График линейной функции образует на координатной плоскости прямую линию."
          : isEn
          ? "The graph of a linear function forms a straight line on the coordinate plane."
          : "To‘g‘ri chiziq grafigi koordinata o‘qlarida bitta aniq to‘g‘ri chiziqni hosil qiladi.",
        visualModelData: {
          type: "function_graph",
          functionExpr: "2x + 3",
        },
      },
      {
        id: "step_5",
        stepNumber: 5,
        type: "interactive_question",
        title: isRu ? "Проверка понимания" : isEn ? "Check your understanding" : "O‘zlashtirishni tekshirish",
        content: isRu
          ? "Ответьте на следующие вопросы, чтобы завершить урок."
          : isEn
          ? "Answer the questions below to complete the lesson."
          : "Quyidagi savolga to‘g‘ri javob berib, darsni yakunlang.",
      },
    ],
    questions: [
      {
        id: "q_fallback_1",
        courseId,
        skillId,
        text: isRu
          ? "Дана функция f(x) = 2x + 3. Найдите значение f(4), если x = 4:"
          : isEn
          ? "Given f(x) = 2x + 3, find f(4) when x = 4:"
          : "f(x) = 2x + 3 funksiya berilgan. Agar x = 4 bo‘lsa, f(4) ning qiymatini toping:",
        formulaLatex: "f(x) = 2x + 3",
        options: ["11", "8", "14", "9"],
        difficulty,
        isAiGenerated: false,
      },
      {
        id: "q_fallback_2",
        courseId,
        skillId,
        text: isRu
          ? "Дана функция f(x) = 3x - 1. Чему равно f(3) при x = 3?"
          : isEn
          ? "Given f(x) = 3x - 1, what is f(3) when x = 3?"
          : "f(x) = 3x - 1 funksiya berilgan. x = 3 bo‘lganda f(3) nechaga teng?",
        formulaLatex: "f(x) = 3x - 1",
        options: ["10", "8", "6", "9"],
        difficulty,
        isAiGenerated: false,
      },
      {
        id: "q_fallback_3",
        courseId,
        skillId,
        text: isRu
          ? "Какой буквой в линейной функции f(x) = kx + b обозначается угловой коэффициент?"
          : isEn
          ? "Which letter denotes the slope in the linear function f(x) = kx + b?"
          : "Chiziqli funksiya f(x) = kx + b da burchak koeffitsiyenti qaysi harf bilan belgilanadi?",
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

export function getDeterministicQuestionFallback(
  courseId: string,
  skillId: string,
  difficulty: string,
  language: FallbackLanguage = "uz",
) {
  const isRu = language === "ru";
  const isEn = language === "en";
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
          text: isRu
            ? "Какой тег в стандарте HTML5 пишется без закрывающего тега (void-элемент)?"
            : isEn
            ? "Which HTML5 tag is a void element written without a closing tag?"
            : "HTML5 standartida qaysi teg yopiluvchi tegsiz (void) yoziladi?",
          formulaLatex: null,
          options: ["<h1>", "<main>", "<p>", "<img>"],
        };
      }
      return {
        ...base,
        text: isRu
          ? "В какие символы в языке Python заключаются текстовые значения?"
          : isEn
          ? "Which characters wrap string values in Python?"
          : "Python tilida matnli qiymat qaysi belgilar ichida yoziladi?",
        formulaLatex: null,
        options: isRu
          ? ["Квадратные скобки", "Угловые скобки", "Без символов", "Двойные или одинарные кавычки"]
          : isEn
          ? ["Square brackets", "Angle brackets", "No delimiters", "Double or single quotes"]
          : ["Kvadrat qavslar", "Burchakli qavslar", "Belgisiz", "Qo‘shtirnoq yoki bittalik tirnoq"],
      };
    case "course_logic":
      if (skillId === "skill_logic_puzzles") {
        return {
          ...base,
          text: isRu
            ? "Если A → B и B → C истинны, какой вывод обязательно верен?"
            : isEn
            ? "If A → B and B → C are true, which conclusion necessarily holds?"
            : "Agar A → B va B → C rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?",
          formulaLatex: null,
          options: ["C → A", "B → A", "A → C", "C → B"],
        };
      }
      return {
        ...base,
        text: isRu
          ? "Какое число продолжает последовательность 2, 4, 8, 16, 32, ...?"
          : isEn
          ? "What is the next number in 2, 4, 8, 16, 32, ...?"
          : "2, 4, 8, 16, 32, ... ketma-ketligidagi keyingi son qaysi?",
        formulaLatex: null,
        options: ["48", "56", "64", "72"],
      };
    case "course_math_01":
      return {
        ...base,
        text: isRu
          ? "Дана функция f(x) = 3x + 2. Найдите значение f(2), если x = 2:"
          : isEn
          ? "Given f(x) = 3x + 2, find f(2) when x = 2:"
          : "f(x) = 3x + 2 funksiyasi berilgan. Agar x = 2 bo‘lsa, f(2) ning qiymatini toping:",
        formulaLatex: "f(x) = 3x + 2",
        options: ["8", "6", "7", "5"],
      };
    default:
      return {
        ...base,
        text: isRu
          ? "Рекомендуется повторить эту тему и решить несколько практических примеров."
          : isEn
          ? "Review this topic and solve a few worked examples."
          : "Ushbu mavzuni qayta ko‘rib chiqish va misollar yechish tavsiya etiladi.",
        formulaLatex: null,
        options: isRu
          ? ["Понятно", "Нужно повторить", "Есть вопросы", "Потренируюсь ещё"]
          : isEn
          ? ["Understood", "Need to review", "I have questions", "Practice more"]
          : ["Tushundim", "Qayta ko‘rish kerak", "Savollarim bor", "Yana mashq qilaman"],
      };
  }
}
