import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content/computer-literacy');
const expectedCounts = [2, 4, 4, 5, 5, 4, 5, 4, 7, 5, 5];
const moduleDescriptions = [
  '',
  '',
  '',
  '',
  '',
  '',
  'Internetga ulanish, brauzerda sahifa ochish, qidiruv va yuklamalarni xavfsiz boshqarish.',
  'Elektron xat yozish, fayl biriktirish va bulutdagi hujjatga mos ruxsat berish.',
  'Matn hujjati, elektron jadval, oddiy formulalar va taqdimot tayyorlash.',
  'Hisobni, shaxsiy ma’lumotni va qurilmani kundalik raqamli xatarlardan asrash.',
  'Oddiy nosozliklarni xavfsiz tekshirish va kursdagi ko‘nikmalarni yakuniy vazifada qo‘llash.',
];
const visualKinds = new Set(['flow', 'anatomy', 'comparison', 'hierarchy', 'keyboard', 'spreadsheet', 'diagram']);
const activityKinds = new Set([
  'orientation', 'anatomy', 'mouse', 'keyboard', 'windows', 'files', 'apps', 'browser', 'search',
  'email', 'sharing', 'document', 'spreadsheet', 'slides', 'phishing', 'security', 'troubleshooting', 'capstone',
]);
const courseId = 'course_computer_literacy_01';
const modules = [];
const lessonIds = new Set();
const questionIds = new Set();

function fail(message) {
  throw new Error(`Kompyuter savodxonligi: ${message}`);
}

function requireText(value, where) {
  if (typeof value !== 'string' || value.trim().length < 4) fail(`${where} matni yetarli emas.`);
}

for (let index = 0; index < expectedCounts.length; index++) {
  const moduleId = `computer_m${String(index).padStart(2, '0')}`;
  const file = path.join(contentDir, `m${String(index).padStart(2, '0')}.json`);
  let module;
  try {
    module = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    fail(`${path.basename(file)} o‘qilmadi: ${error.message}`);
  }
  if (module.id !== moduleId) fail(`${path.basename(file)} dagi modul ID ${module.id} noto‘g‘ri.`);
  requireText(module.title, `${moduleId}.title`);
  module.description ??= moduleDescriptions[index];
  requireText(module.description, `${moduleId}.description`);
  if (!Array.isArray(module.lessons) || module.lessons.length !== expectedCounts[index]) {
    fail(`${moduleId}: ${expectedCounts[index]} dars kutilgan, ${module.lessons?.length ?? 0} topildi.`);
  }

  for (let lessonIndex = 0; lessonIndex < module.lessons.length; lessonIndex++) {
    const lesson = module.lessons[lessonIndex];
    const where = `${moduleId}.lesson[${lessonIndex + 1}]`;
    const expectedLessonId = `lesson_computer_${String(index).padStart(2, '0')}_${String(lessonIndex + 1).padStart(2, '0')}`;
    if (lesson.id !== expectedLessonId) fail(`${where} ID ${lesson.id} bo‘ldi; ${expectedLessonId} kutilgan.`);
    if (lessonIds.has(lesson.id)) fail(`Dublikat dars ID: ${lesson.id}`);
    lessonIds.add(lesson.id);
    requireText(lesson.title, `${where}.title`);
    requireText(lesson.description, `${where}.description`);
    requireText(lesson.introduction, `${where}.introduction`);
    if (!Array.isArray(lesson.objectives) || lesson.objectives.length < 2 || lesson.objectives.length > 4) fail(`${lesson.id}: 2–4 o‘lchanadigan maqsad kerak.`);
    if (!Array.isArray(lesson.explanation) || lesson.explanation.length < 3) fail(`${lesson.id}: kamida uchta mazmunli tushuntirish kerak.`);
    if (!Array.isArray(lesson.terms) || lesson.terms.length < 2 || lesson.terms.some((term) => !term.en || !term.ru || !term.meaning)) fail(`${lesson.id}: EN/RU tarjimali atamalar yetishmaydi.`);
    if (!Array.isArray(lesson.demonstration) || lesson.demonstration.length < 3 || lesson.demonstration.some((step) => !step.en || !step.ru)) fail(`${lesson.id}: 3+ EN/RU yorliqli amaliy qadam kerak.`);
    if (!lesson.visual || !visualKinds.has(lesson.visual.kind) || !Array.isArray(lesson.visual.labels) || lesson.visual.labels.length < 2) fail(`${lesson.id}: mavzuga mos vizual topilmadi.`);
    if (!lesson.activity || !activityKinds.has(lesson.activity.kind) || !Array.isArray(lesson.activity.instructions) || lesson.activity.instructions.length < 2) fail(`${lesson.id}: ishlaydigan mashq turi yoki ko‘rsatmalari yetishmaydi.`);
    if (!Array.isArray(lesson.examples) || lesson.examples.length < 2) fail(`${lesson.id}: hayotiy misollar yetishmaydi.`);
    if (!lesson.assignment || lesson.assignment.instructions?.length < 2 || lesson.assignment.criteria?.length < 2) fail(`${lesson.id}: amaliy topshiriq va tekshiruv mezonlari kerak.`);
    if (!Array.isArray(lesson.summary) || lesson.summary.length < 2 || !Array.isArray(lesson.commonMistakes) || lesson.commonMistakes.length === 0) fail(`${lesson.id}: yakun yoki keng tarqalgan xatolar yetishmaydi.`);
    requireText(lesson.reminder, `${where}.reminder`);
    if (!Array.isArray(lesson.sources) || lesson.sources.length === 0 || lesson.sources.some((source) => !/^https:\/\//.test(source))) fail(`${lesson.id}: HTTPS manbalar kiritilmagan.`);
    if (!Number.isFinite(lesson.estimatedMinutes) || lesson.estimatedMinutes < 5 || lesson.estimatedMinutes > 60) fail(`${lesson.id}: dars davomiyligi 5–60 daqiqa oralig‘ida bo‘lsin.`);
    if (!Array.isArray(lesson.quiz) || lesson.quiz.length < 3 || lesson.quiz.length > 5) fail(`${lesson.id}: 3–5 ta mazmunli savol kerak.`);

    for (const [quizIndex, question] of lesson.quiz.entries()) {
      if (questionIds.has(question.id)) fail(`Dublikat savol ID: ${question.id}`);
      questionIds.add(question.id);
      requireText(question.prompt, `${lesson.id}.quiz[${quizIndex}].prompt`);
      if (!Array.isArray(question.options) || question.options.length !== 4) fail(`${question.id}: to‘rtta javob varianti kerak.`);
      if (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex >= question.options.length) fail(`${question.id}: javob kaliti noto‘g‘ri.`);
      if (!Array.isArray(question.explanations) || question.explanations.length !== question.options.length || question.explanations.some((value) => typeof value !== 'string' || value.trim().length < 8)) fail(`${question.id}: har bir variant uchun izoh kerak.`);
    }

    const nextLesson = module.lessons[lessonIndex + 1]?.id;
    if (lesson.nextLessonId && !/^lesson_computer_\d{2}_\d{2}$/.test(lesson.nextLessonId)) fail(`${lesson.id}: keyingi dars ID ko‘rinishi noto‘g‘ri.`);
    if (lesson.prerequisites && (!Array.isArray(lesson.prerequisites) || lesson.prerequisites.some((id) => !/^lesson_computer_\d{2}_\d{2}$/.test(id)))) fail(`${lesson.id}: prerequisites noto‘g‘ri.`);
    if (lessonIndex > 0 && !lesson.prerequisites?.includes(module.lessons[lessonIndex - 1].id)) fail(`${lesson.id}: oldingi dars prerequisite sifatida ulanmagan.`);
    if (lessonIndex === 0 && index > 0 && !lesson.prerequisites?.includes(modules[index - 1].lessons.at(-1).id)) fail(`${lesson.id}: oldingi modul yakuniga ulanmagan.`);
    if (lesson.nextLessonId && nextLesson && lesson.nextLessonId !== nextLesson) fail(`${lesson.id}: nextLessonId tartibga mos kelmaydi.`);
    lesson.visual.altText ??= `${lesson.visual.title}. ${lesson.visual.labels.join('. ')}. ${lesson.visual.caption}`;
    lesson.visual.assetSource ??= 'O‘quv mavzusiga mos, ilova ichida semantik HTML/SVG ko‘rinishida chiziladi; tashqi rasm ishlatilmaydi.';
    lesson.activity.successCriteria ??= lesson.assignment.criteria[0];
    lesson.activity.errorFeedback ??= `${lesson.commonMistakes[0]} Qayta ko‘rib, yana urinib ko‘ring.`;
    lesson.activity.resetBehavior ??= 'Qayta boshlash joriy simulyatsiya holatini tozalab, vazifani boshidan boshlaydi.';
  }
  modules.push(module);
}

const allLessons = modules.flatMap((module) => module.lessons);
if (allLessons.length !== 50) fail(`50 dars kutilgan, ${allLessons.length} topildi.`);
for (const lesson of allLessons) {
  for (const prerequisite of lesson.prerequisites ?? []) if (!lessonIds.has(prerequisite)) fail(`${lesson.id}: prerequisite ${prerequisite} topilmadi.`);
  if (lesson.nextLessonId && !lessonIds.has(lesson.nextLessonId)) fail(`${lesson.id}: nextLessonId ${lesson.nextLessonId} topilmadi.`);
}
for (let index = 0; index < allLessons.length - 1; index++) {
  if (allLessons[index].nextLessonId !== allLessons[index + 1].id) {
    fail(`${allLessons[index].id}: keyingi dars ${allLessons[index + 1].id} bo‘lishi kerak.`);
  }
}

const manifest = {
  schemaVersion: 1,
  documentType: 'computer_literacy_course',
  course: {
    id: courseId,
    title: 'Kompyuter savodxonligi',
    titleRu: 'Компьютерная грамотность',
    subject: 'it',
    description: 'Noldan boshlab Windows, fayllar, internet, ofis dasturlari va raqamli xavfsizlikni amalda o‘rganing.',
    descriptionRu: 'Практический курс с нуля: Windows, файлы, интернет, офисные программы и цифровая безопасность.',
    iconName: 'Monitor',
    primaryColor: '#0F766E',
    secondaryColor: '#14B8A6',
    starterLessonId: 'lesson_computer_00_01',
    foundationLessonIds: ['lesson_computer_00_01', 'lesson_computer_00_02'],
  },
  modules,
};

function stableHash(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function orderedChoices(question) {
  const total = question.options.length;
  const current = question.correctIndex;
  const target = stableHash(question.id) % total;
  if (target === current) return question;
  const moveCorrect = (values) => {
    if (!Array.isArray(values)) return values;
    const correct = values[current];
    const rest = values.filter((_, index) => index !== current);
    rest.splice(target, 0, correct);
    return rest;
  };
  question.options = moveCorrect(question.options);
  if (question.optionsRu) question.optionsRu = moveCorrect(question.optionsRu);
  question.explanations = moveCorrect(question.explanations);
  if (question.explanationsRu) question.explanationsRu = moveCorrect(question.explanationsRu);
  question.correctIndex = target;
  return question;
}

for (const lesson of allLessons) for (const question of lesson.quiz) orderedChoices(question);

const assessmentBank = JSON.parse(await readFile(path.join(contentDir, 'assessments.json'), 'utf8'));
const lessonPrompts = new Set(allLessons.flatMap((lesson) => lesson.quiz.map((question) => question.prompt.trim().toLocaleLowerCase('uz'))));
const assessmentPrompts = new Set();

function buildAssessmentQuestions(items, assessmentId, count) {
  if (!Array.isArray(items) || items.length !== count) fail(`${assessmentId}: ${count} yangi savol kerak.`);
  return items.map((item, index) => {
    const prompt = item.prompt?.trim();
    const key = prompt?.toLocaleLowerCase('uz');
    if (!prompt || lessonPrompts.has(key) || assessmentPrompts.has(key)) fail(`${assessmentId}: savol matni bo‘sh yoki takrorlangan: ${prompt}`);
    if (!Array.isArray(item.wrong) || item.wrong.length !== 3 || !Array.isArray(item.wrongWhy) || item.wrongWhy.length !== 3) {
      fail(`${assessmentId}[${index}]: 3 ta chalg‘ituvchi va ularning izohi kerak.`);
    }
    const options = [item.answer, ...item.wrong];
    const explanations = [item.why, ...item.wrongWhy];
    if (options.some((option) => typeof option !== 'string' || option.trim().length < 2) || new Set(options).size !== 4) {
      fail(`${assessmentId}[${index}]: to‘rtta noyob javob varianti kerak.`);
    }
    if (explanations.some((explanation) => typeof explanation !== 'string' || explanation.trim().length < 8)) {
      fail(`${assessmentId}[${index}]: har bir variantga mazmunli izoh kerak.`);
    }
    assessmentPrompts.add(key);
    const question = {
      id: `q_${assessmentId}_${String(index + 1).padStart(2, '0')}`,
      prompt,
      ...(typeof item.promptRu === 'string' && item.promptRu.trim() ? { promptRu: item.promptRu.trim() } : {}),
      options,
      ...(typeof item.answerRu === 'string' && Array.isArray(item.wrongRu) && item.wrongRu.length === 3
        ? { optionsRu: [item.answerRu, ...item.wrongRu] }
        : {}),
      correctIndex: 0,
      explanations,
      ...(typeof item.whyRu === 'string' && Array.isArray(item.wrongWhyRu) && item.wrongWhyRu.length === 3
        ? { explanationsRu: [item.whyRu, ...item.wrongWhyRu] }
        : {}),
    };
    orderedChoices(question);
    return question;
  });
}

const moduleAssessments = modules.map((module, moduleIndex) => {
  const id = `assessment_computer_m${String(moduleIndex).padStart(2, '0')}`;
  return {
    id,
    kind: 'unit_checkpoint',
    translationSource: 'ai',
    title: `${moduleIndex + 1}-modul yakuniy baholashi: ${module.title}`,
    titleRu: `Итоговая проверка модуля ${moduleIndex + 1}: ${module.titleRu ?? module.title}`,
    description: `Moduldagi ko‘nikmalarni amaliy vaziyatlarda qo‘llang. Kamida 70% to‘g‘ri javob bilan modulni yakunlang.`,
    descriptionRu: `Примените навыки модуля в практических ситуациях. Для завершения модуля наберите не менее 70% правильных ответов.`,
    requiredScore: 70,
    estimatedMinutes: 8,
    questions: buildAssessmentQuestions(assessmentBank.modules[module.id], id, 5),
  };
});
for (const [index, module] of modules.entries()) module.assessment = moduleAssessments[index];

const finalAssessment = {
  id: 'assessment_computer_final',
  kind: 'level_assessment',
  translationSource: 'ai',
  title: 'Kompyuter savodxonligi yakuniy baholashi',
  titleRu: 'Итоговая оценка по компьютерной грамотности',
  description: 'Kompyuter, Windows, fayl boshqaruvi, internet, ofis va xavfsizlik ko‘nikmalarini yangi vaziyatlarda tekshiring. Kamida 80% to‘g‘ri javob bilan kursni yakunlang.',
  descriptionRu: 'Проверьте навыки работы с компьютером, Windows, файлами, интернетом, офисными программами и цифровой безопасностью. Для завершения курса наберите не менее 80%.',
  requiredScore: 80,
  estimatedMinutes: 15,
  questions: buildAssessmentQuestions(assessmentBank.final, 'assessment_computer_final', 10),
};
for (const assessment of [...moduleAssessments, finalAssessment]) {
  const expectedScore = assessment.id === 'assessment_computer_final' ? 80 : 70;
  if (assessment.requiredScore !== expectedScore || assessment.questions.some((question) => questionIds.has(question.id))) {
    fail(`${assessment.id}: threshold yoki dublikat baholash ID noto‘g‘ri.`);
  }
}
manifest.finalAssessment = finalAssessment;

const placementPath = path.join(contentDir, 'placement-questions.json');
const placementQuestions = existsSync(placementPath)
  ? JSON.parse(await readFile(placementPath, 'utf8'))
  : [];
if (placementQuestions.length > 0) {
  if (placementQuestions.length !== 22) {
    fail(`placement-questions.json da 22 ta savol kutilgan, ${placementQuestions.length} topildi.`);
  }
  manifest.placementQuestions = placementQuestions;
}

const learner = structuredClone(manifest);
const stripAnswerKey = (question) => {
  const safe = { ...question };
  delete safe.correctIndex;
  delete safe.explanations;
  delete safe.explanationsRu;
  delete safe.explanation;
  delete safe.explanationRu;
  delete safe.mistakeFeedbackByOption;
  return safe;
};
for (const lesson of learner.modules.flatMap((module) => module.lessons)) {
  lesson.quiz = lesson.quiz.map(stripAnswerKey);
}
for (const assessment of [...learner.modules.map((module) => module.assessment), learner.finalAssessment]) {
  assessment.questions = assessment.questions.map(stripAnswerKey);
}
if (Array.isArray(learner.placementQuestions)) {
  learner.placementQuestions = learner.placementQuestions.map(stripAnswerKey);
}

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replaceAll("'", "''")}'`;
}
function sqlJson(value) {
  const text = JSON.stringify(value);
  if (text.includes('$computer_json$')) fail('Kontentda SQL dollar-quote chegarasi bor.');
  return `$computer_json$${text}$computer_json$::jsonb`;
}

function stepRows(module, lesson) {
  const base = (n, type, title, content, extra = {}) => ({
    id: `${lesson.id}_step_${String(n).padStart(2, '0')}`,
    stepNumber: n,
    type,
    title,
    content,
    ...extra,
  });
  let stepNumber = 1;
  const steps = [base(stepNumber++, 'concept', 'Kirish va maqsad', lesson.introduction, {
    titleRu: 'Введение и цель',
    ...(lesson.introductionRu ? { contentRu: lesson.introductionRu } : {}),
    highlightNotes: lesson.objectives,
    ...(Array.isArray(lesson.objectivesRu) ? { highlightNotesRu: lesson.objectivesRu } : {}),
  })];
  lesson.explanation.forEach((paragraph, index) => steps.push(base(stepNumber++, 'concept', `Asosiy tushuncha ${index + 1}`, paragraph, {
    titleRu: `Ключевое понятие ${index + 1}`,
    ...(lesson.explanationRu?.[index] ? { contentRu: lesson.explanationRu[index] } : {}),
  })));
  const termNotes = lesson.terms.map((term) => `${term.term}: ${term.meaning} · EN: ${term.en} · RU: ${term.ru}`);
  const termNotesRu = lesson.terms.map((term) => `${term.ru}: ${term.meaningRu ?? term.meaning} · EN: ${term.en} · UZ: ${term.term}`);
  steps.push(base(stepNumber++, 'concept', 'Muhim atamalar', 'Har bir yangi so‘zni o‘zingiz biladigan buyum yoki vazifa bilan bog‘lang.', {
    titleRu: 'Важные термины',
    contentRu: 'Связывайте каждый новый термин с понятным предметом или повседневной задачей.',
    highlightNotes: termNotes,
    highlightNotesRu: termNotesRu,
  }));
  const demoNotes = lesson.demonstration.map((step, index) => `${index + 1}. ${step.action}: ${step.detail} · ${step.en} · ${step.ru}`);
  const demoNotesRu = lesson.demonstration.map((step, index) => `${index + 1}. ${step.actionRu ?? step.action}: ${step.detailRu ?? step.detail} · ${step.en} · ${step.ru}`);
  steps.push(base(stepNumber++, 'visual_example', 'Birga bajaramiz', 'Qadamlarni sekin bajaring. Tugma nomlari inglizcha va ruscha Windows’da boshqacha ko‘rinishi mumkin.', {
    titleRu: 'Выполняем вместе',
    contentRu: 'Выполняйте шаги последовательно. Названия кнопок в английской и русской версиях Windows могут отличаться.',
    highlightNotes: demoNotes,
    highlightNotesRu: demoNotesRu,
  }));
  steps.push(base(stepNumber++, 'visual_example', lesson.visual.title, lesson.visual.caption, {
    ...(lesson.visual.titleRu ? { titleRu: lesson.visual.titleRu } : {}),
    ...(lesson.visual.captionRu ? { contentRu: lesson.visual.captionRu } : {}),
    computerVisual: lesson.visual,
  }));
  steps.push(base(stepNumber++, 'visual_example', 'Amaliy simulyatsiya', lesson.activity.goal, {
    titleRu: 'Практическая симуляция',
    ...(lesson.activity.goalRu ? { contentRu: lesson.activity.goalRu } : {}),
    computerActivity: lesson.activity,
  }));
  for (const question of lesson.quiz) {
    const explanation = question.explanations[question.correctIndex];
    const explanationsRu = Array.isArray(question.explanationsRu) ? question.explanationsRu : undefined;
    steps.push(base(stepNumber++, 'interactive_question', 'Bilimingizni tekshiring', 'Javobni tanlang. Xato javobdan keyin izohni o‘qib, qayta urinib ko‘ring.', {
      titleRu: 'Проверьте знания',
      contentRu: 'Выберите правильный ответ. Если допустили ошибку, прочитайте объяснение и попробуйте снова.',
      interactiveQuestion: {
        id: question.id,
        courseId,
        skillId: `skill_computer_${module.id.slice(-2)}`,
        text: question.prompt,
        ...(question.promptRu ? { textRu: question.promptRu } : {}),
        options: question.options,
        ...(Array.isArray(question.optionsRu) ? { optionsRu: question.optionsRu } : {}),
        correctIndex: question.correctIndex,
        difficulty: 'easy',
        explanation,
        ...(explanationsRu?.[question.correctIndex] ? { explanationRu: explanationsRu[question.correctIndex] } : {}),
        explanations: question.explanations,
        ...(explanationsRu ? { explanationsRu } : {}),
        mistakeFeedbackByOption: Object.fromEntries(
          question.options.flatMap((opt, idx) =>
            idx === question.correctIndex
              ? []
              : [[opt, { uz: question.explanations[idx], ru: explanationsRu?.[idx] ?? question.explanations[idx] }]],
          ),
        ),
      },
    }));
  }
  steps.push(base(stepNumber++, 'visual_example', 'Amaliy topshiriq', lesson.assignment.instructions.join('\n'), {
    titleRu: 'Практическое задание',
    ...(Array.isArray(lesson.assignment.instructionsRu) ? { contentRu: lesson.assignment.instructionsRu.join('\n') } : {}),
    highlightNotes: lesson.assignment.criteria,
    ...(Array.isArray(lesson.assignment.criteriaRu) ? { highlightNotesRu: lesson.assignment.criteriaRu } : {}),
  }));
  steps.push(base(stepNumber++, 'concept', 'Xulosa va keyingi qadam', [...lesson.summary, `Ko‘p uchraydigan xato: ${lesson.commonMistakes.join(' ')}`, `Eslatma: ${lesson.reminder}`].join('\n'), {
    titleRu: 'Итоги и следующий шаг',
    contentRu: [
      ...(lesson.summaryRu ?? lesson.summary),
      `Частая ошибка: ${(lesson.commonMistakesRu ?? lesson.commonMistakes).join(' ')}`,
      `Напоминание: ${lesson.reminderRu ?? lesson.reminder}`,
    ].join('\n'),
    highlightNotes: lesson.examples,
    ...(Array.isArray(lesson.examplesRu) ? { highlightNotesRu: lesson.examplesRu } : {}),
  }));
  return steps;
}

function assessmentStepRows(assessment, module, moduleIndex) {
  const skillId = `skill_computer_${String(moduleIndex).padStart(2, '0')}`;
  const steps = [{
    id: `${assessment.id}_step_01`,
    stepNumber: 1,
    type: 'concept',
    title: 'Baholash maqsadi',
    titleRu: 'Цель оценки',
    content: `${assessment.description} Barcha savollarga javob bering; kamida ${assessment.requiredScore}% to‘g‘ri javob kerak.`,
    contentRu: `${assessment.descriptionRu ?? assessment.description} Ответьте на все вопросы; необходимо не менее ${assessment.requiredScore}% правильных ответов.`,
  }];
  for (const [index, question] of assessment.questions.entries()) {
    const explanationsRu = Array.isArray(question.explanationsRu) ? question.explanationsRu : undefined;
    steps.push({
      id: `${assessment.id}_step_${String(index + 2).padStart(2, '0')}`,
      stepNumber: index + 2,
      type: 'interactive_question',
      title: 'Amaliy baholash',
      titleRu: 'Практическая проверка',
      content: 'Vaziyatni o‘qing, eng xavfsiz va to‘g‘ri amalni tanlang. Xato javob izohini o‘qib, qayta urinishingiz mumkin.',
      contentRu: 'Прочитайте ситуацию и выберите наиболее безопасное и правильное действие. При ошибке изучите объяснение и попробуйте снова.',
      interactiveQuestion: {
        id: question.id,
        courseId,
        skillId,
        text: question.prompt,
        ...(question.promptRu ? { textRu: question.promptRu } : {}),
        options: question.options,
        ...(Array.isArray(question.optionsRu) ? { optionsRu: question.optionsRu } : {}),
        correctIndex: question.correctIndex,
        difficulty: 'easy',
        explanation: question.explanations[question.correctIndex],
        ...(explanationsRu?.[question.correctIndex] ? { explanationRu: explanationsRu[question.correctIndex] } : {}),
        explanations: question.explanations,
        ...(explanationsRu ? { explanationsRu } : {}),
        mistakeFeedbackByOption: Object.fromEntries(
          question.options.flatMap((opt, idx) =>
            idx === question.correctIndex
              ? []
              : [[opt, { uz: question.explanations[idx], ru: explanationsRu?.[idx] ?? question.explanations[idx] }]],
          ),
        ),
      },
    });
  }
  steps.push({
    id: `${assessment.id}_step_${String(steps.length + 1).padStart(2, '0')}`,
    stepNumber: steps.length + 1,
    type: 'concept',
    title: 'Baholash yakuni',
    titleRu: 'Итоги оценки',
    content: 'Natijani ko‘rib chiqing. O‘tish chegarasiga yetmasangiz, modul darslarini takrorlab, baholashni qayta topshiring.',
    contentRu: 'Просмотрите результат. Если проходной порог не достигнут, повторите уроки модуля и пройдите проверку ещё раз.',
  });
  return steps;
}

const moduleSkillRows = modules.map((module, index) => {
  const number = String(index).padStart(2, '0');
  return `  (${sqlString(`skill_computer_${number}`)}, ${sqlString(courseId)}, ${sqlString(module.title)}, ${sqlString(module.titleRu ?? null)}, ${sqlString(`COMP-${number}`)}, ${sqlString(module.description)}, ${sqlString(module.descriptionRu ?? null)}, ${index + 1}, 'computer')`;
});

const lessonUpsertStatements = modules.flatMap((module, moduleIndex) => module.lessons.map((lesson) => {
  const moduleNumber = String(moduleIndex).padStart(2, '0');
  const richSteps = stepRows(module, lesson);
  const questionIdsForSteps = richSteps.flatMap((step) => step.interactiveQuestion ? [step.interactiveQuestion.id] : []);
  if (questionIdsForSteps.length !== lesson.quiz.length) fail(`${lesson.id}: SQL bosqichlaridagi savollar soni o‘zgardi.`);
  const computerContent = {
    moduleId: module.id,
    moduleTitle: module.title,
    ...(module.titleRu ? { moduleTitleRu: module.titleRu } : {}),
    description: lesson.description,
    ...(lesson.descriptionRu ? { descriptionRu: lesson.descriptionRu } : {}),
    objectives: lesson.objectives,
    ...(Array.isArray(lesson.objectivesRu) ? { objectivesRu: lesson.objectivesRu } : {}),
    terms: lesson.terms,
    examples: lesson.examples,
    ...(Array.isArray(lesson.examplesRu) ? { examplesRu: lesson.examplesRu } : {}),
    assignment: lesson.assignment,
    summary: lesson.summary,
    ...(Array.isArray(lesson.summaryRu) ? { summaryRu: lesson.summaryRu } : {}),
    commonMistakes: lesson.commonMistakes,
    ...(Array.isArray(lesson.commonMistakesRu) ? { commonMistakesRu: lesson.commonMistakesRu } : {}),
    reminder: lesson.reminder,
    ...(lesson.reminderRu ? { reminderRu: lesson.reminderRu } : {}),
    sources: lesson.sources,
    translationSource: lesson.translationSource ?? 'ai',
  };
  const estimatedMinutes = lesson.estimatedMinutes;
  const summaryRu = Array.isArray(lesson.explanationRu) ? lesson.explanationRu.join(' ') : (lesson.descriptionRu ?? null);
  return `INSERT INTO public.lessons
  (id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes, steps, computer_content, translation_source, is_published, is_archived)
VALUES
  (${sqlString(lesson.id)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(lesson.title)}, ${sqlString(lesson.titleRu ?? null)}, ${sqlString(lesson.explanation.join(' '))}, ${sqlString(summaryRu)}, ${estimatedMinutes}, ${sqlJson(richSteps)}, ${sqlJson(computerContent)}, ${sqlString(lesson.translationSource ?? 'ai')}, true, false)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  computer_content = EXCLUDED.computer_content,
  translation_source = EXCLUDED.translation_source,
  is_published = true,
  is_archived = false,
  updated_at = now()
WHERE public.lessons.course_id = ${sqlString(courseId)};`;
}));

const assessmentUpsertStatements = [
  ...modules.map((module, moduleIndex) => {
    const assessment = module.assessment;
    const lessonId = `lesson_computer_${module.id.slice(-2)}_99`;
    const steps = assessmentStepRows(assessment, module, moduleIndex);
    const questionCount = steps.filter((step) => step.interactiveQuestion).length;
    if (questionCount !== assessment.questions.length) fail(`${lessonId}: savollar SQL qadamlariga o‘tmadi.`);
    const moduleNumber = String(moduleIndex).padStart(2, '0');
    const compContent = {
      moduleId: module.id,
      moduleTitle: module.title,
      ...(module.titleRu ? { moduleTitleRu: module.titleRu } : {}),
      description: assessment.description,
      descriptionRu: assessment.descriptionRu,
      objectives: [assessment.description],
      objectivesRu: [assessment.descriptionRu],
      terms: [],
      examples: [],
      assignment: { instructions: [], criteria: [] },
      summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`],
      summaryRu: [`Проходной порог: ${assessment.requiredScore}%.`],
      commonMistakes: [],
      reminder: 'Natijangiz yetarli bo‘lmasa, javob izohlarini ko‘rib, qayta urinib ko‘ring.',
      reminderRu: 'Если результат недостаточный, изучите объяснения ответов и попробуйте ещё раз.',
      sources: [],
      translationSource: 'ai',
    };
    return `INSERT INTO public.lessons
  (id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes, steps, computer_content, translation_source, is_published, is_archived)
VALUES
  (${sqlString(lessonId)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(assessment.title)}, ${sqlString(assessment.titleRu)}, ${sqlString(assessment.description)}, ${sqlString(assessment.descriptionRu)}, ${assessment.estimatedMinutes}, ${sqlJson(steps)}, ${sqlJson(compContent)}, 'ai', true, false)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  computer_content = EXCLUDED.computer_content,
  translation_source = EXCLUDED.translation_source,
  is_published = true,
  is_archived = false,
  updated_at = now()
WHERE public.lessons.course_id = ${sqlString(courseId)};`;
  }),
  (() => {
    const assessment = manifest.finalAssessment;
    const steps = assessmentStepRows(assessment, modules[10], 10);
    const compContent = {
      moduleId: 'computer_m10',
      moduleTitle: 'Yakuniy baholash',
      moduleTitleRu: 'Итоговая оценка',
      description: assessment.description,
      descriptionRu: assessment.descriptionRu,
      objectives: [assessment.description],
      objectivesRu: [assessment.descriptionRu],
      terms: [],
      examples: [],
      assignment: { instructions: [], criteria: [] },
      summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`],
      summaryRu: [`Проходной порог: ${assessment.requiredScore}%.`],
      commonMistakes: [],
      reminder: 'Natijangiz yetarli bo‘lmasa, takrorlab qayta urinib ko‘ring.',
      reminderRu: 'Если результат недостаточный, повторите материал и попробуйте снова.',
      sources: [],
      translationSource: 'ai',
    };
    return `INSERT INTO public.lessons
  (id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes, steps, computer_content, translation_source, is_published, is_archived)
VALUES
  ('lesson_computer_11_01', ${sqlString(courseId)}, 'skill_computer_10', ${sqlString(assessment.title)}, ${sqlString(assessment.titleRu)}, ${sqlString(assessment.description)}, ${sqlString(assessment.descriptionRu)}, ${assessment.estimatedMinutes}, ${sqlJson(steps)}, ${sqlJson(compContent)}, 'ai', true, false)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  computer_content = EXCLUDED.computer_content,
  translation_source = EXCLUDED.translation_source,
  is_published = true,
  is_archived = false,
  updated_at = now()
WHERE public.lessons.course_id = ${sqlString(courseId)};`;
  })(),
];

let order = 10;
let previousNodeId;
const roadmapRows = [];
for (const [moduleIndex, module] of modules.entries()) {
  const moduleNumber = String(moduleIndex).padStart(2, '0');
  for (const [lessonIndex, lesson] of module.lessons.entries()) {
    const nodeId = `node_computer_${moduleNumber}_${String(lessonIndex + 1).padStart(2, '0')}`;
    const prerequisites = previousNodeId ? [previousNodeId] : [];
    roadmapRows.push(`  (${sqlString(nodeId)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(lesson.title)}, ${sqlString(lesson.titleRu ?? null)}, ${sqlString(lesson.description)}, ${sqlString(lesson.descriptionRu ?? null)}, ${sqlString(module.id)}, ${sqlString(module.title)}, ${sqlString(module.titleRu ?? null)}, ${sqlString(lesson.objectives.join(' '))}, ${sqlString(Array.isArray(lesson.objectivesRu) ? lesson.objectivesRu.join(' ') : null)}, ${sqlJson(prerequisites)}, 80, ${lesson.estimatedMinutes}, ${sqlString(lesson.id)}, ${order}, 'lesson', false)`);
    previousNodeId = nodeId;
    order += 10;
  }
  const assessment = module.assessment;
  const checkpointNodeId = `node_computer_${moduleNumber}_checkpoint`;
  const checkpointLessonId = `lesson_computer_${module.id.slice(-2)}_99`;
  roadmapRows.push(`  (${sqlString(checkpointNodeId)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(assessment.title)}, ${sqlString(assessment.titleRu)}, ${sqlString(assessment.description)}, ${sqlString(assessment.descriptionRu)}, ${sqlString(module.id)}, ${sqlString(module.title)}, ${sqlString(module.titleRu ?? null)}, ${sqlString(`Modul ko‘nikmalarini baholashda kamida ${assessment.requiredScore}% to‘playdi.`)}, ${sqlString(`Набирает не менее ${assessment.requiredScore}% на контрольной работе модуля.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${assessment.requiredScore}, ${assessment.estimatedMinutes}, ${sqlString(checkpointLessonId)}, ${order}, 'unit_checkpoint', true)`);
  previousNodeId = checkpointNodeId;
  order += 10;
}
const finalAssessmentRecord = manifest.finalAssessment;
roadmapRows.push(`  ('node_computer_final_assessment', ${sqlString(courseId)}, 'skill_computer_10', ${sqlString(finalAssessmentRecord.title)}, ${sqlString(finalAssessmentRecord.titleRu)}, ${sqlString(finalAssessmentRecord.description)}, ${sqlString(finalAssessmentRecord.descriptionRu)}, 'computer_m10', 'Yakuniy baholash', 'Итоговая оценка', ${sqlString(`Kurs bo‘yicha yakuniy baholashda kamida ${finalAssessmentRecord.requiredScore}% to‘playdi.`)}, ${sqlString(`Набирает не менее ${finalAssessmentRecord.requiredScore}% на итоговой оценке курса.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${finalAssessmentRecord.requiredScore}, ${finalAssessmentRecord.estimatedMinutes}, 'lesson_computer_11_01', ${order}, 'level_assessment', true)`);

const skillsUpsertSql = `INSERT INTO public.skills (id, course_id, name, name_ru, code, description, description_ru, order_index, icon_name)
VALUES
${moduleSkillRows.join(',\n')}
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  name_ru = EXCLUDED.name_ru,
  code = EXCLUDED.code,
  description = EXCLUDED.description,
  description_ru = EXCLUDED.description_ru,
  order_index = EXCLUDED.order_index,
  icon_name = EXCLUDED.icon_name
WHERE public.skills.course_id = ${sqlString(courseId)};`;

const roadmapUpsertSql = `INSERT INTO public.roadmap_nodes
  (id, course_id, skill_id, title, title_ru, description, description_ru, module_id, module_title, module_title_ru, can_do_objective, can_do_objective_ru, prerequisites, required_score, estimated_minutes, target_lesson_id, order_index, node_kind, is_checkpoint)
VALUES
${roadmapRows.join(',\n')}
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  description = EXCLUDED.description,
  description_ru = EXCLUDED.description_ru,
  module_id = EXCLUDED.module_id,
  module_title = EXCLUDED.module_title,
  module_title_ru = EXCLUDED.module_title_ru,
  can_do_objective = EXCLUDED.can_do_objective,
  can_do_objective_ru = EXCLUDED.can_do_objective_ru,
  prerequisites = EXCLUDED.prerequisites,
  node_kind = EXCLUDED.node_kind,
  is_checkpoint = EXCLUDED.is_checkpoint,
  required_score = EXCLUDED.required_score,
  estimated_minutes = EXCLUDED.estimated_minutes,
  target_lesson_id = EXCLUDED.target_lesson_id,
  order_index = EXCLUDED.order_index,
  is_active = true
WHERE public.roadmap_nodes.course_id = ${sqlString(courseId)};`;

await writeFile(path.join(contentDir, 'published.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
await writeFile(path.join(contentDir, 'learner.json'), `${JSON.stringify(learner, null, 2)}\n`, 'utf8');
const catalog = {
  ...manifest.course,
  skills: modules.map((module, index) => ({
    id: `skill_computer_${String(index).padStart(2, '0')}`,
    name: module.title,
    ...(module.titleRu ? { nameRu: module.titleRu } : {}),
    code: `COMP-${String(index).padStart(2, '0')}`,
    description: module.description,
    ...(module.descriptionRu ? { descriptionRu: module.descriptionRu } : {}),
    order: index + 1,
  })),
  lessons: modules.flatMap((module, index) => [
    ...module.lessons.map((lesson) => lesson.id),
    `lesson_computer_${String(index).padStart(2, '0')}_99`,
  ]).concat('lesson_computer_11_01'),
};
await writeFile(path.join(contentDir, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

const migDir = path.join(root, 'supabase', 'migrations');

// 1. Emit additive CL placement questions migration (20261222210000_cl_placement_questions.sql)
if (placementQuestions.length === 22) {
  const plRows = placementQuestions.map((q) =>
    `  (${sqlString(q.id)}, ${sqlString(courseId)}, ${sqlString(q.skillId)}, ${sqlString(q.text)}, ${sqlString(q.textRu)}, ${sqlJson(q.options)}, ${sqlJson(q.optionsRu)}, ${q.correctIndex}, ${sqlString(q.difficulty)}, ${sqlString(q.explanation)}, ${sqlString(q.explanationRu)}, ${sqlJson(q.mistakeFeedbackByOption ?? {})}, true)`,
  );
  const plSql = `-- Generated by scripts/prepare-computer-literacy.mjs.
-- Additive, idempotent 22-question placement bank (11 skills x 2) for course_computer_literacy_01.
BEGIN;

INSERT INTO public.questions
  (id, course_id, skill_id, text, text_ru, options, options_ru, correct_index, difficulty, explanation, explanation_ru, mistake_feedback_by_option, is_placement)
VALUES
${plRows.join(',\n')}
ON CONFLICT (id) DO UPDATE SET
  skill_id = EXCLUDED.skill_id,
  text = EXCLUDED.text,
  text_ru = EXCLUDED.text_ru,
  options = EXCLUDED.options,
  options_ru = EXCLUDED.options_ru,
  correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty,
  explanation = EXCLUDED.explanation,
  explanation_ru = EXCLUDED.explanation_ru,
  mistake_feedback_by_option = EXCLUDED.mistake_feedback_by_option,
  is_placement = true
WHERE public.questions.course_id = ${sqlString(courseId)};

UPDATE public.questions
SET is_placement = false
WHERE course_id = ${sqlString(courseId)}
  AND is_placement = true
  AND id NOT IN (${placementQuestions.map((q) => sqlString(q.id)).join(', ')});

NOTIFY pgrst, 'reload schema';
COMMIT;
`;
  if (Buffer.byteLength(plSql, 'utf8') >= 700 * 1024) fail('20261222210000_cl_placement_questions.sql exceeds 700 KB');
  await writeFile(path.join(migDir, '20261222210000_cl_placement_questions.sql'), plSql, 'utf8');
}

// 2. Emit additive < 700 KB CL Russian update migrations (NEVER overwrite frozen 20261208000100_computer_literacy_course.sql!)
for (const existing of await readdir(migDir)) {
  if (/^202612225000\d{2}_cl_ru_part\d+\.sql$/.test(existing)) {
    await rm(path.join(migDir, existing), { force: true });
  }
}

const MAX_BATCH_BYTES = 500 * 1024;
const allStatements = [skillsUpsertSql, ...lessonUpsertStatements, ...assessmentUpsertStatements, roadmapUpsertSql];
const batches = [];
let cur = [];
let curBytes = 0;
for (const stmt of allStatements) {
  const bytes = Buffer.byteLength(stmt, 'utf8') + 2;
  if (cur.length > 0 && curBytes + bytes > MAX_BATCH_BYTES) {
    batches.push(cur);
    cur = [];
    curBytes = 0;
  }
  cur.push(stmt);
  curBytes += bytes;
}
if (cur.length > 0) batches.push(cur);

const emitted = [];
for (let idx = 0; idx < batches.length; idx += 1) {
  const partNum = idx + 1;
  const isLast = idx === batches.length - 1;
  const stamp = `202612225000${String(idx).padStart(2, '0')}`;
  const filename = `${stamp}_cl_ru_part${partNum}.sql`;
  const sql = [
    `-- Generated by scripts/prepare-computer-literacy.mjs (part ${partNum}/${batches.length}).`,
    '-- Additive, idempotent Russian translation update for course_computer_literacy_01 (62 lessons).',
    'BEGIN;',
    ...batches[idx],
    ...(isLast ? ["NOTIFY pgrst, 'reload schema';"] : []),
    'COMMIT;\n',
  ].join('\n\n');
  const bytes = Buffer.byteLength(sql, 'utf8');
  if (bytes >= 700 * 1024) fail(`${filename} exceeds 700 KB (${bytes} bytes)`);
  await writeFile(path.join(migDir, filename), sql, 'utf8');
  emitted.push(`${filename} (${Math.round(bytes / 1024)} KB)`);
}

console.log(`Tayyor: ${modules.length} modul, ${allLessons.length} dars, ${moduleAssessments.length} modul baholashi, 1 kurs baholashi, ${questionIds.size} dars savoli, ${placementQuestions.length} diagnostika savoli, ${emitted.length} ta additive SQL part: ${emitted.join(', ')}.`);
