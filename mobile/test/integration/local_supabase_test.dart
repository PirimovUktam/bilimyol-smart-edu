import 'dart:convert';
import 'dart:io';

import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_lesson_repository.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/supabase_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

const enabled = bool.fromEnvironment('BILIMYOL_RUN_LOCAL_INTEGRATION');
const tutorEnabled = bool.fromEnvironment('BILIMYOL_RUN_LOCAL_AI_INTEGRATION');
const mailbox = String.fromEnvironment('BILIMYOL_LOCAL_MAILBOX');
// CI sets this so a misconfigured job FAILS instead of silently skipping the
// database journey (W6-B1 FIX-P1-43). Local developer runs stay opt-in.
const requireIntegration = bool.fromEnvironment(
  'BILIMYOL_REQUIRE_LOCAL_INTEGRATION',
);

/// Returns the reason the disposable-backend journey cannot run, or null.
String? localIntegrationConfigError({
  required bool runFlag,
  required String supabaseUrl,
  required String supabaseAnonKey,
  required String mailboxUrl,
}) {
  if (!runFlag) return 'BILIMYOL_RUN_LOCAL_INTEGRATION is not true';
  final backend = Uri.tryParse(supabaseUrl.trim());
  if (backend == null || !_isLoopback(backend)) {
    return 'SUPABASE_URL must be a loopback http URL without credentials (got "$supabaseUrl")';
  }
  final cleanKey = supabaseAnonKey.trim();
  if (cleanKey.isEmpty || cleanKey.contains('demo-anon-key')) {
    return 'SUPABASE_ANON_KEY must be set to the disposable local anon/publishable key';
  }
  if (SupabaseConfig.isServiceRoleKey(cleanKey)) {
    return 'SUPABASE_ANON_KEY must not be a privileged service_role or sb_secret_ key';
  }
  final mail = Uri.tryParse(mailboxUrl.trim());
  if (mail == null || !_isLoopback(mail)) {
    return 'BILIMYOL_LOCAL_MAILBOX must be a loopback http URL without credentials (got "$mailboxUrl")';
  }
  return null;
}

bool _isLoopback(Uri uri) =>
    uri.scheme == 'http' &&
    uri.userInfo.isEmpty &&
    ['127.0.0.1', 'localhost'].contains(uri.host);

Future<Uri> _mailVerificationLink(
  HttpClient http,
  Uri mail,
  Uri backend,
  String email, {
  required String expectedType,
}) async {
  Future<Map<String, dynamic>> jsonAt(Uri uri) async {
    final response = await (await http.getUrl(uri)).close();
    return jsonDecode(await utf8.decoder.bind(response).join())
        as Map<String, dynamic>;
  }

  for (var retry = 0; retry < 24; retry++) {
    final index = await jsonAt(mail.resolve('/api/v1/messages'));
    for (final message in index['messages'] as List) {
      if (!(message['To'] as List).any(
        (recipient) => recipient['Address'] == email,
      )) {
        continue;
      }
      final body = await jsonAt(
        mail.resolve('/api/v1/message/${message['ID']}'),
      );
      final html = (body['HTML'] as String? ?? '').replaceAll('&amp;', '&');
      final link = RegExp(
        r'href="([^"]+/auth/v1/verify[^"]+)"',
      ).firstMatch(html);
      if (link == null) continue;
      final verification = Uri.parse(link.group(1)!);
      if (!_isLoopback(verification) || verification.origin != backend.origin) {
        throw StateError(
          'Auth verification escaped the disposable backend.',
        );
      }
      if (verification.queryParameters['type'] != expectedType) {
        continue;
      }
      return verification;
    }
    await Future<void>.delayed(const Duration(milliseconds: 500));
  }
  throw StateError(
    'The $expectedType message did not arrive in the local mailbox.',
  );
}

Future<void> _confirmSignupFromMailpit(
  HttpClient http,
  Uri mail,
  Uri backend,
  String email,
) async {
  final verification = await _mailVerificationLink(
    http,
    mail,
    backend,
    email,
    expectedType: 'signup',
  );
  final request = await http.getUrl(verification)..followRedirects = false;
  final response = await request.close();
  await response.drain<void>();
  if (response.statusCode < 200 || response.statusCode >= 400) {
    throw StateError(
      'Signup verification returned unexpected status ${response.statusCode}.',
    );
  }
}

Future<Uri> _recoveryRedirect(
  HttpClient http,
  Uri mail,
  Uri backend,
  String email,
) async {
  final verification = await _mailVerificationLink(
    http,
    mail,
    backend,
    email,
    expectedType: 'recovery',
  );
  final request = await http.getUrl(verification)..followRedirects = false;
  final response = await request.close();
  await response.drain<void>();
  final location = Uri.parse(
    response.headers.value(HttpHeaders.locationHeader)!,
  );
  if (location.queryParameters['code'] == null) {
    throw StateError(
      'PKCE code missing from the verified recovery redirect.',
    );
  }
  return Uri.parse(
    SupabaseConfig.passwordRecoveryUrl,
  ).replace(query: location.query);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'CI guard: a required local integration run is fully configured (never skips)',
    () {
      final error = localIntegrationConfigError(
        runFlag: enabled,
        supabaseUrl: SupabaseConfig.supabaseUrl,
        supabaseAnonKey: SupabaseConfig.supabaseAnonKey,
        mailboxUrl: mailbox,
      );
      expect(
        error,
        isNull,
        reason:
            'BILIMYOL_REQUIRE_LOCAL_INTEGRATION=true but the Supabase journey '
            'would be skipped or misrouted: $error',
      );
    },
    skip: requireIntegration
        ? false
        : 'Only enforced when BILIMYOL_REQUIRE_LOCAL_INTEGRATION=true (CI).',
  );

  test('localIntegrationConfigError rejects missing flags, bad keys, credentials, and non-loopback hosts', () {
    const sampleAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.sig';
    expect(
      localIntegrationConfigError(
        runFlag: false,
        supabaseUrl: '',
        supabaseAnonKey: '',
        mailboxUrl: '',
      ),
      contains('BILIMYOL_RUN_LOCAL_INTEGRATION'),
    );
    expect(
      localIntegrationConfigError(
        runFlag: true,
        supabaseUrl: 'https://prod-project.supabase.co',
        supabaseAnonKey: sampleAnonKey,
        mailboxUrl: 'http://127.0.0.1:54324',
      ),
      contains('SUPABASE_URL'),
    );
    expect(
      localIntegrationConfigError(
        runFlag: true,
        supabaseUrl: 'http://user:pass@127.0.0.1:54321',
        supabaseAnonKey: sampleAnonKey,
        mailboxUrl: 'http://127.0.0.1:54324',
      ),
      contains('SUPABASE_URL'),
    );
    expect(
      localIntegrationConfigError(
        runFlag: true,
        supabaseUrl: 'http://127.0.0.1:54321',
        supabaseAnonKey: '   ',
        mailboxUrl: 'http://127.0.0.1:54324',
      ),
      contains('SUPABASE_ANON_KEY'),
    );
    expect(
      localIntegrationConfigError(
        runFlag: true,
        supabaseUrl: 'http://127.0.0.1:54321',
        supabaseAnonKey: 'sb_secret_not_allowed',
        mailboxUrl: 'http://127.0.0.1:54324',
      ),
      contains('service_role'),
    );
    expect(
      localIntegrationConfigError(
        runFlag: true,
        supabaseUrl: 'http://127.0.0.1:54321',
        supabaseAnonKey: sampleAnonKey,
        mailboxUrl: '',
      ),
      contains('BILIMYOL_LOCAL_MAILBOX'),
    );
    expect(
      localIntegrationConfigError(
        runFlag: true,
        supabaseUrl: 'http://127.0.0.1:54321',
        supabaseAnonKey: sampleAnonKey,
        mailboxUrl: 'http://localhost:54324',
      ),
      isNull,
    );
  });

  test(
    'Flutter tutor uses an authenticated lesson context with the real provider',
    () async {
      if (!_isLoopback(Uri.parse(SupabaseConfig.supabaseUrl))) {
        throw StateError('The tutor test requires disposable loopback Auth.');
      }
      HttpOverrides.global = null;
      SharedPreferences.setMockInitialValues({});
      await SupabaseConfig.initialize();
      addTearDown(() => Supabase.instance.dispose());
      final stamp = DateTime.now().microsecondsSinceEpoch;
      final tutorEmail = 'flutter-ai-qa$stamp@example.test';
      final tutorPassword = 'QA-local-$stamp';
      final signup = await Supabase.instance.client.auth.signUp(
        email: tutorEmail,
        password: tutorPassword,
      );
      if (signup.session == null) {
        final mail = Uri.tryParse(mailbox);
        if (mail == null || !_isLoopback(mail)) {
          throw StateError(
            'BILIMYOL_LOCAL_MAILBOX is required when email confirmations are enabled.',
          );
        }
        final http = HttpClient();
        addTearDown(() => http.close(force: true));
        await _confirmSignupFromMailpit(
          http,
          mail,
          Uri.parse(SupabaseConfig.supabaseUrl),
          tutorEmail,
        );
        final signedIn = await Supabase.instance.client.auth.signInWithPassword(
          email: tutorEmail,
          password: tutorPassword,
        );
        expect(signedIn.session, isNotNull);
      }
      final repo = SupabaseLearnerRepository();
      final profile = await repo.getProfile();
      await repo.updateProfile(
        profile.copyWith(selectedCourseId: 'course_eng_01'),
        fields: {LearnerProfileField.selectedCourse},
      );
      await repo.saveCourseLearningPlan(
        courseId: 'course_eng_01',
        goal: OnboardingGoal.mastery,
        dailyMinutes: 15,
        initialLevel: InitialLevel.beginner,
      );
      final answer = await SupabaseAITutorService().askTutor(
        const AskTutorRequest(
          message:
              'Hello va goodbye qachon ishlatiladi? O‘zbek tilida izoh bering.',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          history: [(sender: 'user', text: 'Ingliz tilini noldan boshladim.')],
        ),
      );
      expect(answer.isAiGenerated, isTrue);
      expect(answer.isDeterministicFallback, isFalse);
      expect(
        answer.answer.toLowerCase(),
        allOf(contains('hello'), contains('goodbye')),
      );
    },
    skip: tutorEnabled
        ? false
        : 'Requires local Edge Function with a real AI provider.',
    timeout: const Timeout(Duration(seconds: 70)),
  );

  test(
    'Flutter SDK signs in, starts a course, takes a diagnostic and recovers access',
    () async {
      final backend = Uri.parse(SupabaseConfig.supabaseUrl);
      final mail = Uri.parse(mailbox);
      if (!_isLoopback(backend) || !_isLoopback(mail)) {
        throw StateError(
          'This test requires disposable loopback Auth and SMTP services.',
        );
      }
      HttpOverrides.global = null;
      SharedPreferences.setMockInitialValues({});
      await SupabaseConfig.initialize();
      expect(SupabaseConfig.isConfigured, isTrue);
      addTearDown(() => Supabase.instance.dispose());

      final http = HttpClient();
      addTearDown(() => http.close(force: true));
      final client = Supabase.instance.client;
      final stamp = DateTime.now().microsecondsSinceEpoch;
      final email = 'flutterqa$stamp@example.test';
      final password = 'QA-initial-$stamp';
      final signup = await client.auth.signUp(
        email: email,
        password: password,
        data: {'first_name': 'Flutter', 'last_name': 'Sinov'},
      );
      if (signup.session == null) {
        await _confirmSignupFromMailpit(http, mail, backend, email);
        final confirmedSession = await client.auth.signInWithPassword(
          email: email,
          password: password,
        );
        expect(confirmedSession.session, isNotNull);
      }
      final repo = SupabaseLearnerRepository();
      expect((await repo.getProfile()).name, 'Flutter');
      final profile = await client
          .from('profiles')
          .select('first_name,last_name')
          .eq('id', signup.user!.id)
          .single();
      expect(profile, {'first_name': 'Flutter', 'last_name': 'Sinov'});

      const englishId = 'course_eng_01';
      final math = await repo.saveCourseLearningPlan(
        courseId: 'course_math_01',
        goal: OnboardingGoal.mastery,
        dailyMinutes: 15,
        initialLevel: InitialLevel.intermediate,
      );
      await repo.updateProfile(
        math.copyWith(selectedCourseId: englishId),
        fields: {LearnerProfileField.selectedCourse},
      );
      await repo.saveCourseLearningPlan(
        courseId: englishId,
        goal: OnboardingGoal.mastery,
        dailyMinutes: 15,
        initialLevel: InitialLevel.beginner,
      );
      expect((await repo.getProfile()).courseLevels, {
        'course_math_01': InitialLevel.intermediate,
        englishId: InitialLevel.beginner,
      });
      final english = await SupabaseCourseRepository().getCourseById(englishId);
      expect(english?.starterLessonId, 'lesson_eng_starter');
      final starter = await SupabaseLessonRepository().getLessonById(
        english!.starterLessonId!,
      );
      expect(starter?.courseId, englishId);
      expect(starter?.steps.first.type, LessonStepType.concept);
      expect(starter?.steps[1].type, LessonStepType.audioSimulation);

      const course = 'course_logic';
      var placement = await repo.advancePlacement(course);
      final sessionId = placement.id;
      expect(placement.totalQuestions, 4);
      expect(placement.result, isNull);
      expect(placement.question!.correctIndex, -1);
      placement = await repo.advancePlacement(
        course,
        sessionId: sessionId,
        questionId: placement.question!.id,
        selectedIndex: 0,
      );
      expect((await repo.advancePlacement(course)).questionNumber, 2);
      while (placement.result == null) {
        placement = await repo.advancePlacement(
          course,
          sessionId: sessionId,
          questionId: placement.question!.id,
          selectedIndex: 0,
        );
      }
      expect(placement.result!.review, hasLength(4));
      expect((await repo.getProfile()).scoresByCourse[course], hasLength(2));

      await client.auth.signOut(scope: SignOutScope.local);
      await client.auth.resetPasswordForEmail(
        email,
        redirectTo: SupabaseConfig.passwordRecoveryUrl,
      );
      final redirect = await _recoveryRedirect(http, mail, backend, email);
      final recovery = client.auth.onAuthStateChange.firstWhere(
        (event) => event.event == AuthChangeEvent.passwordRecovery,
      );
      await client.auth.getSessionFromUrl(redirect);
      expect(
        (await recovery.timeout(
          const Duration(seconds: 10),
        )).session?.user.email,
        email,
      );
      final newPassword = 'QA-new-$stamp';
      await client.auth.updateUser(UserAttributes(password: newPassword));
      await client.auth.signOut(scope: SignOutScope.local);
      final signedIn = await client.auth.signInWithPassword(
        email: email,
        password: newPassword,
      );
      expect(signedIn.user?.id, signup.user?.id);
    },
    skip: (enabled || requireIntegration)
        ? false
        : 'Requires disposable local Supabase and Mailpit.',
  );
}
