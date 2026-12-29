import curriculum from '../../../content/physics/published.json';
import type {
  Lesson,
  LessonFlashcard,
  PhysicsLabConfig,
  PhysicsLessonContent,
  PhysicsPracticalActivity,
  PhysicsVisual,
  PhysicsWorkedExample,
} from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { PhysicsAssessmentTier, Question } from '@/domain/entities/Question';

interface AuthoredPhysicsQuestion {
  id: string;
  skillId?: string;
  skillDomain?: string;
  tier: PhysicsAssessmentTier;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  promptRu?: string;
  options: string[];
  optionsRu?: string[];
  correctIndex: number;
  explanations: string[];
  explanationsRu?: string[];
}

interface AuthoredPhysicsLesson {
  id: string;
  translationSource?: 'ai' | 'human';
  title: string;
  titleRu?: string;
  description: string;
  descriptionRu?: string;
  estimatedMinutes: number;
  prerequisites: string[];
  nextLessonId: string | null;
  priorKnowledge: string[];
  priorKnowledgeRu?: string[];
  objectives: string[];
  objectivesRu?: string[];
  phenomenon: string;
  phenomenonRu?: string;
  explanation: string[];
  explanationRu?: string[];
  lawOriginAndLimits: string;
  lawOriginAndLimitsRu?: string;
  terms: Array<PhysicsLessonContent['terms'][number] & { meaningRu?: string }>;
  formula: {
    latex: string;
    description: string;
    descriptionRu?: string;
    variables: { symbol: string; meaning: string; meaningRu?: string }[];
  };
  workedExamples: Array<
    PhysicsWorkedExample & {
      titleRu?: string;
      problemRu?: string;
      givenRu?: string;
      solutionStepsRu?: string[];
      answerRu?: string;
    }
  >;
  visual: PhysicsVisual & { titleRu?: string; captionRu?: string };
  lab: PhysicsLabConfig & { titleRu?: string; goalRu?: string };
  graphAnalysis: string;
  graphAnalysisRu?: string;
  practicalActivity: PhysicsPracticalActivity & {
    titleRu?: string;
    goalRu?: string;
    safetyRulesRu?: string[];
    stepsRu?: string[];
    expectedOutcomeRu?: string;
  };
  commonMistakes: string[];
  commonMistakesRu?: string[];
  flashcards: LessonFlashcard[];
  quiz: AuthoredPhysicsQuestion[];
  reinforcement: AuthoredPhysicsQuestion;
  summary: string[];
  summaryRu?: string[];
  nextStepBridge: string;
  nextStepBridgeRu?: string;
}

interface AuthoredPhysicsAssessment {
  id: string;
  kind: 'unit_checkpoint' | 'level_assessment';
  translationSource?: 'ai' | 'human';
  title: string;
  titleRu?: string;
  description: string;
  descriptionRu?: string;
  requiredScore: number;
  estimatedMinutes: number;
  questions: AuthoredPhysicsQuestion[];
}

interface AuthoredPhysicsModule {
  id: string;
  title: string;
  titleRu?: string;
  description: string;
  descriptionRu?: string;
  assessment: AuthoredPhysicsAssessment;
  lessons: AuthoredPhysicsLesson[];
}

interface PhysicsCurriculum {
  course: {
    id: string;
    title: string;
    titleRu?: string;
    description: string;
    descriptionRu?: string;
    iconName: string;
    primaryColor: string;
    secondaryColor: string;
    starterLessonId: string;
    foundationLessonIds: string[];
  };
  methodology: string;
  modules: AuthoredPhysicsModule[];
  finalAssessment: AuthoredPhysicsAssessment;
  placementQuestions: AuthoredPhysicsQuestion[];
}

const authored = curriculum as unknown as PhysicsCurriculum;

import { PHYSICS_TIER_LABELS } from './physicsCatalog';
export { PHYSICS_TIER_LABELS };

function questionFrom(
  topicId: string,
  skillId: string,
  q: AuthoredPhysicsQuestion,
  fallbackSkillDomain?: string,
): Question {
  const skillDomain = q.skillDomain ?? fallbackSkillDomain;
  return {
    id: q.id,
    courseId: authored.course.id,
    skillId,
    ...(skillDomain ? { skillDomain } : {}),
    text: q.prompt,
    ...(q.promptRu ? { textRu: q.promptRu } : {}),
    options: q.options,
    ...(q.optionsRu && q.optionsRu.length === q.options.length ? { optionsRu: q.optionsRu } : {}),
    correctIndex: q.correctIndex,
    difficulty: q.difficulty,
    physicsTier: q.tier,
    explanation: q.explanations[q.correctIndex],
    ...(q.explanationsRu?.[q.correctIndex] ? { explanationRu: q.explanationsRu[q.correctIndex] } : {}),
    mistakeFeedbackByOption: Object.fromEntries(
      q.options.flatMap((option, index) => {
        if (index === q.correctIndex) return [];
        return [
          [
            option,
            {
              uz: q.explanations[index],
              ru: q.explanationsRu?.[index] ?? q.explanations[index],
            },
          ],
        ];
      }),
    ),
    topic: topicId,
  };
}

const teachingLessons: Record<string, Lesson> = Object.fromEntries(
  authored.modules.flatMap((moduleData, moduleIndex) => {
    const skillId = `skill_phys_${String(moduleIndex + 1).padStart(2, '0')}`;
    return moduleData.lessons.map((lesson) => {
      let stepNumber = 1;
      const makeStep = (
        type: Lesson['steps'][number]['type'],
        title: string,
        content: string,
        extra: Partial<Lesson['steps'][number]> = {},
      ): Lesson['steps'][number] => ({
        id: `${lesson.id}_step_${String(stepNumber).padStart(2, '0')}`,
        stepNumber: stepNumber++,
        type,
        title,
        content,
        ...extra,
      });

      const quiz = lesson.quiz.map((q) => questionFrom(lesson.id, skillId, q, moduleData.id));
      const reinforcementExercise = questionFrom(lesson.id, skillId, lesson.reinforcement, moduleData.id);

      const workedText = lesson.workedExamples
        .map(
          (we) =>
            `${we.title}\nShart: ${we.problem}\nBerilgan: ${we.given}\n${we.solutionSteps
              .map((s, idx) => `${idx + 1}) ${s}`)
              .join('\n')}\nJavob: ${we.resultText ?? we.answer}`,
        )
        .join('\n\n');

      const workedTextRu = lesson.workedExamples
        .map(
          (we) =>
            `${we.titleRu ?? we.title}\nУсловие: ${we.problemRu ?? we.problem}\nДано: ${we.givenRu ?? we.given}\n${(we.solutionStepsRu ?? we.solutionSteps)
              .map((s, idx) => `${idx + 1}) ${s}`)
              .join('\n')}\nОтвет: ${we.answerRu ?? we.resultText ?? we.answer}`,
        )
        .join('\n\n');

      // Note: provenance is intentionally omitted from physicsContent so external bibliography is never rendered in learner UI.
      const physicsContent: PhysicsLessonContent = {
        moduleId: moduleData.id,
        moduleTitle: moduleData.title,
        description: lesson.description,
        priorKnowledge: lesson.priorKnowledge,
        objectives: lesson.objectives,
        phenomenon: lesson.phenomenon,
        terms: lesson.terms,
        workedExamples: lesson.workedExamples.map((we) => ({
          ...we,
          answer: we.resultText ?? we.answer,
          resultText: we.resultText ?? we.answer,
        })),
        practicalActivity: lesson.practicalActivity,
        commonMistakes: lesson.commonMistakes,
        summary: lesson.summary,
        nextStepBridge: lesson.nextStepBridge,
      };

      const mappedLesson: Lesson = {
        id: lesson.id,
        courseId: authored.course.id,
        skillId,
        moduleId: moduleData.id,
        prerequisites: lesson.prerequisites,
        title: lesson.title,
        ...(lesson.titleRu ? { titleRu: lesson.titleRu } : {}),
        estimatedMinutes: lesson.estimatedMinutes,
        summary: lesson.description,
        ...(lesson.descriptionRu ? { summaryRu: lesson.descriptionRu } : {}),
        translationSource: lesson.translationSource ?? 'ai',
        steps: [
          makeStep('concept', '1. Fizik hodisa va dars maqsadi', lesson.phenomenon, {
            titleRu: '1. Физическое явление и цель урока',
            subtitle: `Tayanch bilimlar: ${lesson.priorKnowledge.join(' · ')}`,
            subtitleRu: `Опорные знания: ${(lesson.priorKnowledgeRu ?? lesson.priorKnowledge).join(' · ')}`,
            ...(lesson.phenomenonRu ? { contentRu: lesson.phenomenonRu } : {}),
            highlightNotes: lesson.objectives,
            ...(lesson.objectivesRu ? { highlightNotesRu: lesson.objectivesRu } : {}),
          }),
          makeStep('visual_example', `2. Fizik model: ${lesson.visual.title}`, lesson.visual.caption, {
            titleRu: `2. Физическая модель: ${lesson.visual.titleRu ?? lesson.visual.title}`,
            ...(lesson.visual.captionRu ? { contentRu: lesson.visual.captionRu } : {}),
            physicsVisual: lesson.visual,
          }),
          makeStep('concept', '3. Sodda va çuqur ilmiy tuşuntiriş', lesson.explanation.join('\n\n'), {
            titleRu: '3. Понятное и глубокое научное объяснение',
            ...(lesson.explanationRu ? { contentRu: lesson.explanationRu.join('\n\n') } : {}),
          }),
          makeStep('concept', '4. Qonunning kelib çiqişi, çegarasi va atamalar', lesson.lawOriginAndLimits, {
            titleRu: '4. Происхождение закона, границы применимости и термины',
            ...(lesson.lawOriginAndLimitsRu ? { contentRu: lesson.lawOriginAndLimitsRu } : {}),
            highlightNotes: lesson.terms.map(
              (t) =>
                `${t.term}${t.symbol ? ` (${t.symbol})` : ''}${t.siUnit ? ` [${t.siUnit}]` : ''}: ${t.meaning} · EN: ${t.en} · RU: ${t.ru}`,
            ),
            highlightNotesRu: lesson.terms.map(
              (t) =>
                `${t.ru}${t.symbol ? ` (${t.symbol})` : ''}${t.siUnit ? ` [${t.siUnit}]` : ''}: ${t.meaningRu ?? t.meaning} · EN: ${t.en}`,
            ),
          }),
          makeStep('formula', '5. Formulalar, kattaliklar va SI birliklari', lesson.formula.description, {
            titleRu: '5. Формулы, величины и единицы СИ',
            ...(lesson.formula.descriptionRu ? { contentRu: lesson.formula.descriptionRu } : {}),
            formulaData: lesson.formula,
          }),
          makeStep('concept', '6. Bosqiçma-bosqiç yeçilgan masalalar', workedText, {
            titleRu: '6. Пошаговые примеры решений',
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
            `${lesson.graphAnalysis}\n\nAmaliy örganiş — ${lesson.practicalActivity.title}: ${lesson.practicalActivity.goal}`,
            {
              titleRu: '8. Графический анализ и практическое исследование',
              contentRu: `${lesson.graphAnalysisRu ?? lesson.graphAnalysis}\n\nПрактика — ${lesson.practicalActivity.titleRu ?? lesson.practicalActivity.title}: ${lesson.practicalActivity.goalRu ?? lesson.practicalActivity.goal}`,
              highlightNotes: [
                ...lesson.practicalActivity.safetyRules.map((r) => `Xavfsizlik: ${r}`),
                ...lesson.practicalActivity.steps,
                `Kutilayotgan natija: ${lesson.practicalActivity.expectedOutcome}`,
              ],
              highlightNotesRu: [
                ...(lesson.practicalActivity.safetyRulesRu ?? lesson.practicalActivity.safetyRules).map(
                  (r) => `Безопасность: ${r}`,
                ),
                ...(lesson.practicalActivity.stepsRu ?? lesson.practicalActivity.steps),
                `Ожидаемый результат: ${lesson.practicalActivity.expectedOutcomeRu ?? lesson.practicalActivity.expectedOutcome}`,
              ],
            },
          ),
          makeStep(
            'concept',
            '9. Tipik xatolar va notöğri tasavvurlar',
            'Masalalar yeçiş va Milliy sertifikat sinovlarida öquvçilar eng köp yöl qöyadigan xatolarni diqqat bilan körib çiqing:',
            {
              titleRu: '9. Типичные ошибки и заблуждения',
              contentRu:
                'Внимательно разберите ошибки, которые чаще всего встречаются при решении задач и на экзаменах:',
              highlightNotes: lesson.commonMistakes,
              ...(lesson.commonMistakesRu ? { highlightNotesRu: lesson.commonMistakesRu } : {}),
            },
          ),
          makeStep(
            'interactive_question',
            `10. Mustahkamlaş maşqlari — amaliy maşq (${PHYSICS_TIER_LABELS[reinforcementExercise.physicsTier ?? 'beginner'].uz})`,
            'Asosiy fizik qonun va SI birliklarini qöllab mustahkamlaş maşqini yeçing. Javobdan keyin töliq yeçim izohini tahlil qiling.',
            {
              titleRu: `10. Закрепление — практическая задача (${PHYSICS_TIER_LABELS[reinforcementExercise.physicsTier ?? 'beginner'].ru})`,
              contentRu:
                'Решите задачу на закрепление, применяя физический закон и единицы СИ. После ответа разберите пояснение.',
              masteryCheckpoint: 'retrieval',
              interactiveQuestion: reinforcementExercise,
            },
          ),
          makeStep(
            'flashcard',
            '11. Flashcardlar — faol xotira maşqi',
            'Kartoçkalarni aylantirib asosiy fizik qonunlar, formulalar va birliklarni eslab qoling.',
            {
              titleRu: '11. Карточки — активное повторение',
              contentRu: 'Переворачивайте карточки, чтобы запомнить основные законы, формулы и единицы СИ.',
              flashcards: lesson.flashcards,
            },
          ),
          ...quiz.map((question, qIndex) =>
            makeStep(
              'interactive_question',
              `${12 + qIndex}. Bilim tekşiruvi (${PHYSICS_TIER_LABELS[question.physicsTier ?? 'beginner'].uz})`,
              'Masalani SI birliklarida tahlil qilib töğri javobni belgilang. Har bir javobdan keyin fizik yeçim izohini körib çiqing.',
              {
                titleRu: `${12 + qIndex}. Проверка знаний (${PHYSICS_TIER_LABELS[question.physicsTier ?? 'beginner'].ru})`,
                contentRu: 'Проанализируйте задачу в единицах СИ и выберите правильный ответ.',
                masteryCheckpoint: qIndex >= 3 ? 'application' : 'retrieval',
                interactiveQuestion: question,
              },
            ),
          ),
          makeStep(
            'concept',
            '17. Yakuniy xulosa va keyingi qadam',
            `${lesson.summary.join('\n\n')}\n\nKeyingi qadam: ${lesson.nextStepBridge}`,
            {
              titleRu: '17. Итог и следующий шаг',
              contentRu: `${(lesson.summaryRu ?? lesson.summary).join('\n\n')}\n\nСледующий шаг: ${lesson.nextStepBridgeRu ?? lesson.nextStepBridge}`,
              highlightNotes: lesson.objectives,
              ...(lesson.objectivesRu ? { highlightNotesRu: lesson.objectivesRu } : {}),
            },
          ),
        ],
        reinforcementExercise,
        physicsContent,
      };
      return [lesson.id, mappedLesson];
    });
  }),
);

function buildAssessmentLesson(
  assessment: AuthoredPhysicsAssessment,
  moduleId: string,
  moduleTitle: string,
  skillId: string,
): Lesson {
  let stepNumber = 1;
  const makeStep = (
    type: Lesson['steps'][number]['type'],
    title: string,
    content: string,
    extra: Partial<Lesson['steps'][number]> = {},
  ): Lesson['steps'][number] => ({
    id: `${assessment.id}_step_${String(stepNumber).padStart(2, '0')}`,
    stepNumber: stepNumber++,
    type,
    title,
    content,
    ...extra,
  });

  const fallbackDomain = assessment.id === 'assessment_phys_final' ? undefined : moduleId;
  const quiz = assessment.questions.map((q) => questionFrom(assessment.id, skillId, q, fallbackDomain));
  const lessonId =
    assessment.id === 'assessment_phys_final'
      ? 'lesson_phys_09_01'
      : `lesson_phys_${moduleId.slice(-2)}_99`;

  const physicsContent: PhysicsLessonContent = {
    moduleId,
    moduleTitle,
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
      expectedOutcome: `Kamida ${assessment.requiredScore}% töğri natija.`,
    },
    commonMistakes: [],
    summary: [`Ötiş çegarasi: ${assessment.requiredScore}%.`],
    nextStepBridge: 'Xato qilingan mavzularni virtual laboratoriya va flashcardlarda mustahkamlang.',
  };

  return {
    id: lessonId,
    courseId: authored.course.id,
    skillId,
    moduleId,
    prerequisites: [],
    title: assessment.title,
    ...(assessment.titleRu ? { titleRu: assessment.titleRu } : {}),
    estimatedMinutes: assessment.estimatedMinutes,
    summary: assessment.description,
    ...(assessment.descriptionRu ? { summaryRu: assessment.descriptionRu } : {}),
    translationSource: assessment.translationSource ?? 'ai',
    steps: [
      makeStep(
        'concept',
        'Sinov yöriqnomasi va Milliy sertifikat mezonlari',
        `${assessment.description}\n\nStandart doimiylar (agar savolda boşqaça aytilmagan bölsa): g = 10 m/s², c = 3·10⁸ m/s, R = 8,31 J/(mol·K). Muvaffaqiyatli ötiş uçun kamida ${assessment.requiredScore}% savolga töğri javob bering.`,
        {
          titleRu: 'Инструкция и критерии экзамена',
          contentRu: `${assessment.descriptionRu ?? assessment.description}\n\nСтандартные константы: g = 10 м/с², c = 3·10⁸ м/с, R = 8,31 Дж/(моль·К). Проходной порог: ${assessment.requiredScore}%.`,
        },
      ),
      ...quiz.map((question, idx) =>
        makeStep(
          'interactive_question',
          `${idx + 1}-savol (${PHYSICS_TIER_LABELS[question.physicsTier ?? 'national_certificate'].uz})`,
          'Şartni va ölçov birliklarini tekşirib javobni tanlang.',
          {
            titleRu: `Вопрос ${idx + 1} (${PHYSICS_TIER_LABELS[question.physicsTier ?? 'national_certificate'].ru})`,
            contentRu: 'Проверьте условие и единицы измерения, затем выберите правильный ответ.',
            masteryCheckpoint: 'application',
            interactiveQuestion: question,
          },
        ),
      ),
      makeStep(
        'concept',
        'Sinov yakuni va xatolar tahlili',
        'Barça javob izohlarini közdan keçiring. Agar natija 80% dan past bölsa, tegişli dars va virtual laboratoriyani qayta işlab sinovni qayta topşiring.',
        {
          titleRu: 'Итоги проверки и разбор ошибок',
          contentRu:
            'Просмотрите пояснения ко всем ответам. Если результат ниже 80%, повторите соответствующие уроки и виртуальные лаборатории.',
        },
      ),
    ],
    reinforcementExercise: quiz[0],
    physicsContent,
  };
}

export const PHYSICS_ASSESSMENTS: Lesson[] = authored.modules.map((moduleData, moduleIndex) =>
  buildAssessmentLesson(
    moduleData.assessment,
    moduleData.id,
    moduleData.title,
    `skill_phys_${String(moduleIndex + 1).padStart(2, '0')}`,
  ),
);

export const PHYSICS_FINAL_ASSESSMENT: Lesson = buildAssessmentLesson(
  authored.finalAssessment,
  'phys_m08',
  'Milliy Sertifikat A+ Mock Imtihoni',
  'skill_phys_08',
);

export const PHYSICS_LESSONS: Record<string, Lesson> = {
  ...teachingLessons,
  ...Object.fromEntries(PHYSICS_ASSESSMENTS.map((lesson) => [lesson.id, lesson])),
  [PHYSICS_FINAL_ASSESSMENT.id]: PHYSICS_FINAL_ASSESSMENT,
};

const physicsRoadmapNodes: LearningPathNode[] = [];
let previousPhysicsNodeId: string | undefined;
let physicsNodeOrder = 10;

for (const [moduleIndex, moduleData] of authored.modules.entries()) {
  const num = String(moduleIndex + 1).padStart(2, '0');
  const skillId = `skill_phys_${num}`;

  for (const [lessonIndex, lesson] of moduleData.lessons.entries()) {
    const id = `node_phys_${num}_${String(lessonIndex + 1).padStart(2, '0')}`;
    physicsRoadmapNodes.push({
      id,
      courseId: authored.course.id,
      skillId,
      moduleId: moduleData.id,
      moduleTitle: moduleData.title,
      ...(moduleData.titleRu ? { moduleTitleRu: moduleData.titleRu } : {}),
      title: lesson.title,
      ...(lesson.titleRu ? { titleRu: lesson.titleRu } : {}),
      description: lesson.description,
      ...(lesson.descriptionRu ? { descriptionRu: lesson.descriptionRu } : {}),
      canDoObjective: lesson.objectives.join(' '),
      prerequisites: previousPhysicsNodeId ? [previousPhysicsNodeId] : [],
      requiredScore: 80,
      status: 'locked',
      isReinforcement: false,
      targetLessonId: lesson.id,
      estimatedMinutes: lesson.estimatedMinutes,
      order: physicsNodeOrder,
    });
    previousPhysicsNodeId = id;
    physicsNodeOrder += 10;
  }

  const assessmentLesson = PHYSICS_ASSESSMENTS[moduleIndex];
  const assessmentDef = moduleData.assessment;
  const checkpointId = `node_phys_${num}_checkpoint`;
  physicsRoadmapNodes.push({
    id: checkpointId,
    courseId: authored.course.id,
    skillId,
    moduleId: moduleData.id,
    moduleTitle: moduleData.title,
    ...(moduleData.titleRu ? { moduleTitleRu: moduleData.titleRu } : {}),
    nodeKind: 'unit_checkpoint',
    isCheckpoint: true,
    title: assessmentLesson.title,
    ...(assessmentDef.titleRu ? { titleRu: assessmentDef.titleRu } : {}),
    description: assessmentDef.description,
    ...(assessmentDef.descriptionRu ? { descriptionRu: assessmentDef.descriptionRu } : {}),
    canDoObjective: `Modul nazorat sinovida kamida ${assessmentDef.requiredScore}% natija körsatadi.`,
    canDoObjectiveRu: `Набирает не менее ${assessmentDef.requiredScore}% на контрольной проверке модуля.`,
    prerequisites: previousPhysicsNodeId ? [previousPhysicsNodeId] : [],
    requiredScore: assessmentDef.requiredScore,
    status: 'locked',
    isReinforcement: false,
    targetLessonId: assessmentLesson.id,
    estimatedMinutes: assessmentLesson.estimatedMinutes,
    order: physicsNodeOrder,
  });
  previousPhysicsNodeId = checkpointId;
  physicsNodeOrder += 10;
}

physicsRoadmapNodes.push({
  id: 'node_phys_final_assessment',
  courseId: authored.course.id,
  skillId: 'skill_phys_08',
  moduleId: 'phys_m08',
  moduleTitle: 'Milliy Sertifikat A+ Mock Imtihoni',
  moduleTitleRu: 'Пробный экзамен Национального сертификата A+',
  nodeKind: 'level_assessment',
  isCheckpoint: true,
  title: authored.finalAssessment.title,
  ...(authored.finalAssessment.titleRu ? { titleRu: authored.finalAssessment.titleRu } : {}),
  description: authored.finalAssessment.description,
  ...(authored.finalAssessment.descriptionRu ? { descriptionRu: authored.finalAssessment.descriptionRu } : {}),
  canDoObjective: `Yakuniy Milliy sertifikat A+ mock sinovida kamida ${authored.finalAssessment.requiredScore}% natija körsatadi.`,
  canDoObjectiveRu: `Набирает не менее ${authored.finalAssessment.requiredScore}% на итоговом пробном экзамене Национального сертификата A+.`,
  prerequisites: previousPhysicsNodeId ? [previousPhysicsNodeId] : [],
  requiredScore: authored.finalAssessment.requiredScore,
  status: 'locked',
  isReinforcement: false,
  targetLessonId: PHYSICS_FINAL_ASSESSMENT.id,
  estimatedMinutes: authored.finalAssessment.estimatedMinutes,
  order: physicsNodeOrder,
});

export const PHYSICS_ROADMAP: LearningPathNode[] = physicsRoadmapNodes;

export { PHYSICS_PLACEMENT_QUESTIONS } from './physicsPlacement';
export { PHYSICS_ALL_FLASHCARD_ENTRIES } from './physicsFlashcards';
