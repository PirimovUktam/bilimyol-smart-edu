import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/auth_error_message.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/auth/post_sign_in.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/features/auth/login_screen.dart';

class _FixedProfileLearnerRepository extends InMemoryLearnerRepository {
  final LearnerProfile _profile;

  _FixedProfileLearnerRepository(this._profile);

  @override
  Future<LearnerProfile> getProfile() async => _profile;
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
  });
}
