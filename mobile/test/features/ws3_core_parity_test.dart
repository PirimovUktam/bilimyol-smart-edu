import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/auth_error_message.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/notifications/native_notifications.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/datasources/english/a1_lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/lessons_data.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/services/supabase_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/features/lesson/turkish_experience_widgets.dart';

class _SuspendedLearnerRepository extends InMemoryLearnerRepository {
  @override
  Future<LearnerProfile> getProfile() async {
    throw const AccountSuspendedException(reason: 'policy');
  }
}

void main() {
  group('WS3 #5 English A1 deterministic option permutation', () {
    test(
      'no single option index holds >40% of English A1 correct answers and keys stay valid',
      () {
        final indexCounts = <int, int>{0: 0, 1: 0, 2: 0, 3: 0};
        var totalMcq = 0;

        for (final entry in a1LessonsData.entries) {
          final rawLesson = entry.value;
          final seedLesson = seedLessons[entry.key];
          expect(seedLesson, isNotNull, reason: 'Missing ${entry.key} in seedLessons');

          void checkQuestion(Question rawQ, Question seedQ) {
            if (!rawQ.usesOptionSelection || rawQ.options.length < 2) return;
            totalMcq++;
            indexCounts[seedQ.correctIndex] =
                (indexCounts[seedQ.correctIndex] ?? 0) + 1;
            expect(
              seedQ.options[seedQ.correctIndex],
              rawQ.options[rawQ.correctIndex],
              reason: '${rawQ.id} answer text must match after permutation',
            );
          }

          for (var i = 0; i < rawLesson.steps.length; i++) {
            final rawQ = rawLesson.steps[i].interactiveQuestion;
            final seedQ = seedLesson!.steps[i].interactiveQuestion;
            if (rawQ != null && seedQ != null) {
              checkQuestion(rawQ, seedQ);
            }
          }
          checkQuestion(
            rawLesson.reinforcementExercise,
            seedLesson!.reinforcementExercise,
          );
          if (rawLesson.alternateExercise != null &&
              seedLesson.alternateExercise != null) {
            checkQuestion(
              rawLesson.alternateExercise!,
              seedLesson.alternateExercise!,
            );
          }
        }

        expect(totalMcq, greaterThanOrEqualTo(25));
        for (final entry in indexCounts.entries) {
          final share = entry.value / totalMcq;
          expect(
            share,
            lessThanOrEqualTo(0.40),
            reason:
                'Option index ${entry.key} has ${entry.value}/$totalMcq (${(share * 100).toStringAsFixed(1)}%) > 40%',
          );
        }
      },
    );
  });

  group('WS3 #11 Turkish NFD & Vocab Search', () {
    test('normalizes NFD I\\u0307 and Turkish diacritics accurately', () {
      expect(normalizeTurkishTextAnswer('I\u0307stanbul'), 'istanbul');
      expect(normalizeTurkishTextAnswer('I\u0307STANBUL'), 'istanbul');
      expect(normalizeTurkishTextAnswer('i\u0307yi'), 'iyi');
      expect(normalizeTurkishTextAnswer('Iğdır'), 'ığdır');
      expect(
        normalizeTurkishTextAnswer("I\u0307stanbul'da c\u0327alıs\u0327ıyorum!"),
        "istanbul'da çalışıyorum",
      );
      expect(normalizeTurkishTextAnswer('O\u0308g\u0306renci'), 'öğrenci');
    });

    testWidgets(
      'TurkishVocabBankWidget search handles İ, I, and NFD I\\u0307 accurately',
      (tester) async {
        const bank = TurkishVocabBank(
          items: [
            TurkishVocabBankItem(
              id: 'v1',
              lemma: 'İstanbul',
              pos: 'isim',
              uz: 'Istanbul shahri',
              ru: 'Стамбул',
              exampleTr: 'İstanbul güzel bir şehir.',
              exampleUz: 'Istanbul go‘zal shahar.',
              exampleRu: 'Стамбул — красивый город.',
              topic: 'Şehir',
              cefrLevel: 'A1',
            ),
            TurkishVocabBankItem(
              id: 'v2',
              lemma: 'ılık',
              pos: 'sıfat',
              uz: 'iliq',
              ru: 'тёплый',
              exampleTr: 'Su ılık.',
              exampleUz: 'Suv iliq.',
              exampleRu: 'Вода тёплая.',
              topic: 'Doğa',
              cefrLevel: 'A1',
            ),
            TurkishVocabBankItem(
              id: 'v3',
              lemma: 'Iğdır',
              pos: 'isim',
              uz: 'Igdir shahri',
              ru: 'Ыгдыр',
              exampleTr: "Iğdır'a gidiyorum.",
              exampleUz: 'Igdirga ketyapman.',
              exampleRu: 'Еду в Ыгдыр.',
              topic: 'Şehir',
              cefrLevel: 'A1',
            ),
          ],
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: const Scaffold(
              body: SingleChildScrollView(
                child: TurkishVocabBankWidget(bank: bank, isRu: false),
              ),
            ),
          ),
        );

        final searchField = find.byKey(const Key('turkish_vocab_search_input'));

        // Search uppercase Turkish İ -> finds İstanbul, NOT ılık/Iğdır
        await tester.enterText(searchField, 'İst');
        await tester.pump();
        expect(find.text('1 / 3'), findsOneWidget);
        expect(find.text('İstanbul'), findsOneWidget);
        expect(find.text('ılık'), findsNothing);

        // Search NFD I\u0307stanbul -> finds İstanbul
        await tester.enterText(searchField, 'I\u0307stanbul');
        await tester.pump();
        expect(find.text('1 / 3'), findsOneWidget);
        expect(find.text('İstanbul'), findsOneWidget);

        // Search uppercase dotless I -> finds ılık and Iğdır, NOT İstanbul
        await tester.enterText(searchField, 'I');
        await tester.pump();
        expect(find.text('2 / 3'), findsOneWidget);
        expect(find.text('ılık'), findsOneWidget);
        expect(find.text('Iğdır'), findsOneWidget);
        expect(find.text('İstanbul'), findsNothing);
      },
    );
  });

  group('WS3 #17 AI HTTP error differentiation & suspended accounts', () {
    test('differentiates 429 quota, 401/403 session/suspended, and network/timeout errors', () {
      final err429Uz = SupabaseAITutorService.mapError(
        const FunctionException(status: 429, details: {'error': 'quota_exceeded'}),
        isRu: false,
      );
      expect(err429Uz.message.toLowerCase(), contains('limit'));
      expect(err429Uz.message.toLowerCase(), isNot(contains('internet')));

      final err429Ru = SupabaseAITutorService.mapError(
        const FunctionException(status: 429),
        isRu: true,
      );
      expect(err429Ru.message.toLowerCase(), contains('лимит'));

      final err401Uz = SupabaseAITutorService.mapError(
        const FunctionException(status: 401),
        isRu: false,
      );
      expect(err401Uz.message.toLowerCase(), contains('sessiya'));
      expect(err401Uz.message.toLowerCase(), isNot(contains('internet')));

      final err403SuspendedUz = SupabaseAITutorService.mapError(
        const FunctionException(
          status: 403,
          details: {'error': 'account_suspended'},
        ),
        isRu: false,
      );
      expect(err403SuspendedUz.message.toLowerCase(), contains('töxtatilgan'));

      final err403SuspendedRu = SupabaseAITutorService.mapError(
        const FunctionException(
          status: 403,
          details: {'error': 'suspended'},
        ),
        isRu: true,
      );
      expect(err403SuspendedRu.message.toLowerCase(), contains('приостановлен'));

      final errTimeoutUz = SupabaseAITutorService.mapError(
        TimeoutException('timed out'),
        isRu: false,
      );
      expect(errTimeoutUz.message.toLowerCase(), contains('internet'));

      final errSocketRu = SupabaseAITutorService.mapError(
        const SocketException('network unreachable'),
        isRu: true,
      );
      expect(errSocketRu.message.toLowerCase(), contains('интернет'));
    });

    test('authErrorMessage & LearnerStateNotifier handle AccountSuspendedException', () async {
      final uzMsg = authErrorMessage(
        const AccountSuspendedException(),
        strings: AppStrings.uz,
      );
      final ruMsg = authErrorMessage(
        const AccountSuspendedException(),
        strings: AppStrings.ru,
      );
      expect(uzMsg, contains('töxtatilgan'));
      expect(ruMsg, contains('приостановлен'));

      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(
            _SuspendedLearnerRepository(),
          ),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      expect(
        container.read(learnerStateNotifierProvider).error,
        isA<AccountSuspendedException>(),
      );
      expect(suspendedAccountNotice.value, isNotNull);
      suspendedAccountNotice.value = null;
    });

    test('LearnerProfile exposes role, isStaffOrTeacher, and accountStatus', () {
      const base = LearnerProfile(
        id: 'u1',
        name: 'Ali',
        selectedCourseId: 'course_math_01',
        goal: OnboardingGoal.mastery,
        dailyMinutes: 15,
        initialLevel: InitialLevel.beginner,
        xp: 0,
        streakDays: 0,
        lastActiveDate: '2026-12-21',
        scoresByCourse: {},
        completedLessonIds: [],
        completedNodeIds: [],
        completedReinforcementIds: [],
        createdAt: 0,
      );
      expect(base.role, 'student');
      expect(base.isStaffOrTeacher, isFalse);
      expect(base.isSuspended, isFalse);

      for (final staffRole in const ['super_admin', 'admin', 'moderator', 'teacher']) {
        expect(base.copyWith(role: staffRole).isStaffOrTeacher, isTrue);
      }
      expect(base.copyWith(accountStatus: 'suspended').isSuspended, isTrue);
    });
  });

  group('WS3 #19 iOS APNs token wait limit (5s)', () {
    test('waits up to 5 seconds (20 x 250ms) before failing', () async {
      expect(
        NativeNotifications.iosApnsPollInterval *
            NativeNotifications.iosApnsMaxAttempts,
        greaterThanOrEqualTo(const Duration(seconds: 5)),
      );

      var attempts = 0;
      final token = await NativeNotifications.waitForApnsToken(
        () async {
          attempts++;
          return attempts >= 15 ? 'apns-token-15' : null;
        },
        delay: (_) async {},
      );
      expect(token, 'apns-token-15');
      expect(attempts, 15);
    });
  });
}
