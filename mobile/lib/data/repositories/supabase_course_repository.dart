import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/config/supabase_config.dart';
import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill.dart';
import '../../domain/repositories/i_course_repository.dart';
import 'in_memory_course_repository.dart';

/// Online course/content repository.
///
/// The in-memory repository is used only when the app was intentionally built
/// without remote credentials. Once credentials are configured, every remote
/// failure is surfaced to the caller instead of silently showing seed content.
class SupabaseCourseRepository implements ICourseRepository {
  final InMemoryCourseRepository _fallback = InMemoryCourseRepository();

  SupabaseClient _requireClient() {
    final client = SupabaseConfig.client;
    if (client == null) {
      throw StateError('Supabase işga tuşmadi. Qayta urinib köring.');
    }
    return client;
  }

  Future<void> _requireAuthenticated(SupabaseClient client) async {
    final user = client.auth.currentUser;
    if (user == null) {
      throw StateError('Autentifikatsiyadan ötilmagan.');
    }
  }

  static List<String> _strings(Object? value) {
    if (value is! List) return const [];
    return value.whereType<String>().toList(growable: false);
  }

  static SubjectType _subject(Object? raw) {
    switch (raw?.toString().trim().toLowerCase()) {
      case 'english':
      case 'ingliz':
      case 'english_language':
        return SubjectType.english;
      case 'it':
      case 'coding':
      case 'programming':
        return SubjectType.it;
      case 'logic':
      case 'mantiq':
        return SubjectType.logic;
      case 'physics':
      case 'fizika':
        return SubjectType.physics;
      case 'turkish':
      case 'turk':
      case 'turk_tili':
      case 'turkce':
        return SubjectType.turkish;
      case 'mathematics':
      case 'math':
      case 'matematika':
      default:
        return SubjectType.mathematics;
    }
  }

  static QuestionDifficulty _difficulty(Object? raw) {
    switch (raw?.toString().trim().toLowerCase()) {
      case 'easy':
      case 'oson':
        return QuestionDifficulty.easy;
      case 'hard':
      case 'qiyin':
        return QuestionDifficulty.hard;
      case 'medium':
      case 'örta':
      case 'o‘rta':
      case "o'rta":
      default:
        return QuestionDifficulty.medium;
    }
  }

  static Course _course(Map<String, dynamic> row, List<String> lessons) {
    final starter = row['starter_lesson_id'] as String?;
    final courseId = row['id'] as String;
    String courseText(String value) => updatedCourseText(value, courseId);
    return Course(
      id: courseId,
      title: courseText(row['title'] as String? ?? ''),
      titleRu: row['title_ru'] as String?,
      subject: _subject(row['subject']),
      description: courseText(row['description'] as String? ?? ''),
      descriptionRu: row['description_ru'] as String?,
      iconName: row['icon_name'] as String? ?? 'book',
      primaryColorHex: row['primary_color_hex'] as String? ?? '#2563EB',
      secondaryColorHex: row['secondary_color_hex'] as String? ?? '#3B82F6',
      skills: _strings(row['skills']),
      lessons: lessons,
      starterLessonId: starter != null && lessons.contains(starter)
          ? starter
          : null,
      foundationLessonIds: _strings(
        row['foundation_lesson_ids'],
      ).where(lessons.contains).toList(growable: false),
      totalStudentsEstimate:
          (row['total_students_estimate'] as num?)?.toInt() ?? 1000,
    );
  }

  static Skill _skill(Map<String, dynamic> row) {
    final courseId = row['course_id'] as String;
    String courseText(String value) => updatedCourseText(value, courseId);
    return Skill(
      id: row['id'] as String,
      courseId: courseId,
      name: courseText(row['name'] as String? ?? ''),
      code: row['code'] as String? ?? '',
      description: courseText(row['description'] as String? ?? ''),
      order: (row['order_index'] as num?)?.toInt() ?? 0,
      iconName: row['icon_name'] as String? ?? 'target',
    );
  }

  static Question questionFromRow(Map<String, dynamic> row) {
    final courseId = row['course_id'] as String;
    return Question(
      id: row['id'] as String,
      courseId: courseId,
      skillId: row['skill_id'] as String,
      text: updatedCourseText(row['text'] as String? ?? '', courseId),
      contextSnippet: row['context_snippet'] as String?,
      options: _strings(row['options'])
          .map((text) => updatedCourseText(text, courseId))
          .toList(growable: false),
      // learner_questions deliberately has no answer-key column. A negative
      // sentinel prevents accidental local scoring; the server RPC owns it.
      correctIndex: -1,
      difficulty: _difficulty(row['difficulty']),
      explanation: '',
      formulaLatex: row['formula_latex'] as String?,
      audioSimText: row['audio_sim_text'] as String?,
      audioSimSpeaker: row['audio_sim_speaker'] as String?,
    );
  }

  @override
  Future<List<Course>> getAllCourses() async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallback.getAllCourses();
    }
    return _readCourses();
  }

  Future<List<Course>> _readCourses([String? courseId]) async {
    final client = _requireClient();
    await _requireAuthenticated(client);
    var courses = client.from('courses').select().eq('is_active', true);
    var lessons = client.from('learner_lessons').select('id, course_id');
    if (courseId != null) {
      courses = courses.eq('id', courseId);
      lessons = lessons.eq('course_id', courseId);
    }
    final rows = await Future.wait([
      courses.order('created_at'),
      lessons.order('id'),
    ]);
    final byCourse = <String, List<String>>{};
    for (final lesson in rows[1]) {
      final id = lesson['course_id'] as String;
      (byCourse[id] ??= []).add(lesson['id'] as String);
    }
    return rows[0]
        .map((row) => _course(row, byCourse[row['id']] ?? const []))
        .toList(growable: false);
  }

  @override
  Future<Course?> getCourseById(String courseId) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallback.getCourseById(courseId);
    }
    return (await _readCourses(courseId)).firstOrNull;
  }

  @override
  Future<List<Skill>> getSkillsByCourseId(String courseId) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallback.getSkillsByCourseId(courseId);
    }
    final client = _requireClient();
    await _requireAuthenticated(client);
    final rows = await client
        .from('skills')
        .select(
          'id, course_id, name, code, description, order_index, icon_name',
        )
        .eq('course_id', courseId)
        .order('order_index');
    return (rows as List)
        .whereType<Map>()
        .map((row) => _skill(Map<String, dynamic>.from(row)))
        .toList(growable: false);
  }

  @override
  Future<List<Question>> getPlacementQuestions(String courseId) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallback.getPlacementQuestions(courseId);
    }
    final client = _requireClient();
    await _requireAuthenticated(client);
    final rows = await client
        .from('learner_questions')
        .select(
          'id, course_id, skill_id, text, context_snippet, options, '
          'difficulty, formula_latex, audio_sim_text, audio_sim_speaker',
        )
        .eq('course_id', courseId)
        .eq('is_placement', true)
        .order('created_at');
    return (rows as List)
        .whereType<Map>()
        .map((row) => questionFromRow(Map<String, dynamic>.from(row)))
        .toList(growable: false);
  }
}
