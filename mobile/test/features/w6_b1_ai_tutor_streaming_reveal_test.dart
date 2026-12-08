import 'dart:async';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/domain/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_chat_provider.dart';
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

Element? _answerBubbleElement(WidgetTester tester) {
  final elements = tester
      .elementList(find.byType(YolchiBubble))
      .where((el) {
        final w = el.widget as YolchiBubble;
        return w.isYolchi && w.id != 'welcome_0';
      })
      .toList();
  return elements.isEmpty ? null : elements.last;
}

bool _hasLoneUtf16Surrogate(String text) {
  for (var i = 0; i < text.length; i++) {
    final unit = text.codeUnitAt(i);
    if (unit >= 0xD800 && unit <= 0xDBFF) {
      if (i + 1 >= text.length) return true;
      final next = text.codeUnitAt(i + 1);
      if (next < 0xDC00 || next > 0xDFFF) return true;
      i++;
    } else if (unit >= 0xDC00 && unit <= 0xDFFF) {
      return true;
    }
  }
  return false;
}

class _SequencedTutorService implements IAITutorService {
  _SequencedTutorService(this.responses);

  final List<Future<String> Function()> responses;
  int _call = 0;

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    final provider = responses[_call < responses.length ? _call : responses.length - 1];
    _call++;
    return AskTutorResponse(
      tutorName: 'Yo‘lchi AI',
      answer: await provider(),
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
      Element? streamingElement;
      var overlappingScrollAnimations = 0;
      for (var i = 0; i < 400; i++) {
        await tester.pump(const Duration(milliseconds: 16));
        final bubble = _answerBubble(tester);
        if (bubble == null) continue;
        if (bubble.isStreaming) {
          sawStreaming = true;
          streamingElement ??= _answerBubbleElement(tester);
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
      final finalElement = _answerBubbleElement(tester);
      await tester.pumpAndSettle();
      widgets.debugOnRebuildDirtyWidget = null;

      expect(sawStreaming, isTrue, reason: 'long answers must still reveal progressively');
      expect(
        identical(streamingElement, finalElement),
        isTrue,
        reason:
            'completing a reveal must keep the same YolchiBubble Element mounted '
            'instead of unmounting/remounting and re-playing the entrance animation',
      );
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

  testWidgets(
    'FIX-P2-21: streaming reveal never splits UTF-16 emoji surrogate pairs',
    (tester) async {
      // High surrogate lands right at index 11 (initial slice length 12 cuts mid-pair).
      const emojiAnswer = 'Salom dost 👋🎉🚀 Present Simple qoidasi: '
          'har kuni takrorlanadigan ish-harakatlar 🎯✨📚 va umumiy haqiqatlar 🌟🔥!';
      await _pumpTutor(tester, answer: emojiAnswer);

      await _send(tester, 'Emoji bilan tushuntir');
      await tester.pump();

      var sawStreaming = false;
      for (var i = 0; i < 200; i++) {
        await tester.pump(const Duration(milliseconds: 16));
        final bubble = _answerBubble(tester);
        if (bubble == null) continue;
        expect(
          _hasLoneUtf16Surrogate(bubble.message),
          isFalse,
          reason: 'reveal emitted unpaired UTF-16 surrogate at length ${bubble.message.length}',
        );
        if (bubble.isStreaming) {
          sawStreaming = true;
        } else if (sawStreaming) {
          break;
        }
      }
      await tester.pumpAndSettle();
      expect(sawStreaming, isTrue);
      expect(_answerBubble(tester)?.message, emojiAnswer);
    },
  );

  testWidgets(
    'FIX-P2-21: rapid second message and course switch stop an in-flight reveal cleanly',
    (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      SharedPreferences.setMockInitialValues({});
      const firstAnswer =
          'Birinchi javob: Present Simple odatiy harakatlarni, jadval asosidagi '
          'voqealarni va umumiy haqiqatlarni ifodalaydi. Masalan: She reads every day.';
      const secondAnswer =
          'Ikkinchi javob: Present Continuous hozirgi ayni paytda davom etayotgan '
          'harakatlarni ifodalaydi. Masalan: She is reading a book right now.';
      final secondReplyGate = Completer<String>();
      final container = ProviderContainer(
        overrides: [
          authSessionUserIdProvider.overrideWithValue('user_w6_b1_stream_2'),
          aiTutorServiceProvider.overrideWithValue(
            _SequencedTutorService([
              () async => firstAnswer,
              () => secondReplyGate.future,
            ]),
          ),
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
            home: const AITutorScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await _send(tester, 'Birinchi savol');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 32));
      expect(_answerBubble(tester)?.isStreaming, isTrue);

      // Start a second message mid-reveal: previous reply must finalize immediately
      // even while the second askTutor call is still in flight.
      await _send(tester, 'Ikkinchi savol');
      await tester.pump();
      final bubblesWhilePending = tester
          .widgetList<YolchiBubble>(find.byType(YolchiBubble))
          .where((b) => b.isYolchi && b.id != 'welcome_0')
          .toList();
      expect(bubblesWhilePending, hasLength(1));
      expect(bubblesWhilePending.first.isStreaming, isFalse);
      expect(bubblesWhilePending.first.message, firstAnswer);

      // Complete the second response so a new reveal starts, then switch course mid-reveal.
      secondReplyGate.complete(secondAnswer);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 32));
      expect(_answerBubble(tester)?.isStreaming, isTrue);
      expect(secondAnswer.startsWith(_answerBubble(tester)!.message), isTrue);

      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_math_01');
      await tester.pump();
      await tester.pump(const Duration(seconds: 2));
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'FIX-P2-21: cross-scope switch between identical msg_2 ids never flashes truncated text on frame 0',
    (tester) async {
      const userId = 'user_w6_b1_cross_scope';
      const mathAnswer =
          'Matematika javobi: chiziqli tenglamani yechish uchun noma’lumni chap '
          'tomonda, ozod hadlarni o‘ng tomonda jamlab, koeffitsiyentga bo‘lamiz.';
      const engAnswer =
          'English answer: Present Simple expresses habits, routines, schedules, '
          'and general truths across everyday communication.';
      SupabaseConfig.hasRemoteConfiguration = false;
      SharedPreferences.setMockInitialValues({});
      final container = ProviderContainer(
        overrides: [
          authSessionUserIdProvider.overrideWithValue(userId),
          aiTutorServiceProvider.overrideWithValue(
            _FixedAnswerTutorService(engAnswer),
          ),
        ],
      );
      addTearDown(container.dispose);
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      // Pre-seed course_math_01 with a completed turn whose AI message has id msg_2.
      const mathScope = (userId: userId, courseId: 'course_math_01');
      final mathNotifier = container.read(
        aiTutorChatHistoryProvider(mathScope).notifier,
      );
      mathNotifier.addUserMessage(text: 'Tenglama nima?', time: '10:00');
      final mathAiId = mathNotifier.addAiMessage(
        response: const AskTutorResponse(
          tutorName: 'Yo‘lchi AI',
          answer: mathAnswer,
          provider: 'gemini',
          model: 'gemini-3.6-flash',
        ),
        time: '10:00',
        userPromptForHistory: 'Tenglama nima?',
      );
      expect(mathAiId, 'msg_2');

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
            home: const AITutorScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await _send(tester, 'Explain Present Simple');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 32));
      final engBubble = _answerBubble(tester)!;
      expect(engBubble.id, 'msg_2');
      expect(engBubble.isStreaming, isTrue);
      expect(engBubble.message.length, lessThan(engAnswer.length));

      // Switch to course_math_01 and inspect the VERY FIRST frame (no extra microtask/timer drain).
      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_math_01');
      await tester.pump();
      final mathBubbleFrame0 = _answerBubble(tester)!;
      expect(mathBubbleFrame0.id, 'msg_2');
      expect(
        mathBubbleFrame0.isStreaming,
        isFalse,
        reason: 'completed msg_2 in another scope must never inherit active streaming state',
      );
      expect(
        mathBubbleFrame0.message,
        mathAnswer,
        reason: 'completed msg_2 in another scope must not flash truncated on frame 0',
      );
      await tester.pumpAndSettle();
    },
  );

  testWidgets(
    'FIX-P2-21: user scrolled up > 120px stays scrolled up after streaming reveal completes',
    (tester) async {
      final container = await _pumpTutor(tester, answer: _longAnswer);
      const engScope = (userId: 'user_w6_b1_stream', courseId: 'course_eng_01');
      final notifier = container.read(
        aiTutorChatHistoryProvider(engScope).notifier,
      );
      for (var i = 0; i < 6; i++) {
        notifier.addUserMessage(text: 'Oldingi savol $i', time: '09:0$i');
        notifier.addAiMessage(
          response: AskTutorResponse(
            tutorName: 'Yo‘lchi AI',
            answer: 'Oldingi batafsil javob $i: ' * 12,
            provider: 'gemini',
            model: 'gemini-3.6-flash',
          ),
          time: '09:0$i',
          userPromptForHistory: 'Oldingi savol $i',
        );
      }
      await tester.pumpAndSettle();

      final scrollable = tester.state<ScrollableState>(
        find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      // Scroll to the bottom of the existing history first so ListView.builder
      // measures the real maxScrollExtent before sending a new message.
      for (var i = 0; i < 6; i++) {
        scrollable.position.jumpTo(scrollable.position.maxScrollExtent);
        await tester.pump();
      }

      await _send(tester, 'Yangi uzun savol');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 32));
      await tester.pump();
      expect(_answerBubble(tester)?.isStreaming, isTrue);
      expect(scrollable.position.maxScrollExtent, greaterThan(250));
      scrollable.position.jumpTo(0);
      await tester.pump();
      expect(scrollable.position.maxScrollExtent - scrollable.position.pixels, greaterThan(120));

      for (var i = 0; i < 400; i++) {
        await tester.pump(const Duration(milliseconds: 16));
      }
      await tester.pumpAndSettle();
      expect(
        scrollable.position.maxScrollExtent - scrollable.position.pixels,
        greaterThan(120),
        reason: 'reveal completion must not hijack a user who scrolled up > 120px',
      );
      expect(scrollable.position.pixels, lessThan(40));

      // Scroll back down manually and confirm the reply finished cleanly.
      for (var i = 0; i < 6; i++) {
        scrollable.position.jumpTo(scrollable.position.maxScrollExtent);
        await tester.pump();
      }
      expect(_answerBubble(tester)?.isStreaming, isFalse);
      expect(_answerBubble(tester)?.message, _longAnswer);
    },
  );

  testWidgets(
    'FIX-P2-21: toggling reduced motion mid-stream finishes the reveal on the next tick',
    (tester) async {
      final reducedMotion = ValueNotifier<bool>(false);
      addTearDown(reducedMotion.dispose);
      SupabaseConfig.hasRemoteConfiguration = false;
      SharedPreferences.setMockInitialValues({});
      final container = ProviderContainer(
        overrides: [
          authSessionUserIdProvider.overrideWithValue('user_w6_b1_rm'),
          aiTutorServiceProvider.overrideWithValue(
            _FixedAnswerTutorService(_longAnswer),
          ),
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
          child: ValueListenableBuilder<bool>(
            valueListenable: reducedMotion,
            builder: (context, disable, _) => MaterialApp(
              theme: AppTheme.lightTheme,
              locale: const Locale('uz'),
              supportedLocales: AppStrings.supportedLocales,
              localizationsDelegates: AppStrings.localizationsDelegates,
              builder: (context, child) => MediaQuery(
                data: MediaQuery.of(context).copyWith(disableAnimations: disable),
                child: child!,
              ),
              home: const AITutorScreen(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await _send(tester, 'Present Simple');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 32));
      expect(_answerBubble(tester)?.isStreaming, isTrue);

      reducedMotion.value = true;
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 32));
      expect(_answerBubble(tester)?.isStreaming, isFalse);
      expect(_answerBubble(tester)?.message, _longAnswer);
      await tester.pumpAndSettle();
    },
  );

  testWidgets(
    'FIX-P2-21: user scrolled up > 120px while askTutor is pending is not hijacked when reply arrives',
    (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      SharedPreferences.setMockInitialValues({});
      final replyGate = Completer<String>();
      const userId = 'user_w6_b1_pending_scroll';
      final container = ProviderContainer(
        overrides: [
          authSessionUserIdProvider.overrideWithValue(userId),
          aiTutorServiceProvider.overrideWithValue(
            _SequencedTutorService([() => replyGate.future]),
          ),
        ],
      );
      addTearDown(container.dispose);
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_eng_01');
      const engScope = (userId: userId, courseId: 'course_eng_01');
      final notifier = container.read(
        aiTutorChatHistoryProvider(engScope).notifier,
      );
      for (var i = 0; i < 6; i++) {
        notifier.addUserMessage(text: 'Oldingi savol $i', time: '09:0$i');
        notifier.addAiMessage(
          response: AskTutorResponse(
            tutorName: 'Yo‘lchi AI',
            answer: 'Oldingi batafsil javob $i: ' * 12,
            provider: 'gemini',
            model: 'gemini-3.6-flash',
          ),
          time: '09:0$i',
          userPromptForHistory: 'Oldingi savol $i',
        );
      }

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const AITutorScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final scrollable = tester.state<ScrollableState>(
        find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      for (var i = 0; i < 6; i++) {
        scrollable.position.jumpTo(scrollable.position.maxScrollExtent);
        await tester.pump();
      }

      await _send(tester, 'Kutilayotgan savol');
      await tester.pump();
      // User scrolls to top (> 120px above bottom) before the HTTP reply returns.
      expect(scrollable.position.maxScrollExtent, greaterThan(250));
      scrollable.position.jumpTo(0);
      await tester.pump();
      expect(
        scrollable.position.maxScrollExtent - scrollable.position.pixels,
        greaterThan(120),
      );

      replyGate.complete(_longAnswer);
      await tester.pump();
      for (var i = 0; i < 400; i++) {
        await tester.pump(const Duration(milliseconds: 16));
      }
      await tester.pumpAndSettle();

      expect(
        scrollable.position.maxScrollExtent - scrollable.position.pixels,
        greaterThan(120),
        reason: 'reply arrival must not hijack a user who scrolled up while waiting',
      );
      expect(scrollable.position.pixels, lessThan(40));
    },
  );
}
