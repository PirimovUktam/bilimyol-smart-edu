import '../data/datasources/english/a1_lessons_data.dart';
import '../data/datasources/english/a2_lessons_data.dart';
import '../data/datasources/english/b1_lessons_data.dart';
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

final Map<String, String> englishCatalogCardLessonIdMap = () {
  final map = <String, String>{};
  for (final lesson in [
    ...a1LessonsData.values,
    ...a2LessonsData.values,
    ...b1LessonsData.values,
  ]) {
    for (final step in lesson.steps) {
      for (final card in step.flashcards ?? const <LessonFlashcard>[]) {
        map[card.id] = lesson.id;
      }
    }
  }
  return Map<String, String>.unmodifiable(map);
}();
