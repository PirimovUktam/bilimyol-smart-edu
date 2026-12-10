import '../../domain/repositories/i_course_repository.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/skill.dart';
import '../../domain/entities/question.dart';
import '../datasources/courses_data.dart';
import '../datasources/skills_data.dart';
import '../datasources/questions_data.dart';
import '../datasources/computer_literacy_curriculum.dart';
import '../../core/config/supabase_config.dart';

class InMemoryCourseRepository implements ICourseRepository {
  @override
  Future<List<Course>> getAllCourses() async {
    return List.unmodifiable([...seedCourses, computerLiteracyCourse]);
  }

  @override
  Future<Course?> getCourseById(String courseId) async {
    if (courseId == computerLiteracyCourseId) return computerLiteracyCourse;
    return seedCourses.where((c) => c.id == courseId).firstOrNull;
  }

  @override
  Future<List<Skill>> getSkillsByCourseId(String courseId) async {
    if (courseId == computerLiteracyCourseId) {
      return List<Skill>.unmodifiable(computerLiteracySkills);
    }
    return seedSkills.where((s) => s.courseId == courseId).toList();
  }

  @override
  Future<List<Question>> getPlacementQuestions(String courseId) async {
    // Placement seed rows carry correctIndex. Never use them as a fallback in
    // configured/online or production mode when the learner should receive server content.
    if (!SupabaseConfig.isDemoModeActive) return const [];
    return List.unmodifiable(placementQuestionsData[courseId] ?? []);
  }
}
