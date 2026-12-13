import { readFile, writeFile } from 'node:fs/promises';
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
      options: [item.answer, ...item.wrong],
      correctIndex: 0,
      explanations: [item.why, ...item.wrongWhy],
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
    title: `${moduleIndex + 1}-modul nazorat sinovi: ${moduleData.title}`,
    description: `${moduleData.title} bo‘yicha nazariy bilim, fizik qonunlar va Milliy sertifikat masalalarini tekshiring. O‘tish chegarasi: 80%.`,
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
  title: 'Fizika Milliy Sertifikat A+ Yakuniy Mock Imtihoni',
  description: 'Fizika asoslari, mexanika, molekulyar fizika va termodinamika, elektrodinamika, tebranish va to‘lqinlar, optika, nisbiylik nazariyasi hamda kvant-yadro fizikasini qamrab olgan 24 savolli kompleks Milliy sertifikat A+ sinovi. O‘tish chegarasi: 80%.',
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
  return {
    id: question.id,
    courseId,
    skillId,
    ...(skillDomain ? { skillDomain } : {}),
    text: question.prompt,
    options: question.options,
    correctIndex: question.correctIndex,
    difficulty: question.difficulty,
    physicsTier: question.tier,
    explanation: question.explanations[question.correctIndex],
    explanations: question.explanations,
    mistakeFeedbackByOption: Object.fromEntries(
      question.options.flatMap((opt, idx) =>
        idx === question.correctIndex
          ? []
          : [[opt, { uz: question.explanations[idx], ru: question.explanations[idx] }]],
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

  const steps = [
    makeStep('concept', '1. Fizik hodisa va dars maqsadi', lesson.phenomenon, {
      subtitle: `Tayanch bilimlar: ${lesson.priorKnowledge.join(' · ')}`,
      highlightNotes: lesson.objectives,
    }),
    makeStep('visual_example', `2. Fizik model: ${lesson.visual.title}`, lesson.visual.caption, {
      physicsVisual: lesson.visual,
    }),
    makeStep('concept', '3. Sodda va chuqur ilmiy tushuntirish', lesson.explanation.join('\n\n')),
    makeStep('concept', '4. Qonunning kelib chiqishi, chegarasi va atamalar', lesson.lawOriginAndLimits, {
      highlightNotes: lesson.terms.map(
        (t) => `${t.term}${t.symbol ? ` (${t.symbol})` : ''}${t.siUnit ? ` [${t.siUnit}]` : ''}: ${t.meaning} · EN: ${t.en} · RU: ${t.ru}`,
      ),
    }),
    makeStep('formula', '5. Formulalar, kattaliklar va SI birliklari', lesson.formula.description, {
      formulaData: lesson.formula,
    }),
    makeStep('concept', '6. Bosqichma-bosqich yechilgan masalalar', workedText),
    makeStep('visual_example', `7. Virtual laboratoriya: ${lesson.lab.title}`, lesson.lab.goal, {
      physicsLab: lesson.lab,
    }),
    makeStep(
      'concept',
      '8. Grafik tahlil va amaliy tadqiqot',
      `${lesson.graphAnalysis}\n\nAmaliy o‘rganish — ${lesson.practicalActivity.title}: ${lesson.practicalActivity.goal}`,
      {
        highlightNotes: [
          ...lesson.practicalActivity.safetyRules.map((r) => `Xavfsizlik: ${r}`),
          ...lesson.practicalActivity.steps,
          `Kutilayotgan natija: ${lesson.practicalActivity.expectedOutcome}`,
        ],
      },
    ),
    makeStep(
      'concept',
      '9. Tipik xatolar va noto‘g‘ri tasavvurlar',
      'Masalalar yechish va Milliy sertifikat sinovlarida o‘quvchilar eng ko‘p yo‘l qo‘yadigan xatolarni diqqat bilan ko‘rib chiqing:',
      { highlightNotes: lesson.commonMistakes },
    ),
    makeStep(
      'interactive_question',
      `10. Mustahkamlash mashqlari — amaliy mashq (${tierLabelsUz[lesson.reinforcement.tier]})`,
      'Asosiy fizik qonun va SI birliklarini qo‘llab mustahkamlash mashqini yeching. Javobdan keyin to‘liq yechim izohini tahlil qiling.',
      {
        masteryCheckpoint: 'retrieval',
        interactiveQuestion: toInteractiveQuestion(lesson.reinforcement, skillId, lesson.id, moduleData.id),
      },
    ),
    makeStep(
      'flashcard',
      '11. Flashcardlar — faol xotira mashqi',
      'Kartochkalarni aylantirib asosiy fizik qonunlar, formulalar va birliklarni eslab qoling.',
      { flashcards: lesson.flashcards },
    ),
    ...lesson.quiz.map((question, qIndex) =>
      makeStep(
        'interactive_question',
        `${12 + qIndex}. Bilim tekshiruvi (${tierLabelsUz[question.tier]})`,
        'Masalani SI birliklarida tahlil qilib to‘g‘ri javobni belgilang. Har bir javobdan keyin fizik yechim izohini ko‘rib chiqing.',
        {
          masteryCheckpoint: qIndex >= 3 ? 'application' : 'retrieval',
          interactiveQuestion: toInteractiveQuestion(question, skillId, lesson.id, moduleData.id),
        },
      ),
    ),
    makeStep(
      'concept',
      '17. Yakuniy xulosa va keyingi qadam',
      `${lesson.summary.join('\n\n')}\n\nKeyingi qadam: ${lesson.nextStepBridge}`,
      { highlightNotes: lesson.objectives },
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
    ),
    ...assessment.questions.map((question, idx) =>
      makeStep(
        'interactive_question',
        `${idx + 1}-savol (${tierLabelsUz[question.tier]})`,
        'Shartni va o‘lchov birliklarini tekshirib javobni tanlang.',
        {
          masteryCheckpoint: 'application',
          interactiveQuestion: toInteractiveQuestion(question, skillId, assessment.id, fallbackSkillDomain),
        },
      ),
    ),
    makeStep(
      'concept',
      'Sinov yakuni va xatolar tahlili',
      'Barcha javob izohlarini ko‘zdan kechiring. Agar natija 80% dan past bo‘lsa, tegishli dars va virtual laboratoriyani qayta ishlab sinovni qayta topshiring.',
    ),
  ];
}

function sqlString(value) {
  return `'${String(value ?? '').replaceAll("'", "''")}'`;
}

function sqlJson(value) {
  const text = JSON.stringify(value);
  if (text.includes('$phys_json$')) fail('Kontentda SQL dollar-quote chegarasi bor.');
  return `$phys_json$${text}$phys_json$::jsonb`;
}

const moduleSkillRows = modules.map((moduleData, index) => {
  const num = String(index + 1).padStart(2, '0');
  return `  (${sqlString(`skill_phys_${num}`)}, ${sqlString(courseId)}, ${sqlString(moduleData.title)}, ${sqlString(`PHYS-${num}`)}, ${sqlString(moduleData.description)}, ${index + 1}, 'atom')`;
});

const lessonRows = modules.flatMap((moduleData, moduleIndex) => {
  const num = String(moduleIndex + 1).padStart(2, '0');
  const skillId = `skill_phys_${num}`;
  return moduleData.lessons.map((lesson) => {
    const steps = buildLessonSteps(moduleData, moduleIndex, lesson);
    if (steps.length !== 17) fail(`${lesson.id}: 17 ta qadam kutilgan, ${steps.length} chiqdi.`);
    const reinfQuestion = toInteractiveQuestion(lesson.reinforcement, skillId, lesson.id, moduleData.id);
    const physicsContent = {
      moduleId: moduleData.id,
      moduleTitle: moduleData.title,
      description: lesson.description,
      priorKnowledge: lesson.priorKnowledge,
      objectives: lesson.objectives,
      phenomenon: lesson.phenomenon,
      terms: lesson.terms,
      workedExamples: lesson.workedExamples.map((we) => ({
        title: we.title,
        problem: we.problem,
        given: we.given,
        formulaLatex: we.formulaLatex,
        solutionSteps: we.solutionSteps,
        resultText: we.answer,
      })),
      practicalActivity: lesson.practicalActivity,
      commonMistakes: lesson.commonMistakes,
      summary: lesson.summary,
      nextStepBridge: lesson.nextStepBridge,
    };
    return `  (\n    ${sqlString(lesson.id)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(lesson.title)}, ${sqlString(lesson.description)}, ${lesson.estimatedMinutes},\n    ${sqlJson(steps)},\n    ${sqlJson(reinfQuestion)},\n    ${sqlJson(physicsContent)},\n    true, false\n  )`;
  });
});

const assessmentLessonRows = [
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
      description: assessment.description,
      priorKnowledge: [],
      objectives: [assessment.description],
      phenomenon: assessment.description,
      terms: [],
      workedExamples: [],
      practicalActivity: {
        title: assessment.title,
        goal: assessment.description,
        safetyLevel: 'virtual_only',
        safetyRules: [],
        measuredQuantities: [],
        steps: [],
        expectedOutcome: `Kamida ${assessment.requiredScore}% to‘g‘ri natija.`,
      },
      commonMistakes: [],
      summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`],
      nextStepBridge: 'Keyingi modul darslariga o‘ting.',
    };
    return `  (\n    ${sqlString(lessonId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(assessment.title)}, ${sqlString(assessment.description)}, ${assessment.estimatedMinutes},\n    ${sqlJson(steps)},\n    ${sqlJson(reinf)},\n    ${sqlJson(physicsContent)},\n    true, false\n  )`;
  }),
  (() => {
    const skillId = 'skill_phys_08';
    const lessonId = 'lesson_phys_09_01';
    const steps = buildAssessmentSteps(finalAssessment, skillId);
    const reinf = toInteractiveQuestion(finalAssessment.questions[0], skillId, finalAssessment.id);
    const physicsContent = {
      moduleId: 'phys_m08',
      moduleTitle: 'Milliy Sertifikat A+ Mock Imtihoni',
      description: finalAssessment.description,
      priorKnowledge: [],
      objectives: [finalAssessment.description],
      phenomenon: finalAssessment.description,
      terms: [],
      workedExamples: [],
      practicalActivity: {
        title: finalAssessment.title,
        goal: finalAssessment.description,
        safetyLevel: 'virtual_only',
        safetyRules: [],
        measuredQuantities: [],
        steps: [],
        expectedOutcome: `Kamida ${finalAssessment.requiredScore}% natija bilan A+ tayyorgarlikni tasdiqlash.`,
      },
      commonMistakes: [],
      summary: [`Yakuniy A+ Mock Imtihoni o‘tish chegarasi: ${finalAssessment.requiredScore}%.`],
      nextStepBridge: 'Xato qilingan mavzularni flashcard va virtual laboratoriyada mustahkamlang.',
    };
    return `  (\n    ${sqlString(lessonId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(finalAssessment.title)}, ${sqlString(finalAssessment.description)}, ${finalAssessment.estimatedMinutes},\n    ${sqlJson(steps)},\n    ${sqlJson(reinf)},\n    ${sqlJson(physicsContent)},\n    true, false\n  )`;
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
      `  (${sqlString(nodeId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(lesson.title)}, ${sqlString(lesson.description)}, ${sqlString(moduleData.id)}, ${sqlString(moduleData.title)}, ${sqlString(lesson.objectives.join(' '))}, ${sqlJson(prerequisites)}, 80, ${lesson.estimatedMinutes}, ${sqlString(lesson.id)}, ${order}, 'lesson', false)`,
    );
    previousNodeId = nodeId;
    order += 10;
  }
  const assessment = moduleData.assessment;
  const checkpointNodeId = `node_phys_${num}_checkpoint`;
  const checkpointLessonId = `lesson_phys_${num}_99`;
  canonicalNodeIds.push(checkpointNodeId);
  roadmapRows.push(
    `  (${sqlString(checkpointNodeId)}, ${sqlString(courseId)}, ${sqlString(skillId)}, ${sqlString(assessment.title)}, ${sqlString(assessment.description)}, ${sqlString(moduleData.id)}, ${sqlString(moduleData.title)}, ${sqlString(`Modul nazorat sinovida kamida ${assessment.requiredScore}% natija ko‘rsatadi.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${assessment.requiredScore}, ${assessment.estimatedMinutes}, ${sqlString(checkpointLessonId)}, ${order}, 'unit_checkpoint', true)`,
  );
  previousNodeId = checkpointNodeId;
  order += 10;
}

canonicalNodeIds.push('node_phys_final_assessment');
roadmapRows.push(
  `  ('node_phys_final_assessment', ${sqlString(courseId)}, 'skill_phys_08', ${sqlString(finalAssessment.title)}, ${sqlString(finalAssessment.description)}, 'phys_m08', 'Milliy Sertifikat A+ Mock Imtihoni', ${sqlString(`Yakuniy Milliy sertifikat A+ mock sinovida kamida ${finalAssessment.requiredScore}% natija ko‘rsatadi.`)}, ${sqlJson(previousNodeId ? [previousNodeId] : [])}, ${finalAssessment.requiredScore}, ${finalAssessment.estimatedMinutes}, 'lesson_phys_09_01', ${order}, 'level_assessment', true)`,
);

const canonicalLessonIds = [
  ...allLessons.map((lesson) => lesson.id),
  ...modules.map((_, idx) => `lesson_phys_${String(idx + 1).padStart(2, '0')}_99`),
  'lesson_phys_09_01',
];
const canonicalPlacementIds = placementQuestions.map((q) => q.id);

const placementRows = placementQuestions.map(
  (q) =>
    `  (${sqlString(q.id)}, ${sqlString(courseId)}, ${sqlString(q.skillId)}, ${sqlString(q.prompt)}, ${sqlJson(q.options)}, ${q.correctIndex}, ${sqlString(q.difficulty)}, ${sqlString(q.explanations[q.correctIndex])}, true)`,
);

const migration = `-- Generated by scripts/prepare-physics.mjs. Additive & idempotent migration for course_physics_01.
BEGIN;

ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS computer_content JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS physics_content JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.roadmap_nodes
  ADD COLUMN IF NOT EXISTS module_id TEXT,
  ADD COLUMN IF NOT EXISTS module_title TEXT,
  ADD COLUMN IF NOT EXISTS can_do_objective TEXT,
  ADD COLUMN IF NOT EXISTS node_kind TEXT NOT NULL DEFAULT 'lesson',
  ADD COLUMN IF NOT EXISTS is_checkpoint BOOLEAN NOT NULL DEFAULT false;

INSERT INTO public.courses
  (id, title, subject, description, icon_name, primary_color_hex, secondary_color_hex, total_students_estimate, is_active)
VALUES
  (${sqlString(courseId)}, ${sqlString(manifest.course.title)}, 'physics', ${sqlString(manifest.course.description)}, 'atom', ${sqlString(manifest.course.primaryColor)}, ${sqlString(manifest.course.secondaryColor)}, 0, true)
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

${[...lessonRows, ...assessmentLessonRows]
  .map(
    (row) => `INSERT INTO public.lessons
  (id, course_id, skill_id, title, summary, estimated_minutes, steps, reinforcement_exercise, physics_content, is_published, is_archived)
VALUES
${row}
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary,
  estimated_minutes = EXCLUDED.estimated_minutes, steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  physics_content = EXCLUDED.physics_content, is_published = true, is_archived = false, updated_at = now()
WHERE public.lessons.course_id = ${sqlString(courseId)};`,
  )
  .join('\n\n')}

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
  required_score = 80, estimated_minutes = EXCLUDED.estimated_minutes,
  target_lesson_id = EXCLUDED.target_lesson_id, order_index = EXCLUDED.order_index, is_active = true
WHERE public.roadmap_nodes.course_id = ${sqlString(courseId)};

INSERT INTO public.questions
  (id, course_id, skill_id, text, options, correct_index, difficulty, explanation, is_placement)
VALUES
${placementRows.join(',\n')}
ON CONFLICT (id) DO UPDATE SET skill_id = EXCLUDED.skill_id, text = EXCLUDED.text,
  options = EXCLUDED.options, correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty, explanation = EXCLUDED.explanation, is_placement = true
WHERE public.questions.course_id = ${sqlString(courseId)};

-- Non-destructively archive/deactivate any legacy sample physics rows not in the canonical manifest while preserving all learner progress & attempt foreign keys.
UPDATE public.lessons
SET is_published = false, is_archived = true, updated_at = now()
WHERE course_id = ${sqlString(courseId)}
  AND id NOT IN (${canonicalLessonIds.map(sqlString).join(', ')});

UPDATE public.roadmap_nodes
SET is_active = false
WHERE course_id = ${sqlString(courseId)}
  AND id NOT IN (${canonicalNodeIds.map(sqlString).join(', ')});

UPDATE public.questions
SET is_placement = false
WHERE course_id = ${sqlString(courseId)}
  AND is_placement = true
  AND id NOT IN (${canonicalPlacementIds.map(sqlString).join(', ')});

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
        'explanation_ru', 'explanations', 'explanationsRu', 'explanations_ru',
        'mistakeFeedbackByOption', 'mistake_feedback_by_option', 'provenance')),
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
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.computer_content) END AS computer_content,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.physics_content) END AS physics_content
FROM public.lessons l
CROSS JOIN LATERAL (SELECT l.course_id = 'course_math_01' AND NOT public.can_open_math_lesson(l.id) AS is_locked OFFSET 0) gate
WHERE l.is_published AND NOT l.is_archived;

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
  ELSIF p_course_id IN ('course_computer_literacy_01', 'course_physics_01') THEN
    SELECT lesson.course_id, lesson.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(lesson.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons lesson WHERE lesson.id = p_lesson_id
      AND lesson.course_id = p_course_id AND lesson.is_published AND NOT lesson.is_archived;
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
    code: `PHYS-${String(index + 1).padStart(2, '0')}`,
    description: moduleData.description,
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

await writeFile(
  path.join(root, 'supabase/migrations/20261212000100_physics_education_system.sql'),
  migration,
  'utf8',
);

console.log(
  `Fizika tizimi tayyor: ${modules.length} modul, ${allLessons.length} ta dars, ${usedSimKinds.size} ta virtual laboratoriya, ${flashcardIds.size} ta flashcard, ${moduleAssessments.length} ta modul sinovi, 1 ta A+ Mock Imtihon, ${placementQuestions.length} ta diagnostika savoli (jami ${questionIds.size} ta noyob savol).`,
);
