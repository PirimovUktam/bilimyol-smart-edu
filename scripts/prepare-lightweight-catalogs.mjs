import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function writeJson(relPath, data) {
  const full = resolve(root, relPath);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, JSON.stringify(data), 'utf8');
}

async function writeText(relPath, text) {
  const full = resolve(root, relPath);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, text, 'utf8');
}

function stripAnswerKeys(obj) {
  const text = JSON.stringify(obj);
  if (text.includes('correctIndex') || text.includes('correct_index')) {
    throw new Error('BUG: answer key field leaked into zero-answer-key catalog artifact!');
  }
  return obj;
}

const server = await createServer({
  root,
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
});

try {
  // 1. Math roadmap index across all 12 modules (replaces eager 12-module Promise.all)
  const mathRoadmap = [];
  for (let m = 1; m <= 12; m++) {
    const rel = m === 1
      ? 'content/math/published.json'
      : `content/math/published-module-${String(m).padStart(2, '0')}.json`;
    const payload = JSON.parse(await readFile(resolve(root, rel), 'utf8'));
    if (Array.isArray(payload.roadmap)) {
      mathRoadmap.push(...payload.roadmap);
    }
  }
  await writeJson('content/math/roadmap-index.json', stripAnswerKeys(mathRoadmap));

  // 2. English roadmap index + pure flashcards + demo starter lesson
  const englishMod = await server.ssrLoadModule('/src/data/datasources/english/index.ts');
  const englishRoadmapIndex = stripAnswerKeys({
    starterLessonId: englishMod.ENGLISH_A1_CURRICULUM_META.starterLessonId,
    foundationLessonIds: englishMod.ENGLISH_A1_CURRICULUM_META.foundationLessonIds,
    skills: englishMod.ENGLISH_A1_CURRICULUM_META.skills,
    lessonsOrder: englishMod.ENGLISH_ALL_LESSONS_ORDER,
    roadmapNodes: englishMod.ENGLISH_ALL_ROADMAP_NODES,
  });
  await writeJson('content/english/roadmap-index.json', englishRoadmapIndex);

  const englishFlashcards = stripAnswerKeys(englishMod.ENGLISH_ALL_FLASHCARD_ENTRIES);
  await writeJson('content/english/flashcards.json', englishFlashcards);
  await writeJson(
    'content/english/flashcards-index.json',
    stripAnswerKeys(englishFlashcards.map((entry) => [entry.card.id, entry.lessonId])),
  );

  const lessonsMod = await server.ssrLoadModule('/src/data/datasources/lessons.ts');
  for (const [id, file] of [
    ['lesson_math_starter', 'content/demo/starter-math.json'],
    ['lesson_eng_starter', 'content/demo/starter-english.json'],
    ['lesson_logic_starter', 'content/demo/starter-logic.json'],
  ]) {
    const starter = lessonsMod.SEED_LESSONS[id];
    if (!starter) throw new Error(`Missing ${id}`);
    await writeJson(file, starter);
  }

  // 3. Computer Literacy roadmap index + demo starter lesson
  const clMod = await server.ssrLoadModule('/src/data/datasources/computerLiteracy.ts');
  await writeJson('content/computer-literacy/roadmap-index.json', stripAnswerKeys(clMod.COMPUTER_LITERACY_ROADMAP));
  const clStarter = clMod.COMPUTER_LITERACY_LESSONS.lesson_computer_00_01;
  if (!clStarter) throw new Error('Missing lesson_computer_00_01');
  await writeJson('content/demo/starter-computer.json', clStarter);

  // 4. Physics roadmap index + demo starter lesson + mobile flashcards asset
  const physMod = await server.ssrLoadModule('/src/data/datasources/physics.ts');
  await writeJson('content/physics/roadmap-index.json', stripAnswerKeys(physMod.PHYSICS_ROADMAP));
  const physStarter = physMod.PHYSICS_LESSONS.lesson_phys_01_01;
  if (!physStarter) throw new Error('Missing lesson_phys_01_01');
  await writeJson('content/demo/starter-physics.json', physStarter);

  const physicsFlashcards = stripAnswerKeys(
    JSON.parse(await readFile(resolve(root, 'content/physics/flashcards.json'), 'utf8')),
  );

  // 5. Turkish demo starter lesson + flashcards
  const trMod = await server.ssrLoadModule('/src/data/datasources/turkishLazy.ts');
  const trStarter = await trMod.loadTurkishLessonById('lesson_tr_a1_01');
  if (!trStarter) throw new Error('Missing lesson_tr_a1_01');
  await writeJson('content/demo/starter-turkish.json', trStarter);

  const turkishFlashcards = stripAnswerKeys(
    JSON.parse(await readFile(resolve(root, 'content/turkish/flashcards.json'), 'utf8')),
  );

  const escapeDartString = (value) =>
    JSON.stringify(value)
      .replace(/\\/g, '\\\\')
      .replace(/\$/g, '\\$')
      .replace(/'/g, "\\'");

  // Compact flashcard-only generated Dart file for Flutter SRS Hub (ZERO answer keys,
  // ~1.9 MB total vs 31.47 MiB full curriculum .g.dart banks).
  const compactFlashcardEntries = (entries) =>
    entries.map((entry) => ({
      lessonId: entry.lessonId,
      card: entry.card,
    }));

  const dartFlashcards = `// GENERATED CODE - DO NOT MODIFY BY HAND
// Pure flashcard-only catalogs for English, Physics, and Turkish SRS Hub.
// Contains ZERO lesson bodies, ZERO questions, and ZERO answer keys.

const String englishFlashcardsJson = '${escapeDartString(compactFlashcardEntries(englishFlashcards))}';
const String physicsFlashcardsJson = '${escapeDartString(compactFlashcardEntries(physicsFlashcards))}';
const String turkishFlashcardsJson = '${escapeDartString(compactFlashcardEntries(turkishFlashcards))}';
`;
  await writeText('mobile/lib/data/datasources/flashcards_catalog.g.dart', dartFlashcards);

  // 6. Logic roadmap index (lesson IDs + roadmap nodes only)
  const logicRaw = JSON.parse(await readFile(resolve(root, 'content/logic/published.json'), 'utf8'));
  await writeJson(
    'content/logic/roadmap-index.json',
    stripAnswerKeys({
      lessonIds: logicRaw.lessons.map((l) => l.id),
      roadmap: logicRaw.roadmap,
    }),
  );

  // 7. Non-spoiler Placement Metadata (ZERO correctIndex, ZERO explanation, ZERO options)
  const questionsMod = await server.ssrLoadModule('/src/data/datasources/questions.ts');
  const placementMetaByCourse = {};
  for (const [courseId, questions] of Object.entries(questionsMod.PLACEMENT_QUESTIONS)) {
    placementMetaByCourse[courseId] = questions.map((q) => ({
      id: q.id,
      courseId: q.courseId,
      skillId: q.skillId,
      ...(q.difficulty ? { difficulty: q.difficulty } : {}),
      ...(q.cefrLevel ? { cefrLevel: q.cefrLevel } : {}),
      ...(q.media ? { media: q.media } : {}),
      ...(q.textRu ? { textRu: q.textRu } : {}),
      ...(q.contextSnippet ? { contextSnippet: q.contextSnippet } : {}),
      ...(q.formulaLatex ? { formulaLatex: q.formulaLatex } : {}),
      ...(q.audioSimText ? { audioSimText: q.audioSimText } : {}),
      ...(q.audioSimSpeaker ? { audioSimSpeaker: q.audioSimSpeaker } : {}),
    }));
  }
  await writeJson('content/placement-metadata.json', stripAnswerKeys(placementMetaByCourse));

  // 8. Flutter compact placement metadata (English + Turkish non-spoiler metadata only)
  const mobilePlacementMeta = stripAnswerKeys({
    course_eng_01: placementMetaByCourse.course_eng_01 ?? [],
    course_turkish_01: placementMetaByCourse.course_turkish_01 ?? [],
  });
  const escapedDartJson = JSON.stringify(mobilePlacementMeta)
    .replace(/\\/g, '\\\\')
    .replace(/\$/g, '\\$')
    .replace(/'/g, "\\'");
  const dartPlacementMeta = `// GENERATED CODE - DO NOT MODIFY BY HAND
// Non-spoiler placement metadata (id, courseId, skillId, difficulty, cefrLevel, media).
// Contains ZERO answer keys, options, or explanations.
import 'dart:convert';

import '../../domain/entities/lesson_media.dart';
import '../../domain/entities/question.dart';

const String _placementMetadataJson = '${escapedDartJson}';

final Map<String, List<Question>> placementMetadataByCourse = _decodePlacementMetadata();

Map<String, List<Question>> _decodePlacementMetadata() {
  final raw = jsonDecode(_placementMetadataJson) as Map<String, dynamic>;
  final result = <String, List<Question>>{};
  for (final entry in raw.entries) {
    final list = (entry.value as List).whereType<Map>().map((item) {
      final m = Map<String, dynamic>.from(item);
      final rawDiff = m['difficulty']?.toString();
      final difficulty = rawDiff == 'hard'
          ? QuestionDifficulty.hard
          : rawDiff == 'medium'
              ? QuestionDifficulty.medium
              : rawDiff == 'easy'
                  ? QuestionDifficulty.easy
                  : null;
      return Question(
        id: m['id'] as String? ?? '',
        courseId: m['courseId'] as String? ?? entry.key,
        skillId: m['skillId'] as String? ?? '',
        cefrLevel: m['cefrLevel'] as String?,
        text: '',
        textRu: m['textRu'] as String?,
        contextSnippet: m['contextSnippet'] as String?,
        options: const [],
        difficulty: difficulty,
        explanation: '',
        formulaLatex: m['formulaLatex'] as String?,
        audioSimText: m['audioSimText'] as String?,
        audioSimSpeaker: m['audioSimSpeaker'] as String?,
        media: LessonMedia.tryParse(m['media']),
        isPlacement: true,
      );
    }).toList(growable: false);
    result[entry.key] = List.unmodifiable(list);
  }
  return Map.unmodifiable(result);
}
`;
  await writeText('mobile/lib/data/datasources/placement_metadata.g.dart', dartPlacementMeta);

  console.log('Generated lightweight catalogs & demo starters cleanly!');
} finally {
  await server.close();
}
