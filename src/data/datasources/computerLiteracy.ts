import curriculum from '../../../content/computer-literacy/published.json';
import type { ComputerLessonContent, Lesson } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { Question } from '@/domain/entities/Question';

interface AuthoredQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanations: string[];
  explanationsRu?: string[];
}

interface AuthoredLesson {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number;
  objectives: string[];
  introduction: string;
  explanation: string[];
  terms: ComputerLessonContent['terms'];
  demonstration: { action: string; detail: string; en: string; ru: string }[];
  visual: NonNullable<Lesson['steps'][number]['computerVisual']>;
  activity: NonNullable<Lesson['steps'][number]['computerActivity']>;
  examples: string[];
  assignment: ComputerLessonContent['assignment'];
  quiz: AuthoredQuestion[];
  summary: string[];
  commonMistakes: string[];
  reminder: string;
  sources: string[];
  prerequisites: string[];
}

interface AuthoredModule {
  id: string;
  title: string;
  description: string;
  assessment: AuthoredAssessment;
  lessons: AuthoredLesson[];
}

interface AuthoredAssessment {
  id: string;
  kind: 'unit_checkpoint' | 'level_assessment';
  title: string;
  description: string;
  requiredScore: number;
  estimatedMinutes: number;
  questions: AuthoredQuestion[];
}

interface ComputerCurriculum {
  course: {
    id: string;
    title: string;
    description: string;
    iconName: string;
    primaryColor: string;
    secondaryColor: string;
    starterLessonId: string;
    foundationLessonIds: string[];
  };
  modules: AuthoredModule[];
  finalAssessment: AuthoredAssessment;
}

const authored = curriculum as unknown as ComputerCurriculum;

const questionFrom = (lessonId: string, skillId: string, authoredQuestion: AuthoredQuestion): Question => ({
  id: authoredQuestion.id,
  courseId: authored.course.id,
  skillId,
  text: authoredQuestion.prompt,
  options: authoredQuestion.options,
  correctIndex: authoredQuestion.correctIndex,
  difficulty: 'easy',
  explanation: authoredQuestion.explanations[authoredQuestion.correctIndex],
  ...(authoredQuestion.explanationsRu?.[authoredQuestion.correctIndex]
    ? { explanationRu: authoredQuestion.explanationsRu[authoredQuestion.correctIndex] }
    : {}),
  mistakeFeedbackByOption: Object.fromEntries(authoredQuestion.options.flatMap((option, index) => {
    if (index === authoredQuestion.correctIndex) return [];
    return [[option, {
      uz: authoredQuestion.explanations[index],
      ru: authoredQuestion.explanationsRu?.[index] ?? authoredQuestion.explanations[index],
    }]];
  })),
  topic: lessonId,
});

export const COMPUTER_LITERACY_COURSE = authored.course;
const teachingLessons: Record<string, Lesson> = Object.fromEntries(
  authored.modules.flatMap((module, moduleIndex) => module.lessons.map((lesson) => {
    const skillId = `skill_computer_${String(moduleIndex).padStart(2, '0')}`;
    let stepNumber = 1;
    const makeStep = (
      type: Lesson['steps'][number]['type'],
      title: string,
      content: string,
      extra: Partial<Lesson['steps'][number]> = {},
    ) => ({
      id: `${lesson.id}_step_${String(stepNumber).padStart(2, '0')}`,
      stepNumber: stepNumber++, type, title, content, ...extra,
    } as Lesson['steps'][number]);

    const quiz = lesson.quiz.map((question) => questionFrom(lesson.id, skillId, question));
    const computerContent: ComputerLessonContent = {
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
    return [lesson.id, {
      id: lesson.id,
      courseId: authored.course.id,
      skillId,
      moduleId: module.id,
      prerequisites: lesson.prerequisites,
      title: lesson.title,
      estimatedMinutes: lesson.estimatedMinutes,
      summary: lesson.description,
      steps: [
        makeStep('concept', 'Kirish va maqsad', lesson.introduction, { highlightNotes: lesson.objectives }),
        ...lesson.explanation.map((paragraph, index) => makeStep('concept', `Asosiy tushuncha ${index + 1}`, paragraph)),
        makeStep('concept', 'Muhim atamalar', 'Har bir yangi so‘zni o‘zingiz biladigan buyum yoki vazifa bilan bog‘lang.', {
          highlightNotes: lesson.terms.map((term) => `${term.term}: ${term.meaning} · EN: ${term.en} · RU: ${term.ru}`),
        }),
        makeStep('visual_example', 'Birga bajaramiz', 'Qadamlarni sekin bajaring. Tugma nomlari inglizcha va ruscha Windows’da boshqacha ko‘rinishi mumkin.', {
          highlightNotes: lesson.demonstration.map((step, index) => `${index + 1}. ${step.action}: ${step.detail} · ${step.en} · ${step.ru}`),
        }),
        makeStep('visual_example', lesson.visual.title, lesson.visual.caption, { computerVisual: lesson.visual }),
        makeStep('visual_example', 'Amaliy simulyatsiya', lesson.activity.goal, { computerActivity: lesson.activity }),
        ...quiz.map((question) => makeStep('interactive_question', 'Bilimingizni tekshiring', 'Javobni tanlang. Xato javobdan keyin izohni o‘qib, qayta urinib ko‘ring.', { interactiveQuestion: question })),
        makeStep('visual_example', 'Amaliy topshiriq', lesson.assignment.instructions.join('\n'), { highlightNotes: lesson.assignment.criteria }),
        makeStep('concept', 'Xulosa va keyingi qadam', [...lesson.summary, `Ko‘p uchraydigan xato: ${lesson.commonMistakes.join(' ')}`, `Eslatma: ${lesson.reminder}`].join('\n'), { highlightNotes: lesson.examples }),
      ],
      reinforcementExercise: quiz[0],
      computerContent,
    } as Lesson];
  })),
);

function assessmentLesson(
  assessment: AuthoredAssessment,
  moduleId: string,
  moduleTitle: string,
  skillId: string,
): Lesson {
  let stepNumber = 1;
  const makeStep = (type: Lesson['steps'][number]['type'], title: string, content: string, extra: Partial<Lesson['steps'][number]> = {}) => ({
    id: `${assessment.id}_step_${String(stepNumber).padStart(2, '0')}`,
    stepNumber: stepNumber++, type, title, content, ...extra,
  } as Lesson['steps'][number]);
  const quiz = assessment.questions.map((question) => questionFrom(assessment.id, skillId, question));
  const computerContent: ComputerLessonContent = {
    moduleId,
    moduleTitle,
    description: assessment.description,
    objectives: [assessment.description],
    terms: [],
    examples: [],
    assignment: { instructions: [], criteria: [] },
    summary: [`O‘tish chegarasi: ${assessment.requiredScore}%.`],
    commonMistakes: [],
    reminder: 'Natijangiz yetarli bo‘lmasa, javob izohlarini ko‘rib, qayta urinib ko‘ring.',
    sources: [],
  };
  return {
    id: assessment.id === 'assessment_computer_final'
      ? 'lesson_computer_11_01'
      : `lesson_computer_${moduleId.slice(-2)}_99`,
    courseId: authored.course.id,
    skillId,
    moduleId,
    prerequisites: [],
    title: assessment.title,
    estimatedMinutes: assessment.estimatedMinutes,
    summary: assessment.description,
    steps: [
      makeStep('concept', 'Baholash maqsadi', `${assessment.description} Barcha savollarga javob bering; kamida ${assessment.requiredScore}% to‘g‘ri javob kerak.`),
      ...quiz.map((question) => makeStep('interactive_question', 'Amaliy baholash', 'Vaziyatni o‘qing, eng xavfsiz va to‘g‘ri amalni tanlang. Xato javob izohini o‘qib, qayta urinishingiz mumkin.', { interactiveQuestion: question })),
      makeStep('concept', 'Baholash yakuni', 'Natijani ko‘rib chiqing. O‘tish chegarasiga yetmasangiz, modul darslarini takrorlab, baholashni qayta topshiring.'),
    ],
    reinforcementExercise: quiz[0],
    computerContent,
  };
}

export const COMPUTER_LITERACY_ASSESSMENTS: Lesson[] = authored.modules.map((module, moduleIndex) => assessmentLesson(
  module.assessment,
  module.id,
  module.title,
  `skill_computer_${String(moduleIndex).padStart(2, '0')}`,
));

export const COMPUTER_LITERACY_FINAL_ASSESSMENT: Lesson = assessmentLesson(
  authored.finalAssessment,
  'computer_m10',
  authored.modules[10].title,
  'skill_computer_10',
);

export const COMPUTER_LITERACY_LESSONS: Record<string, Lesson> = {
  ...teachingLessons,
  ...Object.fromEntries(COMPUTER_LITERACY_ASSESSMENTS.map((lesson) => [lesson.id, lesson])),
  [COMPUTER_LITERACY_FINAL_ASSESSMENT.id]: COMPUTER_LITERACY_FINAL_ASSESSMENT,
};

const nodeIdForLesson = (moduleIndex: number, lessonIndex: number) =>
  `node_computer_${String(moduleIndex).padStart(2, '0')}_${String(lessonIndex + 1).padStart(2, '0')}`;

const computerRoadmapNodes: LearningPathNode[] = [];
let previousComputerNodeId: string | undefined;
let computerNodeOrder = 10;
for (const [moduleIndex, module] of authored.modules.entries()) {
  for (const [lessonIndex, lesson] of module.lessons.entries()) {
    const skillId = `skill_computer_${String(moduleIndex).padStart(2, '0')}`;
    const id = nodeIdForLesson(moduleIndex, lessonIndex);
    computerRoadmapNodes.push({
      id,
      courseId: authored.course.id,
      skillId,
      moduleId: module.id,
      moduleTitle: module.title,
      title: lesson.title,
      description: lesson.description,
      canDoObjective: lesson.objectives.join(' '),
      prerequisites: previousComputerNodeId ? [previousComputerNodeId] : [],
      requiredScore: 80,
      status: 'locked' as const,
      isReinforcement: false,
      targetLessonId: lesson.id,
      estimatedMinutes: lesson.estimatedMinutes,
      order: computerNodeOrder,
    });
    previousComputerNodeId = id;
    computerNodeOrder += 10;
  }
  const assessment = COMPUTER_LITERACY_ASSESSMENTS[moduleIndex];
  const assessmentDefinition = module.assessment;
  const checkpointId = `node_computer_${String(moduleIndex).padStart(2, '0')}_checkpoint`;
  computerRoadmapNodes.push({
    id: checkpointId,
    courseId: authored.course.id,
    skillId: `skill_computer_${String(moduleIndex).padStart(2, '0')}`,
    moduleId: module.id,
    moduleTitle: module.title,
    nodeKind: 'unit_checkpoint',
    isCheckpoint: true,
    title: assessment.title,
    description: assessmentDefinition.description,
    canDoObjective: `Modul ko‘nikmalarini baholashda kamida ${assessmentDefinition.requiredScore}% to‘playdi.`,
    prerequisites: previousComputerNodeId ? [previousComputerNodeId] : [],
    requiredScore: assessmentDefinition.requiredScore,
    status: 'locked',
    isReinforcement: false,
    targetLessonId: assessment.id,
    estimatedMinutes: assessment.estimatedMinutes,
    order: computerNodeOrder,
  });
  previousComputerNodeId = checkpointId;
  computerNodeOrder += 10;
}

computerRoadmapNodes.push({
  id: 'node_computer_final_assessment',
  courseId: authored.course.id,
  skillId: 'skill_computer_10',
  moduleId: 'computer_m10',
  moduleTitle: 'Yakuniy baholash',
  nodeKind: 'level_assessment',
  isCheckpoint: true,
  title: authored.finalAssessment.title,
  description: authored.finalAssessment.description,
  canDoObjective: `Kurs bo‘yicha yakuniy baholashda kamida ${authored.finalAssessment.requiredScore}% to‘playdi.`,
  prerequisites: previousComputerNodeId ? [previousComputerNodeId] : [],
  requiredScore: authored.finalAssessment.requiredScore,
  status: 'locked',
  isReinforcement: false,
  targetLessonId: COMPUTER_LITERACY_FINAL_ASSESSMENT.id,
  estimatedMinutes: authored.finalAssessment.estimatedMinutes,
  order: computerNodeOrder,
});

export const COMPUTER_LITERACY_ROADMAP: LearningPathNode[] = computerRoadmapNodes;

export const COMPUTER_LITERACY_SKILLS = authored.modules.map((module, index) => ({
  id: `skill_computer_${String(index).padStart(2, '0')}`,
  courseId: authored.course.id,
  name: module.title,
  code: `COMP-${String(index).padStart(2, '0')}`,
  description: module.description,
  order: index + 1,
  iconName: 'Computer',
}));
