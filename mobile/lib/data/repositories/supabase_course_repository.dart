import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/config/supabase_config.dart';
import '../../core/l10n/uzbek_alphabet.dart';
import '../../core/network/postgrest_pagination.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/lesson_media.dart';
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

  Future<SupabaseClient> _requireClient() =>
      SupabaseConfig.requireClientAsync();

  Future<void> _requireAuthenticated(SupabaseClient client) async {
    final user = client.auth.currentUser;
    if (user == null) {
      throw StateError('Autentifikatsiyadan ötilmagan.');
    }
  }

  static String _str(Object? value, [String fallback = '']) =>
      value is String ? value : (value?.toString() ?? fallback);

  static String? _nullableStr(Object? value) => value is String ? value : null;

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
      case 'mathematics':
      case 'math':
      case 'matematika':
        return SubjectType.mathematics;
      default:
        return SubjectType.other;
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
    final starter = _nullableStr(row['starter_lesson_id']);
    final courseId = _str(row['id']);
    String courseText(String value) => courseId == 'course_computer_literacy_01'
        ? value
        : updatedUzbekSpelling(value);
    return Course(
      id: courseId,
      title: courseText(_nullableStr(row['title']) ?? ''),
      titleRu: _nullableStr(row['title_ru']),
      subject: _subject(row['subject']),
      description: courseText(_nullableStr(row['description']) ?? ''),
      descriptionRu: _nullableStr(row['description_ru']),
      iconName: _nullableStr(row['icon_name']) ?? 'book',
      primaryColorHex: _nullableStr(row['primary_color_hex']) ?? '#2563EB',
      secondaryColorHex: _nullableStr(row['secondary_color_hex']) ?? '#3B82F6',
      skills: _strings(row['skills']),
      lessons: lessons,
      starterLessonId: starter != null && lessons.contains(starter)
          ? starter
          : null,
      foundationLessonIds: _strings(
        row['foundation_lesson_ids'],
      ).where(lessons.contains).toList(growable: false),
      totalStudentsEstimate:
          (row['total_students_estimate'] as num?)?.toInt() ?? 0,
    );
  }

  static Skill _skill(Map<String, dynamic> row) {
    final courseId = row['course_id'] as String;
    String courseText(String value) => courseId == 'course_computer_literacy_01'
        ? value
        : updatedUzbekSpelling(value);
    return Skill(
      id: _str(row['id']),
      courseId: courseId,
      name: courseText(_nullableStr(row['name']) ?? ''),
      nameRu: _nullableStr(row['name_ru']),
      code: _nullableStr(row['code']) ?? '',
      description: courseText(_nullableStr(row['description']) ?? ''),
      descriptionRu: _nullableStr(row['description_ru']),
      order: (row['order_index'] as num?)?.toInt() ?? 0,
      iconName: _nullableStr(row['icon_name']) ?? 'target',
    );
  }

  static Question questionFromRow(Map<String, dynamic> row) {
    final courseId = row['course_id'] as String;
    return Question(
      id: _str(row['id']),
      courseId: _str(row['course_id']),
      skillId: _str(row['skill_id']),
      skillDomain:
          _nullableStr(row['skill_domain']) ?? _nullableStr(row['skillDomain']),
      cefrLevel:
          _nullableStr(row['cefr_level']) ?? _nullableStr(row['cefrLevel']),
      topic: _nullableStr(row['topic']),
      isPlacement: row['is_placement'] == true,
      text: updatedCourseText(_nullableStr(row['text']) ?? '', courseId),
      textRu: _nullableStr(row['text_ru']) ?? _nullableStr(row['textRu']),
      contextSnippet: _nullableStr(row['context_snippet']),
      contextSnippetRu:
          _nullableStr(row['context_snippet_ru']) ??
          _nullableStr(row['contextSnippetRu']),
      options: _strings(row['options'])
          .map((text) => updatedCourseText(text, courseId))
          .toList(growable: false),
      optionsRu: _strings(row['options_ru'] ?? row['optionsRu']),
      // learner_questions deliberately has no answer-key column. A negative
      // sentinel prevents accidental local scoring; the server RPC owns it.
      correctIndex: -1,
      media: LessonMedia.tryParse(row['media']),
      difficulty: _difficulty(row['difficulty']),
      explanation: '',
      formulaLatex: _nullableStr(row['formula_latex']),
      audioSimText: _nullableStr(row['audio_sim_text']),
      audioSimSpeaker: _nullableStr(row['audio_sim_speaker']),
    );
  }

  @override
  Future<List<Course>> getAllCourses() async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallback.getAllCourses();
    }
    return _readCourses();
  }

  Future<List<Course>> _readCourses([String? courseId]) async {
    final client = await _requireClient();
    await _requireAuthenticated(client);
    final rows = await Future.wait<List<Map<String, dynamic>>>([
      fetchAllPostgrestPages((from, to) {
        var courses = client
            .from('courses')
            .select()
            .eq('is_active', true)
            .eq('is_archived', false);
        if (courseId != null) {
          courses = courses.eq('id', courseId);
        }
        return courses.order('created_at').order('id').range(from, to);
      }),
      fetchAllPostgrestPages((from, to) {
        var lessons = client.from('learner_lessons').select('id, course_id');
        if (courseId != null) {
          lessons = lessons.eq('course_id', courseId);
        }
        return lessons.order('id').range(from, to);
      }),
    ]);
    final byCourse = <String, List<String>>{};
    for (final lesson in rows[1]) {
      final cid = _str(lesson['course_id']);
      final lid = _str(lesson['id']);
      if (cid.isNotEmpty && lid.isNotEmpty) {
        (byCourse[cid] ??= []).add(lid);
      }
    }
    return rows[0]
        .where((row) => row['is_archived'] != true)
        .map((row) => _course(row, byCourse[_str(row['id'])] ?? const []))
        .toList(growable: false);
  }

  @override
  Future<Course?> getCourseById(String courseId) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallback.getCourseById(courseId);
    }
    return (await _readCourses(courseId)).firstOrNull;
  }

  @override
  Future<List<Skill>> getSkillsByCourseId(String courseId) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallback.getSkillsByCourseId(courseId);
    }
    final client = await _requireClient();
    await _requireAuthenticated(client);
    final rows = await fetchAllPostgrestPages(
      (from, to) => client
          .from('skills')
          .select(
            'id, course_id, name, name_ru, code, description, description_ru, '
            'order_index, icon_name',
          )
          .eq('course_id', courseId)
          .eq('is_archived', false)
          .order('order_index')
          .order('id')
          .range(from, to),
    );
    return rows
        .where((row) => row['is_archived'] != true)
        .map(_skill)
        .toList(growable: false);
  }

  @override
  Future<List<Question>> getPlacementQuestions(String courseId) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallback.getPlacementQuestions(courseId);
    }
    final client = await _requireClient();
    await _requireAuthenticated(client);
    final rows = await fetchAllPostgrestPages(
      (from, to) => client
          .from('learner_questions')
          .select(
            'id, course_id, skill_id, skill_domain, cefr_level, topic, '
            'question_type, text, text_ru, context_snippet, context_snippet_ru, '
            'options, options_ru, media, '
            'difficulty, formula_latex, audio_sim_text, audio_sim_speaker, '
            'is_placement',
          )
          .eq('course_id', courseId)
          .eq('is_placement', true)
          .order('created_at')
          .range(from, to),
    );
    return rows
        .where((row) => row['is_archived'] != true)
        .map(questionFromRow)
        .toList(growable: false);
  }
}
