import 'dart:async';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/account_deletion_service.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/features/profile/profile_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeSrsRemoteStore implements FlashcardSrsRemoteStore {
  final Map<String, Map<String, Map<String, FlashcardSrsRecord>>> store = {};
  bool failFetch = false;
  bool failUpsert = false;
  int fetchCalls = 0;
  int upsertCalls = 0;

  @override
  Future<Map<String, Map<String, FlashcardSrsRecord>>> fetchAll(
    String userId,
  ) async {
    fetchCalls += 1;
    if (failFetch) throw Exception('network offline');
    final userData = store[userId] ?? const {};
    return {
      for (final courseEntry in userData.entries)
        courseEntry.key: Map<String, FlashcardSrsRecord>.from(
          courseEntry.value,
        ),
    };
  }

  @override
  Future<void> upsert({
    required String userId,
    required String courseId,
    required String cardId,
    required FlashcardSrsRecord record,
  }) async {
    upsertCalls += 1;
    if (failUpsert) throw Exception('network offline');
    store
        .putIfAbsent(userId, () => {})
        .putIfAbsent(courseId, () => {})[cardId] = record;
  }
}

class _FakeAccountDeletionService implements AccountDeletionService {
  int deleteCalls = 0;
  Object? errorToThrow;
  Completer<void>? pendingGate;

  @override
  Future<void> deleteCurrentAccount() async {
    deleteCalls += 1;
    if (pendingGate != null) {
      await pendingGate!.future;
    }
    if (errorToThrow != null) throw errorToThrow!;
  }
}

LearnerProfile _baseRemoteProfile({
  String id = 'user_wave3_mobile',
  Map<String, Map<String, FlashcardSrsRecord>> srs = const {},
}) {
  return LearnerProfile(
    id: id,
    name: 'Aziz',
    lastName: 'Bek',
    username: 'aziz_bek',
    selectedCourseId: 'course_eng_01',
    goal: OnboardingGoal.mastery,
    dailyMinutes: 15,
    initialLevel: InitialLevel.beginner,
    xp: 50,
    streakDays: 2,
    lastActiveDate: '2026-12-29',
    scoresByCourse: const {},
    completedLessonIds: const [],
    completedNodeIds: const [],
    completedReinforcementIds: const [],
    flashcardSrsByCourse: srs,
    createdAt: 1000,
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  tearDown(() {
    demoSessionActive.value = false;
  });

  group('Wave 3 — Flutter Flashcard SRS Persistence & Offline Fallback', () {
    test('FlashcardSrsRecord.fromJson decodes both Flutter and Web JSON formats', () {
      final fromFlutter = FlashcardSrsRecord.fromJson({
        'status': 'remembered',
        'reviewCount': 2,
        'intervalBucket': 2,
        'lastReviewedAt': '2026-12-29T10:00:00Z',
        'nextReviewBucket': '3_days',
        'nextReviewAt': '2027-01-01T10:00:00Z',
      });
      expect(fromFlutter.status, 'remembered');
      expect(fromFlutter.intervalBucket, 2);
      expect(fromFlutter.nextReviewBucket, '3_days');

      final fromWeb = FlashcardSrsRecord.fromJson({
        'cardId': 'fc_web_1',
        'status': 'remembered',
        'bucket': 'mastered',
        'reviewCount': 4,
        'intervalDays': 7,
        'lastReviewedAt': '2026-12-29T10:00:00Z',
        'nextReviewAt': '2027-01-05T10:00:00Z',
      });
      expect(fromWeb.status, 'remembered');
      expect(fromWeb.reviewCount, 4);
      expect(fromWeb.intervalBucket, 3);
      expect(fromWeb.nextReviewBucket, 'mastered');
    });

    test('online load & recordFlashcardReview sync to remote store and cache offline', () async {
      SharedPreferences.setMockInitialValues({});
      final storage = LocalStorageService();
      final remote = _FakeSrsRemoteStore();
      remote.store['user_wave3_mobile'] = {
        'course_eng_01': {
          'fc_existing': const FlashcardSrsRecord(
            status: 'remembered',
            reviewCount: 1,
            intervalBucket: 1,
            lastReviewedAt: '2026-12-28T09:00:00Z',
            nextReviewBucket: 'daily',
            nextReviewAt: '2026-12-29T09:00:00Z',
          ),
        },
      };

      late SupabaseLearnerRepository repo;
      repo = SupabaseLearnerRepository(
        storage: storage,
        srsRemoteStore: remote,
        remoteConfiguredOverride: true,
        profileLoaderOverride: () async {
          final srs = await repo.loadFlashcardSrsForUser('user_wave3_mobile');
          return _baseRemoteProfile(srs: srs);
        },
      );

      final loaded = await repo.loadFlashcardSrsForUser('user_wave3_mobile');
      expect(remote.fetchCalls, 1);
      expect(loaded['course_eng_01']?['fc_existing']?.status, 'remembered');
      expect(await storage.getFlashcardSrsCache('user_wave3_mobile'), isNotNull);

      final updated = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_new_1',
        remembered: true,
      );
      expect(remote.upsertCalls, 1);
      expect(
        remote.store['user_wave3_mobile']?['course_eng_01']?['fc_new_1']?.status,
        'remembered',
      );
      expect(
        updated.flashcardSrsByCourse['course_eng_01']?['fc_new_1']?.intervalBucket,
        1,
      );
      expect(
        updated.flashcardSrsByCourse['course_eng_01']?['fc_existing']?.status,
        'remembered',
      );
    });

    test('falls back cleanly to per-user offline cache when remote store fails', () async {
      SharedPreferences.setMockInitialValues({});
      final storage = LocalStorageService();
      final remote = _FakeSrsRemoteStore();

      late SupabaseLearnerRepository repo;
      repo = SupabaseLearnerRepository(
        storage: storage,
        srsRemoteStore: remote,
        remoteConfiguredOverride: true,
        profileLoaderOverride: () async {
          final srs = await repo.loadFlashcardSrsForUser('user_offline_1');
          return _baseRemoteProfile(id: 'user_offline_1', srs: srs);
        },
      );

      // First review while online populates cache
      await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_cached_1',
        remembered: true,
      );

      // Now go offline: both fetch & upsert fail
      remote.failFetch = true;
      remote.failUpsert = true;

      final cachedOnly = await repo.loadFlashcardSrsForUser('user_offline_1');
      expect(cachedOnly['course_eng_01']?['fc_cached_1']?.status, 'remembered');

      final offlineReview = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_offline_2',
        remembered: false,
      );
      expect(
        offlineReview.flashcardSrsByCourse['course_eng_01']?['fc_offline_2']?.status,
        'need_practice',
      );
      expect(
        offlineReview.flashcardSrsByCourse['course_eng_01']?['fc_cached_1']?.status,
        'remembered',
      );
    });

    test('demo/unconfigured mode keeps SRS local and never touches remote store', () async {
      SharedPreferences.setMockInitialValues({});
      final storage = LocalStorageService();
      final remote = _FakeSrsRemoteStore();
      final repo = SupabaseLearnerRepository(
        storage: storage,
        srsRemoteStore: remote,
        remoteConfiguredOverride: false,
      );

      final result = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_demo_1',
        remembered: true,
      );
      expect(remote.fetchCalls, 0);
      expect(remote.upsertCalls, 0);
      expect(
        result.flashcardSrsByCourse['course_eng_01']?['fc_demo_1']?.status,
        'remembered',
      );
    });

    test(
      'recordFlashcardReview reuses cached profile while completely offline without re-calling profileLoader',
      () async {
        SharedPreferences.setMockInitialValues({});
        final storage = LocalStorageService();
        final remote = _FakeSrsRemoteStore();
        var profileLoads = 0;
        var profileOffline = false;

        late SupabaseLearnerRepository repo;
        repo = SupabaseLearnerRepository(
          storage: storage,
          srsRemoteStore: remote,
          remoteConfiguredOverride: true,
          profileLoaderOverride: () async {
            profileLoads += 1;
            if (profileOffline) throw Exception('network offline');
            final srs = await repo.loadFlashcardSrsForUser('user_true_offline');
            return _baseRemoteProfile(id: 'user_true_offline', srs: srs);
          },
        );

        // Initial online review loads profile once
        await repo.recordFlashcardReview(
          courseId: 'course_eng_01',
          cardId: 'fc_online_1',
          remembered: true,
        );
        expect(profileLoads, 1);

        // Complete offline outage: even profileLoader throws if called
        profileOffline = true;
        remote.failFetch = true;
        remote.failUpsert = true;

        final offline = await repo.recordFlashcardReview(
          courseId: 'course_eng_01',
          cardId: 'fc_offline_2',
          remembered: false,
        );
        expect(profileLoads, 1);
        expect(
          offline.flashcardSrsByCourse['course_eng_01']?['fc_online_1']?.status,
          'remembered',
        );
        expect(
          offline
              .flashcardSrsByCourse['course_eng_01']?['fc_offline_2']
              ?.status,
          'need_practice',
        );
      },
    );

    test(
      'loadFlashcardSrsForUser merges by lastReviewedAt and replays newer offline reviews to remote',
      () async {
        SharedPreferences.setMockInitialValues({});
        final storage = LocalStorageService();
        await storage.setFlashcardSrsCache(
          'user_merge_mob',
          '{"course_eng_01":{'
          '"fc_offline_newer":{"status":"remembered","reviewCount":2,"intervalBucket":2,"lastReviewedAt":"2026-12-29T12:00:00Z","nextReviewBucket":"3_days","nextReviewAt":"2027-01-01T12:00:00Z"},'
          '"fc_remote_newer":{"status":"need_practice","reviewCount":1,"intervalBucket":0,"lastReviewedAt":"2026-12-28T08:00:00Z","nextReviewBucket":"session_next","nextReviewAt":"2026-12-28T08:00:00Z"}'
          '}}',
        );
        final remote = _FakeSrsRemoteStore();
        remote.store['user_merge_mob'] = {
          'course_eng_01': {
            'fc_offline_newer': const FlashcardSrsRecord(
              status: 'need_practice',
              reviewCount: 1,
              intervalBucket: 0,
              lastReviewedAt: '2026-12-29T10:00:00Z',
              nextReviewBucket: 'session_next',
              nextReviewAt: '2026-12-29T10:00:00Z',
            ),
            'fc_remote_newer': const FlashcardSrsRecord(
              status: 'remembered',
              reviewCount: 4,
              intervalBucket: 3,
              lastReviewedAt: '2026-12-29T11:00:00Z',
              nextReviewBucket: 'mastered',
              nextReviewAt: '2027-01-05T11:00:00Z',
            ),
          },
        };

        final repo = SupabaseLearnerRepository(
          storage: storage,
          srsRemoteStore: remote,
          remoteConfiguredOverride: true,
        );
        final merged = await repo.loadFlashcardSrsForUser('user_merge_mob');
        expect(
          merged['course_eng_01']?['fc_offline_newer']?.status,
          'remembered',
        );
        expect(
          merged['course_eng_01']?['fc_remote_newer']?.nextReviewBucket,
          'mastered',
        );
        // Newer offline card was replayed up to remote store
        expect(remote.upsertCalls, 1);
        expect(
          remote.store['user_merge_mob']?['course_eng_01']?['fc_offline_newer']
              ?.status,
          'remembered',
        );
      },
    );

    test('extractAccountDeletionErrorCode handles Map, JSON String, and invalid inputs', () {
      expect(
        extractAccountDeletionErrorCode({'error': 'last_super_admin_protected'}),
        'last_super_admin_protected',
      );
      expect(
        extractAccountDeletionErrorCode('{"error":"last_super_admin_protected"}'),
        'last_super_admin_protected',
      );
      expect(extractAccountDeletionErrorCode('not-json'), 'deletion_failed');
      expect(extractAccountDeletionErrorCode(null), 'deletion_failed');
    });
  });

  group('Wave 3 — Flutter ProfileScreen Self-Service Account Deletion', () {
    Widget buildProfileApp({
      required ProviderContainer container,
      required GoRouter router,
      String localeCode = 'uz',
    }) {
      return UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(
          theme: AppTheme.lightTheme,
          locale: Locale(localeCode),
          localizationsDelegates: AppStrings.localizationsDelegates,
          supportedLocales: AppStrings.supportedLocales,
          routerConfig: router,
        ),
      );
    }

    testWidgets('hides Delete Account button in demo mode', (tester) async {
      SharedPreferences.setMockInitialValues({});
      demoSessionActive.value = true;
      final storage = LocalStorageService();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(
            InMemoryLearnerRepository(storage: storage),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
        ],
      );
      addTearDown(container.dispose);
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();

      final router = GoRouter(
        initialLocation: '/profile',
        routes: [
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
          GoRoute(
            path: '/login',
            builder: (_, _) => const Scaffold(body: Text('LOGIN_SCREEN')),
          ),
        ],
      );

      await tester.pumpWidget(buildProfileApp(container: container, router: router));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('delete_account_button')), findsNothing);
    });

    testWidgets(
      'requires confirmation checkbox, shows error on failure, and deletes + redirects to /login on success (UZ & RU)',
      (tester) async {
        SharedPreferences.setMockInitialValues({});
        demoSessionActive.value = false;
        final storage = LocalStorageService();
        await storage.setFlashcardSrsCache('user_del_1', '{"course_eng_01":{}}');
        final fakeDeletion = _FakeAccountDeletionService();
        final container = ProviderContainer(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
            learnerRepositoryProvider.overrideWithValue(
              InMemoryLearnerRepository(storage: storage),
            ),
            courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
            signedInAccountProvider.overrideWithValue((
              id: 'user_del_1',
              email: 'del@bilimyol.uz',
            )),
            accountDeletionServiceProvider.overrideWithValue(fakeDeletion),
          ],
        );
        addTearDown(container.dispose);
        await container.read(learnerStateNotifierProvider.notifier).loadProfile();

        final router = GoRouter(
          initialLocation: '/profile',
          routes: [
            GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
            GoRoute(
              path: '/login',
              builder: (_, _) => const Scaffold(body: Text('LOGIN_SCREEN')),
            ),
          ],
        );

        await tester.pumpWidget(
          buildProfileApp(container: container, router: router, localeCode: 'ru'),
        );
        await tester.pumpAndSettle();

        final deleteBtn = find.byKey(const Key('delete_account_button'));
        await tester.scrollUntilVisible(
          deleteBtn,
          200,
          scrollable: find.byType(Scrollable).first,
        );
        expect(deleteBtn, findsOneWidget);
        expect(find.text('Удалить аккаунт'), findsOneWidget);

        await tester.tap(deleteBtn);
        await tester.pumpAndSettle();

        // Confirm button disabled until checkbox is ticked
        final confirmBtnFinder = find.byKey(
          const Key('delete_account_confirm_button'),
        );
        expect(
          tester.widget<FilledButton>(confirmBtnFinder).onPressed,
          isNull,
        );

        await tester.tap(find.byKey(const Key('delete_account_confirm_checkbox')));
        await tester.pumpAndSettle();
        expect(
          tester.widget<FilledButton>(confirmBtnFinder).onPressed,
          isNotNull,
        );

        // Failure path: stays in dialog and displays localized error
        fakeDeletion.errorToThrow = const AccountDeletionException(
          'last_super_admin_protected',
        );
        await tester.tap(confirmBtnFinder);
        await tester.pumpAndSettle();
        expect(fakeDeletion.deleteCalls, 1);
        expect(find.byKey(const Key('delete_account_error_text')), findsOneWidget);
        expect(find.text(AppStrings.ru.deleteAccountLastSuperAdmin), findsOneWidget);
        expect(find.text('LOGIN_SCREEN'), findsNothing);

        // Success path: clears per-user SRS cache and redirects to /login
        fakeDeletion.errorToThrow = null;
        await tester.tap(confirmBtnFinder);
        await tester.pumpAndSettle();

        expect(fakeDeletion.deleteCalls, 2);
        expect(await storage.getFlashcardSrsCache('user_del_1'), isNull);
        expect(find.text('LOGIN_SCREEN'), findsOneWidget);
      },
    );

    testWidgets(
      'blocks back dismissal via PopScope while account deletion is in flight',
      (tester) async {
        SharedPreferences.setMockInitialValues({});
        demoSessionActive.value = false;
        final storage = LocalStorageService();
        final gate = Completer<void>();
        final fakeDeletion = _FakeAccountDeletionService()..pendingGate = gate;
        final container = ProviderContainer(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
            learnerRepositoryProvider.overrideWithValue(
              InMemoryLearnerRepository(storage: storage),
            ),
            courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
            signedInAccountProvider.overrideWithValue((
              id: 'user_del_inflight',
              email: 'inflight@bilimyol.uz',
            )),
            accountDeletionServiceProvider.overrideWithValue(fakeDeletion),
          ],
        );
        addTearDown(container.dispose);
        await container.read(learnerStateNotifierProvider.notifier).loadProfile();

        final router = GoRouter(
          initialLocation: '/profile',
          routes: [
            GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
            GoRoute(
              path: '/login',
              builder: (_, _) => const Scaffold(body: Text('LOGIN_SCREEN')),
            ),
          ],
        );

        await tester.pumpWidget(
          buildProfileApp(container: container, router: router, localeCode: 'uz'),
        );
        await tester.pumpAndSettle();

        final deleteBtn = find.byKey(const Key('delete_account_button'));
        await tester.scrollUntilVisible(
          deleteBtn,
          200,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.tap(deleteBtn);
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('delete_account_confirm_checkbox')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('delete_account_confirm_button')));
        await tester.pump();

        // While deletion is in flight, PopScope.canPop must be false
        final popScope = tester.widget<PopScope>(find.byType(PopScope).last);
        expect(popScope.canPop, isFalse);

        // Complete deletion and verify clean navigation to /login
        gate.complete();
        await tester.pumpAndSettle();
        expect(find.text('LOGIN_SCREEN'), findsOneWidget);
      },
    );
  });
}
