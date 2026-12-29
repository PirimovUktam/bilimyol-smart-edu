import 'dart:convert';
import 'dart:io' show File;

import 'package:flutter/foundation.dart' show kDebugMode, kIsWeb;
import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter/widgets.dart' show WidgetsBinding;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/lesson.dart';
import 'course_catalog_meta.dart';

/// Pure flashcard catalog entry set loaded asynchronously from compressed
/// Flutter JSON assets on first course access (zero lesson bodies, zero
/// questions, zero answer keys, zero Dart AOT binary bloat).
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

final flashcardsCatalogProvider =
    FutureProvider.family<CourseFlashcardCatalog, String>(
      (ref, courseId) => FlashcardsCatalog.loadForCourse(courseId),
    );

class FlashcardsCatalog {
  static final Map<String, CourseFlashcardCatalog> _cache = {};
  static final Map<String, Future<CourseFlashcardCatalog>> _inFlight = {};

  static String? _assetPathForCourse(String courseId) {
    switch (courseId) {
      case catalogEnglishCourseId:
        return 'assets/catalogs/flashcards_english.json';
      case catalogPhysicsCourseId:
        return 'assets/catalogs/flashcards_physics.json';
      case catalogTurkishCourseId:
        return 'assets/catalogs/flashcards_turkish.json';
      default:
        return null;
    }
  }

  static bool get _isAutomatedWidgetTest {
    try {
      return WidgetsBinding.instance.runtimeType.toString() ==
          'AutomatedTestWidgetsFlutterBinding';
    } catch (_) {
      return false;
    }
  }

  static CourseFlashcardCatalog? cachedForCourse(String courseId) {
    final existing = _cache[courseId];
    if (existing != null) return existing;

    // In fake-async `testWidgets`, `rootBundle.loadString` performs real OS I/O
    // outside fake-async clocks so `pumpAndSettle` can finish before the Future
    // completes. Reading the exact same catalog JSON asset synchronously under
    // `kDebugMode` keeps widget tests deterministic while tree-shaking out of
    // release APKs completely.
    if (kDebugMode && !kIsWeb && _isAutomatedWidgetTest) {
      final assetPath = _assetPathForCourse(courseId);
      if (assetPath != null) {
        final file = File(assetPath);
        if (file.existsSync()) {
          final catalog = _parseCatalog(courseId, file.readAsStringSync());
          _cache[courseId] = catalog;
          return catalog;
        }
      }
    }
    return null;
  }

  static Future<CourseFlashcardCatalog> loadForCourse(String courseId) {
    final existing = _cache[courseId];
    if (existing != null) return Future.value(existing);

    final pending = _inFlight[courseId];
    if (pending != null) return pending;

    final assetPath = _assetPathForCourse(courseId);
    if (assetPath == null) return Future.value(CourseFlashcardCatalog.empty);

    final future = _loadFromAsset(courseId, assetPath);
    _inFlight[courseId] = future;
    return future.whenComplete(() {
      _inFlight.remove(courseId);
    });
  }

  static Future<CourseFlashcardCatalog> _loadFromAsset(
    String courseId,
    String assetPath,
  ) async {
    final rawText = await rootBundle.loadString(assetPath);
    final catalog = _parseCatalog(courseId, rawText);
    _cache[courseId] = catalog;
    return catalog;
  }

  static CourseFlashcardCatalog _parseCatalog(String courseId, String rawText) {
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

    return CourseFlashcardCatalog(
      cards: List.unmodifiable(cards),
      cardLessonIdMap: Map.unmodifiable(map),
    );
  }

  static String? _optStr(Object? value) {
    if (value is! String) return null;
    final trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }
}
