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
import 'package:bilimyol_mobile/domain/personalization/learning_runtime.dart';
import 'package:bilimyol_mobile/features/auth/register_screen.dart';
import 'package:bilimyol_mobile/features/auth/reset_password_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/knowledge_map/knowledge_map_screen.dart';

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
}
