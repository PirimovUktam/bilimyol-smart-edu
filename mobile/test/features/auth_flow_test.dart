import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/app/router.dart';
import 'package:bilimyol_mobile/core/auth/auth_error_message.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/auth/post_sign_in.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/features/auth/login_screen.dart';
import 'package:bilimyol_mobile/features/auth/register_screen.dart';

class _FixedProfileLearnerRepository extends InMemoryLearnerRepository {
  final LearnerProfile _profile;

  _FixedProfileLearnerRepository(this._profile);

  @override
  Future<LearnerProfile> getProfile() async => _profile;
}

class _ThrowingProfileLearnerRepository extends InMemoryLearnerRepository {
  @override
  Future<LearnerProfile> getProfile() async =>
      throw Exception('Simulated network timeout');
}

LearnerProfile _makeProfile({
  String accountStatus = 'active',
  List<String> completedLessonIds = const [],
  Map<String, InitialLevel> courseLevels = const {},
}) {
  return LearnerProfile(
    id: 'user-test-1',
    name: 'Test',
    accountStatus: accountStatus,
    selectedCourseId: 'course_math_01',
    goal: OnboardingGoal.mastery,
    dailyMinutes: 15,
    initialLevel: InitialLevel.beginner,
    courseLevels: courseLevels,
    xp: 0,
    streakDays: 0,
    lastActiveDate: '',
    scoresByCourse: const {},
    completedLessonIds: completedLessonIds,
    completedNodeIds: const [],
    completedReinforcementIds: const [],
    createdAt: 0,
  );
}

Widget _buildLoginTestApp(Locale locale) {
  return ProviderScope(
    child: MaterialApp(
      theme: AppTheme.lightTheme,
      locale: locale,
      supportedLocales: AppStrings.supportedLocales,
      localizationsDelegates: AppStrings.localizationsDelegates,
      home: const LoginScreen(),
    ),
  );
}

void main() {
  group('AuthFlow and Session Persistence Tests', () {
    test('initializes default learner profile and preserves identity', () async {
      final repo = InMemoryLearnerRepository();
      final profile = await repo.getProfile();

      expect(profile.name, isNotEmpty);
      expect(profile.dailyMinutes, equals(15));
      expect(profile.goal, equals(OnboardingGoal.mastery));
    });

    test('updates learner preferences and persists across session reloads', () async {
      final repo = InMemoryLearnerRepository();
      final current = await repo.getProfile();

      final updated = current.copyWith(
        name: 'Jasurbek',
        dailyMinutes: 30,
        goal: OnboardingGoal.examPrep,
      );

      await repo.updateProfile(updated);
      final reloaded = await repo.getProfile();

      expect(reloaded.name, equals('Jasurbek'));
      expect(reloaded.dailyMinutes, equals(30));
      expect(reloaded.goal, equals(OnboardingGoal.examPrep));
    });
  });

  group('Google OAuth Login UI & Post-Sign-In Routing', () {
    for (final entry in const [
      (locale: Locale('uz'), label: 'Google orqali davom etiş'),
      (locale: Locale('ru'), label: 'Продолжить через Google'),
    ]) {
      testWidgets(
        'Google button renders first with >=48px tap target in ${entry.locale.languageCode}',
        (tester) async {
          final previousRemote = SupabaseConfig.hasRemoteConfiguration;
          SupabaseConfig.hasRemoteConfiguration = true;
          addTearDown(() => SupabaseConfig.hasRemoteConfiguration = previousRemote);

          await tester.pumpWidget(_buildLoginTestApp(entry.locale));
          await tester.pumpAndSettle();

          final googleFinder = find.byKey(const ValueKey('google-sign-in-button'));
          expect(googleFinder, findsOneWidget);
          expect(find.text(entry.label), findsOneWidget);

          final googleRect = tester.getRect(googleFinder);
          expect(googleRect.height, greaterThanOrEqualTo(48));

          final firstFieldTop = tester.getRect(find.byType(TextField).first).top;
          expect(googleRect.bottom, lessThan(firstFieldTop));
        },
      );
    }

    testWidgets('Google button is hidden in demo builds without remote config', (tester) async {
      final previousRemote = SupabaseConfig.hasRemoteConfiguration;
      SupabaseConfig.hasRemoteConfiguration = false;
      addTearDown(() => SupabaseConfig.hasRemoteConfiguration = previousRemote);

      await tester.pumpWidget(_buildLoginTestApp(const Locale('uz')));
      await tester.pumpAndSettle();

      expect(find.byKey(const ValueKey('google-sign-in-button')), findsNothing);
    });

    testWidgets('tapping Google button when client is null shows offline message without crashing', (tester) async {
      final previousRemote = SupabaseConfig.hasRemoteConfiguration;
      final previousConfigured = SupabaseConfig.isConfigured;
      SupabaseConfig.hasRemoteConfiguration = true;
      SupabaseConfig.isConfigured = false;
      pendingOAuthSignIn.value = false;
      addTearDown(() {
        SupabaseConfig.hasRemoteConfiguration = previousRemote;
        SupabaseConfig.isConfigured = previousConfigured;
        pendingOAuthSignIn.value = false;
      });

      await tester.pumpWidget(_buildLoginTestApp(const Locale('uz')));
      await tester.pumpAndSettle();

      final googleFinder = find.byKey(const ValueKey('google-sign-in-button'));
      await tester.ensureVisible(googleFinder);
      await tester.tap(googleFinder);
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.authServiceOfflineShort), findsOneWidget);
      expect(pendingOAuthSignIn.value, isFalse);
      expect(tester.takeException(), isNull);
    });

    test('finishSignIn returns /dashboard when profile has a started course', () async {
      SharedPreferences.setMockInitialValues({});
      activeSessionHasStartedCourse.value = false;
      suspendedAccountNotice.value = null;

      final startedProfile = _makeProfile(
        completedLessonIds: const ['lesson_math_01'],
        courseLevels: const {'course_math_01': InitialLevel.beginner},
      );
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(
            _FixedProfileLearnerRepository(startedProfile),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      final dest = await finishSignIn(container);
      expect(dest, equals('/dashboard'));
    });

    test('finishSignIn returns /courses when profile has no started course', () async {
      SharedPreferences.setMockInitialValues({});
      activeSessionHasStartedCourse.value = true;
      suspendedAccountNotice.value = null;

      final freshProfile = _makeProfile();
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(
            _FixedProfileLearnerRepository(freshProfile),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      final dest = await finishSignIn(container);
      expect(dest, equals('/courses'));
    });

    test('finishSignIn throws AccountSuspendedException when profile is suspended', () async {
      SharedPreferences.setMockInitialValues({});
      suspendedAccountNotice.value = null;
      addTearDown(() => suspendedAccountNotice.value = null);

      final suspendedProfile = _makeProfile(accountStatus: 'suspended');
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(
            _FixedProfileLearnerRepository(suspendedProfile),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await expectLater(
        finishSignIn(container),
        throwsA(isA<AccountSuspendedException>()),
      );
      expect(suspendedAccountNotice.value, isNotNull);
    });

    test('resolveAppRedirect handles uz.bilimyol.mobile://auth/callback and guards while finishSignIn is executing', () {
      // While finishSignIn is executing, redirect holds on current route (no /courses flash).
      expect(
        resolveAppRedirect(
          path: '/login',
          uri: Uri.parse('/login'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: true,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: true,
          isFinishingSignIn: true,
        ),
        isNull,
      );

      // Deep-link callback while OAuth exchange is pending stays on /callback spinner.
      expect(
        resolveAppRedirect(
          path: '/callback',
          uri: Uri.parse('uz.bilimyol.mobile://auth/callback?code=pkce_123'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: false,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: false,
          isPendingOAuth: true,
        ),
        isNull,
      );

      // Deep-link callback once signed in and finishSignIn done routes straight to /dashboard.
      expect(
        resolveAppRedirect(
          path: '/callback',
          uri: Uri.parse('uz.bilimyol.mobile://auth/callback?code=pkce_123'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: true,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: true,
          isFinishingSignIn: false,
        ),
        '/dashboard',
      );

      // Bare unauthenticated /callback with no pending OAuth routes cleanly to /login.
      expect(
        resolveAppRedirect(
          path: '/callback',
          uri: Uri.parse('uz.bilimyol.mobile://auth/callback'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: false,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: false,
          isPendingOAuth: false,
        ),
        '/login',
      );

      // Pending OAuth + already signed in (before _completeOAuthSignIn engages
      // finishingSignIn) MUST NOT flash /courses.
      expect(
        resolveAppRedirect(
          path: '/login',
          uri: Uri.parse('/login'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: true,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: false,
          isFinishingSignIn: false,
          isPendingOAuth: true,
        ),
        isNull,
      );

      // Cold start after Android process death with pending OAuth + restored
      // session redirects /welcome -> /callback spinner (never /courses flash).
      expect(
        resolveAppRedirect(
          path: '/welcome',
          uri: Uri.parse('/welcome'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: true,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: false,
          isFinishingSignIn: false,
          isPendingOAuth: true,
        ),
        '/callback',
      );

      // OAuth error callback must never trap on the callback spinner.
      expect(
        resolveAppRedirect(
          path: '/callback',
          uri: Uri.parse('uz.bilimyol.mobile://auth/callback?error=access_denied'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: false,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: false,
          isPendingOAuth: true,
        ),
        '/login',
      );

      expect(
        isAuthCallbackUri(Uri.parse('uz.bilimyol.mobile://auth/callback?code=1')),
        isTrue,
      );
      expect(isAuthCallbackUri(Uri.parse('/auth/callback')), isTrue);
      expect(isAuthCallbackUri(Uri.parse('/login')), isFalse);
    });

    test('finishSignIn rethrows non-suspension profile load errors instead of routing to /courses', () async {
      SharedPreferences.setMockInitialValues({});
      finishingSignIn.value = false;
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(
            _ThrowingProfileLearnerRepository(),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await expectLater(
        finishSignIn(container),
        throwsA(isA<Exception>()),
      );
      expect(finishingSignIn.value, isFalse);
    });

    test('pendingOAuthSignIn persists across SharedPreferences process restarts', () async {
      SharedPreferences.setMockInitialValues({});
      final storageBeforeKill = await LocalStorageService.load();
      setPendingOAuthSignIn(true, storage: storageBeforeKill);
      await storageBeforeKill.setPendingOAuthSignIn(true);

      // Simulate fresh process reload reading the same SharedPreferences store.
      final storageAfterRestart = await LocalStorageService.load();
      expect(storageAfterRestart.getPendingOAuthSignInSync(), isTrue);

      setPendingOAuthSignIn(false, storage: storageAfterRestart);
      await storageAfterRestart.setPendingOAuthSignIn(false);
      final storageCleared = await LocalStorageService.load();
      expect(storageCleared.getPendingOAuthSignInSync(), isFalse);
    });

    testWidgets('LoginScreen displays authErrorNotice in AuthErrorBanner instead of silent loop', (tester) async {
      authErrorNotice.value = null;
      addTearDown(() => authErrorNotice.value = null);

      await tester.pumpWidget(_buildLoginTestApp(const Locale('uz')));
      await tester.pumpAndSettle();

      authErrorNotice.value = 'Sessiyani tiklab bölmadi.';
      await tester.pumpAndSettle();

      expect(find.text('Sessiyani tiklab bölmadi.'), findsOneWidget);
      expect(find.byKey(const ValueKey('auth-legal-terms-link')), findsOneWidget);
      expect(find.byKey(const ValueKey('auth-legal-privacy-link')), findsOneWidget);
    });

    testWidgets('RegisterScreen shows Google button, legal links, and enforces 8-char min password', (tester) async {
      final previousRemote = SupabaseConfig.hasRemoteConfiguration;
      SupabaseConfig.hasRemoteConfiguration = true;
      addTearDown(() => SupabaseConfig.hasRemoteConfiguration = previousRemote);

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const RegisterScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final googleFinder = find.byKey(const ValueKey('register-google-sign-in-button'));
      expect(googleFinder, findsOneWidget);
      expect(tester.getRect(googleFinder).height, greaterThanOrEqualTo(48));

      expect(find.byKey(const ValueKey('auth-legal-terms-link')), findsOneWidget);
      expect(find.byKey(const ValueKey('auth-legal-privacy-link')), findsOneWidget);

      // 7-character password must be rejected by the 8-char minimum validator.
      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Dilshod');
      await tester.enterText(fields.at(1), 'dilshod@example.com');
      await tester.enterText(fields.at(2), '1234567');
      await tester.enterText(fields.at(3), '1234567');
      await tester.pump();

      final submitBtn = find.text(AppStrings.uz.createAccountAction);
      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.shortPassword8Error), findsOneWidget);
    });
  });
}
