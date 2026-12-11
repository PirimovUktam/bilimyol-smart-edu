import { readFile, writeFile } from 'node:fs/promises';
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
      options,
      correctIndex: 0,
      explanations,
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
    title: `${moduleIndex + 1}-modul yakuniy baholashi: ${module.title}`,
    description: `Moduldagi ko‘nikmalarni amaliy vaziyatlarda qo‘llang. Kamida 70% to‘g‘ri javob bilan modulni yakunlang.`,
    requiredScore: 70,
    estimatedMinutes: 8,
    questions: buildAssessmentQuestions(assessmentBank.modules[module.id], id, 5),
  };
});
for (const [index, module] of modules.entries()) module.assessment = moduleAssessments[index];

const finalAssessment = {
  id: 'assessment_computer_final',
  kind: 'level_assessment',
  title: 'Kompyuter savodxonligi yakuniy baholashi',
  description: 'Kompyuter, Windows, fayl boshqaruvi, internet, ofis va xavfsizlik ko‘nikmalarini yangi vaziyatlarda tekshiring. Kamida 80% to‘g‘ri javob bilan kursni yakunlang.',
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
const learner = structuredClone(manifest);
const stripAnswerKey = (question) => {
  const safe = { ...question };
  delete safe.correctIndex;
  delete safe.explanations;
  delete safe.explanationsRu;
  delete safe.explanation;
  return safe;
};
for (const lesson of learner.modules.flatMap((module) => module.lessons)) {
  lesson.quiz = lesson.quiz.map(stripAnswerKey);
}
for (const assessment of [...learner.modules.map((module) => module.assessment), learner.finalAssessment]) {
  assessment.questions = assessment.questions.map(stripAnswerKey);
}

function sqlString(value) { return `'${String(value ?? '').replaceAll("'", "''")}'`; }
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
  const steps = [base(stepNumber++, 'concept', 'Kirish va maqsad', lesson.introduction, { highlightNotes: lesson.objectives })];
  lesson.explanation.forEach((paragraph, index) => steps.push(base(stepNumber++, 'concept', `Asosiy tushuncha ${index + 1}`, paragraph)));
  const termNotes = lesson.terms.map((term) => `${term.term}: ${term.meaning} · EN: ${term.en} · RU: ${term.ru}`);
  steps.push(base(stepNumber++, 'concept', 'Muhim atamalar', 'Har bir yangi so‘zni o‘zingiz biladigan buyum yoki vazifa bilan bog‘lang.', { highlightNotes: termNotes }));
  const demoNotes = lesson.demonstration.map((step, index) => `${index + 1}. ${step.action}: ${step.detail} · ${step.en} · ${step.ru}`);
  steps.push(base(stepNumber++, 'visual_example', 'Birga bajaramiz', 'Qadamlarni sekin bajaring. Tugma nomlari inglizcha va ruscha Windows’da boshqacha ko‘rinishi mumkin.', { highlightNotes: demoNotes }));
  steps.push(base(stepNumber++, 'visual_example', lesson.visual.title, lesson.visual.caption, { computerVisual: lesson.visual }));
  steps.push(base(stepNumber++, 'visual_example', 'Amaliy simulyatsiya', lesson.activity.goal, { computerActivity: lesson.activity }));
  for (const question of lesson.quiz) {
    const explanation = question.explanations[question.correctIndex];
    steps.push(base(stepNumber++, 'interactive_question', 'Bilimingizni tekshiring', 'Javobni tanlang. Xato javobdan keyin izohni o‘qib, qayta urinib ko‘ring.', {
      interactiveQuestion: {
        id: question.id,
        courseId,
        skillId: `skill_computer_${module.id.slice(-2)}`,
        text: question.prompt,
        options: question.options,
        correctIndex: question.correctIndex,
        difficulty: 'easy',
        explanation,
        explanations: question.explanations,
        ...(question.explanationsRu ? { explanationsRu: question.explanationsRu } : {}),
      },
    }));
  }
  steps.push(base(stepNumber++, 'visual_example', 'Amaliy topshiriq', lesson.assignment.instructions.join('\n'), { highlightNotes: lesson.assignment.criteria }));
  steps.push(base(stepNumber++, 'concept', 'Xulosa va keyingi qadam', [...lesson.summary, `Ko‘p uchraydigan xato: ${lesson.commonMistakes.join(' ')}`, `Eslatma: ${lesson.reminder}`].join('\n'), { highlightNotes: lesson.examples }));
  return steps;
}

function assessmentStepRows(assessment, module, moduleIndex) {
  const skillId = `skill_computer_${String(moduleIndex).padStart(2, '0')}`;
  const steps = [{
    id: `${assessment.id}_step_01`,
    stepNumber: 1,
    type: 'concept',
    title: 'Baholash maqsadi',
    content: `${assessment.description} Barcha savollarga javob bering; kamida ${assessment.requiredScore}% to‘g‘ri javob kerak.`,
  }];
  for (const [index, question] of assessment.questions.entries()) {
    steps.push({
      id: `${assessment.id}_step_${String(index + 2).padStart(2, '0')}`,
      stepNumber: index + 2,
      type: 'interactive_question',
      title: 'Amaliy baholash',
      content: 'Vaziyatni o‘qing, eng xavfsiz va to‘g‘ri amalni tanlang. Xato javob izohini o‘qib, qayta urinishingiz mumkin.',
      interactiveQuestion: {
        id: question.id,
        courseId,
        skillId,
        text: question.prompt,
        options: question.options,
        correctIndex: question.correctIndex,
        difficulty: 'easy',
        explanation: question.explanations[question.correctIndex],
        explanations: question.explanations,
        ...(question.explanationsRu ? { explanationsRu: question.explanationsRu } : {}),
      },
    });
  }
  steps.push({
    id: `${assessment.id}_step_${String(steps.length + 1).padStart(2, '0')}`,
    stepNumber: steps.length + 1,
    type: 'concept',
    title: 'Baholash yakuni',
    content: 'Natijani ko‘rib chiqing. O‘tish chegarasiga yetmasangiz, modul darslarini takrorlab, baholashni qayta topshiring.',
  });
  return steps;
}

const moduleSkillRows = modules.map((module, index) => {
  const number = String(index).padStart(2, '0');
  return `  (${sqlString(`skill_computer_${number}`)}, ${sqlString(courseId)}, ${sqlString(module.title)}, ${sqlString(`COMP-${number}`)}, ${sqlString(module.description)}, ${index + 1}, 'computer')`;
});

const lessonRows = modules.flatMap((module, moduleIndex) => module.lessons.map((lesson) => {
  const moduleNumber = String(moduleIndex).padStart(2, '0');
  const richSteps = stepRows(module, lesson);
  const questionIdsForSteps = richSteps.flatMap((step) => step.interactiveQuestion ? [step.interactiveQuestion.id] : []);
  if (questionIdsForSteps.length !== lesson.quiz.length) fail(`${lesson.id}: SQL bosqichlaridagi savollar soni o‘zgardi.`);
  const computerContent = {
    moduleId: module.id,
    moduleTitle: module.title,
    description: lesson.description,
    objectives: lesson.objectives,
    terms: lesson.terms,
    examples: lesson.examples,
    assignment: lesson.assignment,
    summary: lesson.summary,
    commonMistakes: lesson.commonMistakes,
    reminder: lesson.reminder,
    sources: lesson.sources,
  };
  const estimatedMinutes = lesson.estimatedMinutes;
  return `  (${sqlString(lesson.id)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(lesson.title)}, ${sqlString(lesson.explanation.join(' '))}, ${estimatedMinutes}, ${sqlJson(richSteps)}, ${sqlJson(computerContent)}, true, false)`;
}));

const assessmentRows = [
  ...modules.flatMap((module, moduleIndex) => {
    const assessment = module.assessment;
    const lessonId = `lesson_computer_${module.id.slice(-2)}_99`;
    const steps = assessmentStepRows(assessment, module, moduleIndex);
    const questionCount = steps.filter((step) => step.interactiveQuestion).length;
    if (questionCount !== assessment.questions.length) fail(`${lessonId}: savollar SQL qadamlariga o‘tmadi.`);
    const moduleNumber = String(moduleIndex).padStart(2, '0');
    return [`  (${sqlString(lessonId)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(assessment.title)}, ${sqlString(assessment.description)}, ${assessment.estimatedMinutes}, ${sqlJson(steps)}, ${sqlJson({ moduleId: module.id, moduleTitle: module.title, description: assessment.description, objectives: [assessment.description], terms: [], examples: [], assignment: { instructions: [], criteria: [] }, summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`], commonMistakes: [], reminder: 'Natijangiz yetarli bo‘lmasa, javob izohlarini ko‘rib, qayta urinib ko‘ring.', sources: [] })}, true, false)`];
  }),
  (() => {
    const assessment = manifest.finalAssessment;
    const steps = assessmentStepRows(assessment, modules[10], 10);
    return `  ('lesson_computer_11_01', ${sqlString(courseId)}, 'skill_computer_10', ${sqlString(assessment.title)}, ${sqlString(assessment.description)}, ${assessment.estimatedMinutes}, ${sqlJson(steps)}, ${sqlJson({ moduleId: 'computer_m10', moduleTitle: 'Yakuniy baholash', description: assessment.description, objectives: [assessment.description], terms: [], examples: [], assignment: { instructions: [], criteria: [] }, summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`], commonMistakes: [], reminder: 'Natijangiz yetarli bo‘lmasa, takrorlab qayta urinib ko‘ring.', sources: [] })}, true, false)`;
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
    roadmapRows.push(`  (${sqlString(nodeId)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(lesson.title)}, ${sqlString(lesson.description)}, ${sqlString(module.id)}, ${sqlString(module.title)}, ${sqlString(lesson.objectives.join(' '))}, ${sqlJson(prerequisites)}, 80, ${lesson.estimatedMinutes}, ${sqlString(lesson.id)}, ${order}, 'lesson', false)`);
    previousNodeId = nodeId;
    order += 10;
  }
  const assessment = module.assessment;
  const checkpointNodeId = `node_computer_${moduleNumber}_checkpoint`;
  const checkpointLessonId = `lesson_computer_${module.id.slice(-2)}_99`;
  roadmapRows.push(`  (${sqlString(checkpointNodeId)}, ${sqlString(courseId)}, ${sqlString(`skill_computer_${moduleNumber}`)}, ${sqlString(assessment.title)}, ${sqlString(assessment.description)}, ${sqlString(module.id)}, ${sqlString(module.title)}, ${sqlString(`Modul ko‘nikmalarini baholashda kamida ${assessment.requiredScore}% to‘playdi.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${assessment.requiredScore}, ${assessment.estimatedMinutes}, ${sqlString(checkpointLessonId)}, ${order}, 'unit_checkpoint', true)`);
  previousNodeId = checkpointNodeId;
  order += 10;
}
const finalAssessmentRecord = manifest.finalAssessment;
roadmapRows.push(`  ('node_computer_final_assessment', ${sqlString(courseId)}, 'skill_computer_10', ${sqlString(finalAssessmentRecord.title)}, ${sqlString(finalAssessmentRecord.description)}, 'computer_m10', 'Yakuniy baholash', ${sqlString(`Kurs bo‘yicha yakuniy baholashda kamida ${finalAssessmentRecord.requiredScore}% to‘playdi.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${finalAssessmentRecord.requiredScore}, ${finalAssessmentRecord.estimatedMinutes}, 'lesson_computer_11_01', ${order}, 'level_assessment', true)`);

const migration = `-- Generated by scripts/prepare-computer-literacy.mjs. Review before applying.
BEGIN;

ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS computer_content JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.roadmap_nodes
  ADD COLUMN IF NOT EXISTS module_id TEXT,
  ADD COLUMN IF NOT EXISTS module_title TEXT,
  ADD COLUMN IF NOT EXISTS can_do_objective TEXT,
  ADD COLUMN IF NOT EXISTS node_kind TEXT NOT NULL DEFAULT 'lesson',
  ADD COLUMN IF NOT EXISTS is_checkpoint BOOLEAN NOT NULL DEFAULT false;

INSERT INTO public.courses
  (id, title, subject, description, icon_name, primary_color_hex, secondary_color_hex, total_students_estimate, is_active)
VALUES
  (${sqlString(courseId)}, ${sqlString(manifest.course.title)}, 'it', ${sqlString(manifest.course.description)}, 'monitor', ${sqlString(manifest.course.primaryColor)}, ${sqlString(manifest.course.secondaryColor)}, 0, true)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, subject = EXCLUDED.subject,
  description = EXCLUDED.description, icon_name = EXCLUDED.icon_name,
  primary_color_hex = EXCLUDED.primary_color_hex, secondary_color_hex = EXCLUDED.secondary_color_hex,
  total_students_estimate = 0, is_active = true
WHERE public.courses.id = ${sqlString(courseId)};

INSERT INTO public.skills (id, course_id, name, code, description, order_index, icon_name)
VALUES
${moduleSkillRows.join(',\n')}
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, code = EXCLUDED.code,
  description = EXCLUDED.description, order_index = EXCLUDED.order_index, icon_name = EXCLUDED.icon_name
WHERE public.skills.course_id = ${sqlString(courseId)};

INSERT INTO public.lessons
  (id, course_id, skill_id, title, summary, estimated_minutes, steps, computer_content, is_published, is_archived)
VALUES
${[...lessonRows, ...assessmentRows].join(',\n')}
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary,
  estimated_minutes = EXCLUDED.estimated_minutes, steps = EXCLUDED.steps,
  computer_content = EXCLUDED.computer_content, is_published = true, is_archived = false, updated_at = now()
WHERE public.lessons.course_id = ${sqlString(courseId)};

UPDATE public.courses SET starter_lesson_id = ${sqlString(manifest.course.starterLessonId)},
  foundation_lesson_ids = ARRAY[${manifest.course.foundationLessonIds.map(sqlString).join(', ')}]::TEXT[]
WHERE id = ${sqlString(courseId)};

INSERT INTO public.roadmap_nodes
  (id, course_id, skill_id, title, description, module_id, module_title, can_do_objective, prerequisites, required_score, estimated_minutes, target_lesson_id, order_index, node_kind, is_checkpoint)
VALUES
${roadmapRows.join(',\n')}
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
  module_id = EXCLUDED.module_id, module_title = EXCLUDED.module_title,
  can_do_objective = EXCLUDED.can_do_objective, prerequisites = EXCLUDED.prerequisites,
  node_kind = EXCLUDED.node_kind, is_checkpoint = EXCLUDED.is_checkpoint,
  required_score = EXCLUDED.required_score, estimated_minutes = EXCLUDED.estimated_minutes,
  target_lesson_id = EXCLUDED.target_lesson_id, order_index = EXCLUDED.order_index, is_active = true
WHERE public.roadmap_nodes.course_id = ${sqlString(courseId)};

CREATE OR REPLACE FUNCTION public.sanitize_learner_content(p_value JSONB)
RETURNS JSONB LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp
AS $$
BEGIN
  IF jsonb_typeof(p_value) = 'object' THEN
    RETURN COALESCE((SELECT jsonb_object_agg(key, public.sanitize_learner_content(value))
      FROM jsonb_each(p_value)
      WHERE key NOT IN ('correct_index', 'correctIndex', 'correct_option', 'correctOption',
        'correct_option_id', 'correctOptionId', 'correct_answer', 'correctAnswer',
        'answer_index', 'answerIndex', 'answer', 'explanation', 'explanationRu',
        'explanation_ru', 'explanations', 'explanationsRu', 'explanations_ru')),
      '{}'::jsonb);
  ELSIF jsonb_typeof(p_value) = 'array' THEN
    RETURN COALESCE((SELECT jsonb_agg(public.sanitize_learner_content(value) ORDER BY ordinal)
      FROM jsonb_array_elements(p_value) WITH ORDINALITY AS item(value, ordinal)), '[]'::jsonb);
  END IF;
  RETURN p_value;
END;
$$;

CREATE OR REPLACE VIEW public.learner_lessons AS
SELECT l.id, l.course_id, l.skill_id, l.title, l.summary, l.estimated_minutes,
  CASE WHEN gate.is_locked THEN '[]'::jsonb ELSE public.sanitize_learner_content(l.steps) END AS steps,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.reinforcement_exercise) END AS reinforcement_exercise,
  l.is_published, l.is_archived, l.created_at, l.updated_at, gate.is_locked, l.title_ru, l.summary_ru,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.computer_content) END AS computer_content
FROM public.lessons l
CROSS JOIN LATERAL (SELECT l.course_id = 'course_math_01' AND NOT public.can_open_math_lesson(l.id) AS is_locked OFFSET 0) gate
WHERE l.is_published AND NOT l.is_archived;

CREATE OR REPLACE FUNCTION public.get_mistake_feedback(p_course_id TEXT, p_skill_id TEXT, p_question_id TEXT)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH base AS (
    SELECT public.tutor_mistake_context(auth.uid(), p_course_id, p_skill_id, p_question_id) AS feedback
  ), selected AS (
    SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question') AS question,
      attempt.selected_index
    FROM public.answer_attempts attempt
    JOIN public.lessons lesson ON lesson.id = attempt.lesson_id
    CROSS JOIN LATERAL jsonb_array_elements(lesson.steps) AS item(step)
    WHERE attempt.user_id = auth.uid() AND attempt.course_id = p_course_id
      AND attempt.skill_id = p_skill_id AND attempt.question_id = p_question_id
      AND NOT attempt.is_correct AND lesson.is_published AND NOT lesson.is_archived
      AND COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' = p_question_id
    ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
  )
  SELECT CASE WHEN jsonb_typeof(selected.question->'explanations') = 'array'
      AND selected.question->'explanations'->>selected.selected_index IS NOT NULL
    THEN jsonb_set(base.feedback, '{explanation}', to_jsonb(selected.question->'explanations'->>selected.selected_index), true)
    ELSE base.feedback END
  FROM base LEFT JOIN selected ON true;
$$;
REVOKE ALL ON FUNCTION public.get_mistake_feedback(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_mistake_feedback(TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_skill TEXT;
  v_questions TEXT[];
  v_question TEXT;
  v_total INT;
  v_correct INT;
  v_award JSONB;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || v_uid::TEXT, 0));
  IF p_course_id = 'course_math_01' THEN
    SELECT n.course_id INTO v_course FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id AND n.status = 'completed';
    IF v_course IS NULL THEN
      IF public.can_open_math_lesson(p_lesson_id) THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSIF p_course_id = ${sqlString(courseId)} THEN
    SELECT lesson.course_id, lesson.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(lesson.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons lesson WHERE lesson.id = p_lesson_id
      AND lesson.course_id = ${sqlString(courseId)} AND lesson.is_published AND NOT lesson.is_archived;
    IF v_course IS DISTINCT FROM p_course_id OR COALESCE(cardinality(v_questions), 0) = 0 THEN
      RAISE EXCEPTION 'Dars kursda topilmadi yoki savollari yo‘q.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.roadmap_nodes node
      WHERE node.course_id = v_course AND node.target_lesson_id = p_lesson_id AND node.is_active
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(COALESCE(node.prerequisites, '[]'::jsonb)) AS required(node_id)
          WHERE NOT EXISTS (
            SELECT 1 FROM public.roadmap_nodes prerequisite
            JOIN public.lesson_progress progress ON progress.lesson_id = prerequisite.target_lesson_id
              AND progress.user_id = v_uid AND progress.course_id = v_course AND progress.status = 'completed'
            WHERE prerequisite.id = required.node_id AND prerequisite.course_id = v_course
          )
        )
    ) THEN RAISE EXCEPTION 'Avval oldingi darslarni yakunlang.' USING ERRCODE = '42501'; END IF;
    SELECT cardinality(v_questions), COUNT(*) FILTER (WHERE latest.is_correct)
      INTO v_total, v_correct
    FROM unnest(v_questions) AS required(question_id)
    LEFT JOIN LATERAL (
      SELECT attempt.is_correct FROM public.answer_attempts attempt
      WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
        AND attempt.lesson_id = p_lesson_id AND attempt.question_id = required.question_id
      ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
    ) latest ON true;
    IF v_total IS NULL OR v_total = 0 OR v_correct < CEIL(v_total * 0.8)::INT THEN
      RAISE EXCEPTION 'Darsni yakunlash uchun kamida 80 foiz savolga to‘g‘ri javob bering.' USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT l.course_id, l.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(l.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons l WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;
    IF v_course IS NOT NULL AND COALESCE(cardinality(v_questions), 0) = 0 THEN
      SELECT ARRAY[l.reinforcement_exercise->>'id'] INTO v_questions FROM public.lessons l
      WHERE l.id = p_lesson_id AND NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL;
    END IF;
    IF v_course IS NULL THEN
      SELECT course_id, skill_id, ARRAY[questions->0->>'id'] INTO v_course, v_skill, v_questions
      FROM public.generated_lessons WHERE id = p_lesson_id;
    END IF;
    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023'; END IF;
    IF COALESCE(cardinality(v_questions), 0) = 0 THEN RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023'; END IF;
    FOREACH v_question IN ARRAY v_questions LOOP
      IF v_question IS NULL OR NOT COALESCE((SELECT is_correct FROM public.answer_attempts
        WHERE user_id = v_uid AND course_id = v_course AND skill_id = v_skill
          AND lesson_id = p_lesson_id AND question_id = v_question
        ORDER BY created_at DESC, id DESC LIMIT 1), false) THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  INSERT INTO public.lesson_progress (user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at)
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, now(), now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET status = 'completed', progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, now()), updated_at = now();
  v_award := public.award_xp(20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();
  RETURN jsonb_build_object('completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END);
END;
$$;
REVOKE ALL ON FUNCTION public.complete_lesson(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_lesson(TEXT, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
`;

await writeFile(path.join(contentDir, 'published.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
await writeFile(path.join(contentDir, 'learner.json'), `${JSON.stringify(learner, null, 2)}\n`, 'utf8');
const catalog = {
  ...manifest.course,
  skills: modules.map((module, index) => ({
    id: `skill_computer_${String(index).padStart(2, '0')}`,
    name: module.title,
    code: `COMP-${String(index).padStart(2, '0')}`,
    description: module.description,
    order: index + 1,
  })),
  lessons: modules.flatMap((module, index) => [
    ...module.lessons.map((lesson) => lesson.id),
    `lesson_computer_${String(index).padStart(2, '0')}_99`,
  ]).concat('lesson_computer_11_01'),
};
await writeFile(path.join(contentDir, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
await writeFile(path.join(root, 'supabase/migrations/20261208000100_computer_literacy_course.sql'), migration, 'utf8');
console.log(`Tayyor: ${modules.length} modul, ${allLessons.length} dars, ${moduleAssessments.length} modul baholashi, 1 kurs baholashi, ${questionIds.size} dars savoli.`);
