import 'dart:math' as math;
import 'dart:ui' show Tristate;

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_semantic_colors.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/theme/app_typography.dart';
import 'package:bilimyol_mobile/core/widgets/app_button.dart';
import 'package:bilimyol_mobile/core/widgets/bilimyol_bottom_nav.dart';
import 'package:bilimyol_mobile/core/widgets/demo_control_bar.dart';
import 'package:bilimyol_mobile/core/widgets/edtech_section_header.dart';
import 'package:bilimyol_mobile/core/widgets/learning_text_widget.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/lesson_media.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/personalization/adaptive_cycle_engine.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_reinforcement_use_case.dart';
import 'package:bilimyol_mobile/features/ai_tutor/yolchi_bubble.dart';
import 'package:bilimyol_mobile/features/auth/forgot_password_screen.dart';
import 'package:bilimyol_mobile/features/auth/login_screen.dart';
import 'package:bilimyol_mobile/features/auth/register_screen.dart';
import 'package:bilimyol_mobile/features/auth/reset_password_screen.dart';
import 'package:bilimyol_mobile/features/auth/welcome_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/widgets/adaptive_cycle_card.dart';
import 'package:bilimyol_mobile/features/lesson/audio_sim_wave_widget.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/lesson_media_widget.dart';
import 'package:bilimyol_mobile/features/lesson/math_function_graph_widget.dart';
import 'package:bilimyol_mobile/features/onboarding/onboarding_screen.dart';
import 'package:bilimyol_mobile/features/progress/progress_screen.dart';
import 'package:bilimyol_mobile/features/reinforcement/reinforcement_sheet.dart';
import 'package:bilimyol_mobile/features/roadmap/roadmap_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

double _relativeLuminance(Color c) {
  double lin(double ch) =>
      ch <= 0.03928 ? ch / 12.92 : math.pow((ch + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

double _contrastRatio(Color a, Color b) {
  final l1 = _relativeLuminance(a);
  final l2 = _relativeLuminance(b);
  final lighter = math.max(l1, l2);
  final darker = math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('W5-B2 Accessibility, Keyboard Occlusion, Semantics & Mobile UX', () {
    testWidgets(
      'FIX-P0-21: ReinforcementSheet lifts TextField and Submit button above 320dp software keyboard',
      (tester) async {
        tester.view.physicalSize = const Size(390, 812);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        final fillQuestion = Question(
          id: 'q_reinf_fill_w5b2',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '3x = 12 bo‘lsa, x = ?',
          options: const [],
          correctIndex: -1,
          difficulty: QuestionDifficulty.easy,
          explanation: '12 / 3 = 4.',
          mode: QuestionMode.textInput,
          acceptedAnswers: const ['4'],
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            locale: const Locale('uz'),
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(
                size: const Size(390, 812),
                viewInsets: const EdgeInsets.only(bottom: 320),
              ),
              child: child!,
            ),
            home: Builder(
              builder: (ctx) => Scaffold(
                body: Center(
                  child: ElevatedButton(
                    onPressed: () {
                      showModalBottomSheet<void>(
                        context: ctx,
                        isScrollControlled: true,
                        builder: (_) => ReinforcementSheet(
                          question: fillQuestion,
                          onGoToDashboard: () {},
                          onSubmit: (_) async => const ReinforcementResult(
                            isCorrect: true,
                            oldScore: 40,
                            newScore: 70,
                            xpAwarded: 5,
                            updatedRoadmap: LearningPath(
                              id: 'path_test',
                              courseId: 'course_math_01',
                              title: 'Matematika',
                              nodes: [],
                              activeNodeId: '',
                              updatedAt: 0,
                            ),
                            explanation: '12 / 3 = 4.',
                          ),
                        ),
                      );
                    },
                    child: const Text('Open sheet'),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.tap(find.text('Open sheet'));
        await tester.pumpAndSettle();

        final textFieldRect = tester.getRect(find.byType(TextField));
        final submitRect = tester.getRect(find.byType(AppButton));
        // Visible area above 320dp keyboard is y <= 812 - 320 = 492
        expect(textFieldRect.bottom, lessThanOrEqualTo(492.0));
        expect(submitRect.bottom, lessThanOrEqualTo(492.0));
      },
    );

    testWidgets(
      'FIX-P0-21: Disabled AppButton exposes disabled Semantics and distinct muted styling',
      (tester) async {
        final handle = tester.ensureSemantics();
        try {
          await tester.pumpWidget(
            MaterialApp(
              theme: AppTheme.lightTheme,
              home: Scaffold(
                body: Column(
                  children: [
                    const AppButton(
                      text: 'Davom etish',
                      rightIcon: Icon(
                        Icons.arrow_forward_rounded,
                        size: 18,
                        color: Colors.white,
                      ),
                      onPressed: null,
                    ),
                    AppButton(
                      text: 'Faol tugma',
                      onPressed: () {},
                    ),
                  ],
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          final disabledFinder = find.widgetWithText(AppButton, 'Davom etish');
          final disabledSemantics = tester.getSemantics(disabledFinder);
          final disabledData = disabledSemantics.getSemanticsData();
          expect(disabledData.flagsCollection.isButton, isTrue);
          expect(disabledData.flagsCollection.isEnabled, equals(Tristate.isFalse));

          final enabledFinder = find.widgetWithText(AppButton, 'Faol tugma');
          final enabledData = tester.getSemantics(enabledFinder).getSemanticsData();
          expect(enabledData.flagsCollection.isButton, isTrue);
          expect(enabledData.flagsCollection.isEnabled, equals(Tristate.isTrue));

          final disabledInk = tester.widget<Ink>(
            find.descendant(of: disabledFinder, matching: find.byType(Ink)),
          );
          final disabledDeco = disabledInk.decoration as BoxDecoration;
          expect(disabledDeco.gradient, isNull);
          expect(disabledDeco.color, equals(AppSemanticColors.light.subtle));

          final disabledColorFilter = find.descendant(
            of: disabledFinder,
            matching: find.byType(ColorFiltered),
          );
          expect(disabledColorFilter, findsOneWidget);
          final filterWidget = tester.widget<ColorFiltered>(disabledColorFilter);
          expect(
            filterWidget.colorFilter,
            equals(
              ColorFilter.mode(
                AppSemanticColors.light.slatefine,
                BlendMode.srcIn,
              ),
            ),
          );
        } finally {
          handle.dispose();
        }
      },
    );

    testWidgets(
      'FIX-P0-22: LoginScreen password TextField announces localized label instead of bullet placeholder',
      (tester) async {
        final handle = tester.ensureSemantics();
        try {
          await tester.pumpWidget(
            ProviderScope(
              child: MaterialApp(
                theme: AppTheme.lightTheme,
                localizationsDelegates: AppStrings.localizationsDelegates,
                supportedLocales: AppStrings.supportedLocales,
                locale: const Locale('uz'),
                home: const LoginScreen(),
              ),
            ),
          );
          await tester.pumpAndSettle();

          final textFields = find.byType(TextField);
          expect(textFields, findsNWidgets(2));
          final passwordField = textFields.at(1);
          final pwWidget = tester.widget<TextField>(passwordField);
          expect(pwWidget.decoration?.labelText, isNotNull);
          expect(pwWidget.decoration!.labelText!.trim(), isNotEmpty);
          expect(pwWidget.decoration!.labelText, isNot(contains('•')));

          final pwSemantics = tester.getSemantics(passwordField).getSemanticsData();
          expect(pwSemantics.label, isNot(equals('••••••••')));
        } finally {
          handle.dispose();
        }
      },
    );

    testWidgets(
      'FIX-P1-34: Light semantic colors meet >= 3.0:1 non-text contrast, AppTheme minSize >= 48dp, BilimYolBottomNav removes FittedBox, and RoadmapScreen has 0 overflow at 320x568 @ 2.0x',
      (tester) async {
        // 1. Light semantic non-text contrast >= 3.0:1 on paper & subtle
        final light = AppSemanticColors.light;
        expect(_contrastRatio(light.success, light.paper), greaterThanOrEqualTo(3.0));
        expect(_contrastRatio(light.success, light.subtle), greaterThanOrEqualTo(3.0));
        expect(_contrastRatio(light.warning, light.paper), greaterThanOrEqualTo(3.0));
        expect(_contrastRatio(light.warning, light.subtle), greaterThanOrEqualTo(3.0));

        // 2. AppTheme button minimum heights >= 48dp & Inter Cyrillic fallback
        for (final theme in [AppTheme.lightTheme, AppTheme.darkTheme]) {
          expect(
            theme.materialTapTargetSize,
            equals(MaterialTapTargetSize.padded),
          );
          expect(
            theme.elevatedButtonTheme.style?.minimumSize?.resolve({})?.height,
            greaterThanOrEqualTo(48),
          );
          expect(
            theme.filledButtonTheme.style?.minimumSize?.resolve({})?.height,
            greaterThanOrEqualTo(48),
          );
          expect(
            theme.outlinedButtonTheme.style?.minimumSize?.resolve({})?.height,
            greaterThanOrEqualTo(48),
          );
          expect(
            theme.textButtonTheme.style?.minimumSize?.resolve({})?.height,
            greaterThanOrEqualTo(48),
          );
          expect(
            theme.iconButtonTheme.style?.minimumSize?.resolve({})?.height,
            greaterThanOrEqualTo(48),
          );
        }
        expect(AppTypography.uiFontFallback, contains('Inter'));
        expect(AppTypography.ui().fontFamilyFallback, contains('Inter'));

        // 3. BilimYolBottomNav has 0 FittedBox & passes tap target guidelines
        final handle = tester.ensureSemantics();
        try {
          await tester.pumpWidget(
            MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: Scaffold(
                bottomNavigationBar: BilimYolBottomNav(
                  currentIndex: 0,
                  onTapIndex: (_) {},
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          expect(find.byType(FittedBox), findsNothing);
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        } finally {
          handle.dispose();
        }

        // 4. Populated RoadmapScreen (with estimatedMinutes nodes) at 320x568 @ 2.0x has 0 RenderFlex overflow
        tester.view.physicalSize = const Size(320, 568);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        final roadmapContainer = ProviderContainer();
        addTearDown(roadmapContainer.dispose);
        await roadmapContainer
            .read(learnerStateNotifierProvider.notifier)
            .loadProfile();
        await roadmapContainer.read(courseStateNotifierProvider.notifier).init();
        await roadmapContainer
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        await roadmapContainer
            .read(roadmapStateNotifierProvider.notifier)
            .loadRoadmap('course_math_01');

        final errors = <FlutterErrorDetails>[];
        final prevOnError = FlutterError.onError;
        FlutterError.onError = (details) => errors.add(details);
        try {
          await tester.pumpWidget(
            UncontrolledProviderScope(
              container: roadmapContainer,
              child: MaterialApp(
                theme: AppTheme.lightTheme,
                localizationsDelegates: AppStrings.localizationsDelegates,
                supportedLocales: AppStrings.supportedLocales,
                locale: const Locale('uz'),
                builder: (context, child) => MediaQuery(
                  data: MediaQuery.of(context).copyWith(
                    textScaler: const TextScaler.linear(2.0),
                  ),
                  child: child!,
                ),
                home: const RoadmapScreen(),
              ),
            ),
          );
          await tester.pumpAndSettle();
        } finally {
          FlutterError.onError = prevOnError;
        }
        // Confirm real roadmap timeline nodes with estimatedMinutes actually rendered
        expect(find.textContaining('daq'), findsWidgets);
        final overflowErrors = errors
            .where((e) => e.exceptionAsString().contains('RenderFlex overflowed'))
            .toList();
        expect(overflowErrors, isEmpty);

        // 5. YolchiBubble helpful button & DemoControlBar reset button meet >= 48dp height
        final prevDemo = demoSessionActive.value;
        demoSessionActive.value = true;
        addTearDown(() => demoSessionActive.value = prevDemo);

        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: Scaffold(
                body: SingleChildScrollView(
                  child: Column(
                    children: [
                      YolchiBubble(
                        id: 'b1',
                        message: 'Yordam matni',
                        isYolchi: true,
                        time: '12:00',
                        showHelpfulAction: true,
                        onToggleHelpful: () {},
                      ),
                      const DemoControlBar(),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final helpfulFinder = find.text('Foydali javob');
        final helpfulInkWell = find.ancestor(
          of: helpfulFinder,
          matching: find.byType(InkWell),
        );
        expect(tester.getSize(helpfulInkWell).height, greaterThanOrEqualTo(48));

        final demoResetBtn = find.descendant(
          of: find.byType(DemoControlBar),
          matching: find.byType(TextButton),
        );
        expect(demoResetBtn, findsOneWidget);
        expect(tester.getSize(demoResetBtn).height, greaterThanOrEqualTo(48));

        // 6. LessonMediaWidget at 320dp stacks audio Slider with width >= 180dp & 0 FittedBox
        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: Scaffold(
                body: SingleChildScrollView(
                  child: SizedBox(
                    width: 320,
                    child: LessonMediaWidget(
                      media: const LessonMedia(
                        id: 'media_w5b2_audio',
                        kind: LessonMediaKind.audio,
                        language: LessonMediaLanguage.en,
                        source: '/lesson-media/english/a1-starter-dialogue.wav',
                        title: 'Starter dialogue',
                        transcript: 'Hello! How are you?',
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pump();
        expect(find.byType(FittedBox), findsNothing);
        expect(tester.getSize(find.byType(Slider)).width, greaterThanOrEqualTo(180));
      },
    );

    testWidgets(
      'FIX-P1-35: EdTechSectionHeader sets header semantics, MathFunctionGraphWidget slider announces x/y, AudioSimWaveWidget toggles Play/Pause tooltip, and YolchiBubble sets liveRegion',
      (tester) async {
        final handle = tester.ensureSemantics();
        try {
          await tester.pumpWidget(
            MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: Scaffold(
                body: SingleChildScrollView(
                  child: Column(
                    children: [
                      const EdTechSectionHeader(title: 'Bilim xaritasi'),
                      const MathFunctionGraphWidget(functionExpr: 'y = 2x + 1'),
                      const AudioSimWaveWidget(
                        transcript: 'Hello world',
                        speakerName: 'Ali',
                      ),
                      YolchiBubble(
                        id: 'ai_live',
                        message: 'Bu masala bosqichma-bosqich yechiladi.',
                        isYolchi: true,
                        isStreaming: false,
                        time: '12:01',
                        showHelpfulAction: true,
                        onToggleHelpful: () {},
                      ),
                    ],
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          // EdTechSectionHeader exposes isHeader
          final headerSemantics = tester
              .getSemantics(find.byType(EdTechSectionHeader))
              .getSemanticsData();
          expect(headerSemantics.flagsCollection.isHeader, isTrue);

          // MathFunctionGraphWidget Slider has semanticFormatterCallback announcing x & y
          final slider = tester.widget<Slider>(find.byType(Slider));
          expect(slider.semanticFormatterCallback, isNotNull);
          final formatted = slider.semanticFormatterCallback!(2.0);
          expect(formatted, contains('2'));
          expect(formatted, contains('5'));

          // AudioSimWaveWidget tooltip toggles between Play and Pause
          final audioBtnBefore = tester.widget<IconButton>(find.byType(IconButton));
          final tooltipBefore = audioBtnBefore.tooltip ?? '';
          await tester.tap(find.byType(IconButton));
          await tester.pump();
          final audioBtnAfter = tester.widget<IconButton>(find.byType(IconButton));
          final tooltipAfter = audioBtnAfter.tooltip ?? '';
          expect(tooltipAfter, isNot(equals(tooltipBefore)));

          // Completed YolchiBubble scopes liveRegion strictly to static AI message text (not helpful button)
          final messageFinder = find.descendant(
            of: find.byType(YolchiBubble),
            matching: find.byType(LearningTextWidget),
          );
          final messageSemantics = tester
              .getSemantics(messageFinder)
              .getSemanticsData();
          expect(messageSemantics.flagsCollection.isLiveRegion, isTrue);

          final helpfulSemantics = tester
              .getSemantics(
                find.ancestor(
                  of: find.text('Foydali javob'),
                  matching: find.byType(InkWell),
                ),
              )
              .getSemanticsData();
          expect(helpfulSemantics.flagsCollection.isLiveRegion, isFalse);
        } finally {
          handle.dispose();
        }
      },
    );

    testWidgets(
      'FIX-P2-17: OnboardingScreen promotes Diagnostic to primary CTA for intermediate learners',
      (tester) async {
        tester.view.physicalSize = const Size(412, 915);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: const OnboardingScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // PR #11-16 redesigned onboarding into explicit start routes (guided, map, diagnostic).
        // Selecting the diagnostic card activates the primary CTA with the diagnostic launch label.
        final diagnosticTitle = find.text(AppStrings.uz.entryDiagnostic);
        await tester.ensureVisible(diagnosticTitle);
        await tester.tap(diagnosticTitle);
        await tester.pumpAndSettle();

        final buttons = tester.widgetList<AppButton>(find.byType(AppButton)).toList();
        expect(buttons, isNotEmpty);
        expect(buttons.first.variant, equals(AppButtonVariant.primary));
        expect(buttons.first.onPressed, isNotNull);
        expect(buttons.first.text, equals(AppStrings.uz.entryTestAction));
      },
    );

    testWidgets(
      'FIX-P2-18: FlashcardDeckWidget hides image pre-flip in audioToWord mode and localizes RU study modes',
      (tester) async {
        const card = LessonFlashcard(
          id: 'fc_audio_spoiler',
          front: 'Apple',
          backUz: 'Olma',
          backRu: 'Яблоко',
          example: 'I eat an apple.',
          exampleUz: 'Men olma yeyman.',
          exampleRu: 'Я ем яблоко.',
          imageSrc: '/lesson-media/english/a1-starter-greeting.png',
          audioSrc: '/lesson-media/english/a1-starter-dialogue.wav',
          alt: 'Apple illustration',
        );

        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('ru'),
              home: const Scaffold(
                body: SingleChildScrollView(
                  child: FlashcardDeckWidget(
                    flashcards: [card],
                    courseId: 'course_eng_01',
                    uiLocale: 'ru',
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Mode chip in RU must be localized, not raw English 'Audio → Word'
        expect(find.text('Audio → Word'), findsNothing);
        final audioChip = find.text('Аудио → Слово');
        expect(audioChip, findsOneWidget);

        await tester.tap(audioChip);
        await tester.pumpAndSettle();

        // Pre-flip: Image must NOT be shown in audioToWord mode
        expect(find.byType(Image), findsNothing);

        // Reveal card -> Image appears post-flip
        final revealBtn = find.textContaining('Показать');
        await tester.ensureVisible(revealBtn);
        await tester.tap(revealBtn);
        await tester.pumpAndSettle();
        expect(find.byType(Image), findsOneWidget);
      },
    );

    testWidgets(
      'FIX-P0-21: ReinforcementSheet scrolls and submits cleanly at 360x640 @ 2.0x with 320dp keyboard inset',
      (tester) async {
        tester.view.physicalSize = const Size(360, 640);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        String? submittedAnswer;
        final fillQuestion = Question(
          id: 'q_reinf_compact_w5b2',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '2x = 10 bo‘lsa, x = ?',
          options: const [],
          correctIndex: -1,
          difficulty: QuestionDifficulty.easy,
          explanation: '10 / 2 = 5.',
          mode: QuestionMode.textInput,
          acceptedAnswers: const ['5'],
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            locale: const Locale('uz'),
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(
                size: const Size(360, 640),
                textScaler: const TextScaler.linear(2.0),
                viewInsets: const EdgeInsets.only(bottom: 320),
              ),
              child: child!,
            ),
            home: Builder(
              builder: (ctx) => Scaffold(
                body: Center(
                  child: ElevatedButton(
                    onPressed: () {
                      showModalBottomSheet<void>(
                        context: ctx,
                        isScrollControlled: true,
                        builder: (_) => ReinforcementSheet(
                          question: fillQuestion,
                          onGoToDashboard: () {},
                          onSubmit: (_) async => null,
                          onSubmitRich: ({
                            required int selectedIndex,
                            String? selectedText,
                            Map<String, String>? matchedPairs,
                            List<String>? orderedTokens,
                          }) async {
                            submittedAnswer = selectedText;
                            return const ReinforcementResult(
                              isCorrect: true,
                              oldScore: 40,
                              newScore: 70,
                              xpAwarded: 5,
                              updatedRoadmap: LearningPath(
                                id: 'path_test',
                                courseId: 'course_math_01',
                                title: 'Matematika',
                                nodes: [],
                                activeNodeId: '',
                                updatedAt: 0,
                              ),
                              explanation: '10 / 2 = 5.',
                            );
                          },
                        ),
                      );
                    },
                    child: const Text('Open compact sheet'),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.tap(find.text('Open compact sheet'));
        await tester.pumpAndSettle();

        final textField = find.byType(TextField);
        await tester.ensureVisible(textField);
        await tester.enterText(textField, '5');
        await tester.pumpAndSettle();

        final submitBtn = find.byType(AppButton);
        await tester.ensureVisible(submitBtn);
        await tester.pumpAndSettle();
        await tester.tap(submitBtn);
        await tester.pumpAndSettle();

        expect(submittedAnswer, equals('5'));
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'FIX-P0-22: Focused and typed TextFields preserve localized labelText in semantics across Login, Register, ForgotPassword, and ResetPassword screens',
      (tester) async {
        final handle = tester.ensureSemantics();
        try {
          Future<void> verifyScreenFields(
            Widget screen,
            List<(String expectedLabel, String typedValue)> cases,
          ) async {
            await tester.pumpWidget(
              ProviderScope(
                child: MaterialApp(
                  theme: AppTheme.lightTheme,
                  localizationsDelegates: AppStrings.localizationsDelegates,
                  supportedLocales: AppStrings.supportedLocales,
                  locale: const Locale('uz'),
                  home: screen,
                ),
              ),
            );
            await tester.pumpAndSettle();

            final fields = find.byType(TextField);
            expect(fields, findsNWidgets(cases.length));
            for (var i = 0; i < cases.length; i++) {
              final (expectedLabel, typedValue) = cases[i];
              final fieldFinder = fields.at(i);
              final widget = tester.widget<TextField>(fieldFinder);
              expect(
                widget.decoration?.floatingLabelBehavior,
                isNot(equals(FloatingLabelBehavior.never)),
              );
              await tester.ensureVisible(fieldFinder);
              await tester.tap(fieldFinder);
              await tester.enterText(fieldFinder, typedValue);
              await tester.pumpAndSettle();

              final semantics = tester.getSemantics(fieldFinder);
              final collectedLabels = <String>[];
              void collect(SemanticsNode node) {
                final data = node.getSemanticsData();
                if (data.label.isNotEmpty) {
                  collectedLabels.add(data.label);
                }
                node.visitChildren((child) {
                  collect(child);
                  return true;
                });
              }

              collect(semantics);
              final combinedLabel = collectedLabels.join(' | ');
              expect(
                combinedLabel,
                contains(expectedLabel),
                reason:
                    'Field #$i in ${screen.runtimeType} lost label "$expectedLabel" when focused/typed (actual: "$combinedLabel")',
              );
              expect(combinedLabel, isNot(contains('•')));
            }
          }

          final s = AppStrings.uz;
          await verifyScreenFields(const LoginScreen(), [
            (s.emailLabel, 'user@bilimyol.uz'),
            (s.passwordLabel, 'Secret123!'),
          ]);
          await verifyScreenFields(const RegisterScreen(), [
            (s.firstNameLabel, 'Ali'),
            (s.lastNameLabel, 'Valiyev'),
            (s.registerEmailLabel, 'ali@bilimyol.uz'),
            (s.registerPasswordLabel, 'Secret123!'),
            (s.confirmPasswordLabel, 'Secret123!'),
          ]);
          await verifyScreenFields(const ForgotPasswordScreen(), [
            (s.emailLabel, 'ali@bilimyol.uz'),
          ]);
          await verifyScreenFields(const ResetPasswordScreen(), [
            (s.newPasswordLabel, 'NewSecret123!'),
            (s.repeatPasswordLabel, 'NewSecret123!'),
          ]);
        } finally {
          handle.dispose();
        }
      },
    );

    testWidgets(
      'FIX-P1-34: LoginScreen, OnboardingScreen, WelcomeScreen, ProgressScreen, and BilimYolBottomNav meet androidTapTargetGuideline and labeledTapTargetGuideline',
      (tester) async {
        tester.view.physicalSize = const Size(412, 915);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        final handle = tester.ensureSemantics();
        try {
          Future<void> verifyGuidelines(Widget screen, {ProviderContainer? container}) async {
            final app = MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: screen,
            );
            await tester.pumpWidget(
              container != null
                  ? UncontrolledProviderScope(container: container, child: app)
                  : ProviderScope(child: app),
            );
            await tester.pumpAndSettle();
            await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
            await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
          }

          await verifyGuidelines(const LoginScreen());
          await verifyGuidelines(const RegisterScreen());
          await verifyGuidelines(const WelcomeScreen());

          final container = ProviderContainer();
          addTearDown(container.dispose);
          await container.read(learnerStateNotifierProvider.notifier).loadProfile();
          await container.read(courseStateNotifierProvider.notifier).init();
          await container
              .read(courseStateNotifierProvider.notifier)
              .selectCourse('course_math_01');
          await verifyGuidelines(const OnboardingScreen(), container: container);
          await verifyGuidelines(const ProgressScreen(), container: container);

          // Verify ProgressScreen timeframeToggle retains SemanticsAction.tap
          final s = AppStrings.forCode('uz');
          final timeframeFinder = find.text(s.timeframeWeek);
          expect(timeframeFinder, findsOneWidget);
          final timeframeSemantics = tester.getSemantics(timeframeFinder);
          expect(
            timeframeSemantics.getSemanticsData().hasAction(SemanticsAction.tap),
            isTrue,
            reason: 'ProgressScreen timeframeToggle must expose SemanticsAction.tap',
          );

          // Verify AdaptiveCycleCard step tiles retain SemanticsAction.tap and meet guidelines
          final cycle = AdaptiveCycleSnapshot(
            activeStep: 1,
            steps: const [
              AdaptiveStepState(
                step: 1,
                code: '01',
                key: AdaptiveStepKey.diagnostic,
                status: AdaptiveStepStatus.active,
                metricLabel: 'Boshlash',
              ),
              AdaptiveStepState(
                step: 2,
                code: '02',
                key: AdaptiveStepKey.profile,
                status: AdaptiveStepStatus.upcoming,
                metricLabel: '0%',
              ),
            ],
            loopUpdateSummary: 'Diagnostikadan boshlang',
            weakestSkillName: null,
            weakestScore: null,
            strongSkillsCount: 0,
            weakSkillsCount: 0,
            needsReinforcement: false,
            activeNodeTitle: null,
          );
          await verifyGuidelines(
            Scaffold(
              body: SingleChildScrollView(
                child: AdaptiveCycleCard(
                  cycle: cycle,
                  factors: const [],
                  dailyTasks: const [],
                  localeCode: 'uz',
                  onStepAction: (_) {},
                ),
              ),
            ),
          );
          final stepSemantics = tester.getSemantics(
            find.bySemanticsLabel(RegExp(r'^01 Diagnostika')),
          );
          expect(
            stepSemantics.getSemanticsData().hasAction(SemanticsAction.tap),
            isTrue,
            reason: 'AdaptiveCycleCard step tiles must expose SemanticsAction.tap',
          );

          await verifyGuidelines(
            Scaffold(
              bottomNavigationBar: BilimYolBottomNav(
                currentIndex: 0,
                onTapIndex: (_) {},
              ),
            ),
          );
        } finally {
          handle.dispose();
        }
      },
    );
  });
}
