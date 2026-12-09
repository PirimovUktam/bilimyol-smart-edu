import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/auth_error_message.dart';
import 'package:bilimyol_mobile/core/errors/app_logger.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/app_button.dart';
import 'package:bilimyol_mobile/core/widgets/bilim_yol_logo.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_auth_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/skill_score.dart';
import 'package:bilimyol_mobile/domain/personalization/adaptive_cycle_engine.dart';
import 'package:bilimyol_mobile/domain/personalization/learning_runtime.dart';
import 'package:bilimyol_mobile/domain/personalization/route_engine.dart';
import 'package:bilimyol_mobile/features/auth/auth_callback_screen.dart';
import 'package:bilimyol_mobile/features/auth/register_screen.dart';
import 'package:bilimyol_mobile/features/auth/reset_password_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/knowledge_map/knowledge_map_screen.dart';
import 'package:bilimyol_mobile/features/lesson/dictionary_sheet.dart';

class _WeakPasswordAuthRepository extends SupabaseAuthRepository {
  _WeakPasswordAuthRepository() : super(storage: LocalStorageService());

  @override
  bool get isClientAvailable => true;

  @override
  bool get hasRemoteConfiguration => true;

  @override
  Future<void> completePasswordRecoveryAndSignOut(String newPassword) async {
    throw const AuthException('Password is too weak', code: 'weak_password');
  }
}

class _FailingAndCancellableAuthRepository extends SupabaseAuthRepository {
  _FailingAndCancellableAuthRepository(this.cancelCompleter)
    : super(storage: LocalStorageService());

  final Completer<void> cancelCompleter;
  int cancelCalls = 0;

  @override
  bool get isClientAvailable => true;

  @override
  bool get hasRemoteConfiguration => true;

  @override
  Future<void> completePasswordRecoveryAndSignOut(String newPassword) async {
    throw StateError('SUPABASE_INTERNAL_DETAIL');
  }

  @override
  Future<void> cancelPasswordRecoveryAndSignOut() {
    cancelCalls += 1;
    return cancelCompleter.future;
  }
}

Widget _wrap(
  Widget child, {
  List<Override> overrides = const [],
  Locale locale = const Locale('uz'),
  double textScale = 1.0,
}) {
  return ProviderScope(
    overrides: overrides,
    child: MaterialApp(
      theme: AppTheme.light,
      locale: locale,
      supportedLocales: AppStrings.supportedLocales,
      localizationsDelegates: AppStrings.localizationsDelegates,
      builder: (context, inner) => MediaQuery(
        data: MediaQuery.of(context).copyWith(
          textScaler: TextScaler.linear(textScale),
        ),
        child: inner ?? const SizedBox.shrink(),
      ),
      home: child,
    ),
  );
}

void main() {
  group('FIX-P3-04: Mobile password policy parity, logo book emblem & subject chip', () {
    testWidgets('RegisterScreen rejects 7-char passwords to match 8-char policy', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(_wrap(const RegisterScreen()));
      await tester.pumpAndSettle();

      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Ali');
      await tester.enterText(fields.at(2), 'ali@example.test');
      await tester.enterText(fields.at(3), 'abc1234');
      await tester.enterText(fields.at(4), 'abc1234');

      final submit = find.byType(AppButton).first;
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.shortPassword8Error), findsOneWidget);
    });

    testWidgets('ResetPasswordScreen also enforces the aligned 8-char password minimum', (tester) async {
      await tester.pumpWidget(_wrap(const ResetPasswordScreen()));
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'abc1234');
      await tester.enterText(fields.at(1), 'abc1234');
      await tester.tap(find.text(AppStrings.uz.savePasswordAction));
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.shortPassword8Error), findsOneWidget);
    });

    testWidgets('BilimYolLogo renders custom open-book emblem instead of generic explore icon', (tester) async {
      await tester.pumpWidget(_wrap(const Scaffold(body: Center(child: BilimYolLogo(size: 36)))));
      await tester.pumpAndSettle();

      expect(find.byIcon(Icons.explore_rounded), findsNothing);
      expect(find.byKey(const ValueKey('bilimyol_book_emblem')), findsOneWidget);
    });

    testWidgets('DashboardScreen displays a visible subject switcher chip next to swap_horiz_rounded', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(_wrap(const DashboardScreen()));
      await tester.pump(const Duration(milliseconds: 500));

      final chip = find.byKey(const ValueKey('dashboard_subject_switch_chip'));
      expect(chip, findsOneWidget);
      expect(
        find.descendant(of: chip, matching: find.byIcon(Icons.swap_horiz_rounded)),
        findsOneWidget,
      );
      expect(
        find.descendant(of: chip, matching: find.byType(Text)),
        findsOneWidget,
      );
    });

    testWidgets('BilimYolLogo(onDark: true) wraps book emblem in RepaintBoundary', (tester) async {
      await tester.pumpWidget(
        _wrap(const Scaffold(backgroundColor: Colors.black, body: Center(child: BilimYolLogo(size: 36, onDark: true)))),
      );
      await tester.pumpAndSettle();

      final emblem = find.byKey(const ValueKey('bilimyol_book_emblem'));
      expect(emblem, findsOneWidget);
      expect(find.ancestor(of: emblem, matching: find.byType(RepaintBoundary)), findsWidgets);
    });

    testWidgets('DashboardScreen renders compact RU subject chip at 320x568 @ 2.0x text scale without overflow', (tester) async {
      await tester.binding.setSurfaceSize(const Size(320, 568));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        _wrap(
          const DashboardScreen(),
          locale: const Locale('ru'),
          textScale: 2.0,
        ),
      );
      await tester.pump(const Duration(milliseconds: 500));

      expect(tester.takeException(), isNull);
      expect(find.text(AppStrings.ru.subjectChipCompactLabel), findsOneWidget);
    });

    testWidgets('KnowledgeMapScreen renders Russian skill names in diagnostic gaps instead of Uzbek skill.name', (tester) async {
      final prevRemote = LearningRuntimeConfig.hasRemoteConfiguration;
      LearningRuntimeConfig.hasRemoteConfiguration = true;
      addTearDown(() {
        LearningRuntimeConfig.hasRemoteConfiguration = prevRemote;
      });
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        _wrap(
          const KnowledgeMapScreen(),
          locale: const Locale('ru'),
        ),
      );
      await tester.pumpAndSettle();

      final container = ProviderScope.containerOf(
        tester.element(find.byType(KnowledgeMapScreen)),
      );
      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_math_01');
      container
          .read(learnerStateNotifierProvider.notifier)
          .applyAnswerAttemptDelta(
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            newSkillScore: 45,
          );
      await tester.pumpAndSettle();

      expect(find.text('Основы алгебры · 45%'), findsOneWidget);
      expect(find.textContaining('Algebra asoslari ·'), findsNothing);
    });

    test('removes legacy passwordMin6Hint and shortPassword6Error identifiers across mobile/lib', () {
      final libDir = Directory('lib').existsSync() ? Directory('lib') : Directory('mobile/lib');
      expect(libDir.existsSync(), isTrue);
      for (final entity in libDir.listSync(recursive: true).whereType<File>()) {
        if (!entity.path.endsWith('.dart')) continue;
        final src = entity.readAsStringSync();
        expect(src.contains('passwordMin6Hint'), isFalse, reason: entity.path);
        expect(src.contains('shortPassword6Error'), isFalse, reason: entity.path);
      }
      final roadmapSrc = File('${libDir.path}/features/roadmap/roadmap_screen.dart').readAsStringSync();
      expect(roadmapSrc.contains("AppLogger.warn("), isTrue);
    });
  });

  group('FIX-P3-05: ResetPasswordScreen AuthException mapping', () {
    testWidgets('surfaces localized authErrorMessage for weak_password AuthException instead of swallowing it', (tester) async {
      final repo = _WeakPasswordAuthRepository();
      await tester.pumpWidget(
        _wrap(
          const ResetPasswordScreen(),
          overrides: [authRepositoryProvider.overrideWithValue(repo)],
        ),
      );
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'weakpass1');
      await tester.enterText(fields.at(1), 'weakpass1');
      await tester.tap(find.text(AppStrings.uz.savePasswordAction));
      await tester.pumpAndSettle();

      expect(
        find.text('Kuchliroq parol tanlang: harflar, raqamlar va belgilar qo‘shing.'),
        findsOneWidget,
      );
      expect(find.text(AppStrings.uz.resetSaveFailedError), findsNothing);
    });

    testWidgets('does not leak arbitrary StateError message and guards _leave against double-tap while clearing prior error', (tester) async {
      final cancelCompleter = Completer<void>();
      final repo = _FailingAndCancellableAuthRepository(cancelCompleter);
      await tester.pumpWidget(
        _wrap(
          const ResetPasswordScreen(),
          overrides: [authRepositoryProvider.overrideWithValue(repo)],
        ),
      );
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'validpass1');
      await tester.enterText(fields.at(1), 'validpass1');
      await tester.tap(find.text(AppStrings.uz.savePasswordAction));
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.resetSaveFailedError), findsOneWidget);
      expect(find.textContaining('SUPABASE_INTERNAL_DETAIL'), findsNothing);

      final cancelButton = find.text(AppStrings.uz.cancel);
      await tester.tap(cancelButton);
      await tester.pump();
      expect(repo.cancelCalls, 1);
      expect(find.text(AppStrings.uz.resetSaveFailedError), findsNothing);

      // Second tap while busy must be ignored.
      await tester.tap(cancelButton);
      await tester.pump();
      expect(repo.cancelCalls, 1);

      cancelCompleter.completeError(Exception('cancelled'));
      await tester.pumpAndSettle();
      expect(find.text(AppStrings.uz.signOutFailedError), findsOneWidget);
    });

    test('enforces trimmed 8-char password minimum at repository layer and maps same_password in UZ/RU', () async {
      final repo = SupabaseAuthRepository(storage: LocalStorageService());
      await expectLater(
        repo.signUp(email: 'ali@example.test', password: '   1234   ', firstName: 'Ali'),
        throwsA(isA<AuthException>().having((e) => e.code, 'code', 'weak_password')),
      );
      await expectLater(
        repo.completePasswordRecoveryAndSignOut('   1234   '),
        throwsA(isA<AuthException>().having((e) => e.code, 'code', 'weak_password')),
      );

      const sameErr = AuthException('New password should be different', code: 'same_password');
      expect(authErrorMessage(sameErr, strings: AppStrings.uz), isNot(AppStrings.uz.authServiceUnavailable));
      expect(authErrorMessage(sameErr, strings: AppStrings.ru), isNot(AppStrings.ru.authServiceUnavailable));
    });

    test('AppLogger.redact removes tokens, JWTs, API/service keys, URL userinfo, and sensitive pairs', () {
      const sample =
          'Authorization: Bearer secret_tok_123 '
          'jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig '
          'key=sb_secret_xyz987 gkey=AIzaSyAbCdEfGhIjKlMnOpQr '
          'https://alice:hunter2@db.example.test/pg?refresh_token=rt_11&code=pkce_22 '
          '{"password":"topSecretValue","cookie":"sid=abc"}';
      final cleaned = AppLogger.redact(sample);
      for (final secret in const [
        'secret_tok_123',
        'eyJhbGciOiJIUzI1NiJ9',
        'sb_secret_xyz987',
        'AIzaSyAbCdEfGhIjKlMnOpQr',
        'alice:hunter2',
        'rt_11',
        'pkce_22',
        'topSecretValue',
        'sid=abc',
      ]) {
        expect(cleaned, isNot(contains(secret)));
      }

      const edgeSample =
          '{"password":"ab\\"cd_escaped_secret","code":"pkce_json_secret_88"}\n'
          'Set-Cookie: a=1; sid=second_cookie_secret; HttpOnly\n'
          'https://app.example.test/callback?code=pkce_oauth_secret_99&state=ok\n'
          'PostgrestException: duplicate key code=23505';
      final edgeCleaned = AppLogger.redact(edgeSample);
      expect(edgeCleaned, isNot(contains('cd_escaped_secret')));
      expect(edgeCleaned, isNot(contains('pkce_json_secret_88')));
      expect(edgeCleaned, isNot(contains('second_cookie_secret')));
      expect(edgeCleaned, isNot(contains('pkce_oauth_secret_99')));
      expect(edgeCleaned, contains('23505'));
    });
  });

  group('Domain Jury Closure Remediation (CLOSURE-JURY-01..06)', () {
    testWidgets('CLOSURE-JURY-01: KnowledgeMapScreen non-pilot view renders Russian skill.descriptionRu instead of Uzbek skill.description', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        _wrap(
          const KnowledgeMapScreen(),
          locale: const Locale('ru'),
        ),
      );
      await tester.pumpAndSettle();

      final container = ProviderScope.containerOf(
        tester.element(find.byType(KnowledgeMapScreen)),
      );
      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_eng_01');
      await tester.pumpAndSettle();

      expect(
        find.textContaining('Академическая и повседневная лексика'),
        findsOneWidget,
      );
      expect(
        find.textContaining('Akademik va kundalik so‘z boyligi'),
        findsNothing,
      );
    });

    testWidgets('CLOSURE-JURY-03 (MAJ-02): DictionarySheet resolves curated multi-word phrase "Good morning" offline in UZ/RU while rejecting unknown multi-word "two words"', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        _wrap(
          const Scaffold(body: DictionarySheet()),
          locale: const Locale('uz'),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField), 'Good morning');
      await tester.tap(find.text('So‘zni izlash'));
      await tester.pumpAndSettle();

      expect(find.textContaining('Xayrli tong'), findsWidgets);
      expect(find.textContaining('Доброе утро'), findsWidgets);

      await tester.enterText(find.byType(TextField), 'two words');
      await tester.tap(find.text('So‘zni izlash'));
      await tester.pumpAndSettle();

      expect(
        find.textContaining('Bitta inglizcha so‘z kiriting'),
        findsOneWidget,
      );
    });

    test('CLOSURE-JURY-05: RouteEngine preserves FIX-P1-40 cleared reinf_* invariant when score < 50 and AdaptiveCycleEngine picks highest-order completed node at 100% completion', () {
      const baseNodes = [
        LearningPathNode(
          id: 'node_math_alg',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          title: 'Algebra',
          titleRu: 'Алгебра',
          description: 'Desc',
          order: 1,
          requiredScore: 70,
          status: NodeStatus.available,
          prerequisites: [],
          targetLessonId: 'lesson_math_alg_01',
          isReinforcement: false,
          estimatedMinutes: 10,
        ),
        LearningPathNode(
          id: 'node_math_eq',
          courseId: 'course_math_01',
          skillId: 'skill_math_equations',
          title: 'Tenglamalar',
          titleRu: 'Уравнения',
          description: 'Desc 2',
          order: 7,
          requiredScore: 70,
          status: NodeStatus.completed,
          prerequisites: ['node_math_alg'],
          targetLessonId: 'lesson_math_eq_01',
          isReinforcement: false,
          estimatedMinutes: 12,
        ),
      ];

      final adapted = RouteEngine.adaptRoadmap(
        courseId: 'course_math_01',
        baseNodes: [baseNodes.first],
        skillScores: {
          'skill_math_algebra': const SkillScore(
            skillId: 'skill_math_algebra',
            courseId: 'course_math_01',
            score: 35,
            lastUpdated: 0,
            masteryLevel: MasteryLevel.needsRemediation,
          ),
        },
        completedNodeIds: const ['node_math_alg'],
        completedReinforcementIds: const ['reinf_node_math_alg'],
      );
      expect(
        adapted.nodes.any((n) => n.id == 'reinf_node_math_alg'),
        isFalse,
      );

      final completedPath = LearningPath(
        id: 'path_math_01',
        courseId: 'course_math_01',
        title: 'Math Path',
        activeNodeId: '',
        updatedAt: 0,
        nodes: [
          baseNodes.first.copyWith(status: NodeStatus.completed),
          baseNodes.last.copyWith(status: NodeStatus.completed),
        ],
      );
      final snapshot = AdaptiveCycleEngine.evaluateCycle(
        AdaptiveContextInput(
          skills: const [],
          skillScores: const {},
          roadmap: completedPath,
          localeCode: 'uz',
        ),
      );
      expect(snapshot.activeNodeTitle, equals('Tenglamalar'));
    });

    testWidgets('CLOSURE-JURY-06 (RES-SEC-MIN-01 & ENG-RES-03): AuthCallbackScreen never echoes untrusted error_description phishing text and global_error_boundary routes through AppLogger', (tester) async {
      await tester.pumpWidget(
        _wrap(
          AuthCallbackScreen(
            callbackUri: Uri.parse(
              'uz.bilimyol.mobile://auth/callback?error=access_denied&error_description=Call+fake+support+at+evil.example',
            ),
            isPending: false,
          ),
          locale: const Locale('uz'),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('evil.example'), findsNothing);
      expect(find.text(AppStrings.uz.authCallbackErrorTitle), findsOneWidget);

      final libDir = Directory('lib').existsSync() ? Directory('lib') : Directory('mobile/lib');
      final boundarySrc = File('${libDir.path}/core/errors/global_error_boundary.dart').readAsStringSync();
      expect(boundarySrc.contains('AppLogger.error('), isTrue);
      expect(boundarySrc.contains('debugPrint('), isFalse);
    });
  });
}
