import 'package:flutter_test/flutter_test.dart';

import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/data/datasources/course_catalog_meta.dart';
import 'package:bilimyol_mobile/data/datasources/english/placement_questions_data.dart';
import 'package:bilimyol_mobile/data/datasources/flashcards_catalog.dart';
import 'package:bilimyol_mobile/data/datasources/placement_metadata.g.dart';
import 'package:bilimyol_mobile/data/datasources/turkish_curriculum.dart';

void main() {
  group('Wave 4 — Mobile tree-shaking guards & zero-answer-key catalogs', () {
    test('compile-time guard enables in-memory banks in local test builds', () {
      expect(SupabaseConfig.kCompileTimeRemoteConfigured, isFalse);
      expect(SupabaseConfig.kIncludeInMemoryBanks, isTrue);
    });

    test('FlashcardsCatalog loads English, Physics, and Turkish flashcards', () {
      final eng = FlashcardsCatalog.forCourse(catalogEnglishCourseId);
      expect(eng.cards.length, 89);
      expect(eng.cardLessonIdMap.length, 89);

      final phys = FlashcardsCatalog.forCourse(catalogPhysicsCourseId);
      expect(phys.cards, isNotEmpty);
      expect(phys.cardLessonIdMap.length, phys.cards.length);

      final tr = FlashcardsCatalog.forCourse(catalogTurkishCourseId);
      expect(tr.cards.length, turkishAllFlashcards.length);
      expect(tr.cardLessonIdMap.length, turkishAllFlashcards.length);
    });

    test('placementMetadataByCourse covers English & Turkish without answer keys', () {
      final engMeta = placementMetadataByCourse[catalogEnglishCourseId] ?? [];
      expect(engMeta.length, englishPlacementQuestionsRaw.length);
      for (final item in engMeta) {
        expect(item.text, isEmpty);
        expect(item.options, isEmpty);
        expect(item.explanation, isEmpty);
      }

      final trMeta = placementMetadataByCourse[catalogTurkishCourseId] ?? [];
      expect(trMeta.length, turkishPlacementQuestions.length);
      for (final item in trMeta) {
        expect(item.text, isEmpty);
        expect(item.options, isEmpty);
        expect(item.explanation, isEmpty);
      }
    });
  });
}
