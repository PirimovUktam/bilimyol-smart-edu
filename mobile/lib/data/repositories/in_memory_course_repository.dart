import '../../domain/repositories/i_course_repository.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/skill.dart';
import '../../domain/entities/question.dart';
import '../datasources/courses_data.dart';
import '../datasources/skills_data.dart';
import '../datasources/questions_data.dart';
import '../datasources/computer_literacy_curriculum.dart';
import '../datasources/physics_curriculum.dart';
import '../datasources/turkish_curriculum.dart';
import '../../core/config/supabase_config.dart';

class InMemoryCourseRepository implements ICourseRepository {
  @override
  Future<List<Course>> getAllCourses() async {
    return List.unmodifiable([
      ...seedCourses,
      computerLiteracyCourse,
      physicsCourse,
      turkishCourse,
    ]);
  }

  @override
  Future<Course?> getCourseById(String courseId) async {
    if (courseId == computerLiteracyCourseId) return computerLiteracyCourse;
    if (courseId == physicsCourseId) return physicsCourse;
    if (courseId == turkishCourseId) return turkishCourse;
    return seedCourses.where((c) => c.id == courseId).firstOrNull;
  }

  @override
  Future<List<Skill>> getSkillsByCourseId(String courseId) async {
    if (courseId == computerLiteracyCourseId) {
      return List<Skill>.unmodifiable(computerLiteracySkills);
    }
    if (courseId == physicsCourseId) {
      return List<Skill>.unmodifiable(physicsSkills);
    }
    if (courseId == turkishCourseId) {
      return List<Skill>.unmodifiable(turkishSkills);
    }
    return seedSkills.where((s) => s.courseId == courseId).toList();
  }

  @override
  Future<List<Question>> getPlacementQuestions(String courseId) async {
    // Placement seed rows carry correctIndex. Never use them as a fallback in
    // configured/online mode when the learner should receive server content.
    if (SupabaseConfig.hasRemoteConfiguration) return const [];
    if (courseId == computerLiteracyCourseId) {
      return List.unmodifiable(computerLiteracyPlacementQuestions);
    }
    if (courseId == physicsCourseId) {
      return List.unmodifiable(physicsPlacementQuestions);
    }
    if (courseId == turkishCourseId) {
      return List.unmodifiable(turkishPlacementQuestions);
    }
    return List.unmodifiable(placementQuestionsData[courseId] ?? []);
  }
}
