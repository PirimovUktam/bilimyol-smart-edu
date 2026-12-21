import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content/physics');
const expectedCounts = [5, 8, 6, 8, 4, 5, 2, 4];
const expectedTiers = [
  'beginner',
  'intermediate',
  'advanced',
  'national_certificate',
  'aplus_challenge',
];
const validTiers = new Set(expectedTiers);
const validDifficulties = new Set(['easy', 'medium', 'hard']);
const validDiagramKinds = new Set([
  'vectors',
  'mechanics',
  'fluids',
  'thermodynamics',
  'electrostatics',
  'circuit',
  'magnetism',
  'waves',
  'optics',
  'relativity',
  'quantum',
]);
const validSimKinds = new Set([
  'measurement_si',
  'measurement_error',
  'math_trig_toolkit',
  'vector_addition',
  'motion_graphs',
  'kinematics_1d',
  'projectile_freefall',
  'newton_dynamics',
  'energy_skate_ramp',
  'momentum_collisions',
  'rotational_statics',
  'universal_gravitation',
  'buoyancy_archimedes',
  'kinetic_gas_particles',
  'ideal_gas_laws',
  'humidity_surface_tension',
  'solids_elasticity_young',
  'calorimetry_heating',
  'thermodynamic_engine',
  'coulomb_electric_field',
  'capacitor_lab',
  'ohm_circuit_lab',
  'series_parallel_circuits',
  'kirchhoff_networks',
  'current_in_media_electrolysis',
  'magnetic_induction',
  'ac_transformer_lab',
  'harmonic_oscillator',
  'resonance_damping',
  'wave_propagation',
  'lc_electromagnetic_wave',
  'snell_refraction',
  'spherical_mirror_lab',
  'thin_lens_optics',
  'double_slit_interference',
  'polarization_malus',
  'relativistic_kinematics',
  'relativistic_energy',
  'photoelectric_effect',
  'bohr_atom_levels',
  'radioactive_decay',
  'nuclear_fission_fusion',
]);

const forbiddenOptionPatterns = [
  /to['‘`]?g['‘`]?ri\s*javob/i,
  /noto['‘`]?g['‘`]?ri/i,
  /xato/i,
  /hisoblangan/i,
  /unutilgan/i,
  /qo['‘`]?yilgan/i,
  /deb\s+hisoblangan/i,
  /correct\s*answer/i,
  /incorrect/i,
];

const tierLabelsUz = {
  beginner: 'Beginner · Boshlang‘ich',
  intermediate: 'Intermediate · O‘rta',
  advanced: 'Advanced · Yuqori',
  national_certificate: 'Milliy sertifikat',
  aplus_challenge: 'A+ Challenge',
};

const tierLabelsRu = {
  beginner: 'Beginner · Начальный',
  intermediate: 'Intermediate · Средний',
  advanced: 'Advanced · Продвинутый',
  national_certificate: 'Национальный сертификат',
  aplus_challenge: 'A+ Challenge',
};

const courseId = 'course_physics_01';
const modules = [];
const lessonIds = new Set();
const questionIds = new Set();
const questionPrompts = new Set();
const flashcardIds = new Set();
const usedSimKinds = new Set();

function fail(message) {
  throw new Error(`Fizika ta'lim tizimi: ${message}`);
}

function requireText(value, where, minLen = 4) {
  if (typeof value !== 'string' || value.trim().length < minLen) {
    fail(`${where} matni yetarli emas.`);
  }
}

function validateQuestion(question, where) {
  requireText(question.id, `${where}.id`, 4);
  if (questionIds.has(question.id)) fail(`Dublikat savol ID: ${question.id}`);
  questionIds.add(question.id);

  if (!validTiers.has(question.tier)) fail(`${question.id}: noto‘g‘ri tier ${question.tier}`);
  if (!validDifficulties.has(question.difficulty)) fail(`${question.id}: noto‘g‘ri difficulty ${question.difficulty}`);
  requireText(question.prompt, `${question.id}.prompt`, 12);

  const promptKey = question.prompt.trim().toLocaleLowerCase('uz');
  if (questionPrompts.has(promptKey)) fail(`Takrorlangan savol matni (${question.id}): ${question.prompt}`);
  questionPrompts.add(promptKey);

  if (!Array.isArray(question.options) || question.options.length !== 4) {
    fail(`${question.id}: aynan 4 ta javob varianti bo‘lishi shart.`);
  }
  if (new Set(question.options.map((opt) => opt.trim())).size !== 4) {
    fail(`${question.id}: javob variantlari ichida dublikat bor.`);
  }
  for (const option of question.options) {
    requireText(option, `${question.id}.option`, 1);
    for (const pattern of forbiddenOptionPatterns) {
      if (pattern.test(option)) {
        fail(`${question.id}: variant ichida taqiqlangan spoyler ibora bor (${pattern}): "${option}"`);
      }
    }
  }
  if (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex >= 4) {
    fail(`${question.id}: correctIndex noto‘g‘ri.`);
  }
  if (
    !Array.isArray(question.explanations) ||
    question.explanations.length !== 4 ||
    question.explanations.some((exp) => typeof exp !== 'string' || exp.trim().length < 10)
  ) {
    fail(`${question.id}: har bir 4 ta variant uchun to‘liq ilmiy izoh kerak.`);
  }
}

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

for (let index = 0; index < expectedCounts.length; index++) {
  const moduleNum = String(index + 1).padStart(2, '0');
  const moduleId = `phys_m${moduleNum}`;
  const file = path.join(contentDir, `m${moduleNum}.json`);
  let moduleData;
  try {
    moduleData = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    fail(`${path.basename(file)} o‘qilmadi: ${error.message}`);
  }
  if (moduleData.id !== moduleId) fail(`${path.basename(file)} dagi modul ID ${moduleData.id} != ${moduleId}`);
  requireText(moduleData.title, `${moduleId}.title`);
  requireText(moduleData.description, `${moduleId}.description`);
  if (!Array.isArray(moduleData.lessons) || moduleData.lessons.length !== expectedCounts[index]) {
    fail(`${moduleId}: ${expectedCounts[index]} ta dars kutilgan, ${moduleData.lessons?.length ?? 0} topildi.`);
  }

  for (let lessonIndex = 0; lessonIndex < moduleData.lessons.length; lessonIndex++) {
    const lesson = moduleData.lessons[lessonIndex];
    const expectedLessonId = `lesson_phys_${moduleNum}_${String(lessonIndex + 1).padStart(2, '0')}`;
    if (lesson.id !== expectedLessonId) fail(`${lesson.id} o‘rniga ${expectedLessonId} kutilgan.`);
    if (lessonIds.has(lesson.id)) fail(`Dublikat dars ID: ${lesson.id}`);
    lessonIds.add(lesson.id);

    requireText(lesson.title, `${lesson.id}.title`, 8);
    requireText(lesson.description, `${lesson.id}.description`, 12);
    requireText(lesson.phenomenon, `${lesson.id}.phenomenon`, 30);
    requireText(lesson.lawOriginAndLimits, `${lesson.id}.lawOriginAndLimits`, 30);
    requireText(lesson.graphAnalysis, `${lesson.id}.graphAnalysis`, 30);
    requireText(lesson.nextStepBridge, `${lesson.id}.nextStepBridge`, 20);

    if (!Array.isArray(lesson.priorKnowledge) || lesson.priorKnowledge.length < 2) {
      fail(`${lesson.id}: priorKnowledge kamida 2 band bo‘lsin.`);
    }
    if (!Array.isArray(lesson.objectives) || lesson.objectives.length < 2) {
      fail(`${lesson.id}: kamida 2 ta aniq o‘quv maqsadi bo‘lsin.`);
    }
    if (!Array.isArray(lesson.explanation) || lesson.explanation.length < 3) {
      fail(`${lesson.id}: kamida 3 paragraf chuqur ilmiy tushuntirish kerak.`);
    }
    if (
      !Array.isArray(lesson.terms) ||
      lesson.terms.length < 2 ||
      lesson.terms.some((t) => !t.term || !t.meaning || !t.en || !t.ru)
    ) {
      fail(`${lesson.id}: kamida 2 ta uch tilli fizik atama kerak.`);
    }
    if (
      !lesson.formula ||
      typeof lesson.formula.latex !== 'string' ||
      lesson.formula.latex.length < 5 ||
      !Array.isArray(lesson.formula.variables) ||
      lesson.formula.variables.length < 2
    ) {
      fail(`${lesson.id}: formula va SI kattaliklar tavsifi to‘liq emas.`);
    }
    if (!Array.isArray(lesson.workedExamples) || lesson.workedExamples.length < 2) {
      fail(`${lesson.id}: kamida 2 ta bosqichma-bosqich yechilgan masala kerak.`);
    }
    for (const [weIdx, we] of lesson.workedExamples.entries()) {
      requireText(we.title, `${lesson.id}.workedExamples[${weIdx}].title`);
      requireText(we.problem, `${lesson.id}.workedExamples[${weIdx}].problem`, 15);
      requireText(we.given, `${lesson.id}.workedExamples[${weIdx}].given`, 3);
      requireText(we.formulaLatex, `${lesson.id}.workedExamples[${weIdx}].formulaLatex`, 3);
      if (!Array.isArray(we.solutionSteps) || we.solutionSteps.length < 2) {
        fail(`${lesson.id}.workedExamples[${weIdx}]: kamida 2 yechim qadami kerak.`);
      }
      requireText(we.answer, `${lesson.id}.workedExamples[${weIdx}].answer`, 2);
    }

    if (
      !lesson.visual ||
      !validDiagramKinds.has(lesson.visual.kind) ||
      !validSimKinds.has(lesson.visual.simKind) ||
      !Array.isArray(lesson.visual.callouts) ||
      lesson.visual.callouts.length < 2
    ) {
      fail(`${lesson.id}: fizik diagramma (visual) noto‘g‘ri.`);
    }
    if (
      !lesson.lab ||
      !validSimKinds.has(lesson.lab.simKind) ||
      !Array.isArray(lesson.lab.predictionOptions) ||
      lesson.lab.predictionOptions.length !== 4 ||
      !Array.isArray(lesson.lab.instructions) ||
      lesson.lab.instructions.length < 2 ||
      !['safe_home', 'virtual_only'].includes(lesson.lab.safetyLevel)
    ) {
      fail(`${lesson.id}: virtual laboratoriya (lab) konfiguratsiyasi to‘liq emas.`);
    }
    usedSimKinds.add(lesson.lab.simKind);

    if (
      !lesson.practicalActivity ||
      !['safe_home', 'virtual_only'].includes(lesson.practicalActivity.safetyLevel) ||
      !Array.isArray(lesson.practicalActivity.safetyRules) ||
      lesson.practicalActivity.safetyRules.length < 1 ||
      !Array.isArray(lesson.practicalActivity.steps) ||
      lesson.practicalActivity.steps.length < 2
    ) {
      fail(`${lesson.id}: practicalActivity va xavfsizlik qoidalari to‘liq emas.`);
    }
    if (!Array.isArray(lesson.commonMistakes) || lesson.commonMistakes.length < 3) {
      fail(`${lesson.id}: kamida 3 ta tipik xato va noto‘g‘ri tasavvur kerak.`);
    }
    if (!Array.isArray(lesson.flashcards) || lesson.flashcards.length < 3) {
      fail(`${lesson.id}: kamida 3 ta flashcard kerak.`);
    }
    for (const fc of lesson.flashcards) {
      if (flashcardIds.has(fc.id)) fail(`Dublikat flashcard ID: ${fc.id}`);
      flashcardIds.add(fc.id);
      requireText(fc.front, `${fc.id}.front`, 8);
      requireText(fc.backUz, `${fc.id}.backUz`, 8);
      requireText(fc.backRu, `${fc.id}.backRu`, 8);
      requireText(fc.example, `${fc.id}.example`, 6);
      fc.srsDefaults = { initialBucket: 1, intervalsDays: [1, 3, 7, 14] };
    }

    if (!Array.isArray(lesson.quiz) || lesson.quiz.length !== 5) {
      fail(`${lesson.id}: aynan 5 bosqichli (5-tier) mavzu testi kerak.`);
    }
    lesson.quiz.forEach((question, qIndex) => {
      if (question.tier !== expectedTiers[qIndex]) {
        fail(`${lesson.id}.quiz[${qIndex}]: tier ${expectedTiers[qIndex]} kutilgan, ${question.tier} topildi.`);
      }
      validateQuestion(question, `${lesson.id}.quiz[${qIndex}]`);
      orderedChoices(question);
    });

    if (!lesson.reinforcement) fail(`${lesson.id}: reinforcement mashqi topilmadi.`);
    validateQuestion(lesson.reinforcement, `${lesson.id}.reinforcement`);
    orderedChoices(lesson.reinforcement);

    if (!Array.isArray(lesson.summary) || lesson.summary.length < 2) {
      fail(`${lesson.id}: yakuniy summary kamida 2 band bo‘lsin.`);
    }
    if (!Array.isArray(lesson.provenance) || lesson.provenance.length < 1) {
      fail(`${lesson.id}: ichki audit uchun provenance manbasi ko‘rsatilmagan.`);
    }
    if (!Number.isFinite(lesson.estimatedMinutes) || lesson.estimatedMinutes < 10 || lesson.estimatedMinutes > 45) {
      fail(`${lesson.id}: estimatedMinutes noto‘g‘ri.`);
    }
  }
  modules.push(moduleData);
}

const allLessons = modules.flatMap((m) => m.lessons);
if (allLessons.length !== 42) fail(`42 ta dars kutilgan, ${allLessons.length} topildi.`);
if (usedSimKinds.size !== 42) fail(`42 ta noyob virtual laboratoriya kutilgan, ${usedSimKinds.size} topildi.`);

for (let i = 0; i < allLessons.length; i++) {
  const expectedPrereq = i === 0 ? [] : [allLessons[i - 1].id];
  if (JSON.stringify(allLessons[i].prerequisites) !== JSON.stringify(expectedPrereq)) {
    fail(`${allLessons[i].id}: prerequisites ketma-ketligi buzilgan.`);
  }
  const expectedNext = i === allLessons.length - 1 ? null : allLessons[i + 1].id;
  if (allLessons[i].nextLessonId !== expectedNext) {
    fail(`${allLessons[i].id}: nextLessonId ${expectedNext} bo‘lishi kerak.`);
  }
}

const assessmentBank = JSON.parse(await readFile(path.join(contentDir, 'assessments.json'), 'utf8'));

function buildStructuredQuestions(items, prefix, count, defaultSkillDomain = undefined) {
  if (!Array.isArray(items) || items.length !== count) {
    fail(`${prefix}: ${count} ta savol kutilgan, ${items?.length ?? 0} topildi.`);
  }
  return items.map((item, idx) => {
    if (!Array.isArray(item.wrong) || item.wrong.length !== 3 || !Array.isArray(item.wrongWhy) || item.wrongWhy.length !== 3) {
      fail(`${prefix}[${idx}]: 3 ta chalg‘ituvchi javob va izohi kerak.`);
    }
    const resolvedDomain = item.skillDomain ?? defaultSkillDomain;
    const question = {
      id: item.id ?? `q_${prefix}_${String(idx + 1).padStart(2, '0')}`,
      ...(item.skillId ? { skillId: item.skillId } : {}),
      ...(resolvedDomain ? { skillDomain: resolvedDomain } : {}),
      tier: item.tier ?? 'national_certificate',
      difficulty: item.difficulty ?? 'medium',
      prompt: item.prompt.trim(),
      ...(typeof item.promptRu === 'string' && item.promptRu.trim() ? { promptRu: item.promptRu.trim() } : {}),
      options: [item.answer, ...item.wrong],
      ...(typeof item.answerRu === 'string' && Array.isArray(item.wrongRu) && item.wrongRu.length === 3
        ? { optionsRu: [item.answerRu, ...item.wrongRu] }
        : {}),
      correctIndex: 0,
      explanations: [item.why, ...item.wrongWhy],
      ...(typeof item.whyRu === 'string' && Array.isArray(item.wrongWhyRu) && item.wrongWhyRu.length === 3
        ? { explanationsRu: [item.whyRu, ...item.wrongWhyRu] }
        : {}),
    };
    validateQuestion(question, `${prefix}[${idx}]`);
    orderedChoices(question);
    return question;
  });
}

const moduleAssessments = modules.map((moduleData, moduleIndex) => {
  const moduleNum = String(moduleIndex + 1).padStart(2, '0');
  const id = `assessment_phys_m${moduleNum}`;
  return {
    id,
    kind: 'unit_checkpoint',
    translationSource: 'ai',
    title: `${moduleIndex + 1}-modul nazorat sinovi: ${moduleData.title}`,
    titleRu: `Контрольная работа модуля ${moduleIndex + 1}: ${moduleData.titleRu ?? moduleData.title}`,
    description: `${moduleData.title} bo‘yicha nazariy bilim, fizik qonunlar va Milliy sertifikat masalalarini tekshiring. O‘tish chegarasi: 80%.`,
    descriptionRu: `Проверьте теоретические знания, физические законы и задачи Национального сертификата по модулю «${moduleData.titleRu ?? moduleData.title}». Проходной порог: 80%.`,
    requiredScore: 80,
    estimatedMinutes: 12,
    questions: buildStructuredQuestions(assessmentBank.modules[moduleData.id], id, 5, moduleData.id),
  };
});
modules.forEach((m, idx) => {
  m.assessment = moduleAssessments[idx];
});

const finalAssessment = {
  id: 'assessment_phys_final',
  kind: 'level_assessment',
  translationSource: 'ai',
  title: 'Fizika Milliy Sertifikat A+ Yakuniy Mock Imtihoni',
  titleRu: 'Итоговый пробный экзамен по физике (Национальный сертификат A+)',
  description: 'Fizika asoslari, mexanika, molekulyar fizika va termodinamika, elektrodinamika, tebranish va to‘lqinlar, optika, nisbiylik nazariyasi hamda kvant-yadro fizikasini qamrab olgan 24 savolli kompleks Milliy sertifikat A+ sinovi. O‘tish chegarasi: 80%.',
  descriptionRu: 'Комплексный пробный экзамен из 24 заданий уровня A+ Национального сертификата: основы физики, механика, молекулярная физика и термодинамика, электродинамика, колебания и волны, оптика, теория относительности и квантово-ядерная физика. Проходной порог: 80%.',
  requiredScore: 80,
  estimatedMinutes: 45,
  questions: buildStructuredQuestions(assessmentBank.finalMock, 'assessment_phys_final', 24),
};

for (const mod of modules) {
  const perDomain = finalAssessment.questions.filter((q) => q.skillDomain === mod.id);
  if (perDomain.length !== 3) {
    fail(`Yakuniy Mock imtihonida ${mod.id} uchun 3 ta savol kutilgan, ${perDomain.length} topildi.`);
  }
}

const placementRaw = JSON.parse(await readFile(path.join(contentDir, 'placement.json'), 'utf8'));
const placementQuestions = buildStructuredQuestions(placementRaw.questions, 'placement_phys', 24);

for (let i = 0; i < modules.length; i++) {
  const skillId = `skill_phys_${String(i + 1).padStart(2, '0')}`;
  const forSkill = placementQuestions.filter((q) => q.skillId === skillId);
  const diffs = new Set(forSkill.map((q) => q.difficulty));
  if (forSkill.length !== 3 || diffs.size !== 3) {
    fail(`${skillId}: placement bankda easy/medium/hard uchala daraja bo‘lishi shart.`);
  }
}

const manifest = {
  schemaVersion: 1,
  documentType: 'physics_education_system',
  course: {
    id: courseId,
    title: 'Fizika',
    titleRu: 'Физика',
    subject: 'physics',
    description: 'Fizikani 0 dan Milliy sertifikat A+ darajasigacha interaktiv virtual laboratoriyalar, jonli grafiklar, bosqichli masalalar va testlar orqali chuqur o‘rganing.',
    descriptionRu: 'Полный интерактивный курс физики с нуля до уровня A+ Национального сертификата с виртуальными лабораториями и графиками.',
    iconName: 'Atom',
    primaryColor: '#7C3AED',
    secondaryColor: '#4F46E5',
    starterLessonId: 'lesson_phys_01_01',
    foundationLessonIds: ['lesson_phys_01_01', 'lesson_phys_01_02', 'lesson_phys_01_03'],
  },
  methodology: 'PHENOMENON → PREDICT → EXPERIMENT → VISUALIZE → UNDERSTAND → MATHEMATIZE → PRACTICE → MASTER',
  modules,
  finalAssessment,
  placementQuestions,
};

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

const stripProvenanceFromModules = (mods) =>
  mods.map((mod) => ({
    ...mod,
    lessons: mod.lessons.map((lesson) => {
      const clean = { ...lesson };
      delete clean.provenance;
      return clean;
    }),
  }));

const learner = structuredClone(manifest);
learner.modules = stripProvenanceFromModules(learner.modules);
for (const lesson of learner.modules.flatMap((m) => m.lessons)) {
  lesson.quiz = lesson.quiz.map(stripAnswerKey);
  lesson.reinforcement = stripAnswerKey(lesson.reinforcement);
}
for (const assessment of [...learner.modules.map((m) => m.assessment), learner.finalAssessment]) {
  assessment.questions = assessment.questions.map(stripAnswerKey);
}
learner.placementQuestions = learner.placementQuestions.map(stripAnswerKey);

function toInteractiveQuestion(question, skillId, topicId, fallbackSkillDomain = undefined) {
  const skillDomain = question.skillDomain ?? fallbackSkillDomain;
  const explanationsRu = Array.isArray(question.explanationsRu) ? question.explanationsRu : undefined;
  return {
    id: question.id,
    courseId,
    skillId,
    ...(skillDomain ? { skillDomain } : {}),
    text: question.prompt,
    ...(question.promptRu ? { textRu: question.promptRu } : {}),
    options: question.options,
    ...(Array.isArray(question.optionsRu) ? { optionsRu: question.optionsRu } : {}),
    correctIndex: question.correctIndex,
    difficulty: question.difficulty,
    physicsTier: question.tier,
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
    topic: topicId,
  };
}

function buildLessonSteps(moduleData, moduleIndex, lesson) {
  const skillId = `skill_phys_${String(moduleIndex + 1).padStart(2, '0')}`;
  let stepNumber = 1;
  const makeStep = (type, title, content, extra = {}) => ({
    id: `${lesson.id}_step_${String(stepNumber).padStart(2, '0')}`,
    stepNumber: stepNumber++,
    type,
    title,
    content,
    ...extra,
  });

  const workedText = lesson.workedExamples
    .map(
      (we) =>
        `${we.title}\nShart: ${we.problem}\nBerilgan: ${we.given}\n${we.solutionSteps
          .map((s, idx) => `${idx + 1}) ${s}`)
          .join('\n')}\nJavob: ${we.answer}`,
    )
    .join('\n\n');

  const workedTextRu = lesson.workedExamples
    .map(
      (we) =>
        `${we.titleRu ?? we.title}\nУсловие: ${we.problemRu ?? we.problem}\nДано: ${we.givenRu ?? we.given}\n${(we.solutionStepsRu ?? we.solutionSteps)
          .map((s, idx) => `${idx + 1}) ${s}`)
          .join('\n')}\nОтвет: ${we.answerRu ?? we.answer}`,
    )
    .join('\n\n');

  const steps = [
    makeStep('concept', '1. Fizik hodisa va dars maqsadi', lesson.phenomenon, {
      titleRu: '1. Физическое явление и цель урока',
      subtitle: `Tayanch bilimlar: ${lesson.priorKnowledge.join(' · ')}`,
      ...(Array.isArray(lesson.priorKnowledgeRu) ? { subtitleRu: `Опорные знания: ${lesson.priorKnowledgeRu.join(' · ')}` } : {}),
      ...(lesson.phenomenonRu ? { contentRu: lesson.phenomenonRu } : {}),
      highlightNotes: lesson.objectives,
      ...(Array.isArray(lesson.objectivesRu) ? { highlightNotesRu: lesson.objectivesRu } : {}),
    }),
    makeStep('visual_example', `2. Fizik model: ${lesson.visual.title}`, lesson.visual.caption, {
      titleRu: `2. Физическая модель: ${lesson.visual.titleRu ?? lesson.visual.title}`,
      ...(lesson.visual.captionRu ? { contentRu: lesson.visual.captionRu } : {}),
      physicsVisual: lesson.visual,
    }),
    makeStep('concept', '3. Sodda va chuqur ilmiy tushuntirish', lesson.explanation.join('\n\n'), {
      titleRu: '3. Простое и глубокое научное объяснение',
      ...(Array.isArray(lesson.explanationRu) ? { contentRu: lesson.explanationRu.join('\n\n') } : {}),
    }),
    makeStep('concept', '4. Qonunning kelib chiqishi, chegarasi va atamalar', lesson.lawOriginAndLimits, {
      titleRu: '4. Происхождение закона, границы применимости и термины',
      ...(lesson.lawOriginAndLimitsRu ? { contentRu: lesson.lawOriginAndLimitsRu } : {}),
      highlightNotes: lesson.terms.map(
        (t) => `${t.term}${t.symbol ? ` (${t.symbol})` : ''}${t.siUnit ? ` [${t.siUnit}]` : ''}: ${t.meaning} · EN: ${t.en} · RU: ${t.ru}`,
      ),
      highlightNotesRu: lesson.terms.map(
        (t) => `${t.ru}${t.symbol ? ` (${t.symbol})` : ''}${t.siUnit ? ` [${t.siUnit}]` : ''}: ${t.meaningRu ?? t.meaning} · EN: ${t.en} · UZ: ${t.term}`,
      ),
    }),
    makeStep('formula', '5. Formulalar, kattaliklar va SI birliklari', lesson.formula.description, {
      titleRu: '5. Формулы, величины и единицы СИ',
      ...(lesson.formula.descriptionRu ? { contentRu: lesson.formula.descriptionRu } : {}),
      formulaData: lesson.formula,
    }),
    makeStep('concept', '6. Bosqichma-bosqich yechilgan masalalar', workedText, {
      titleRu: '6. Пошагово решённые задачи',
      contentRu: workedTextRu,
    }),
    makeStep('visual_example', `7. Virtual laboratoriya: ${lesson.lab.title}`, lesson.lab.goal, {
      titleRu: `7. Виртуальная лаборатория: ${lesson.lab.titleRu ?? lesson.lab.title}`,
      ...(lesson.lab.goalRu ? { contentRu: lesson.lab.goalRu } : {}),
      physicsLab: lesson.lab,
    }),
    makeStep(
      'concept',
      '8. Grafik tahlil va amaliy tadqiqot',
      `${lesson.graphAnalysis}\n\nAmaliy o‘rganish — ${lesson.practicalActivity.title}: ${lesson.practicalActivity.goal}`,
      {
        titleRu: '8. Анализ графиков и практическое исследование',
        contentRu: `${lesson.graphAnalysisRu ?? lesson.graphAnalysis}\n\nПрактическая работа — ${lesson.practicalActivity.titleRu ?? lesson.practicalActivity.title}: ${lesson.practicalActivity.goalRu ?? lesson.practicalActivity.goal}`,
        highlightNotes: [
          ...lesson.practicalActivity.safetyRules.map((r) => `Xavfsizlik: ${r}`),
          ...lesson.practicalActivity.steps,
          `Kutilayotgan natija: ${lesson.practicalActivity.expectedOutcome}`,
        ],
        highlightNotesRu: [
          ...(lesson.practicalActivity.safetyRulesRu ?? lesson.practicalActivity.safetyRules).map((r) => `Безопасность: ${r}`),
          ...(lesson.practicalActivity.stepsRu ?? lesson.practicalActivity.steps),
          `Ожидаемый результат: ${lesson.practicalActivity.expectedOutcomeRu ?? lesson.practicalActivity.expectedOutcome}`,
        ],
      },
    ),
    makeStep(
      'concept',
      '9. Tipik xatolar va noto‘g‘ri tasavvurlar',
      'Masalalar yechish va Milliy sertifikat sinovlarida o‘quvchilar eng ko‘p yo‘l qo‘yadigan xatolarni diqqat bilan ko‘rib chiqing:',
      {
        titleRu: '9. Типичные ошибки и заблуждения',
        contentRu: 'Внимательно разберите ошибки, которые чаще всего допускают ученики при решении задач и на экзамене Национального сертификата:',
        highlightNotes: lesson.commonMistakes,
        ...(Array.isArray(lesson.commonMistakesRu) ? { highlightNotesRu: lesson.commonMistakesRu } : {}),
      },
    ),
    makeStep(
      'interactive_question',
      `10. Mustahkamlash mashqlari — amaliy mashq (${tierLabelsUz[lesson.reinforcement.tier]})`,
      'Asosiy fizik qonun va SI birliklarini qo‘llab mustahkamlash mashqini yeching. Javobdan keyin to‘liq yechim izohini tahlil qiling.',
      {
        titleRu: `10. Упражнение на закрепление (${tierLabelsRu[lesson.reinforcement.tier]})`,
        contentRu: 'Примените основные физические законы и единицы СИ. После ответа разберите подробное объяснение решения.',
        masteryCheckpoint: 'retrieval',
        interactiveQuestion: toInteractiveQuestion(lesson.reinforcement, skillId, lesson.id, moduleData.id),
      },
    ),
    makeStep(
      'flashcard',
      '11. Flashcardlar — faol xotira mashqi',
      'Kartochkalarni aylantirib asosiy fizik qonunlar, formulalar va birliklarni eslab qoling.',
      {
        titleRu: '11. Флеш-карточки — активное запоминание',
        contentRu: 'Переворачивайте карточки, чтобы запомнить основные физические законы, формулы и единицы измерения.',
        flashcards: lesson.flashcards,
      },
    ),
    ...lesson.quiz.map((question, qIndex) =>
      makeStep(
        'interactive_question',
        `${12 + qIndex}. Bilim tekshiruvi (${tierLabelsUz[question.tier]})`,
        'Masalani SI birliklarida tahlil qilib to‘g‘ri javobni belgilang. Har bir javobdan keyin fizik yechim izohini ko‘rib chiqing.',
        {
          titleRu: `${12 + qIndex}. Проверка знаний (${tierLabelsRu[question.tier]})`,
          contentRu: 'Проанализируйте задачу в единицах СИ и выберите правильный ответ. После ответа разберите физическое объяснение.',
          masteryCheckpoint: qIndex >= 3 ? 'application' : 'retrieval',
          interactiveQuestion: toInteractiveQuestion(question, skillId, lesson.id, moduleData.id),
        },
      ),
    ),
    makeStep(
      'concept',
      '17. Yakuniy xulosa va keyingi qadam',
      `${lesson.summary.join('\n\n')}\n\nKeyingi qadam: ${lesson.nextStepBridge}`,
      {
        titleRu: '17. Итоги урока и следующий шаг',
        contentRu: `${(lesson.summaryRu ?? lesson.summary).join('\n\n')}\n\nСледующий шаг: ${lesson.nextStepBridgeRu ?? lesson.nextStepBridge}`,
        highlightNotes: lesson.objectives,
        ...(Array.isArray(lesson.objectivesRu) ? { highlightNotesRu: lesson.objectivesRu } : {}),
      },
    ),
  ];

  return steps;
}

function buildAssessmentSteps(assessment, skillId, fallbackSkillDomain = undefined) {
  let stepNumber = 1;
  const makeStep = (type, title, content, extra = {}) => ({
    id: `${assessment.id}_step_${String(stepNumber).padStart(2, '0')}`,
    stepNumber: stepNumber++,
    type,
    title,
    content,
    ...extra,
  });

  return [
    makeStep(
      'concept',
      'Sinov yo‘riqnomasi va Milliy sertifikat mezonlari',
      `${assessment.description}\n\nStandart doimiylar (agar savolda boshqacha aytilmagan bo‘lsa): g = 10 m/s², c = 3·10⁸ m/s, R = 8,31 J/(mol·K). Muvaffaqiyatli o‘tish uchun kamida ${assessment.requiredScore}% savolga to‘g‘ri javob bering.`,
      {
        titleRu: 'Инструкция и критерии Национального сертификата',
        contentRu: `${assessment.descriptionRu ?? assessment.description}\n\nСтандартные постоянные (если в задаче не указано иное): g = 10 м/с², c = 3·10⁸ м/с, R = 8,31 Дж/(моль·К). Для успешного прохождения наберите не менее ${assessment.requiredScore}%.`,
      },
    ),
    ...assessment.questions.map((question, idx) =>
      makeStep(
        'interactive_question',
        `${idx + 1}-savol (${tierLabelsUz[question.tier]})`,
        'Shartni va o‘lchov birliklarini tekshirib javobni tanlang.',
        {
          titleRu: `Вопрос ${idx + 1} (${tierLabelsRu[question.tier]})`,
          contentRu: 'Проверьте условие и единицы измерения, затем выберите правильный ответ.',
          masteryCheckpoint: 'application',
          interactiveQuestion: toInteractiveQuestion(question, skillId, assessment.id, fallbackSkillDomain),
        },
      ),
    ),
    makeStep(
      'concept',
      'Sinov yakuni va xatolar tahlili',
      'Barcha javob izohlarini ko‘zdan kechiring. Agar natija 80% dan past bo‘lsa, tegishli dars va virtual laboratoriyani qayta ishlab sinovni qayta topshiring.',
      {
        titleRu: 'Итоги работы и разбор ошибок',
        contentRu: 'Просмотрите объяснения ко всем ответам. Если результат ниже 80%, повторите соответствующий урок и виртуальную лабораторию, затем пройдите тест снова.',
      },
    ),
  ];
}

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replaceAll("'", "''")}'`;
}

function sqlJson(value) {
  const text = JSON.stringify(value);
  if (text.includes('$phys_json$')) fail('Kontentda SQL dollar-quote chegarasi bor.');
  return `$phys_json$${text}$phys_json$::jsonb`;
}

const moduleSkillRows = modules.map((moduleData, index) => {
  const num = String(index + 1).padStart(2, '0');
  return `  (${sqlString(`skill_phys_${num}`)}, ${sqlString(courseId)}, ${sqlString(moduleData.title)}, ${sqlString(moduleData.titleRu ?? null)}, ${sqlString(`PHYS-${num}`)}, ${sqlString(moduleData.description)}, ${sqlString(moduleData.descriptionRu ?? null)}, ${index + 1}, 'atom')`;
});

const lessonUpsertStatements = modules.flatMap((moduleData, moduleIndex) => {
  const num = String(moduleIndex + 1).padStart(2, '0');
  const skillId = `skill_phys_${num}`;
  return moduleData.lessons.map((lesson) => {
    const steps = buildLessonSteps(moduleData, moduleIndex, lesson);
    if (steps.length !== 17) fail(`${lesson.id}: 17 ta qadam kutilgan, ${steps.length} chiqdi.`);
    const reinfQuestion = toInteractiveQuestion(lesson.reinforcement, skillId, lesson.id, moduleData.id);
    const physicsContent = {
      moduleId: moduleData.id,
      moduleTitle: moduleData.title,
      ...(moduleData.titleRu ? { moduleTitleRu: moduleData.titleRu } : {}),
      description: lesson.description,
      ...(lesson.descriptionRu ? { descriptionRu: lesson.descriptionRu } : {}),
      priorKnowledge: lesson.priorKnowledge,
      ...(Array.isArray(lesson.priorKnowledgeRu) ? { priorKnowledgeRu: lesson.priorKnowledgeRu } : {}),
      objectives: lesson.objectives,
      ...(Array.isArray(lesson.objectivesRu) ? { objectivesRu: lesson.objectivesRu } : {}),
      phenomenon: lesson.phenomenon,
      ...(lesson.phenomenonRu ? { phenomenonRu: lesson.phenomenonRu } : {}),
      terms: lesson.terms,
      workedExamples: lesson.workedExamples.map((we) => ({
        title: we.title,
        ...(we.titleRu ? { titleRu: we.titleRu } : {}),
        problem: we.problem,
        ...(we.problemRu ? { problemRu: we.problemRu } : {}),
        given: we.given,
        ...(we.givenRu ? { givenRu: we.givenRu } : {}),
        formulaLatex: we.formulaLatex,
        solutionSteps: we.solutionSteps,
        ...(Array.isArray(we.solutionStepsRu) ? { solutionStepsRu: we.solutionStepsRu } : {}),
        resultText: we.answer,
        ...(we.answerRu ? { resultTextRu: we.answerRu, answerRu: we.answerRu } : {}),
      })),
      practicalActivity: lesson.practicalActivity,
      commonMistakes: lesson.commonMistakes,
      ...(Array.isArray(lesson.commonMistakesRu) ? { commonMistakesRu: lesson.commonMistakesRu } : {}),
      summary: lesson.summary,
      ...(Array.isArray(lesson.summaryRu) ? { summaryRu: lesson.summaryRu } : {}),
      nextStepBridge: lesson.nextStepBridge,
      ...(lesson.nextStepBridgeRu ? { nextStepBridgeRu: lesson.nextStepBridgeRu } : {}),
      translationSource: lesson.translationSource ?? 'ai',
    };
    return `INSERT INTO public.lessons
  (id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes, steps, reinforcement_exercise, physics_content, translation_source, is_published, is_archived)
VALUES
  (
    ${sqlString(lesson.id)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(lesson.title)}, ${sqlString(lesson.titleRu ?? null)}, ${sqlString(lesson.description)}, ${sqlString(lesson.descriptionRu ?? null)}, ${lesson.estimatedMinutes},
    ${sqlJson(steps)},
    ${sqlJson(reinfQuestion)},
    ${sqlJson(physicsContent)},
    ${sqlString(lesson.translationSource ?? 'ai')},
    true, false
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  physics_content = EXCLUDED.physics_content,
  translation_source = EXCLUDED.translation_source,
  is_published = true,
  is_archived = false,
  updated_at = now()
WHERE public.lessons.course_id = ${sqlString(courseId)};`;
  });
});

const assessmentLessonUpsertStatements = [
  ...modules.map((moduleData, moduleIndex) => {
    const num = String(moduleIndex + 1).padStart(2, '0');
    const skillId = `skill_phys_${num}`;
    const lessonId = `lesson_phys_${num}_99`;
    const assessment = moduleData.assessment;
    const steps = buildAssessmentSteps(assessment, skillId, moduleData.id);
    const reinf = toInteractiveQuestion(assessment.questions[0], skillId, assessment.id, moduleData.id);
    const physicsContent = {
      moduleId: moduleData.id,
      moduleTitle: moduleData.title,
      ...(moduleData.titleRu ? { moduleTitleRu: moduleData.titleRu } : {}),
      description: assessment.description,
      descriptionRu: assessment.descriptionRu,
      priorKnowledge: [],
      objectives: [assessment.description],
      objectivesRu: [assessment.descriptionRu],
      phenomenon: assessment.description,
      phenomenonRu: assessment.descriptionRu,
      terms: [],
      workedExamples: [],
      practicalActivity: {
        title: assessment.title,
        titleRu: assessment.titleRu,
        goal: assessment.description,
        goalRu: assessment.descriptionRu,
        safetyLevel: 'virtual_only',
        safetyRules: [],
        measuredQuantities: [],
        steps: [],
        expectedOutcome: `Kamida ${assessment.requiredScore}% to‘g‘ri natija.`,
        expectedOutcomeRu: `Не менее ${assessment.requiredScore}% правильных ответов.`,
      },
      commonMistakes: [],
      summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`],
      summaryRu: [`Проходной порог: ${assessment.requiredScore}%.`],
      nextStepBridge: 'Keyingi modul darslariga o‘ting.',
      nextStepBridgeRu: 'Переходите к урокам следующего модуля.',
      translationSource: 'ai',
    };
    return `INSERT INTO public.lessons
  (id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes, steps, reinforcement_exercise, physics_content, translation_source, is_published, is_archived)
VALUES
  (
    ${sqlString(lessonId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(assessment.title)}, ${sqlString(assessment.titleRu)}, ${sqlString(assessment.description)}, ${sqlString(assessment.descriptionRu)}, ${assessment.estimatedMinutes},
    ${sqlJson(steps)},
    ${sqlJson(reinf)},
    ${sqlJson(physicsContent)},
    'ai',
    true, false
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  physics_content = EXCLUDED.physics_content,
  translation_source = EXCLUDED.translation_source,
  is_published = true,
  is_archived = false,
  updated_at = now()
WHERE public.lessons.course_id = ${sqlString(courseId)};`;
  }),
  (() => {
    const skillId = 'skill_phys_08';
    const lessonId = 'lesson_phys_09_01';
    const steps = buildAssessmentSteps(finalAssessment, skillId);
    const reinf = toInteractiveQuestion(finalAssessment.questions[0], skillId, finalAssessment.id);
    const physicsContent = {
      moduleId: 'phys_m08',
      moduleTitle: 'Milliy Sertifikat A+ Mock Imtihoni',
      moduleTitleRu: 'Пробный экзамен Национального сертификата A+',
      description: finalAssessment.description,
      descriptionRu: finalAssessment.descriptionRu,
      priorKnowledge: [],
      objectives: [finalAssessment.description],
      objectivesRu: [finalAssessment.descriptionRu],
      phenomenon: finalAssessment.description,
      phenomenonRu: finalAssessment.descriptionRu,
      terms: [],
      workedExamples: [],
      practicalActivity: {
        title: finalAssessment.title,
        titleRu: finalAssessment.titleRu,
        goal: finalAssessment.description,
        goalRu: finalAssessment.descriptionRu,
        safetyLevel: 'virtual_only',
        safetyRules: [],
        measuredQuantities: [],
        steps: [],
        expectedOutcome: `Kamida ${finalAssessment.requiredScore}% natija bilan A+ tayyorgarlikni tasdiqlash.`,
        expectedOutcomeRu: `Подтвердить подготовку уровня A+ с результатом не менее ${finalAssessment.requiredScore}%.`,
      },
      commonMistakes: [],
      summary: [`Yakuniy A+ Mock Imtihoni o‘tish chegarasi: ${finalAssessment.requiredScore}%.`],
      summaryRu: [`Проходной порог итогового пробного экзамена A+: ${finalAssessment.requiredScore}%.`],
      nextStepBridge: 'Xato qilingan mavzularni flashcard va virtual laboratoriyada mustahkamlang.',
      nextStepBridgeRu: 'Закрепите темы с ошибками с помощью флеш-карточек и виртуальных лабораторий.',
      translationSource: 'ai',
    };
    return `INSERT INTO public.lessons
  (id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes, steps, reinforcement_exercise, physics_content, translation_source, is_published, is_archived)
VALUES
  (
    ${sqlString(lessonId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(finalAssessment.title)}, ${sqlString(finalAssessment.titleRu)}, ${sqlString(finalAssessment.description)}, ${sqlString(finalAssessment.descriptionRu)}, ${finalAssessment.estimatedMinutes},
    ${sqlJson(steps)},
    ${sqlJson(reinf)},
    ${sqlJson(physicsContent)},
    'ai',
    true, false
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  physics_content = EXCLUDED.physics_content,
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
const canonicalNodeIds = [];
for (const [moduleIndex, moduleData] of modules.entries()) {
  const num = String(moduleIndex + 1).padStart(2, '0');
  const skillId = `skill_phys_${num}`;
  for (const [lessonIndex, lesson] of moduleData.lessons.entries()) {
    const nodeId = `node_phys_${num}_${String(lessonIndex + 1).padStart(2, '0')}`;
    canonicalNodeIds.push(nodeId);
    const prerequisites = previousNodeId ? [previousNodeId] : [];
    roadmapRows.push(
      `  (${sqlString(nodeId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(lesson.title)}, ${sqlString(lesson.titleRu ?? null)}, ${sqlString(lesson.description)}, ${sqlString(lesson.descriptionRu ?? null)}, ${sqlString(moduleData.id)}, ${sqlString(moduleData.title)}, ${sqlString(moduleData.titleRu ?? null)}, ${sqlString(lesson.objectives.join(' '))}, ${sqlString(Array.isArray(lesson.objectivesRu) ? lesson.objectivesRu.join(' ') : null)}, ${sqlJson(prerequisites)}, 80, ${lesson.estimatedMinutes}, ${sqlString(lesson.id)}, ${order}, 'lesson', false)`,
    );
    previousNodeId = nodeId;
    order += 10;
  }
  const assessment = moduleData.assessment;
  const checkpointNodeId = `node_phys_${num}_checkpoint`;
  const checkpointLessonId = `lesson_phys_${num}_99`;
  canonicalNodeIds.push(checkpointNodeId);
  roadmapRows.push(
    `  (${sqlString(checkpointNodeId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(assessment.title)}, ${sqlString(assessment.titleRu)}, ${sqlString(assessment.description)}, ${sqlString(assessment.descriptionRu)}, ${sqlString(moduleData.id)}, ${sqlString(moduleData.title)}, ${sqlString(moduleData.titleRu ?? null)}, ${sqlString(`Modul nazorat sinovida kamida ${assessment.requiredScore}% natija ko‘rsatadi.`)}, ${sqlString(`Набирает не менее ${assessment.requiredScore}% на контрольной работе модуля.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${assessment.requiredScore}, ${assessment.estimatedMinutes}, ${sqlString(checkpointLessonId)}, ${order}, 'unit_checkpoint', true)`,
  );
  previousNodeId = checkpointNodeId;
  order += 10;
}

canonicalNodeIds.push('node_phys_final_assessment');
roadmapRows.push(
  `  ('node_phys_final_assessment', ${sqlString(courseId)}, 'skill_phys_08', ${sqlString(finalAssessment.title)}, ${sqlString(finalAssessment.titleRu)}, ${sqlString(finalAssessment.description)}, ${sqlString(finalAssessment.descriptionRu)}, 'phys_m08', 'Milliy Sertifikat A+ Mock Imtihoni', 'Пробный экзамен Национального сертификата A+', ${sqlString(`Yakuniy Milliy sertifikat A+ mock sinovida kamida ${finalAssessment.requiredScore}% natija ko‘rsatadi.`)}, ${sqlString(`Набирает не менее ${finalAssessment.requiredScore}% на итоговом пробном экзамене Национального сертификата A+.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${finalAssessment.requiredScore}, ${finalAssessment.estimatedMinutes}, 'lesson_phys_09_01', ${order}, 'level_assessment', true)`,
);

const placementRows = placementQuestions.map((q) => {
  const feedbackMap = Object.fromEntries(
    q.options.flatMap((opt, idx) =>
      idx === q.correctIndex
        ? []
        : [[opt, { uz: q.explanations[idx], ru: q.explanationsRu?.[idx] ?? q.explanations[idx] }]],
    ),
  );
  return `  (${sqlString(q.id)}, ${sqlString(courseId)}, ${sqlString(q.skillId)}, ${sqlString(q.prompt)}, ${sqlString(q.promptRu ?? null)}, ${sqlJson(q.options)}, ${q.optionsRu ? sqlJson(q.optionsRu) : 'NULL'}, ${q.correctIndex}, ${sqlString(q.difficulty)}, ${sqlString(q.explanations[q.correctIndex])}, ${sqlString(q.explanationsRu?.[q.correctIndex] ?? null)}, ${sqlJson(feedbackMap)}, true)`;
});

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

const roadmapAndPlacementSql = `INSERT INTO public.roadmap_nodes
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
  required_score = 80,
  estimated_minutes = EXCLUDED.estimated_minutes,
  target_lesson_id = EXCLUDED.target_lesson_id,
  order_index = EXCLUDED.order_index,
  is_active = true
WHERE public.roadmap_nodes.course_id = ${sqlString(courseId)};

INSERT INTO public.questions
  (id, course_id, skill_id, text, text_ru, options, options_ru, correct_index, difficulty, explanation, explanation_ru, mistake_feedback_by_option, is_placement)
VALUES
${placementRows.join(',\n')}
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
WHERE public.questions.course_id = ${sqlString(courseId)};`;

await writeFile(path.join(contentDir, 'published.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
await writeFile(path.join(contentDir, 'learner.json'), `${JSON.stringify(learner, null, 2)}\n`, 'utf8');

const flashcardEntries = modules.flatMap((moduleData) =>
  moduleData.lessons.flatMap((lesson) =>
    lesson.flashcards.map((card) => ({
      lessonId: lesson.id,
      moduleId: moduleData.id,
      card,
    })),
  ),
);
await writeFile(path.join(contentDir, 'flashcards.json'), `${JSON.stringify(flashcardEntries, null, 2)}\n`, 'utf8');
await writeFile(
  path.join(contentDir, 'placement-questions.json'),
  `${JSON.stringify(manifest.placementQuestions, null, 2)}\n`,
  'utf8',
);

const catalog = {
  ...manifest.course,
  skills: modules.map((moduleData, index) => ({
    id: `skill_phys_${String(index + 1).padStart(2, '0')}`,
    name: moduleData.title,
    ...(moduleData.titleRu ? { nameRu: moduleData.titleRu } : {}),
    code: `PHYS-${String(index + 1).padStart(2, '0')}`,
    description: moduleData.description,
    ...(moduleData.descriptionRu ? { descriptionRu: moduleData.descriptionRu } : {}),
    order: index + 1,
  })),
  lessons: modules
    .flatMap((moduleData, index) => [
      ...moduleData.lessons.map((lesson) => lesson.id),
      `lesson_phys_${String(index + 1).padStart(2, '0')}_99`,
    ])
    .concat('lesson_phys_09_01'),
};
await writeFile(path.join(contentDir, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

const mobilePayload = JSON.stringify({
  course: manifest.course,
  modules: stripProvenanceFromModules(manifest.modules),
  finalAssessment: manifest.finalAssessment,
  placementQuestions: manifest.placementQuestions,
});
if (mobilePayload.includes("'''") || mobilePayload.includes('\r') || mobilePayload.includes('\n')) {
  fail('Mobil Dart raw string chegarasida ruxsat etilmagan belgi topildi.');
}
await writeFile(
  path.join(root, 'mobile/lib/data/datasources/physics_curriculum.g.dart'),
  `// Generated by scripts/prepare-physics.mjs. Do not edit manually.\nconst physicsCurriculumJson = r'''${mobilePayload}''';\n`,
  'utf8',
);

// Emit additive, idempotent < 700 KB SQL migrations (NEVER overwrite frozen 20261212000100_physics_education_system.sql!)
const migDir = path.join(root, 'supabase', 'migrations');
for (const existing of await readdir(migDir)) {
  if (/^202612224000\d{2}_physics_ru_part\d+\.sql$/.test(existing)) {
    await rm(path.join(migDir, existing), { force: true });
  }
}

const MAX_BATCH_BYTES = 500 * 1024;
const allStatements = [skillsUpsertSql, ...lessonUpsertStatements, ...assessmentLessonUpsertStatements, roadmapAndPlacementSql];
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
  const stamp = `202612224000${String(idx).padStart(2, '0')}`;
  const filename = `${stamp}_physics_ru_part${partNum}.sql`;
  const sql = [
    `-- Generated by scripts/prepare-physics.mjs (part ${partNum}/${batches.length}).`,
    '-- Additive, idempotent Russian translation + typo fix update for course_physics_01 (51 lessons + 24 placement).',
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

console.log(
  `Fizika tizimi tayyor: ${modules.length} modul, ${allLessons.length} ta dars, ${usedSimKinds.size} ta virtual laboratoriya, ${flashcardIds.size} ta flashcard, ${moduleAssessments.length} ta modul sinovi, 1 ta A+ Mock Imtihon, ${placementQuestions.length} ta diagnostika savoli (jami ${questionIds.size} ta noyob savol), ${emitted.length} ta additive SQL part: ${emitted.join(', ')}.`,
);
