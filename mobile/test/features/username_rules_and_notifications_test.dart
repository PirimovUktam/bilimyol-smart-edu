import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/notifications/notification_bell.dart';
import 'package:bilimyol_mobile/features/notifications/notification_feed.dart';
import 'package:bilimyol_mobile/features/profile/profile_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeUsernameRepo extends InMemoryLearnerRepository {
  UsernameAvailability? nextCheck;
  Object? checkError;
  Object? saveError;
  final List<String> checkedHandles = [];

  @override
  Future<UsernameAvailability> checkUsernameAvailability(
    String username,
  ) async {
    final normalized = normalizeProfileUsername(username);
    checkedHandles.add(normalized);
    if (checkError != null) throw checkError!;
    return nextCheck ??
        UsernameAvailability(available: true, normalized: normalized);
  }

  @override
  Future<LearnerProfile> updateProfile(
    LearnerProfile updated, {
    Set<LearnerProfileField>? fields,
  }) async {
    if (saveError != null) throw saveError!;
    return super.updateProfile(updated, fields: fields);
  }
}

class _FakeNotificationService implements INotificationFeedService {
  @override
  bool isEnabled;

  NotificationFeedPayload payload;
  Object? fetchError;
  Object? markReadError;
  int fetchCalls = 0;
  final List<List<int>?> markReadCalls = [];

  _FakeNotificationService({
    this.isEnabled = true,
    this.payload = NotificationFeedPayload.empty,
  });

  @override
  Future<NotificationFeedPayload> fetchNotifications({
    int limit = defaultNotificationFeedLimit,
  }) async {
    fetchCalls += 1;
    if (fetchError != null) throw fetchError!;
    return payload;
  }

  @override
  Future<int> markNotificationsRead({List<int>? ids}) async {
    markReadCalls.add(ids);
    if (markReadError != null) throw markReadError!;
    return ids == null ? payload.unread : ids.length;
  }
}

void main() {
  group('Username Rules (SQL & Web parity)', () {
    test('normalizeProfileUsername strips single leading @, trims, lowercases', () {
      expect(normalizeProfileUsername(null), '');
      expect(normalizeProfileUsername('   '), '');
      expect(normalizeProfileUsername('@'), '');
      expect(normalizeProfileUsername('  @Aziz_01  '), 'aziz_01');
      expect(normalizeProfileUsername('@  Ali_Bek '), 'ali_bek');
      expect(normalizeProfileUsername('@@double'), '@double');
      expect(normalizeProfileUsername('Dilshod_99'), 'dilshod_99');
    });

    test('isValidProfileUsername enforces ^[a-z0-9_]{3,24}\$', () {
      expect(isValidProfileUsername('ab'), isFalse);
      expect(isValidProfileUsername('abc'), isTrue);
      expect(isValidProfileUsername('a' * 24), isTrue);
      expect(isValidProfileUsername('a' * 25), isFalse);
      expect(isValidProfileUsername('Aziz_01'), isFalse);
      expect(isValidProfileUsername('aziz-01'), isFalse);
      expect(isValidProfileUsername('aziz 01'), isFalse);
      expect(isValidProfileUsername('aziz.01'), isFalse);
      expect(isValidProfileUsername('aziz_01'), isTrue);
      expect(isValidProfileUsername('___'), isTrue);
    });

    test('isReservedProfileUsername matches all SQL reserved words and prefixes', () {
      const exactReserved = [
        'admin',
        'administrator',
        'root',
        'system',
        'support',
        'help',
        'moderator',
        'superadmin',
        'super_admin',
        'owner',
        'staff',
        'security',
        'official',
        'api',
        'null',
        'undefined',
        'yolchi',
        'yolchi_ai',
        'user',
        'users',
        'teacher',
        'ustoz',
      ];
      for (final word in exactReserved) {
        expect(
          isReservedProfileUsername(word),
          isTrue,
          reason: '$word must be reserved',
        );
        expect(
          isReservedProfileUsername(word.toUpperCase()),
          isTrue,
          reason: '${word.toUpperCase()} must be reserved case-insensitively',
        );
      }
      // Prefixes: bilimyol*, admin*
      expect(isReservedProfileUsername('bilimyol'), isTrue);
      expect(isReservedProfileUsername('bilimyol_official'), isTrue);
      expect(isReservedProfileUsername('bilimyol2026'), isTrue);
      expect(isReservedProfileUsername('admin_uz'), isTrue);
      expect(isReservedProfileUsername('admin123'), isTrue);

      // Non-reserved handles
      expect(isReservedProfileUsername('aziz_01'), isFalse);
      expect(isReservedProfileUsername('my_admin'), isFalse);
      expect(isReservedProfileUsername('student_2026'), isFalse);
      expect(isReservedProfileUsername('ustozim'), isFalse);
    });

    test('validateProfileUsername and mapPostgrestUsernameError map all codes', () {
      expect(validateProfileUsername(''), UsernameProblem.empty);
      expect(validateProfileUsername('a!'), UsernameProblem.invalid);
      expect(validateProfileUsername('bilimyol_team'), UsernameProblem.reserved);
      expect(
        validateProfileUsername('bilimyol_team', allowReserved: true),
        isNull,
      );
      expect(validateProfileUsername('valid_user_1'), isNull);

      expect(
        mapPostgrestUsernameError(code: '23505', message: 'duplicate key'),
        isA<UsernameTakenException>(),
      );
      expect(
        mapPostgrestUsernameError(code: '23505', message: 'username_taken'),
        isA<UsernameTakenException>(),
      );
      expect(
        mapPostgrestUsernameError(code: '23514', message: 'username_reserved'),
        isA<UsernameReservedException>(),
      );
      expect(
        mapPostgrestUsernameError(code: '23514', message: 'username_invalid'),
        isA<UsernameInvalidException>(),
      );
      expect(
        mapPostgrestUsernameError(code: '22023', message: 'other_error'),
        isNull,
      );
    });

    test('LearnerStateNotifier.updatePersonalDetails enforces mandatory non-clearing and reserved checks', () async {
      SharedPreferences.setMockInitialValues({});
      final repo = InMemoryLearnerRepository();
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(repo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      final notifier = container.read(learnerStateNotifierProvider.notifier);
      await notifier.loadProfile();

      // First set a valid handle with leading @ and uppercase
      await notifier.updatePersonalDetails(
        firstName: 'Madina',
        lastName: 'Aliyeva',
        username: ' @Madina_07 ',
      );
      expect(
        container.read(learnerStateNotifierProvider).value?.username,
        'madina_07',
      );

      // Clearing an existing username must throw UsernameRequiredException and preserve username
      await expectLater(
        () => notifier.updatePersonalDetails(
          firstName: 'Madina',
          lastName: 'Aliyeva',
          username: '   ',
        ),
        throwsA(isA<UsernameRequiredException>()),
      );
      expect(
        container.read(learnerStateNotifierProvider).value?.username,
        'madina_07',
      );

      // Changing to reserved username must throw UsernameReservedException
      await expectLater(
        () => notifier.updatePersonalDetails(
          firstName: 'Madina',
          lastName: 'Aliyeva',
          username: 'bilimyol_admin',
        ),
        throwsA(isA<UsernameReservedException>()),
      );
      expect(
        container.read(learnerStateNotifierProvider).value?.username,
        'madina_07',
      );

      // Changing to invalid format must throw UsernameInvalidException
      await expectLater(
        () => notifier.updatePersonalDetails(
          firstName: 'Madina',
          lastName: 'Aliyeva',
          username: 'a!',
        ),
        throwsA(isA<UsernameInvalidException>()),
      );

      // Keeping the same handle (even with @/uppercase) succeeds when editing name
      await notifier.updatePersonalDetails(
        firstName: 'Madinabonu',
        lastName: 'Aliyeva',
        username: '@MADINA_07',
      );
      expect(
        container.read(learnerStateNotifierProvider).value?.name,
        'Madinabonu',
      );
      expect(
        container.read(learnerStateNotifierProvider).value?.username,
        'madina_07',
      );
    });

    testWidgets('ProfileScreen edit dialog runs 400ms debounced availability check and surfaces typed errors', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final previousDemo = demoSessionActive.value;
      demoSessionActive.value = false;
      addTearDown(() => demoSessionActive.value = previousDemo);

      final repo = _FakeUsernameRepo();
      final initial = await repo.getProfile();
      await repo.updateProfile(
        initial.copyWith(name: 'Jasur', username: 'jasur_01'),
        fields: const {LearnerProfileField.personalDetails},
      );

      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(repo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const ProfileScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Profile card displays @username
      expect(find.text('@jasur_01'), findsOneWidget);

      await tester.tap(find.byIcon(Icons.edit_outlined));
      await tester.pumpAndSettle();

      final usernameField = find.byType(TextField).at(2);

      // 1. Immediate reserved error without network call
      await tester.enterText(usernameField, 'bilimyol_pro');
      await tester.pump();
      expect(find.text(AppStrings.uz.profileUsernameReserved), findsOneWidget);
      expect(repo.checkedHandles, isEmpty);

      // 2. Valid handle shows checking immediately, then available after 400ms debounce
      repo.nextCheck = const UsernameAvailability(
        available: true,
        normalized: 'jasur_99',
      );
      await tester.enterText(usernameField, '@Jasur_99');
      await tester.pump();
      expect(find.text(AppStrings.uz.profileUsernameChecking), findsOneWidget);
      expect(repo.checkedHandles, isEmpty);

      await tester.pump(const Duration(milliseconds: 450));
      await tester.pumpAndSettle();
      expect(repo.checkedHandles, ['jasur_99']);
      expect(find.text(AppStrings.uz.profileUsernameAvailable), findsOneWidget);

      // 3. Taken response from server check
      repo.nextCheck = const UsernameAvailability(
        available: false,
        normalized: 'taken_user',
        reason: 'taken',
      );
      await tester.enterText(usernameField, 'taken_user');
      await tester.pump(const Duration(milliseconds: 450));
      await tester.pumpAndSettle();
      expect(find.text(AppStrings.uz.profileUsernameTaken), findsOneWidget);

      // 4. Network error during availability check does NOT block Save
      repo.checkError = Exception('network offline');
      await tester.enterText(usernameField, 'jasur_new');
      await tester.pump(const Duration(milliseconds: 450));
      await tester.pumpAndSettle();
      expect(find.text(AppStrings.uz.profileUsernameChecking), findsNothing);

      // Server returning UsernameTakenException on save displays localized error
      repo.saveError = const UsernameTakenException();
      await tester.tap(find.text(AppStrings.uz.save));
      await tester.pumpAndSettle();
      expect(find.text(AppStrings.uz.profileUsernameTaken), findsOneWidget);

      // Clear saveError and save succeeds
      repo.saveError = null;
      await tester.tap(find.text(AppStrings.uz.save));
      await tester.pumpAndSettle();
      expect(find.text('@jasur_new'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('Broadcast Notification Feed Model & Reducer', () {
    test('parses valid RPC payloads and ignores malformed rows safely', () {
      expect(NotificationFeedPayload.fromRpc(null).rows, isEmpty);
      expect(NotificationFeedPayload.fromRpc('bad').unread, 0);

      final parsed = NotificationFeedPayload.fromRpc({
        'unread': 2,
        'rows': [
          {
            'id': 11,
            'title': 'Yangi fizika bölimi',
            'body': 'Kinematika laboratoriyasi qöşildi.',
            'kind': 'course_update',
            'created_at': '2026-12-14T18:00:00Z',
            'read_at': null,
          },
          {
            'id': '12',
            'title': 'Tizim xabari',
            'body': 'Profil yangilandi.',
            'kind': 'unknown_kind',
            'created_at': '2026-12-14T17:00:00Z',
            'read_at': '2026-12-14T17:30:00Z',
          },
          {'id': null, 'title': 'Broken'},
          'not-a-map',
          {'id': 13, 'title': '   ', 'created_at': '2026-12-14T16:00:00Z'},
          {'id': 14, 'title': 'Bad date', 'created_at': 'not-a-date'},
        ],
      });

      expect(parsed.rows.length, 2);
      expect(parsed.unread, 2);
      expect(parsed.rows[0].id, 11);
      expect(parsed.rows[0].kind, BroadcastKind.courseUpdate);
      expect(parsed.rows[0].isUnread, isTrue);
      expect(parsed.rows[1].id, 12);
      expect(parsed.rows[1].kind, BroadcastKind.system);
      expect(parsed.rows[1].isUnread, isFalse);
    });

    test('reduces loaded, failed, mark single read, mark all read and 9+ badge cap', () {
      expect(notificationBadgeLabel(0), isNull);
      expect(notificationBadgeLabel(-1), isNull);
      expect(notificationBadgeLabel(1), '1');
      expect(notificationBadgeLabel(9), '9');
      expect(notificationBadgeLabel(10), '9+');
      expect(notificationBadgeLabel(99), '9+');

      final now = DateTime.utc(2026, 12, 14, 20, 0);
      final initialFailed = reduceNotificationFeedFailed(
        NotificationFeedState.initial,
      );
      expect(initialFailed.status, NotificationFeedStatus.error);

      final loaded = reduceNotificationFeedLoaded(
        initialFailed,
        NotificationFeedPayload(
          unread: 3,
          rows: [
            BroadcastNotification(
              id: 1,
              title: 'First',
              body: 'Body 1',
              kind: BroadcastKind.news,
              createdAt: now.subtract(const Duration(minutes: 5)),
            ),
            BroadcastNotification(
              id: 2,
              title: 'Second',
              body: 'Body 2',
              kind: BroadcastKind.warning,
              createdAt: now.subtract(const Duration(hours: 2)),
            ),
          ],
        ),
      );
      expect(loaded.status, NotificationFeedStatus.ready);
      expect(loaded.unread, 3);
      expect(loaded.hasLoaded, isTrue);

      // Failure after load keeps previously loaded data
      final afterTransientFailure = reduceNotificationFeedFailed(loaded);
      expect(afterTransientFailure.status, NotificationFeedStatus.ready);
      expect(afterTransientFailure.rows.length, 2);

      // Mark single read decrements unread by 1 and stamps readAt
      final afterSingle = reduceNotificationFeedMarkRead(
        loaded,
        ids: const [1],
        at: now,
      );
      expect(afterSingle.unread, 2);
      expect(afterSingle.rows[0].isUnread, isFalse);
      expect(afterSingle.rows[1].isUnread, isTrue);

      // Marking already-read item again does not decrement unread further
      final afterRepeat = reduceNotificationFeedMarkRead(
        afterSingle,
        ids: const [1],
        at: now,
      );
      expect(afterRepeat.unread, 2);

      // Mark all read clears all unread (including items beyond loaded page)
      final afterAll = reduceNotificationFeedMarkRead(afterSingle, at: now);
      expect(afterAll.unread, 0);
      expect(afterAll.rows.every((row) => !row.isUnread), isTrue);
    });

    test('formats relative time in uz and ru', () {
      final now = DateTime.utc(2026, 12, 14, 20, 0);
      expect(
        formatNotificationRelativeTime(
          now.subtract(const Duration(seconds: 20)),
          AppStrings.uz,
          now: now,
        ),
        'hozirgina',
      );
      expect(
        formatNotificationRelativeTime(
          now.subtract(const Duration(minutes: 7)),
          AppStrings.uz,
          now: now,
        ),
        '7 daqiqa oldin',
      );
      expect(
        formatNotificationRelativeTime(
          now.subtract(const Duration(hours: 3)),
          AppStrings.ru,
          now: now,
        ),
        '3 ч назад',
      );
      expect(
        formatNotificationRelativeTime(
          now.subtract(const Duration(days: 4)),
          AppStrings.uz,
          now: now,
        ),
        '4 kun oldin',
      );
    });

    test('SupabaseNotificationFeedService returns empty silently when unconfigured/demo', () async {
      final previousRemote = SupabaseConfig.hasRemoteConfiguration;
      SupabaseConfig.hasRemoteConfiguration = false;
      addTearDown(() => SupabaseConfig.hasRemoteConfiguration = previousRemote);

      const service = SupabaseNotificationFeedService();
      expect(service.isEnabled, isFalse);
      final payload = await service.fetchNotifications();
      expect(payload.unread, 0);
      expect(payload.rows, isEmpty);
      expect(await service.markNotificationsRead(), 0);
    });
  });

  group('NotificationBell & Inbox Sheet Widget Tests', () {
    testWidgets('hides bell cleanly when service is disabled (demo/offline)', (tester) async {
      final service = _FakeNotificationService(isEnabled: false);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            notificationFeedServiceProvider.overrideWithValue(service),
          ],
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const Scaffold(body: NotificationBell()),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byIcon(Icons.notifications_outlined), findsNothing);
      expect(service.fetchCalls, 0);
    });

    testWidgets('shows 9+ badge cap, opens inbox sheet, marks single and all read', (tester) async {
      final now = DateTime.now().toUtc();
      final service = _FakeNotificationService(
        isEnabled: true,
        payload: NotificationFeedPayload(
          unread: 12,
          rows: [
            BroadcastNotification(
              id: 101,
              title: 'Yangi olimpiada e’loni',
              body: 'Şanba kuni onlayn sinov bölib ötadi.',
              kind: BroadcastKind.announcement,
              createdAt: now.subtract(const Duration(minutes: 10)),
            ),
            BroadcastNotification(
              id: 102,
              title: 'Fizika kursi yangilandi',
              body: 'Yangi virtual laboratoriya qöşildi.',
              kind: BroadcastKind.courseUpdate,
              createdAt: now.subtract(const Duration(hours: 1)),
            ),
          ],
        ),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            notificationFeedServiceProvider.overrideWithValue(service),
          ],
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: Scaffold(appBar: AppBar(actions: const [NotificationBell()])),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Badge caps at 9+
      expect(find.text('9+'), findsOneWidget);

      // Open modal bottom sheet
      await tester.tap(find.byType(NotificationBell));
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.notificationsLabel), findsOneWidget);
      expect(find.text(AppStrings.uz.notificationKindAnnouncement), findsOneWidget);
      expect(find.text(AppStrings.uz.notificationKindCourseUpdate), findsOneWidget);
      expect(find.text('Yangi olimpiada e’loni'), findsOneWidget);
      expect(find.text(AppStrings.uz.notificationsMarkAllRead), findsOneWidget);

      // Tap first item -> marks single read
      await tester.tap(find.text('Yangi olimpiada e’loni'));
      await tester.pumpAndSettle();
      expect(service.markReadCalls.first, [101]);

      // Tap mark all read -> clears all unread & hides mark-all button
      await tester.tap(find.text(AppStrings.uz.notificationsMarkAllRead));
      await tester.pumpAndSettle();
      expect(service.markReadCalls.last, isNull);
      expect(find.text(AppStrings.uz.notificationsMarkAllRead), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('shows error + retry and empty state in dark mode cleanly', (tester) async {
      final service = _FakeNotificationService(isEnabled: true)
        ..fetchError = Exception('offline');

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            notificationFeedServiceProvider.overrideWithValue(service),
          ],
          child: MaterialApp(
            theme: AppTheme.darkTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: Scaffold(appBar: AppBar(actions: const [NotificationBell()])),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byType(NotificationBell));
      await tester.pumpAndSettle();
      expect(find.text(AppStrings.uz.notificationsLoadError), findsOneWidget);
      expect(find.text(AppStrings.uz.retry), findsOneWidget);

      // Clear error -> empty payload -> retry displays empty state
      service.fetchError = null;
      service.payload = NotificationFeedPayload.empty;
      await tester.tap(find.text(AppStrings.uz.retry));
      await tester.pumpAndSettle();
      expect(find.text(AppStrings.uz.notificationsEmptyTitle), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('DashboardScreen mounts NotificationBell at 360x800 @ 2.0x textScale without overflow', (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final service = _FakeNotificationService(
        isEnabled: true,
        payload: NotificationFeedPayload(
          unread: 4,
          rows: [
            BroadcastNotification(
              id: 1,
              title: 'Yangilik',
              body: 'Qisqa xabar.',
              kind: BroadcastKind.news,
              createdAt: DateTime.now().toUtc(),
            ),
          ],
        ),
      );

      final repo = InMemoryLearnerRepository();
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(repo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
          notificationFeedServiceProvider.overrideWithValue(service),
        ],
      );
      addTearDown(container.dispose);

      await container.read(courseStateNotifierProvider.notifier).init();
      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_math_01');

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(
                textScaler: const TextScaler.linear(2.0),
              ),
              child: child!,
            ),
            home: const DashboardScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(NotificationBell), findsOneWidget);
      expect(find.text('4'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}
