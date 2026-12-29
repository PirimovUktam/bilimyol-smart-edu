import 'dart:convert';

import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/lesson.dart';
import 'course_catalog_meta.dart';
import 'flashcards_catalog.g.dart';

/// Pure flashcard catalog entry set decoded lazily on first course access
/// (zero lesson bodies, zero questions, zero answer keys).
class CourseFlashcardCatalog {
  final List<LessonFlashcard> cards;
  final Map<String, String> cardLessonIdMap;

  const CourseFlashcardCatalog({
    required this.cards,
    required this.cardLessonIdMap,
  });

  static const empty = CourseFlashcardCatalog(
    cards: [],
    cardLessonIdMap: {},
  );
}

class FlashcardsCatalog {
  static final Map<String, CourseFlashcardCatalog> _cache = {};

  static CourseFlashcardCatalog forCourse(String courseId) {
    final existing = _cache[courseId];
    if (existing != null) return existing;

    final String rawText;
    switch (courseId) {
      case catalogEnglishCourseId:
        rawText = englishFlashcardsJson;
      case catalogPhysicsCourseId:
        rawText = physicsFlashcardsJson;
      case catalogTurkishCourseId:
        rawText = turkishFlashcardsJson;
      default:
        return CourseFlashcardCatalog.empty;
    }

    final decoded = jsonDecode(rawText);
    if (decoded is! List) return CourseFlashcardCatalog.empty;

    final cards = <LessonFlashcard>[];
    final map = <String, String>{};
    final seen = <String>{};

    for (final item in decoded) {
      if (item is! Map) continue;
      final rawCard = item['card'];
      if (rawCard is! Map) continue;
      final c = Map<String, dynamic>.from(
        normalizeUzbekJson(rawCard, courseId: courseId) as Map,
      );
      final id = c['id'] as String? ?? '';
      if (id.isEmpty || !seen.add(id)) continue;
      final lessonId = item['lessonId'] as String?;
      if (lessonId != null && lessonId.isNotEmpty) {
        map[id] = lessonId;
      }
      cards.add(
        LessonFlashcard(
          id: id,
          front: c['front'] as String? ?? '',
          backUz: c['backUz'] as String? ?? '',
          backRu: c['backRu'] as String? ?? '',
          ipa: _optStr(c['ipa']),
          ipaAmE: _optStr(c['ipaAmE']),
          partOfSpeech: _optStr(c['partOfSpeech']),
          cefrLevel: _optStr(c['cefrLevel']),
          example: c['example'] as String? ?? '',
          exampleUz: c['exampleUz'] as String? ?? '',
          exampleRu: c['exampleRu'] as String? ?? '',
          audioSrc: _optStr(c['audioSrc']),
          imageSrc: _optStr(c['imageSrc']),
          alt: _optStr(c['alt']),
          altRu: _optStr(c['altRu']),
        ),
      );
    }

    final catalog = CourseFlashcardCatalog(
      cards: List.unmodifiable(cards),
      cardLessonIdMap: Map.unmodifiable(map),
    );
    _cache[courseId] = catalog;
    return catalog;
  }

  static String? _optStr(Object? value) {
    if (value is! String) return null;
    final trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }
}
