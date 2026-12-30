import '../../domain/repositories/i_lesson_repository.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/learning_path_node.dart';
import '../datasources/lessons_data.dart';
import '../datasources/roadmaps_data.dart';
import '../../core/config/supabase_config.dart';
import '../datasources/computer_literacy_curriculum.dart';
import '../datasources/physics_curriculum.dart';
import '../datasources/turkish_curriculum.dart';

class InMemoryLessonRepository implements ILessonRepository {
  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    // Seed lessons contain answer keys for demo mode only. Once Supabase is
    // configured, a content outage must not quietly reveal that seed data.
    if (SupabaseConfig.hasRemoteConfiguration) return null;
    return computerLiteracyLessons[lessonId] ??
        physicsLessons[lessonId] ??
        turkishLessons[lessonId] ??
        seedLessons[lessonId];
  }

  @override
  Future<Lesson?> getLessonByCourseAndSkill(
    String courseId,
    String skillId, {
    String? language,
  }) async {
    if (SupabaseConfig.hasRemoteConfiguration) return null;
    if (courseId == computerLiteracyCourseId) {
      return computerLiteracyLessons.values
          .where(
            (lesson) =>
                lesson.courseId == courseId && lesson.skillId == skillId,
          )
          .firstOrNull;
    }
    if (courseId == physicsCourseId) {
      return physicsLessons.values
          .where(
            (lesson) =>
                lesson.courseId == courseId && lesson.skillId == skillId,
          )
          .firstOrNull;
    }
    if (courseId == turkishCourseId) {
      return turkishLessons.values
          .where(
            (lesson) =>
                lesson.courseId == courseId && lesson.skillId == skillId,
          )
          .firstOrNull;
    }
    return seedLessons.values
        .where((l) => l.courseId == courseId && l.skillId == skillId)
        .firstOrNull;
  }

  @override
  Future<List<LearningPathNode>> getBaseRoadmapNodes(String courseId) async {
    if (SupabaseConfig.hasRemoteConfiguration) return const [];
    if (courseId == computerLiteracyCourseId) {
      return List.of(computerLiteracyRoadmapNodes);
    }
    if (courseId == physicsCourseId) {
      return List.of(physicsRoadmapNodes);
    }
    if (courseId == turkishCourseId) {
      return List.of(turkishRoadmapNodes);
    }
    return List.of(seedRoadmapNodes[courseId] ?? []);
  }
}
