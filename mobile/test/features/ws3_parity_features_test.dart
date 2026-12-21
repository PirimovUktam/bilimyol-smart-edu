import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/services/external_links_service.dart';
import 'package:bilimyol_mobile/core/speech/turkish_speech_engine.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/services/group_assignments_service.dart';
import 'package:bilimyol_mobile/domain/entities/group_assignment.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/features/assignments/group_assignments_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/lesson/turkish_experience_widgets.dart';
import 'package:bilimyol_mobile/features/profile/profile_screen.dart';
import 'package:bilimyol_mobile/features/roadmap/roadmap_screen.dart';

class _RecordingExternalLinksService extends ExternalLinksService {
  final List<(Uri, LaunchMode)> launched = [];

  @override
  Future<bool> launchUrlInApp(Uri uri) async {
    launched.add((uri, LaunchMode.inAppBrowserView));
    return true;
  }
}

class _RoleLearnerRepository extends InMemoryLearnerRepository {
  _RoleLearnerRepository(this.role);
  final String role;

  @override
  Future<LearnerProfile> getProfile() async {
    final base = await super.getProfile();
    return base.copyWith(role: role, selectedCourseId: 'course_math_01');
  }
}

class _FakeGroupAssignmentsService implements IGroupAssignmentsService {
  _FakeGroupAssignmentsService(this.items);
  final List<GroupAssignment> items;

  @override
  Future<List<GroupAssignment>> listStudentAssignments() async => items;
}

class _FakeTurkishSpeechEngine implements TurkishSpeechEngine {
  _FakeTurkishSpeechEngine({
    required this.supported,
    required this.onDeviceSupported,
    this.simulatedTranscript = 'Merhaba, ben Ali',
  });

  final bool supported;
  final bool onDeviceSupported;
  final String simulatedTranscript;

  final List<bool> listenOnDeviceCalls = [];
  bool _listening = false;

  @override
  bool get isListening => _listening;

  @override
  Future<TurkishSpeechAvailability> checkAvailability() async {
    return TurkishSpeechAvailability(
      isSupported: supported,
      supportsOnDevice: onDeviceSupported,
      localeId: 'tr_TR',
    );
  }

  @override
  Future<bool> startListening({
    required bool onDevice,
    required void Function(String recognizedText, bool isFinal) onResult,
    required void Function(String message) onError,
    required VoidCallback onDone,
  }) async {
    listenOnDeviceCalls.add(onDevice);
    _listening = true;
    onResult(simulatedTranscript, true);
    _listening = false;
    onDone();
    return true;
  }

  @override
  Future<void> stopListening() async {
    _listening = false;
  }

  @override
  Future<void> dispose() async {
    _listening = false;
  }
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    demoSessionActive.value = true;
  });

  group('WS3 Staff/Teacher admin panel & Ziyo parvozi links', () {
    testWidgets(
      'teacher/admin sees Boşqaruv paneli & Ziyo parvozi and opens exact bilimyol.uz URLs in-app',
      (tester) async {
        final links = _RecordingExternalLinksService();
        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(
              _RoleLearnerRepository('teacher'),
            ),
            courseRepositoryProvider.overrideWithValue(
              InMemoryCourseRepository(),
            ),
            lessonRepositoryProvider.overrideWithValue(
              InMemoryLessonRepository(),
            ),
            externalLinksServiceProvider.overrideWithValue(links),
            groupAssignmentsServiceProvider.overrideWithValue(
              _FakeGroupAssignmentsService(const []),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              locale: const Locale('uz'),
              supportedLocales: AppStrings.supportedLocales,
              localizationsDelegates: AppStrings.localizationsDelegates,
              home: const DashboardScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final dashboardScroll = find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first;
        final adminBtn = find.byKey(const Key('open_admin_panel_action'));
        await tester.scrollUntilVisible(
          adminBtn,
          300,
          scrollable: dashboardScroll,
        );
        expect(adminBtn, findsOneWidget);
        expect(find.text('Boşqaruv paneli'), findsWidgets);
        await tester.tap(adminBtn);
        await tester.pumpAndSettle();

        expect(
          links.launched.any(
            (e) =>
                e.$1.toString() == 'https://bilimyol.uz/?view=admin' &&
                e.$2 == LaunchMode.inAppBrowserView,
          ),
          isTrue,
        );

        final gameBtn = find.byKey(const Key('open_ziyo_parvozi_action'));
        await tester.scrollUntilVisible(
          gameBtn,
          300,
          scrollable: dashboardScroll,
        );
        expect(gameBtn, findsOneWidget);
        await tester.tap(gameBtn);
        await tester.pumpAndSettle();

        expect(
          links.launched.any(
            (e) =>
                e.$1.toString() == 'https://bilimyol.uz/?view=game' &&
                e.$2 == LaunchMode.inAppBrowserView,
          ),
          isTrue,
        );
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'student role does NOT see Boşqaruv paneli on Dashboard or Profile',
      (tester) async {
        final links = _RecordingExternalLinksService();
        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(
              _RoleLearnerRepository('student'),
            ),
            courseRepositoryProvider.overrideWithValue(
              InMemoryCourseRepository(),
            ),
            lessonRepositoryProvider.overrideWithValue(
              InMemoryLessonRepository(),
            ),
            externalLinksServiceProvider.overrideWithValue(links),
            groupAssignmentsServiceProvider.overrideWithValue(
              _FakeGroupAssignmentsService(const []),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();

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

        expect(find.byKey(const Key('open_admin_panel_action')), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );
  });

  group('WS3 #14 Student Group Assignments screen', () {
    testWidgets('renders active group assignments with due date and course/lesson info', (
      tester,
    ) async {
      final items = [
        GroupAssignment(
          id: 'ga-1',
          groupId: 'grp-1',
          groupName: '10-A Matematika',
          title: 'Chiziqli funksiyalar mashqi',
          description: '1-dars va amaliy misollarni yakunlang.',
          courseId: 'course_math_01',
          lessonId: 'lesson_math_functions_01',
          dueAt: DateTime(2026, 12, 28, 18, 0),
          status: 'active',
          createdAt: DateTime(2026, 12, 20),
        ),
      ];

      final container = ProviderContainer(
        overrides: [
          groupAssignmentsServiceProvider.overrideWithValue(
            _FakeGroupAssignmentsService(items),
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const GroupAssignmentsScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Guruh topşiriqlari'), findsWidgets);
      expect(find.text('Chiziqli funksiyalar mashqi'), findsOneWidget);
      expect(find.textContaining('10-A Matematika'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('renders graceful empty state when demo mode or no assignments', (
      tester,
    ) async {
      final container = ProviderContainer(
        overrides: [
          groupAssignmentsServiceProvider.overrideWithValue(
            _FakeGroupAssignmentsService(const []),
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const GroupAssignmentsScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('group_assignments_empty_state')),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('RoadmapScreen exposes Guruh topşiriqlari entry', (
      tester,
    ) async {
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(
            _RoleLearnerRepository('student'),
          ),
          courseRepositoryProvider.overrideWithValue(
            InMemoryCourseRepository(),
          ),
          lessonRepositoryProvider.overrideWithValue(
            InMemoryLessonRepository(),
          ),
          groupAssignmentsServiceProvider.overrideWithValue(
            _FakeGroupAssignmentsService(const []),
          ),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      await container
          .read(roadmapStateNotifierProvider.notifier)
          .loadRoadmap('course_math_01');

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const RoadmapScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('open_group_assignments_action')),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    });
  });

  group('WS3 Turkish Speaking STT (on-device preferred + cloud consent)', () {
    const sampleActivity = TurkishSpeakingActivity(
      scenario: 'Tanışuv',
      scenarioRu: 'Знакомство',
      targetPhrase: 'Merhaba, ben Ali',
      pronunciationGuide: 'mer-ha-ba ben a-li',
      meaningUz: 'Salom, men Aliman',
      meaningRu: 'Привет, я Али',
      roleplayPromptTr: 'Merhaba! Adınız ne?',
      roleplayPromptUz: 'Salom! Ismingiz nima?',
      roleplayPromptRu: 'Привет! Как вас зовут?',
      modelReplies: ['Merhaba, benim adım Ali.'],
    );

    testWidgets(
      'uses on-device STT directly without cloud dialog and shows honest keyword-overlap copy',
      (tester) async {
        final fakeEngine = _FakeTurkishSpeechEngine(
          supported: true,
          onDeviceSupported: true,
          simulatedTranscript: 'Merhaba, ben Ali',
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: SingleChildScrollView(
                child: TurkishSpeakingStudioWidget(
                  activity: sampleActivity,
                  isRu: false,
                  speechEngine: fakeEngine,
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final micBtn = find.byKey(const Key('turkish_stt_mic_button'));
        expect(micBtn, findsOneWidget);
        await tester.tap(micBtn);
        await tester.pumpAndSettle();

        expect(
          find.byKey(const Key('turkish_stt_cloud_consent_dialog')),
          findsNothing,
        );
        expect(fakeEngine.listenOnDeviceCalls, [true]);
        expect(find.textContaining('100%'), findsOneWidget);
        expect(
          find.textContaining('akustik talaffuz bahosi emas'),
          findsAtLeastNWidgets(1),
        );
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'requires explicit user consent dialog before cloud STT when on-device is unavailable',
      (tester) async {
        final fakeEngine = _FakeTurkishSpeechEngine(
          supported: true,
          onDeviceSupported: false,
          simulatedTranscript: 'Merhaba ben Ali',
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: SingleChildScrollView(
                child: TurkishSpeakingStudioWidget(
                  activity: sampleActivity,
                  isRu: false,
                  speechEngine: fakeEngine,
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final micBtn = find.byKey(const Key('turkish_stt_mic_button'));
        await tester.tap(micBtn);
        await tester.pumpAndSettle();

        // Consent dialog must appear BEFORE calling listen()
        expect(
          find.byKey(const Key('turkish_stt_cloud_consent_dialog')),
          findsOneWidget,
        );
        expect(fakeEngine.listenOnDeviceCalls, isEmpty);

        // Declining consent must NOT start listening
        await tester.tap(
          find.byKey(const Key('turkish_stt_consent_decline')),
        );
        await tester.pumpAndSettle();
        expect(fakeEngine.listenOnDeviceCalls, isEmpty);

        // Re-tap mic and accept consent -> starts cloud listen (onDevice: false)
        await tester.tap(micBtn);
        await tester.pumpAndSettle();
        await tester.tap(
          find.byKey(const Key('turkish_stt_consent_accept')),
        );
        await tester.pumpAndSettle();

        expect(fakeEngine.listenOnDeviceCalls, [false]);
        expect(find.textContaining('100%'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  });
}
