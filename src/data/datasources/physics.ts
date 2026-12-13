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
  options: string[];
  correctIndex: number;
  explanations: string[];
  explanationsRu?: string[];
}

interface AuthoredPhysicsLesson {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number;
  prerequisites: string[];
  nextLessonId: string | null;
  priorKnowledge: string[];
  objectives: string[];
  phenomenon: string;
  explanation: string[];
  lawOriginAndLimits: string;
  terms: PhysicsLessonContent['terms'];
  formula: {
    latex: string;
    description: string;
    variables: { symbol: string; meaning: string }[];
  };
  workedExamples: PhysicsWorkedExample[];
  visual: PhysicsVisual;
  lab: PhysicsLabConfig;
  graphAnalysis: string;
  practicalActivity: PhysicsPracticalActivity;
  commonMistakes: string[];
  flashcards: LessonFlashcard[];
  quiz: AuthoredPhysicsQuestion[];
  reinforcement: AuthoredPhysicsQuestion;
  summary: string[];
  nextStepBridge: string;
}

interface AuthoredPhysicsAssessment {
  id: string;
  kind: 'unit_checkpoint' | 'level_assessment';
  title: string;
  description: string;
  requiredScore: number;
  estimatedMinutes: number;
  questions: AuthoredPhysicsQuestion[];
}

interface AuthoredPhysicsModule {
  id: string;
  title: string;
  description: string;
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
    options: q.options,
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
        estimatedMinutes: lesson.estimatedMinutes,
        summary: lesson.description,
        steps: [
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
              (t) =>
                `${t.term}${t.symbol ? ` (${t.symbol})` : ''}${t.siUnit ? ` [${t.siUnit}]` : ''}: ${t.meaning} · EN: ${t.en} · RU: ${t.ru}`,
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
            `10. Mustahkamlash mashqlari — amaliy mashq (${PHYSICS_TIER_LABELS[reinforcementExercise.physicsTier ?? 'beginner'].uz})`,
            'Asosiy fizik qonun va SI birliklarini qo‘llab mustahkamlash mashqini yeching. Javobdan keyin to‘liq yechim izohini tahlil qiling.',
            {
              masteryCheckpoint: 'retrieval',
              interactiveQuestion: reinforcementExercise,
            },
          ),
          makeStep(
            'flashcard',
            '11. Flashcardlar — faol xotira mashqi',
            'Kartochkalarni aylantirib asosiy fizik qonunlar, formulalar va birliklarni eslab qoling.',
            { flashcards: lesson.flashcards },
          ),
          ...quiz.map((question, qIndex) =>
            makeStep(
              'interactive_question',
              `${12 + qIndex}. Bilim tekshiruvi (${PHYSICS_TIER_LABELS[question.physicsTier ?? 'beginner'].uz})`,
              'Masalani SI birliklarida tahlil qilib to‘g‘ri javobni belgilang. Har bir javobdan keyin fizik yechim izohini ko‘rib chiqing.',
              {
                masteryCheckpoint: qIndex >= 3 ? 'application' : 'retrieval',
                interactiveQuestion: question,
              },
            ),
          ),
          makeStep(
            'concept',
            '17. Yakuniy xulosa va keyingi qadam',
            `${lesson.summary.join('\n\n')}\n\nKeyingi qadam: ${lesson.nextStepBridge}`,
            { highlightNotes: lesson.objectives },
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
      expectedOutcome: `Kamida ${assessment.requiredScore}% to‘g‘ri natija.`,
    },
    commonMistakes: [],
    summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`],
    nextStepBridge: 'Xato qilingan mavzularni virtual laboratoriya va flashcardlarda mustahkamlang.',
  };

  return {
    id: lessonId,
    courseId: authored.course.id,
    skillId,
    moduleId,
    prerequisites: [],
    title: assessment.title,
    estimatedMinutes: assessment.estimatedMinutes,
    summary: assessment.description,
    steps: [
      makeStep(
        'concept',
        'Sinov yo‘riqnomasi va Milliy sertifikat mezonlari',
        `${assessment.description}\n\nStandart doimiylar (agar savolda boshqacha aytilmagan bo‘lsa): g = 10 m/s², c = 3·10⁸ m/s, R = 8,31 J/(mol·K). Muvaffaqiyatli o‘tish uchun kamida ${assessment.requiredScore}% savolga to‘g‘ri javob bering.`,
      ),
      ...quiz.map((question, idx) =>
        makeStep(
          'interactive_question',
          `${idx + 1}-savol (${PHYSICS_TIER_LABELS[question.physicsTier ?? 'national_certificate'].uz})`,
          'Shartni va o‘lchov birliklarini tekshirib javobni tanlang.',
          {
            masteryCheckpoint: 'application',
            interactiveQuestion: question,
          },
        ),
      ),
      makeStep(
        'concept',
        'Sinov yakuni va xatolar tahlili',
        'Barcha javob izohlarini ko‘zdan kechiring. Agar natija 80% dan past bo‘lsa, tegishli dars va virtual laboratoriyani qayta ishlab sinovni qayta topshiring.',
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
      title: lesson.title,
      description: lesson.description,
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
    nodeKind: 'unit_checkpoint',
    isCheckpoint: true,
    title: assessmentLesson.title,
    description: assessmentDef.description,
    canDoObjective: `Modul nazorat sinovida kamida ${assessmentDef.requiredScore}% natija ko‘rsatadi.`,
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
  nodeKind: 'level_assessment',
  isCheckpoint: true,
  title: authored.finalAssessment.title,
  description: authored.finalAssessment.description,
  canDoObjective: `Yakuniy Milliy sertifikat A+ mock sinovida kamida ${authored.finalAssessment.requiredScore}% natija ko‘rsatadi.`,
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
