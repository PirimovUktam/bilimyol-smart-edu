import '../core/utils/question_option_order.dart';
import '../data/datasources/english/a1_lessons_data.dart' show a1AllFlashcards;
import '../data/datasources/english/a2_lessons_data.dart' show a2AllFlashcards;
import '../data/datasources/english/b1_lessons_data.dart' show b1AllFlashcards;
import '../domain/entities/lesson.dart';
import '../domain/entities/question.dart';

export '../data/datasources/computer_literacy_curriculum.dart'
    show computerLiteracyCourse, computerLiteracyCourseId;
export '../data/datasources/computer_literacy_motion.g.dart'
    show computerLiteracyMotionJson;
export '../data/datasources/courses_data.dart' show seedCourses;
export '../data/datasources/demo_ai_data.dart'
    show AIDemoFeedbackModel, demoAiResponsesData, findSkillById;
export '../data/datasources/english/cefr_skeleton_data.dart'
    show
        CefrLevelSkeleton,
        CefrModuleSkeleton,
        cefrOfficialDisclaimerRu,
        cefrOfficialDisclaimerUz,
        cefrPreA1LessonIds,
        cefrPreA1RationaleRu,
        cefrPreA1RationaleUz,
        cefrPreA1TargetLevel,
        cefrSkeletonLevels;
export '../data/datasources/lessons_data.dart'
    show SeedLessonCatalog, seedLessons;
export '../data/datasources/math_pilot_sources_data.dart'
    show
        MathPilotSourceAttribution,
        mathPilotAttributionsForLesson,
        mathPilotSourceAttributions;

const List<LessonFlashcard> englishCatalogAllFlashcards = [
  ...a1AllFlashcards,
  ...a2AllFlashcards,
  ...b1AllFlashcards,
];

const Map<String, String> englishCatalogCardLessonIdMap = <String, String>{
  'fc_eng_starter_1': 'lesson_eng_starter',
  'fc_eng_starter_2': 'lesson_eng_starter',
  'fc_eng_a1_m1_1': 'lesson_eng_a1_m1_greetings',
  'fc_eng_a1_m1_2': 'lesson_eng_a1_m1_greetings',
  'fc_eng_a1_m1_3': 'lesson_eng_a1_m1_greetings',
  'fc_eng_a1_m1_4': 'lesson_eng_a1_m1_greetings',
  'fc_eng_a1_m2_1': 'lesson_eng_a1_m2_sentence_builder',
  'fc_eng_a1_m2_2': 'lesson_eng_a1_m2_sentence_builder',
  'fc_eng_a1_m2_3': 'lesson_eng_a1_m2_sentence_builder',
  'fc_eng_a1_m2_4': 'lesson_eng_a1_m2_sentence_builder',
  'fc_eng_a1_m3_beside': 'lesson_eng_vocab_01',
  'fc_eng_a1_m3_between': 'lesson_eng_vocab_01',
  'fc_eng_a1_m3_behind': 'lesson_eng_vocab_01',
  'fc_eng_a1_m3_armchair': 'lesson_eng_vocab_01',
  'fc_eng_a1_m3_qto': 'lesson_eng_a1_m3_time_schedule',
  'fc_eng_a1_m3_hp': 'lesson_eng_a1_m3_time_schedule',
  'fc_eng_a1_m3_oc': 'lesson_eng_a1_m3_time_schedule',
  'fc_eng_a2_m1_1': 'lesson_eng_a2_m1_directions',
  'fc_eng_a2_m1_2': 'lesson_eng_a2_m1_directions',
  'fc_eng_a2_m1_3': 'lesson_eng_a2_m1_directions',
  'fc_eng_a2_m1_4': 'lesson_eng_a2_m1_directions',
  'fc_eng_a2_m2_1': 'lesson_eng_a2_m2_shopping',
  'fc_eng_a2_m2_2': 'lesson_eng_a2_m2_shopping',
  'fc_eng_a2_m2_3': 'lesson_eng_a2_m2_shopping',
  'fc_eng_a2_m2_4': 'lesson_eng_a2_m2_shopping',
  'fc_eng_a2_m3_1': 'lesson_eng_a2_m3_plans',
  'fc_eng_a2_m3_2': 'lesson_eng_a2_m3_plans',
  'fc_eng_a2_m3_3': 'lesson_eng_a2_m3_plans',
  'fc_eng_a2_m3_4': 'lesson_eng_a2_m3_plans',
  'fc_eng_a2_m4_1': 'lesson_eng_a2_m4_messages',
  'fc_eng_a2_m4_2': 'lesson_eng_a2_m4_messages',
  'fc_eng_a2_m4_3': 'lesson_eng_a2_m4_messages',
  'fc_eng_a2_m4_4': 'lesson_eng_a2_m4_messages',
  'fc_eng_b1_m1_1': 'lesson_eng_b1_m1_travel',
  'fc_eng_b1_m1_2': 'lesson_eng_b1_m1_travel',
  'fc_eng_b1_m1_3': 'lesson_eng_b1_m1_travel',
  'fc_eng_b1_m1_4': 'lesson_eng_b1_m1_travel',
  'fc_eng_b1_m2_1': 'lesson_eng_b1_m2_work_study',
  'fc_eng_b1_m2_2': 'lesson_eng_b1_m2_work_study',
  'fc_eng_b1_m2_3': 'lesson_eng_b1_m2_work_study',
  'fc_eng_b1_m2_4': 'lesson_eng_b1_m2_work_study',
  'fc_eng_b1_m3_1': 'lesson_eng_b1_m3_narrative',
  'fc_eng_b1_m3_2': 'lesson_eng_b1_m3_narrative',
  'fc_eng_b1_m3_3': 'lesson_eng_b1_m3_narrative',
  'fc_eng_b1_m3_4': 'lesson_eng_b1_m3_narrative',
  'fc_eng_b1_m4_1': 'lesson_eng_b1_m4_decisions',
  'fc_eng_b1_m4_2': 'lesson_eng_b1_m4_decisions',
  'fc_eng_b1_m4_3': 'lesson_eng_b1_m4_decisions',
  'fc_eng_b1_m4_4': 'lesson_eng_b1_m4_decisions',
};

const String tourMiniLessonTitleUz = 'Qöşiş va ayirişdan boşlaymiz';

const Question _rawTourMiniQuestion = Question(
  id: 'q_lesson_math_starter_quiz',
  courseId: 'course_math_01',
  skillId: 'skill_math_algebra',
  text: '4 ta qalamga yana 2 ta qalam qöşilsa, jami neçta böladi?',
  textRu: 'Если к 4 карандашам добавить ещё 2 карандаша, сколько станет всего?',
  options: ['2', '4', '6', '8'],
  correctIndex: 2,
  difficulty: QuestionDifficulty.easy,
  explanation: '4 ta va 2 ta qalamni birlaştiramiz. 4 + 2 = 6.',
  explanationRu: 'Объединяем 4 и 2 карандаша: 4 + 2 = 6.',
  wrongFeedbackRu: 'Объедините два количества сложением: прибавьте 2 к 4.',
);

final Question tourMiniQuestion = permuteQuestionOptions(_rawTourMiniQuestion);
