import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/datasources/courses_data.dart';
import 'package:bilimyol_mobile/data/datasources/demo_ai_data.dart';
import 'package:bilimyol_mobile/data/datasources/lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/questions_data.dart';
import 'package:bilimyol_mobile/data/datasources/roadmaps_data.dart';
import 'package:bilimyol_mobile/data/datasources/skills_data.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/domain/entities/lesson_media.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_lesson_answer_use_case.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:bilimyol_mobile/features/lesson/lesson_media_widget.dart';

File _resolveRepoFile(String relativePath) {
  final direct = File(relativePath);
  if (direct.existsSync()) return direct;
  final parent = File('../$relativePath');
  if (parent.existsSync()) return parent;
  throw StateError('Missing file: $relativePath');
}

void main() {
  group('W2-B4 — Mobile Russian Localization, Media/Video, Attribution & Accuracy', () {
    test('FIX-P1-06 & FIX-P2-05: Mobile courses, skills, roadmap nodes, STEM lessons, and placement support complete Russian localization', () {
      for (final c in seedCourses) {
        expect(c.titleRu?.trim().isNotEmpty, isTrue, reason: '${c.id} missing titleRu');
        expect(c.descriptionRu?.trim().isNotEmpty, isTrue, reason: '${c.id} missing descriptionRu');
      }

      for (final sk in seedSkills) {
        final dyn = sk as dynamic;
        // Will fail until Skill defines nameRu / descriptionRu
        expect((dyn.nameRu as String?)?.trim().isNotEmpty, isTrue, reason: '${sk.id} missing nameRu');
        expect((dyn.descriptionRu as String?)?.trim().isNotEmpty, isTrue, reason: '${sk.id} missing descriptionRu');
      }

      for (final courseId in ['course_math_01', 'course_it', 'course_logic']) {
        for (final node in seedRoadmapNodes[courseId] ?? const []) {
          expect(node.titleRu?.trim().isNotEmpty, isTrue, reason: '${node.id} missing titleRu');
          expect(node.descriptionRu?.trim().isNotEmpty, isTrue, reason: '${node.id} missing descriptionRu');
        }
        for (final pq in placementQuestionsData[courseId] ?? const <Question>[]) {
          expect(pq.textRu?.trim().isNotEmpty, isTrue, reason: '${pq.id} missing textRu');
          expect(pq.explanationRu?.trim().isNotEmpty, isTrue, reason: '${pq.id} missing explanationRu');
        }
      }

      for (final lesson in seedLessons.values.where((l) => l.courseId != 'course_eng_01')) {
        expect(lesson.titleRu?.trim().isNotEmpty, isTrue, reason: '${lesson.id} missing titleRu');
        expect(lesson.summaryRu?.trim().isNotEmpty, isTrue, reason: '${lesson.id} missing summaryRu');
        for (final step in lesson.steps) {
          expect(step.titleRu?.trim().isNotEmpty, isTrue, reason: '${lesson.id}.${step.id} missing titleRu');
          expect(step.contentRu?.trim().isNotEmpty, isTrue, reason: '${lesson.id}.${step.id} missing contentRu');
        }
      }
    });

    testWidgets('FIX-P1-23 & FIX-P1-24: LessonMediaWidget renders Video label for video kind, shows attribution, and hides shared-PNG Image -> Word', (tester) async {
      const videoMedia = LessonMedia(
        id: 'media_test_video',
        kind: LessonMediaKind.video,
        language: LessonMediaLanguage.uz,
        source: '/lesson-media/english/a1-starter-dialogue.mp4',
        title: 'Qo‘shish videosi',
        titleRu: 'Видео сложения',
        transcript: '2 + 3 = 5',
        attribution: 'Illustrative Mathematics · CC BY',
        reviewStatus: LessonMediaReviewStatus.approved,
      );

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: const Scaffold(
              body: SingleChildScrollView(
                child: LessonMediaWidget(
                  media: videoMedia,
                  uiLocale: 'ru',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Видео'), findsOneWidget);
      expect(find.text('Аудио'), findsNothing);
      expect(find.textContaining('Illustrative Mathematics'), findsOneWidget);

      final sharedDeck = seedLessons['lesson_eng_a2_m1_directions']!
          .steps
          .firstWhere((s) => s.flashcards != null && s.flashcards!.isNotEmpty)
          .flashcards!;
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: SingleChildScrollView(
                child: FlashcardDeckWidget(
                  courseId: 'course_eng_01',
                  flashcards: sharedDeck,
                  uiLocale: 'ru',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.text('Image → Word'), findsNothing);
    });

    test('FIX-P2-02 & FIX-P2-13: GenAm IPA, fixed A2/B1 glosses, Math/IT/Logic distractor feedback, DEMO_AI_RESPONSES, and Math sources parity', () {
      final sourcesJson = jsonDecode(_resolveRepoFile('content/math-pilot/sources.json').readAsStringSync()) as List;
      expect(sourcesJson.length, greaterThanOrEqualTo(2));

      final starterCard = seedLessons['lesson_eng_starter']!.steps
          .firstWhere((s) => s.flashcards != null)
          .flashcards!
          .first;
      expect(starterCard.ipaAmE, isNotNull);
      expect(starterCard.ipaAmE, isNot(contains('ɒ')));

      for (final lesson in seedLessons.values.where((l) => l.courseId == 'course_math_01')) {
        final qs = [
          ...lesson.steps.map((s) => s.interactiveQuestion).whereType<Question>(),
          lesson.reinforcementExercise,
        ];
        for (final q in qs) {
          if (q.mode != QuestionMode.multipleChoice || q.options.length < 2) continue;
          for (var i = 0; i < q.options.length; i++) {
            if (i == q.correctIndex) continue;
            final fb = q.mistakeFeedbackByOption[q.options[i]];
            expect(fb, isNotNull, reason: '${q.id} missing mistakeFeedbackByOption for ${q.options[i]}');
            expect(fb!.uz.trim().isNotEmpty, isTrue);
            expect(fb.ru.trim().isNotEmpty, isTrue);
          }
        }
      }
      // PR #9 canonical 12-lesson Logic track provides localized uz/ru explanations per question.
      final logicLessons = seedLessons.values.where((l) => l.courseId == 'course_logic').toList();
      expect(logicLessons.length, 12);
      for (final lesson in logicLessons) {
        for (final q in [
          ...lesson.steps.map((s) => s.interactiveQuestion).whereType<Question>(),
          lesson.reinforcementExercise,
        ]) {
          expect(q.explanation.trim().isNotEmpty, isTrue, reason: '${q.id} missing uz explanation');
          expect((q.explanationRu ?? '').trim().isNotEmpty, isTrue, reason: '${q.id} missing ru explanation');
        }
      }

      expect(demoAiResponsesData.containsKey('q_eng_lesson_interactive'), isFalse);
      expect(demoAiResponsesData.containsKey('q_it_py_01') || demoAiResponsesData.containsKey('q_lesson_it_starter_quiz'), isTrue);
      expect(SupabaseConfig.isDemoModeAllowed, isTrue);
    });

    test('FIX-P1-06: SubmitLessonAnswerUseCase wordMatch selectedOption localizes rightRu in Russian mode', () async {
      final repo = InMemoryLearnerRepository();
      final useCase = SubmitLessonAnswerUseCase(repo);
      final greetings = seedLessons['lesson_eng_a1_m1_greetings']!;
      final wmQ = greetings.steps
          .map((s) => s.interactiveQuestion)
          .whereType<Question>()
          .firstWhere((q) => q.mode == QuestionMode.wordMatch);
      final p0 = wmQ.matchPairs[0];
      final p1 = wmQ.matchPairs[1];

      final res = await useCase.execute(
        question: wmQ,
        selectedIndex: 0,
        matchedPairs: {p0.id: p1.right},
        lessonId: greetings.id,
        uiLocale: 'ru',
      );
      expect(res.isCorrect, isFalse);
      expect(res.selectedOption, contains(p1.rightRu ?? ''));
      expect(res.selectedOption, isNot(contains(p1.right)));
    });

    testWidgets('FIX-P2-01: InteractiveLessonScreen exposes pedagogy17 grammar rule & structure beyond Step 1', (tester) async {
      TestWidgetsFlutterBinding.ensureInitialized();
      GoogleFonts.config.allowRuntimeFetching = false;
      SharedPreferences.setMockInitialValues({});
      final container = ProviderContainer(
        overrides: [
          lessonAudioControllerFactoryProvider.overrideWithValue(
            () => FakeLessonAudioController(),
          ),
        ],
      );
      addTearDown(container.dispose);

      await container.read(appSettingsProvider.notifier).setLocale('ru');
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      await container.read(courseStateNotifierProvider.notifier).selectCourse('course_eng_01');
      await container.read(lessonSessionNotifierProvider.notifier).startLesson('lesson_eng_starter');
      await container.read(lessonSessionNotifierProvider.notifier).nextStep(uiLocale: 'ru');

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            locale: const Locale('ru'),
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            theme: AppTheme.lightTheme,
            home: const InteractiveLessonScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final panelTitle = find.text('Грамматическая памятка, произношение и цель урока');
      expect(panelTitle, findsOneWidget);
      await tester.ensureVisible(panelTitle);
      await tester.tap(panelTitle);
      await tester.pumpAndSettle();
      expect(find.text("I'm + Name / My name is + Name"), findsOneWidget);
      expect(find.text("I'm [Name] / My name is [Name]"), findsOneWidget);
    });
  });
}
