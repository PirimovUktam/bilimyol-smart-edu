import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/domain/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/ai_tutor/yolchi_bubble.dart';
import 'package:flutter/material.dart';
import 'package:flutter/widgets.dart' as widgets;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Long, plain-text answer (no LaTeX / code) so the reveal runs for many ticks.
final String _longAnswer = List<String>.generate(
  36,
  (i) => 'Gap ${i + 1}: Present Simple odatiy harakatlarni bildiradi.',
).join(' ');

class _FixedAnswerTutorService implements IAITutorService {
  _FixedAnswerTutorService(this.answer);

  final String answer;

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    return AskTutorResponse(
      tutorName: 'Yo‘lchi AI',
      answer: answer,
      provider: 'gemini',
      model: 'gemini-3.6-flash',
    );
  }

  @override
  Future<AIExplanationResponse> explainMistake(AIExplanationRequest request) =>
      throw UnimplementedError();

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) => throw UnimplementedError();
}

Future<ProviderContainer> _pumpTutor(
  WidgetTester tester, {
  required String answer,
  bool disableAnimations = false,
}) async {
  SupabaseConfig.hasRemoteConfiguration = false;
  SharedPreferences.setMockInitialValues({});
  final container = ProviderContainer(
    overrides: [
      authSessionUserIdProvider.overrideWithValue('user_w6_b1_stream'),
      aiTutorServiceProvider.overrideWithValue(_FixedAnswerTutorService(answer)),
    ],
  );
  addTearDown(container.dispose);
  await container.read(learnerStateNotifierProvider.notifier).loadProfile();
  await container.read(courseStateNotifierProvider.notifier).init();
  await container
      .read(courseStateNotifierProvider.notifier)
      .selectCourse('course_eng_01');

  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        theme: AppTheme.lightTheme,
        locale: const Locale('uz'),
        supportedLocales: AppStrings.supportedLocales,
        localizationsDelegates: AppStrings.localizationsDelegates,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(disableAnimations: disableAnimations),
          child: child!,
        ),
        home: const AITutorScreen(),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return container;
}

YolchiBubble? _answerBubble(WidgetTester tester) {
  final bubbles = tester
      .widgetList<YolchiBubble>(find.byType(YolchiBubble))
      .where((b) => b.isYolchi && b.id != 'welcome_0')
      .toList();
  return bubbles.isEmpty ? null : bubbles.last;
}

Future<void> _send(WidgetTester tester, String prompt) async {
  await tester.enterText(find.byType(TextField).first, prompt);
  await tester.pump();
  await tester.tap(find.byIcon(Icons.arrow_upward_rounded).last);
}

void main() {
  tearDown(() {
    widgets.debugOnRebuildDirtyWidget = null;
    SupabaseConfig.hasRemoteConfiguration = false;
  });

  testWidgets(
    'FIX-P2-21: streaming reveal rebuilds only the leaf bubble (Scaffold builds <= 3), '
    'never runs overlapping scroll animations, and ends on the full answer',
    (tester) async {
      await _pumpTutor(tester, answer: _longAnswer);

      var scaffoldBuilds = 0;
      var screenBuilds = 0;
      widgets.debugOnRebuildDirtyWidget = (element, builtOnce) {
        if (element.widget is Scaffold) scaffoldBuilds++;
        if (element.widget is AITutorScreen) screenBuilds++;
      };

      await _send(tester, 'Present Simple qachon ishlatiladi?');
      await tester.pump();

      final scrollable = tester.state<ScrollableState>(
        find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first,
      );

      final seenPrefixLengths = <int>{};
      var sawStreaming = false;
      var overlappingScrollAnimations = 0;
      for (var i = 0; i < 400; i++) {
        await tester.pump(const Duration(milliseconds: 16));
        final bubble = _answerBubble(tester);
        if (bubble == null) continue;
        if (bubble.isStreaming) {
          sawStreaming = true;
          if (scrollable.position.isScrollingNotifier.value) {
            overlappingScrollAnimations++;
          }
          expect(_longAnswer.startsWith(bubble.message), isTrue);
          expect(bubble.message.length, lessThan(_longAnswer.length));
          seenPrefixLengths.add(bubble.message.length);
        } else if (sawStreaming) {
          break;
        }
      }
      await tester.pumpAndSettle();
      widgets.debugOnRebuildDirtyWidget = null;

      expect(sawStreaming, isTrue, reason: 'long answers must still reveal progressively');
      expect(
        seenPrefixLengths.length,
        greaterThan(3),
        reason: 'the leaf bubble must advance through several prefixes',
      );
      expect(
        scaffoldBuilds,
        lessThanOrEqualTo(3),
        reason:
            'reveal ticks must not rebuild the whole AITutorScreen Scaffold '
            '(got $scaffoldBuilds Scaffold / $screenBuilds screen rebuilds)',
      );
      expect(screenBuilds, lessThanOrEqualTo(3));
      expect(
        overlappingScrollAnimations,
        0,
        reason: 'reveal must jumpTo the bottom instead of stacking animateTo calls',
      );

      final finalBubble = _answerBubble(tester)!;
      expect(finalBubble.isStreaming, isFalse);
      expect(finalBubble.message, _longAnswer);
    },
  );

  testWidgets(
    'FIX-P2-21: reduced motion shows the full answer immediately with no reveal timer',
    (tester) async {
      await _pumpTutor(tester, answer: _longAnswer, disableAnimations: true);

      await _send(tester, 'Present Simple qachon ishlatiladi?');
      await tester.pump();
      await tester.pump();

      final bubble = _answerBubble(tester)!;
      expect(bubble.isStreaming, isFalse);
      expect(bubble.message, _longAnswer);
      // No periodic timer may be left behind (flutter_test fails on pending timers).
      await tester.pumpAndSettle();
    },
  );

  testWidgets(
    'FIX-P2-21: disposing AITutorScreen mid-reveal cancels the reveal timer',
    (tester) async {
      await _pumpTutor(tester, answer: _longAnswer);

      await _send(tester, 'Present Simple qachon ishlatiladi?');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 64));
      expect(_answerBubble(tester)?.isStreaming, isTrue);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 2));
      expect(tester.takeException(), isNull);
    },
  );
}
