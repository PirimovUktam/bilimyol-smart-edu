import curriculum from '../../../content/computer-literacy/published.json';
import type { ComputerLessonContent, Lesson } from '@/domain/entities/Lesson';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { Question } from '@/domain/entities/Question';

interface AuthoredQuestion {
  id: string;
  prompt: string;
  promptRu?: string;
  options: string[];
  optionsRu?: string[];
  correctIndex: number;
  explanations: string[];
  explanationsRu?: string[];
}

interface AuthoredLesson {
  id: string;
  translationSource?: 'ai' | 'human';
  title: string;
  titleRu?: string;
  description: string;
  descriptionRu?: string;
  estimatedMinutes: number;
  objectives: string[];
  objectivesRu?: string[];
  introduction: string;
  introductionRu?: string;
  explanation: string[];
  explanationRu?: string[];
  terms: Array<ComputerLessonContent['terms'][number] & { meaningRu?: string }>;
  demonstration: { action: string; actionRu?: string; detail: string; detailRu?: string; en: string; ru: string }[];
  visual: NonNullable<Lesson['steps'][number]['computerVisual']> & { titleRu?: string; captionRu?: string };
  activity: NonNullable<Lesson['steps'][number]['computerActivity']> & { goalRu?: string };
  examples: string[];
  examplesRu?: string[];
  assignment: ComputerLessonContent['assignment'] & { instructionsRu?: string[]; criteriaRu?: string[] };
  quiz: AuthoredQuestion[];
  summary: string[];
  summaryRu?: string[];
  commonMistakes: string[];
  commonMistakesRu?: string[];
  reminder: string;
  reminderRu?: string;
  sources: string[];
  prerequisites: string[];
}

interface AuthoredModule {
  id: string;
  title: string;
  titleRu?: string;
  description: string;
  descriptionRu?: string;
  assessment: AuthoredAssessment;
  lessons: AuthoredLesson[];
}

interface AuthoredAssessment {
  id: string;
  kind: 'unit_checkpoint' | 'level_assessment';
  translationSource?: 'ai' | 'human';
  title: string;
  titleRu?: string;
  description: string;
  descriptionRu?: string;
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
  ...(authoredQuestion.promptRu ? { textRu: authoredQuestion.promptRu } : {}),
  options: authoredQuestion.options,
  ...(authoredQuestion.optionsRu && authoredQuestion.optionsRu.length === authoredQuestion.options.length
    ? { optionsRu: authoredQuestion.optionsRu }
    : {}),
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
      ...(lesson.titleRu ? { titleRu: lesson.titleRu } : {}),
      estimatedMinutes: lesson.estimatedMinutes,
      summary: lesson.description,
      ...(lesson.descriptionRu ? { summaryRu: lesson.descriptionRu } : {}),
      translationSource: lesson.translationSource ?? 'ai',
      steps: [
        makeStep('concept', 'Kirish va maqsad', lesson.introduction, {
          titleRu: 'Введение и цель',
          ...(lesson.introductionRu ? { contentRu: lesson.introductionRu } : {}),
          highlightNotes: lesson.objectives,
          ...(lesson.objectivesRu ? { highlightNotesRu: lesson.objectivesRu } : {}),
        }),
        ...lesson.explanation.map((paragraph, index) =>
          makeStep('concept', `Asosiy tushuncha ${index + 1}`, paragraph, {
            titleRu: `Основная тема ${index + 1}`,
            ...(lesson.explanationRu?.[index] ? { contentRu: lesson.explanationRu[index] } : {}),
          }),
        ),
        makeStep('concept', 'Muhim atamalar', 'Har bir yangi so‘zni o‘zingiz biladigan buyum yoki vazifa bilan bog‘lang.', {
          titleRu: 'Важные термины',
          contentRu: 'Свяжите каждый новый термин со знакомым предметом или действием.',
          highlightNotes: lesson.terms.map((term) => `${term.term}: ${term.meaning} · EN: ${term.en} · RU: ${term.ru}`),
          highlightNotesRu: lesson.terms.map((term) => `${term.ru}: ${term.meaningRu ?? term.meaning} · EN: ${term.en}`),
        }),
        makeStep('visual_example', 'Birga bajaramiz', 'Qadamlarni sekin bajaring. Tugma nomlari inglizcha va ruscha Windows’da boshqacha ko‘rinishi mumkin.', {
          titleRu: 'Выполняем вместе',
          contentRu: 'Выполняйте шаги последовательно. Названия кнопок зависят от языка интерфейса Windows.',
          highlightNotes: lesson.demonstration.map((step, index) => `${index + 1}. ${step.action}: ${step.detail} · ${step.en} · ${step.ru}`),
          highlightNotesRu: lesson.demonstration.map((step, index) => `${index + 1}. ${step.actionRu ?? step.action}: ${step.detailRu ?? step.detail} · ${step.en} · ${step.ru}`),
        }),
        makeStep('visual_example', lesson.visual.title, lesson.visual.caption, {
          ...(lesson.visual.titleRu ? { titleRu: lesson.visual.titleRu } : {}),
          ...(lesson.visual.captionRu ? { contentRu: lesson.visual.captionRu } : {}),
          computerVisual: lesson.visual,
        }),
        makeStep('visual_example', 'Amaliy simulyatsiya', lesson.activity.goal, {
          titleRu: 'Практическая симуляция',
          ...(lesson.activity.goalRu ? { contentRu: lesson.activity.goalRu } : {}),
          computerActivity: lesson.activity,
        }),
        ...quiz.map((question) => makeStep('interactive_question', 'Bilimingizni tekshiring', 'Javobni tanlang. Xato javobdan keyin izohni o‘qib, qayta urinib ko‘ring.', {
          titleRu: 'Проверьте свои знания',
          contentRu: 'Выберите правильный вариант. При ошибке прочитайте пояснение и попробуйте снова.',
          interactiveQuestion: question,
        })),
        makeStep('visual_example', 'Amaliy topshiriq', lesson.assignment.instructions.join('\n'), {
          titleRu: 'Практическое задание',
          ...(lesson.assignment.instructionsRu ? { contentRu: lesson.assignment.instructionsRu.join('\n') } : {}),
          highlightNotes: lesson.assignment.criteria,
          ...(lesson.assignment.criteriaRu ? { highlightNotesRu: lesson.assignment.criteriaRu } : {}),
        }),
        makeStep('concept', 'Xulosa va keyingi qadam', [...lesson.summary, `Ko‘p uchraydigan xato: ${lesson.commonMistakes.join(' ')}`, `Eslatma: ${lesson.reminder}`].join('\n'), {
          titleRu: 'Итог и следующий шаг',
          contentRu: [
            ...(lesson.summaryRu ?? lesson.summary),
            `Частая ошибка: ${(lesson.commonMistakesRu ?? lesson.commonMistakes).join(' ')}`,
            `Памятка: ${lesson.reminderRu ?? lesson.reminder}`,
          ].join('\n'),
          highlightNotes: lesson.examples,
          ...(lesson.examplesRu ? { highlightNotesRu: lesson.examplesRu } : {}),
        }),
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
    ...(assessment.titleRu ? { titleRu: assessment.titleRu } : {}),
    estimatedMinutes: assessment.estimatedMinutes,
    summary: assessment.description,
    ...(assessment.descriptionRu ? { summaryRu: assessment.descriptionRu } : {}),
    translationSource: assessment.translationSource ?? 'ai',
    steps: [
      makeStep('concept', 'Baholash maqsadi', `${assessment.description} Barcha savollarga javob bering; kamida ${assessment.requiredScore}% to‘g‘ri javob kerak.`, {
        titleRu: 'Цель проверки',
        contentRu: `${assessment.descriptionRu ?? assessment.description} Ответьте на все вопросы; проходной порог — ${assessment.requiredScore}%.`,
      }),
      ...quiz.map((question) => makeStep('interactive_question', 'Amaliy baholash', 'Vaziyatni o‘qing, eng xavfsiz va to‘g‘ri amalni tanlang. Xato javob izohini o‘qib, qayta urinishingiz mumkin.', {
        titleRu: 'Практическая проверка',
        contentRu: 'Прочитайте ситуацию и выберите наиболее безопасное и правильное действие.',
        interactiveQuestion: question,
      })),
      makeStep('concept', 'Baholash yakuni', 'Natijani ko‘rib chiqing. O‘tish chegarasiga yetmasangiz, modul darslarini takrorlab, baholashni qayta topshiring.', {
        titleRu: 'Итог проверки',
        contentRu: 'Просмотрите результат. Если проходной порог не достигнут, повторите уроки модуля и пройдите проверку снова.',
      }),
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
      ...(module.titleRu ? { moduleTitleRu: module.titleRu } : {}),
      title: lesson.title,
      ...(lesson.titleRu ? { titleRu: lesson.titleRu } : {}),
      description: lesson.description,
      ...(lesson.descriptionRu ? { descriptionRu: lesson.descriptionRu } : {}),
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
