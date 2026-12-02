import '../data/datasources/english/a1_lessons_data.dart' show a1AllFlashcards;
import '../data/datasources/english/a2_lessons_data.dart' show a2AllFlashcards;
import '../data/datasources/english/b1_lessons_data.dart' show b1AllFlashcards;
import '../domain/entities/lesson.dart';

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
export '../data/datasources/lessons_data.dart' show seedLessons;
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
