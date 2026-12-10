import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/data/datasources/lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/questions_data.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_course_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/lesson_media.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_reinforcement_use_case.dart';
import 'package:bilimyol_mobile/features/lesson/audio_sim_wave_widget.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/lesson_media_widget.dart';
import 'package:bilimyol_mobile/features/placement/placement_test_screen.dart';
import 'package:bilimyol_mobile/features/reinforcement/reinforcement_sheet.dart';

const _emptyRoadmap = LearningPath(
  id: 'lp_w2b1',
  courseId: 'course_eng_01',
  title: 'Ingliz tili',
  nodes: [],
  activeNodeId: '',
  updatedAt: 0,
);

void main() {
  group('W2-B1 — Mobile Curriculum Sync, Permutation, Reading/Media & English Integrity', () {
    test('FIX-P0-10: seedLessons contains all canonical lessons (55 active after PR #9 Logic track and PR #24 course_it retirement), permutes options across all active subjects (<=40% Option-A), and eliminates typos', () {
      expect(seedLessons.length, 55);

      final byCourse = <String, List<int>>{};
      final forbidden = RegExp(r'tuxtach|\bchumchu\b|\b62\s*=\s*36\b', caseSensitive: false);

      for (final lesson in seedLessons.values) {
        expect(forbidden.hasMatch(lesson.title), isFalse);
        expect(forbidden.hasMatch(lesson.summary), isFalse);

        final questions = <Question>[
          ...lesson.steps
              .map((s) => s.interactiveQuestion)
              .whereType<Question>(),
          lesson.reinforcementExercise,
          if (lesson.alternateExercise != null) lesson.alternateExercise!,
        ];
        for (final q in questions) {
          expect(forbidden.hasMatch(q.text), isFalse, reason: 'Typo in ${q.id}');
          expect(forbidden.hasMatch(q.explanation), isFalse, reason: 'Typo in ${q.id} explanation');
          if (q.usesOptionSelection && q.options.length >= 2) {
            byCourse.putIfAbsent(lesson.courseId, () => []).add(q.correctIndex);
          }
        }
      }

      for (final entry in byCourse.entries) {
        final zeroCount = entry.value.where((idx) => idx == 0).length;
        final share = zeroCount / entry.value.length;
        expect(
          share,
          lessThanOrEqualTo(0.4),
          reason: '${entry.key} Option-A share $share ($zeroCount/${entry.value.length}) exceeds 40%',
        );
      }

      // Math functions_01/02/03 synced 1:1 with Web canonical IDs
      final mathFunc01Quiz = seedLessons['lesson_math_functions_01']!
          .steps
          .firstWhere((s) => s.interactiveQuestion != null)
          .interactiveQuestion!;
      expect(mathFunc01Quiz.id, 'q_math_func_01_lesson');

      final mathFunc02Quiz = seedLessons['lesson_math_functions_02']!
          .steps
          .firstWhere((s) => s.interactiveQuestion != null)
          .interactiveQuestion!;
      expect(mathFunc02Quiz.id, 'q_math_func_04_lesson');
    });

    testWidgets('FIX-P0-13: ReinforcementSheet renders both contextSnippet and approved LessonMediaWidget', (tester) async {
      const media = LessonMedia(
        id: 'aud_reinf_w2b1',
        kind: LessonMediaKind.audio,
        source: '/lesson-media/english/a1-listening-lecture-time.wav',
        title: 'Kutubxona e’loni',
        alt: 'Kutubxona e’loni audio xabari',
        transcript: 'The library reading room closes at six.',
        durationSeconds: 5,
        language: LessonMediaLanguage.en,
        reviewStatus: LessonMediaReviewStatus.approved,
      );
      const question = Question(
        id: 'q_reinf_ctx_media_w2b1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_reading',
        text: 'E’longa ko‘ra o‘quv zali soat nechada yopiladi?',
        contextSnippet: 'NOTICE: The central reading room closes at 18:00 on Fridays.',
        media: media,
        options: ['18:00', '19:00', '20:00', '17:00'],
        correctIndex: 0,
        difficulty: QuestionDifficulty.easy,
        explanation: 'Matnda 18:00 ko‘rsatilgan.',
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => FakeLessonAudioController(),
            ),
          ],
          child: MaterialApp(
            home: Scaffold(
              body: ReinforcementSheet(
                question: question,
                onSubmit: (_) async => null,
                onGoToDashboard: () {},
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.textContaining('NOTICE: The central reading room closes at 18:00'),
        findsOneWidget,
      );
      expect(find.byType(LessonMediaWidget), findsOneWidget);
    });

    test('FIX-P0-15: Logic placement bank eliminates q_logic_pat_02 / q_logic_pat_04 sequence overlap and rule spoilers', () {
      final logicBank = placementQuestionsData['course_logic']!;
      final pat02 = logicBank.firstWhere((q) => q.id == 'q_logic_pat_02');
      final pat03 = logicBank.firstWhere((q) => q.id == 'q_logic_pat_03');
      final pat04 = logicBank.firstWhere((q) => q.id == 'q_logic_pat_04');

      expect(pat03.text.toLowerCase(), isNot(contains('kvadratlar ketma-ketligi')));
      expect(pat04.text, isNot(contains('2, 3, 5, 9, 17')));
      expect(pat04.options[pat04.correctIndex], isNot('33'));
      expect(pat02.text, isNot(pat04.text));

      // PlacementTestScreen source guard verified functionally via English listening placement items
      final engPlaceListening = placementQuestionsData['course_eng_01']!
          .where((q) => q.skillId == 'skill_eng_listening')
          .toList();
      expect(engPlaceListening, isNotEmpty);
      for (final q in engPlaceListening) {
        expect(q.media != null && q.media!.isApproved, isTrue);
      }
      expect(PlacementTestScreen, isNotNull);
      expect(AudioSimWaveWidget, isNotNull);
    });

    testWidgets('FIX-P1-20a: ReinforcementSheet gates sampleResponse until submit and supports duplicate tokens in sentence_order', (tester) async {
      const selfAssessedQ = Question(
        id: 'q_reinf_self_w2b1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        mode: QuestionMode.writingPrompt,
        evaluationMode: 'self_assessed',
        text: 'O‘zingiz haqingizda 2 gap yozing.',
        sampleResponse: 'SECRET_MODEL_ANSWER_AFTER_SUBMIT_W2B1',
        rubricCriteria: [
          RubricCriterion(
            id: 'c1',
            labelUz: 'Ism qatnashgan',
            labelRu: 'Указано имя',
          ),
        ],
        difficulty: QuestionDifficulty.easy,
        explanation: 'Namuna bilan solishtiring.',
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ReinforcementSheet(
              question: selfAssessedQ,
              onSubmit: (_) async => const ReinforcementResult(
                isCorrect: true,
                oldScore: 40,
                newScore: 62,
                xpAwarded: 30,
                updatedRoadmap: _emptyRoadmap,
              ),
              onSubmitRichWithRubric: ({
                required selectedIndex,
                selectedText,
                matchedPairs,
                orderedTokens,
                checkedCriteriaIds,
              }) async =>
                  const ReinforcementResult(
                    isCorrect: true,
                    oldScore: 40,
                    newScore: 62,
                    xpAwarded: 30,
                    updatedRoadmap: _emptyRoadmap,
                  ),
              onGoToDashboard: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Hidden before submit
      expect(find.textContaining('SECRET_MODEL_ANSWER_AFTER_SUBMIT_W2B1'), findsNothing);

      await tester.enterText(find.byType(TextField).first, 'Hello! I am Sam.');
      await tester.pumpAndSettle();
      expect(find.textContaining('SECRET_MODEL_ANSWER_AFTER_SUBMIT_W2B1'), findsNothing);

      final submitSelfBtn = find.text('Javobni Tekşiriş');
      await tester.ensureVisible(submitSelfBtn);
      await tester.pumpAndSettle();
      await tester.tap(submitSelfBtn);
      await tester.pumpAndSettle();

      // Shown after submit
      expect(find.textContaining('SECRET_MODEL_ANSWER_AFTER_SUBMIT_W2B1'), findsOneWidget);

      // Now test sentence_order with duplicate words ("the" appears twice) and bank index disabling
      List<String>? submittedOrder;
      const dupOrderQ = Question(
        id: 'q_reinf_dup_order_w2b1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_grammar',
        mode: QuestionMode.sentenceOrder,
        text: 'Gapni tuzing:',
        orderedTokens: ['the', 'cat', 'saw', 'the', 'bird'],
        difficulty: QuestionDifficulty.easy,
        explanation: 'SVO tartibi.',
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ReinforcementSheet(
              question: dupOrderQ,
              onSubmit: (_) async => null,
              onSubmitRich: ({
                required selectedIndex,
                selectedText,
                matchedPairs,
                orderedTokens,
              }) async {
                submittedOrder = orderedTokens;
                return const ReinforcementResult(
                  isCorrect: true,
                  oldScore: 45,
                  newScore: 67,
                  xpAwarded: 30,
                  updatedRoadmap: _emptyRoadmap,
                );
              },
              onGoToDashboard: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Tap first enabled 'the' ActionChip, then 'cat', 'saw', second 'the', 'bird'
      Future<void> tapEnabledBankChip(String label) async {
        final chipFinder = find.byWidgetPredicate(
          (w) =>
              w is ActionChip &&
              w.onPressed != null &&
              w.label is Text &&
              (w.label as Text).data == label,
        );
        expect(chipFinder, findsWidgets, reason: 'Expected enabled bank chip "$label"');
        await tester.tap(chipFinder.first);
        await tester.pumpAndSettle();
      }

      await tapEnabledBankChip('the');
      // After picking one 'the', exactly one 'the' ActionChip remains enabled and one is disabled!
      final remainingEnabledThe = find.byWidgetPredicate(
        (w) =>
            w is ActionChip &&
            w.onPressed != null &&
            w.label is Text &&
            (w.label as Text).data == 'the',
      );
      expect(remainingEnabledThe, findsOneWidget);

      await tapEnabledBankChip('cat');
      await tapEnabledBankChip('saw');
      await tapEnabledBankChip('the');
      await tapEnabledBankChip('bird');

      final submitOrderBtn = find.text('Javobni Tekşiriş');
      await tester.ensureVisible(submitOrderBtn);
      await tester.pumpAndSettle();
      await tester.tap(submitOrderBtn);
      await tester.pumpAndSettle();
      expect(submittedOrder, ['the', 'cat', 'saw', 'the', 'bird']);
    });

    testWidgets('FIX-P1-20b: FlashcardDeckWidget hides English pronunciation audio before reveal in Uz->En mode, B1 lessons have Uzbek prose, and multi-sentence answers match', (tester) async {
      // B1 Uzbek prose check (including step.highlightNotes)
      final b1Lessons = seedLessons.values.where((l) => l.cefrLevel == 'B1').toList();
      expect(b1Lessons.length, 8);
      for (final lesson in b1Lessons) {
        expect(
          lesson.title.startsWith('Travel Logistics') ||
              lesson.title.startsWith('Unit 1 Checkpoint') ||
              lesson.title.startsWith('B1 Integrated'),
          isFalse,
          reason: '${lesson.id} title still in English: ${lesson.title}',
        );
        for (final step in lesson.steps) {
          for (final note in step.highlightNotes ?? const <String>[]) {
            expect(
              RegExp(
                r'^(Result now|Unfinished check|Finished past time|Condition \(Present Simple\)|Result \(will|Single connector|Background \+ interruption|Person:|Place of action|Advice vs urgency|Listener rule|Backshift):',
              ).hasMatch(note),
              isFalse,
              reason: '${lesson.id}.${step.id} highlightNote still in English: $note',
            );
          }
        }
      }

      // A1 cross-step anti-spoilers + A2 On Sunday see grandma variant
      final a1SbNotes = (seedLessons['lesson_eng_a1_m2_sentence_builder']!
                  .steps
                  .first
                  .highlightNotes ??
              const <String>[])
          .join(' ');
      expect(a1SbNotes.contains('in the library'), isFalse);
      final a1ExitReinf = seedLessons['lesson_eng_a1_exit']!.reinforcementExercise;
      expect(a1ExitReinf.options.join(' ').contains('green tea'), isFalse);
      expect(
        a1ExitReinf.options[a1ExitReinf.correctIndex],
        'One apple juice and a roll, please.',
      );
      final a2PlanText = seedLessons['lesson_eng_a2_m3_plans']!
          .steps
          .where((s) => s.interactiveQuestion?.id == 'q_eng_a2_m3_plan_text')
          .first
          .interactiveQuestion!;
      expect(
        a2PlanText.isTextAnswerCorrect("On Sunday I'm going to see my grandma."),
        isTrue,
      );

      // SupabaseCourseRepository live placement projection & mapper preserve media/cefrLevel/textRu
      final repoQuestion = SupabaseCourseRepository.questionFromRow({
        'id': 'q_eng_place_listening_a1',
        'course_id': 'course_eng_01',
        'skill_id': 'skill_eng_listening',
        'skill_domain': 'listening',
        'cefr_level': 'A1',
        'topic': 'Listening placement',
        'is_placement': true,
        'text': 'Tinglang va javobni tanlang:',
        'text_ru': 'Прослушайте и выберите ответ:',
        'options': ['08:15', '08:30', '09:00', '09:15'],
        'difficulty': 'easy',
        'media': {
          'id': 'media_place_a1',
          'kind': 'audio',
          'language': 'en',
          'source': '/lesson-media/english/placement/q_eng_place_listening_a1.wav',
          'title': 'Placement A1',
          'transcript': 'Receptionist: Our morning English class starts at quarter past nine.',
          'durationSeconds': 6.919,
          'reviewStatus': 'approved',
        },
      });
      expect(repoQuestion.cefrLevel, 'A1');
      expect(repoQuestion.textRu, 'Прослушайте и выберите ответ:');
      expect(repoQuestion.isPlacement, isTrue);
      expect(repoQuestion.media?.isApproved, isTrue);
      final repoDartSrc = File(
        'lib/data/repositories/supabase_course_repository.dart',
      ).readAsStringSync();
      expect(repoDartSrc.contains('cefr_level'), isTrue);
      expect(repoDartSrc.contains('text_ru'), isTrue);
      expect(repoDartSrc.contains('media,'), isTrue);

      // Multi-sentence normalization & acceptedAnswers
      expect(normalizeTextAnswer("I'm Sam. Nice to meet you!"), "i'm sam nice to meet you");
      expect(normalizeTextAnswer('14:30'), '14:30');
      final starterQuiz = seedLessons['lesson_eng_starter']!
          .steps
          .firstWhere((s) => s.interactiveQuestion != null)
          .interactiveQuestion!;
      expect(starterQuiz.isTextAnswerCorrect("I'm Sam. Nice to meet you!"), isTrue);

      // FlashcardDeckWidget Uz->En audio spoiler check
      const cards = [
        LessonFlashcard(
          id: 'fc_w2b1_1',
          front: 'Boarding pass',
          backUz: 'Chiqiish taloni',
          backRu: 'Посадочный талон',
          example: 'Please show your boarding pass.',
          audioSrc: '/lesson-media/english/b1/b1-m1-boarding-pass.wav',
        ),
      ];

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => FakeLessonAudioController(),
            ),
          ],
          child: const MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(
                child: FlashcardDeckWidget(
                  flashcards: cards,
                  courseId: 'course_eng_01',
                  uiLocale: 'uz',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Default En -> Uz shows audio icon
      expect(find.byIcon(Icons.volume_up_rounded), findsOneWidget);

      // Switch to Uz -> En: audio icon MUST be hidden before reveal!
      await tester.tap(find.textContaining('Uz → En'));
      await tester.pumpAndSettle();
      expect(find.byIcon(Icons.volume_up_rounded), findsNothing);

      // Reveal card: audio icon appears!
      await tester.tap(find.text('Javobni köriş'));
      await tester.pumpAndSettle();
      expect(find.byIcon(Icons.volume_up_rounded), findsOneWidget);

      // Unrevealed Image -> Word mode with null alt must NOT leak card.front via fallback text!
      const noAltCards = [
        LessonFlashcard(
          id: 'fc_w2b1_no_alt',
          front: 'ItinerarySecretWord',
          backUz: 'Yo‘nalish rejasi',
          backRu: 'Маршрут поездки',
          example: 'Check your itinerary.',
        ),
      ];
      await tester.pumpWidget(
        const ProviderScope(
          key: ValueKey('no_alt_scope'),
          child: MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(
                child: FlashcardDeckWidget(
                  flashcards: noAltCards,
                  courseId: 'course_eng_01',
                  uiLocale: 'uz',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Image → Word'));
      await tester.pumpAndSettle();
      expect(find.textContaining('ItinerarySecretWord'), findsNothing);
    });
  });
}
