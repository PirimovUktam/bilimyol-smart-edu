import '../data/datasources/english/a1_lessons_data.dart' deferred as a1_data;
import '../data/datasources/english/a2_lessons_data.dart' deferred as a2_data;
import '../data/datasources/english/b1_lessons_data.dart' deferred as b1_data;
import '../domain/entities/lesson.dart';

class LocalGlossaryDefinition {
  final String partOfSpeech;
  final String definition;
  final String? secondaryDefinition;
  final String? example;
  final String? exampleTranslation;

  const LocalGlossaryDefinition({
    required this.partOfSpeech,
    required this.definition,
    this.secondaryDefinition,
    this.example,
    this.exampleTranslation,
  });
}

class LocalGlossaryMatch {
  final String word;
  final String? phonetic;
  final List<LocalGlossaryDefinition> definitions;

  const LocalGlossaryMatch({
    required this.word,
    this.phonetic,
    required this.definitions,
  });
}

const int maxRawDictionaryInputLength = 160;
const int maxNormalizedDictionaryLength = 60;

const Set<int> _edgeTrimCodeUnits = {
  0x20, // ' '
  0x09, // '\t'
  0x0A, // '\n'
  0x0D, // '\r'
  0xA0, // '\u00a0'
  0x2E, // '.'
  0x2C, // ','
  0x21, // '!'
  0x3F, // '?'
  0x3B, // ';'
  0x3A, // ':'
  0x22, // '"'
  0x201C, // '“'
  0x201D, // '”'
  0x28, // '('
  0x29, // ')'
};

/// Normalizes an English word or short phrase in linear `O(n)` time (matching
/// Web `normalizeDictionaryPhrase` in `src/app/curriculum/englishGlossary.ts`).
String normalizeDictionaryPhrase(String value) {
  if (value.length > maxRawDictionaryInputLength) return '';
  var start = 0;
  var end = value.length;
  while (start < end && _edgeTrimCodeUnits.contains(value.codeUnitAt(start))) {
    start += 1;
  }
  while (end > start && _edgeTrimCodeUnits.contains(value.codeUnitAt(end - 1))) {
    end -= 1;
  }
  if (start >= end) return '';
  return value
      .substring(start, end)
      .replaceAll(RegExp(r'[\u2018\u2019`]'), "'")
      .replaceAll(RegExp(r'\s+'), ' ')
      .toLowerCase();
}

Future<void>? _glossaryLoadFuture;
List<LessonFlashcard>? _cachedCards;

Future<List<LessonFlashcard>> _loadEnglishFlashcards() async {
  if (_cachedCards != null) return _cachedCards!;
  await (_glossaryLoadFuture ??= Future.wait([
    a1_data.loadLibrary(),
    a2_data.loadLibrary(),
    b1_data.loadLibrary(),
  ]));
  final cards = <LessonFlashcard>[];
  for (final lesson in [
    ...a1_data.a1LessonsData.values,
    ...a2_data.a2LessonsData.values,
    ...b1_data.b1LessonsData.values,
  ]) {
    for (final step in lesson.steps) {
      final stepCards = step.flashcards;
      if (stepCards != null) {
        cards.addAll(stepCards);
      }
    }
  }
  _cachedCards = List.unmodifiable(cards);
  return _cachedCards!;
}

/// Deferred-loads the curated A1–B1 English flashcard catalog via `app/` so
/// `features/lesson/dictionary_sheet.dart` preserves Clean Architecture (`zero
/// features -> data` imports) and cold-boot memory stays unaffected (`FIX-P2-28`).
Future<LocalGlossaryMatch?> lookupLocalEnglishGlossary(
  String normalizedQuery,
  String uiLocale,
) async {
  final allCards = await _loadEnglishFlashcards();
  final allowPartialPhraseMatch = normalizedQuery.contains(' ');
  final exact = <LessonFlashcard>[];
  final partial = <LessonFlashcard>[];
  final seen = <String>{};

  for (final card in allCards) {
    final normalizedFront = normalizeDictionaryPhrase(card.front);
    if (normalizedFront.isEmpty || seen.contains(normalizedFront)) continue;
    if (normalizedFront == normalizedQuery) {
      seen.add(normalizedFront);
      exact.add(card);
    } else if (allowPartialPhraseMatch &&
        (normalizedFront.startsWith('$normalizedQuery ') ||
            normalizedFront.endsWith(' $normalizedQuery') ||
            normalizedFront.contains(' $normalizedQuery '))) {
      seen.add(normalizedFront);
      partial.add(card);
    }
  }

  final selected = (exact.isNotEmpty ? exact : partial).take(3).toList();
  if (selected.isEmpty) return null;

  final isRu = uiLocale == 'ru';
  final firstCard = selected.first;
  final definitions = selected.map((card) {
    final primary = isRu && card.backRu.trim().isNotEmpty ? card.backRu : card.backUz;
    final secondary = isRu ? card.backUz : card.backRu;
    final exampleTranslation = isRu && card.exampleRu.trim().isNotEmpty
        ? card.exampleRu
        : card.exampleUz;
    final prefix = exact.isEmpty ? '${card.front} — ' : '';
    final partParts = [
      if (card.partOfSpeech != null && card.partOfSpeech!.trim().isNotEmpty)
        card.partOfSpeech!.trim(),
      if (card.cefrLevel != null && card.cefrLevel!.trim().isNotEmpty)
        card.cefrLevel!.trim(),
    ];
    return LocalGlossaryDefinition(
      partOfSpeech: partParts.join(' · '),
      definition: '$prefix$primary',
      secondaryDefinition:
          secondary.trim().isNotEmpty && secondary.trim() != primary.trim()
          ? secondary.trim()
          : null,
      example: card.example.trim().isNotEmpty ? card.example.trim() : null,
      exampleTranslation: exampleTranslation.trim().isNotEmpty
          ? exampleTranslation.trim()
          : null,
    );
  }).toList();

  final rawIpa = firstCard.ipa?.trim().isNotEmpty == true
      ? firstCard.ipa!.trim()
      : firstCard.ipaAmE?.trim();
  return LocalGlossaryMatch(
    word: exact.length == 1 ? firstCard.front : normalizedQuery,
    phonetic: exact.length == 1 && rawIpa != null && rawIpa.isNotEmpty
        ? rawIpa
        : null,
    definitions: definitions,
  );
}
