import 'package:flutter/material.dart';
import 'package:flutter_math_fork/flutter_math.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/l10n/course_localization.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/math_text.dart';
import 'package:bilimyol_mobile/data/datasources/english/cefr_skeleton_data.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/lesson_media.dart';
import 'package:bilimyol_mobile/domain/entities/skill.dart';
import 'package:bilimyol_mobile/domain/entities/skill_score.dart';
import 'package:bilimyol_mobile/domain/personalization/route_engine.dart';
import 'package:bilimyol_mobile/domain/placement/placement_rpc_mapping.dart';
import 'package:bilimyol_mobile/features/ai_tutor/yolchi_bubble.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/lesson_media_widget.dart';
import 'package:bilimyol_mobile/features/lesson/math_function_graph_widget.dart';
import 'package:bilimyol_mobile/features/profile/profile_screen.dart';

void main() {
  group('Wave 9 M1: Online repository select & parsing parity', () {
    test('SupabaseLessonRepository roadmap select includes CEFR, RU, and rich exercise columns', () {
      const cols = SupabaseLessonRepository.baseRoadmapSelectColumns;
      for (final col in [
        'cefr_level',
        'title_ru',
        'description_ru',
        'module_title_ru',
        'can_do_objective_ru',
        'skill_domain',
        'unit_id',
        'has_rich_exercise',
        'task_kind',
      ]) {
        expect(cols, contains(col), reason: 'Missing roadmap select column $col');
      }

      final parsed = SupabaseLessonRepository.parseRoadmapNode({
        'id': 'node_eng_b1_01',
        'course_id': 'course_eng_01',
        'skill_id': 'skill_eng_grammar',
        'skill_domain': 'grammar',
        'cefr_level': 'B1',
        'module_id': 'mod_eng_b1_m1',
        'module_title': 'Sayohat va kundalik tajribalar',
        'module_title_ru': 'Путешествия и личный опыт',
        'unit_id': 'unit_eng_b1_1',
        'can_do_objective': 'Present Perfect bilan tajriba aytadi',
        'can_do_objective_ru': 'Описывает опыт с Present Perfect',
        'node_kind': 'lesson',
        'is_checkpoint': false,
        'has_rich_exercise': true,
        'task_kind': 'sentence_order',
        'title': 'Present Perfect',
        'title_ru': 'Настоящее совершённое время',
        'description': 'Tajribalar haqida gapiriş',
        'description_ru': 'Разговор о личном опыте',
        'prerequisites': <String>[],
        'required_score': 70,
        'is_reinforcement': false,
        'target_lesson_id': 'lesson_eng_b1_m1_travel',
        'estimated_minutes': 15,
        'order_index': 25,
      });

      expect(parsed.cefrLevel, 'B1');
      expect(parsed.skillDomain, 'grammar');
      expect(parsed.unitId, 'unit_eng_b1_1');
      expect(parsed.hasRichExercise, isTrue);
      expect(parsed.taskKind, 'sentence_order');
      expect(parsed.titleRu, 'Настоящее совершённое время');
      expect(parsed.descriptionRu, 'Разговор о личном опыте');
      expect(parsed.localizedModuleTitle('ru'), 'Путешествия и личный опыт');
      expect(
        parsed.localizedModuleTitle('en'),
        'Module 1: Travel & everyday experiences',
      );
      expect(parsed.localizedCanDo('ru'), 'Описывает опыт с Present Perfect');
    });

    test('SupabaseCourseRepository selects RU skill columns and placement media/RU columns', () {
      expect(SupabaseCourseRepository.skillsSelectColumns, contains('name_ru'));
      expect(
        SupabaseCourseRepository.skillsSelectColumns,
        contains('description_ru'),
      );
      expect(
        SupabaseCourseRepository.placementQuestionsSelectColumns,
        contains('media'),
      );
      expect(
        SupabaseCourseRepository.placementQuestionsSelectColumns,
        contains('text_ru'),
      );
      expect(
        SupabaseCourseRepository.placementQuestionsSelectColumns,
        contains('options_ru'),
      );

      final q = PlacementRpcMapping.questionFromRow({
        'id': 'q_place_media_1',
        'course_id': 'course_eng_01',
        'skill_id': 'skill_eng_listening',
        'text': 'Listen and choose',
        'text_ru': 'Прослушайте и выберите',
        'options': ['Option A', 'Option B'],
        'options_ru': ['Вариант А', 'Вариант Б'],
        'cefr_level': 'A2',
        'media': {
          'id': 'm_place_1',
          'kind': 'image',
          'language': 'en',
          'source': '/lesson-media/english/a1/classroom.png',
          'title': 'Classroom scene',
          'alt': 'Students in classroom',
          'reviewStatus': 'approved',
        },
      });
      expect(q.textRu, 'Прослушайте и выберите');
      expect(q.optionsRu, ['Вариант А', 'Вариант Б']);
      expect(q.media, isNotNull);
      expect(q.media!.id, 'm_place_1');
    });
  });

  group('Wave 9 M3: MathText Markdown (**bold**, `code`) + LaTeX parity', () {
    testWidgets('renders bold, inline code, and LaTeX without mutating math segments', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: const Scaffold(
            body: MathText(
              r'Use **bold text** and `x = 5` with formula $x^2 + 1$',
              style: TextStyle(fontSize: 15, color: Colors.black),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(Math), findsOneWidget);
      final richTexts = tester.widgetList<Text>(find.byType(Text));
      final richSpans = <TextSpan>[];
      void collectSpans(InlineSpan span) {
        if (span is TextSpan) {
          richSpans.add(span);
          span.children?.forEach(collectSpans);
        }
      }

      for (final widget in richTexts) {
        final ts = widget.textSpan;
        if (ts != null) collectSpans(ts);
      }

      expect(
        richSpans.any(
          (s) => s.text == 'bold text' && s.style?.fontWeight == FontWeight.w800,
        ),
        isTrue,
        reason: '**bold text** must render as bold TextSpan',
      );
      expect(
        richSpans.any(
          (s) => s.text == 'x = 5' && s.style?.fontFamily == 'JetBrains Mono',
        ),
        isTrue,
        reason: '`x = 5` must render as monospace tinted TextSpan',
      );
      expect(
        richSpans.any((s) => (s.text ?? '').contains('**')),
        isFalse,
        reason: 'Raw ** markers should not remain in rendered text',
      );
    });

    testWidgets('never parses markdown inside LaTeX math segments', (tester) async {
      const input = r'Formula $a**b$ and **outside**';
      final segments = parseMathTextSegments(input);
      expect(segments.length, 3);
      expect(segments[1].kind, MathSegmentKind.inlineMath);
      expect(segments[1].value, 'a**b');

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.darkTheme,
          home: const Scaffold(
            body: YolchiBubble(
              id: 'b_1',
              message: r'Result is **important** (`ok`) with $y = 2x$',
              isYolchi: true,
              isStreaming: false,
              time: '12:00',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(MathText), findsOneWidget);
      expect(find.byType(Math), findsOneWidget);
    });
  });

  group('Wave 9 M5: Localization, RouteEngine EN reinforcement, Orthography & Flashcards', () {
    test('RouteEngine attaches English titleEn and descriptionEn to reinforcement nodes', () {
      const baseNode = LearningPathNode(
        id: 'node_math_eq',
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
        title: 'Tenglamalar',
        titleRu: 'Уравнения',
        description: 'Tenglamalarni yeçiş',
        prerequisites: [],
        requiredScore: 50,
        status: NodeStatus.available,
        isReinforcement: false,
        estimatedMinutes: 15,
        order: 1,
      );

      final path = RouteEngine.adaptRoadmap(
        courseId: 'course_math_01',
        baseNodes: const [baseNode],
        skillScores: const {
          'skill_math_equations': SkillScore(
            skillId: 'skill_math_equations',
            courseId: 'course_math_01',
            score: 30,
            lastUpdated: 0,
            masteryLevel: MasteryLevel.needsRemediation,
          ),
        },
        completedNodeIds: const [],
        completedReinforcementIds: const [],
      );

      final reinf = path.nodes.firstWhere((n) => n.isReinforcement);
      expect(reinf.titleEn, 'Reinforcement: Equations');
      expect(reinf.localizedTitle('en'), 'Reinforcement: Equations');
      expect(
        reinf.descriptionEn,
        contains('Yölçi AI recommendation: reinforcement practice'),
      );
      expect(reinf.localizedDescription('en'), contains('Equations'));
    });

    test('AppStrings.shortWeekdays uses updated Uzbek orthography Dş/Sş', () {
      expect(AppStrings.uz.shortWeekdays, [
        'Yak',
        'Dş',
        'Sş',
        'Çor',
        'Pay',
        'Jum',
        'Şan',
      ]);
      expect(AppStrings.uz.shortWeekdays, isNot(contains('Dsh')));
      expect(AppStrings.uz.shortWeekdays, isNot(contains('Ssh')));
    });

    test('course_localization.dart resolves EN/RU skill, module, and CEFR titles', () {
      const skill = Skill(
        id: 'skill_phys_04',
        courseId: 'course_physics_01',
        name: 'Elektr va magnetizm',
        code: 'PHYS-04',
        description: 'Elektrostatika va zanjirlar',
        order: 4,
        iconName: 'zap',
      );
      expect(skill.localizedName('en'), 'Electricity & magnetism');
      expect(skill.localizedName('ru'), 'Электричество и магнетизм');
      expect(
        skill.localizedDescription('en'),
        'Electrostatics, circuits, and electromagnetism.',
      );
      expect(
        localizedModuleTitle(
          moduleId: 'phys_m04',
          moduleTitle: 'Elektr',
          uiLocale: 'en',
        ),
        'Electricity & magnetism: electrostatics, circuits, induction & AC',
      );
      expect(cefrSkeletonLevels.first.localizedTitle('en'), 'A1 — Elementary');
      expect(
        cefrSkeletonLevels.first.modules.first.localizedTitle('en'),
        'Module 1: Introductions & greetings',
      );
    });

    testWidgets('FlashcardDeckWidget uses Tr/Formula mode labels for Turkish and Physics', (tester) async {
      const card = LessonFlashcard(
        id: 'fc_1',
        front: 'Merhaba',
        backUz: 'Salom',
        backRu: 'Привет',
        example: 'Merhaba, nasılsın?',
        exampleUz: 'Salom, qalaysan?',
        exampleRu: 'Привет, как дела?',
      );

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            home: const Scaffold(
              body: SingleChildScrollView(
                child: FlashcardDeckWidget(
                  courseId: 'course_turkish_01',
                  flashcards: [card],
                  uiLocale: 'uz',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Tr → Uz'), findsOneWidget);
      expect(find.text('Uz → Tr'), findsOneWidget);
      expect(find.text('En → Uz'), findsNothing);

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('en'),
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            home: const Scaffold(
              body: SingleChildScrollView(
                child: FlashcardDeckWidget(
                  courseId: 'course_physics_01',
                  flashcards: [card],
                  uiLocale: 'en',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Formula → Meaning'), findsOneWidget);
      expect(find.text('Meaning → Formula'), findsOneWidget);
      expect(find.text('En → Uz'), findsNothing);
    });
  });

  group('Wave 9 M4/M6: Phone-only Profile, Dynamic Graph Header & Video Badge', () {
    testWidgets('ProfileScreen displays phone and hides password reset for phone-only users', (tester) async {
      SharedPreferences.setMockInitialValues({});
      demoSessionActive.value = false;
      final storage = LocalStorageService();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          initialAppSettingsProvider.overrideWithValue(
            const AppSettingsState(localeCode: 'en'),
          ),
          learnerRepositoryProvider.overrideWithValue(
            InMemoryLearnerRepository(storage: storage),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          signedInAccountProvider.overrideWithValue((
            id: 'user_phone_only',
            email: '',
            phone: '+998901234567',
          )),
        ],
      );
      addTearDown(container.dispose);
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();

      final router = GoRouter(
        initialLocation: '/profile',
        routes: [
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
        ],
      );

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AppTheme.lightTheme,
            locale: const Locale('en'),
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('+998901234567'), findsOneWidget);
      expect(find.text(AppStrings.en.profileResetPassword), findsNothing);
    });

    testWidgets('MathFunctionGraphWidget header displays dynamic _spec.label without hardcoded 2x + 3', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          locale: const Locale('en'),
          localizationsDelegates: AppStrings.localizationsDelegates,
          supportedLocales: AppStrings.supportedLocales,
          home: const Scaffold(
            body: MathFunctionGraphWidget(
              visualModelData: LessonVisualModelData(
                type: 'function_graph',
                functionExpr: 'y = 3x - 1',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Interactive graph: y = 3x - 1'), findsOneWidget);
      expect(find.textContaining('2x + 3'), findsNothing);
    });

    testWidgets('LessonMediaWidget labels video kind as Video instead of Audio', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('en'),
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            home: const Scaffold(
              body: SingleChildScrollView(
                child: LessonMediaWidget(
                  uiLocale: 'en',
                  media: LessonMedia(
                    id: 'vid_1',
                    kind: LessonMediaKind.video,
                    language: LessonMediaLanguage.en,
                    source: '/lesson-media/english/a1/sample.mp4',
                    title: 'Sample clip',
                    transcript: 'Hello there.',
                    captions: '/lesson-media/english/a1/sample.vtt',
                    durationSeconds: 12,
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Video'), findsOneWidget);
      expect(find.text('Audio'), findsNothing);
    });
  });
}
