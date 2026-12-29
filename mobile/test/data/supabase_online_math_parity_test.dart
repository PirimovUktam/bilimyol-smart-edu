import 'dart:convert';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/data/datasources/course_catalog_meta.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/placement/placement_rpc_mapping.dart';
import 'package:bilimyol_mobile/domain/usecases/get_roadmap_use_case.dart';
import 'package:bilimyol_mobile/features/roadmap/roadmap_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// All 79 published Math lessons (7 pilot + 72 across Modules 1-12) matching
/// `bilimyol_private.math_pilot_objectives` in 20261214114000_math_curriculum_module_12.sql.
List<Map<String, dynamic>> _build79OnlineMathNodes() {
  final nodes = <Map<String, dynamic>>[
    // 7 pilot objectives
    {
      'id': 'node_math_addition',
      'course_id': 'course_math_01',
      'skill_id': 'skill_math_addition',
      'title': 'Qo‘shish va ayirish',
      'description': 'Birlashtirish va ayirish.',
      'prerequisites': <String>[],
      'target_lesson_id': 'lesson_math_starter',
      'estimated_minutes': 8,
      'order_index': 10,
      'status': 'available',
      'mastery_state': 'not_started',
      'answered': 0,
      'correct': 0,
      'required_items': 5,
      'required_score': 80,
      'passed_checkpoints': 0,
      'required_checkpoints': 2,
      'review_due': false,
      'is_optional': false,
    },
    {
      'id': 'node_math_multiplication',
      'course_id': 'course_math_01',
      'skill_id': 'skill_math_multiplication',
      'title': 'Teng guruhlar va ko‘paytirish',
      'description': 'Takroriy qo‘shish.',
      'prerequisites': ['node_math_addition'],
      'target_lesson_id': 'lesson_math_foundation_02',
      'estimated_minutes': 8,
      'order_index': 20,
      'status': 'locked',
      'mastery_state': 'not_started',
      'answered': 0,
      'correct': 0,
      'required_items': 5,
      'required_score': 80,
      'passed_checkpoints': 0,
      'required_checkpoints': 2,
      'review_due': false,
      'is_optional': false,
    },
    {
      'id': 'node_math_expressions',
      'course_id': 'course_math_01',
      'skill_id': 'skill_math_algebra',
      'title': 'Harfli ifodalar va qavslar',
      'description': 'Taqsimot qonuni.',
      'prerequisites': ['node_math_multiplication'],
      'target_lesson_id': 'lesson_math_expressions_intro',
      'estimated_minutes': 9,
      'order_index': 30,
      'status': 'locked',
      'mastery_state': 'not_started',
      'answered': 0,
      'correct': 0,
      'required_items': 5,
      'required_score': 80,
      'passed_checkpoints': 0,
      'required_checkpoints': 2,
      'review_due': false,
      'is_optional': false,
    },
    {
      'id': 'node_math_eq',
      'course_id': 'course_math_01',
      'skill_id': 'skill_math_equations',
      'title': 'Tenglamalar',
      'description': 'Chiziqli tenglama.',
      'prerequisites': ['node_math_expressions'],
      'target_lesson_id': 'lesson_math_equations_01',
      'estimated_minutes': 10,
      'order_index': 40,
      'status': 'locked',
      'mastery_state': 'not_started',
      'answered': 0,
      'correct': 0,
      'required_items': 5,
      'required_score': 80,
      'passed_checkpoints': 0,
      'required_checkpoints': 2,
      'review_due': false,
      'is_optional': false,
    },
    {
      'id': 'node_math_func',
      'course_id': 'course_math_01',
      'skill_id': 'skill_math_functions',
      'title': 'Funksiyalar',
      'description': 'Funksiya qiymati.',
      'prerequisites': ['node_math_eq'],
      'target_lesson_id': 'lesson_math_functions_01',
      'estimated_minutes': 10,
      'order_index': 50,
      'status': 'locked',
      'mastery_state': 'not_started',
      'answered': 0,
      'correct': 0,
      'required_items': 5,
      'required_score': 80,
      'passed_checkpoints': 0,
      'required_checkpoints': 2,
      'review_due': false,
      'is_optional': false,
    },
    {
      'id': 'node_math_graphs',
      'course_id': 'course_math_01',
      'skill_id': 'skill_math_graphs',
      'title': 'Grafiklar',
      'description': 'O‘qlar bilan kesishish.',
      'prerequisites': ['node_math_func'],
      'target_lesson_id': 'lesson_math_functions_03',
      'estimated_minutes': 10,
      'order_index': 60,
      'status': 'locked',
      'mastery_state': 'not_started',
      'answered': 0,
      'correct': 0,
      'required_items': 5,
      'required_score': 80,
      'passed_checkpoints': 0,
      'required_checkpoints': 2,
      'review_due': false,
      'is_optional': false,
    },
    {
      'id': 'node_math_alg',
      'course_id': 'course_math_01',
      'skill_id': 'skill_math_algebra',
      'title': 'Qavs kvadrati',
      'description': 'Ixtiyoriy mashq.',
      'prerequisites': ['node_math_expressions'],
      'target_lesson_id': 'lesson_math_algebra_01',
      'estimated_minutes': 10,
      'order_index': 70,
      'status': 'locked',
      'mastery_state': 'not_started',
      'answered': 0,
      'correct': 0,
      'required_items': 5,
      'required_score': 80,
      'passed_checkpoints': 0,
      'required_checkpoints': 2,
      'review_due': false,
      'is_optional': true,
    },
  ];

  // 72 module lessons (12 modules x 6 lessons each, order_index 80..151)
  final moduleSkills = [
    'skill_math_numbers',
    'skill_math_percent',
    'skill_math_powers',
    'skill_math_equations',
    'skill_math_equations',
    'skill_math_probability',
    'skill_math_geometry',
    'skill_math_trigonometry',
    'skill_math_trigonometry',
    'skill_math_graphs',
    'skill_math_functions',
    'skill_math_analysis',
  ];

  var prevNodeId = '';
  for (var m = 1; m <= 12; m++) {
    for (var idx = 1; idx <= 6; idx++) {
      final seq = (m - 1) * 6 + idx; // 1..72
      final isFirst = seq == 1;
      final isLast = seq == 72;
      final nodeId = isFirst
          ? 'node_math_counting'
          : isLast
          ? 'node_math_integral_concept'
          : 'node_math_m${m.toString().padLeft(2, '0')}_l$idx';
      final lessonId = isFirst
          ? 'lesson_math_counting_01'
          : isLast
          ? 'lesson_math_integral_concept_01'
          : 'lesson_math_m${m.toString().padLeft(2, '0')}_l${idx}_01';

      nodes.add({
        'id': nodeId,
        'course_id': 'course_math_01',
        'skill_id': moduleSkills[m - 1],
        'title': isLast
            ? 'Integral tushunchasi'
            : 'Modul $m · Dars $idx',
        'description': 'Modul $m mavzusi ($idx/6).',
        'prerequisites': isFirst ? <String>[] : [prevNodeId],
        'target_lesson_id': lessonId,
        'estimated_minutes': 9,
        'order_index': 79 + seq,
        'status': isFirst ? 'available' : 'locked',
        'mastery_state': 'not_started',
        'answered': 0,
        'correct': 0,
        'required_items': 5,
        'required_score': 80,
        'passed_checkpoints': 0,
        'required_checkpoints': 2,
        'review_due': false,
        'is_optional': false,
      });
      prevNodeId = nodeId;
    }
  }

  return nodes;
}

String _fakeJwt() {
  String encodePart(Map<String, dynamic> data) =>
      base64Url.encode(utf8.encode(jsonEncode(data))).replaceAll('=', '');
  final header = encodePart({'alg': 'HS256', 'typ': 'JWT'});
  final payload = encodePart({
    'sub': '00000000-0000-0000-0000-000000000791',
    'aud': 'authenticated',
    'role': 'authenticated',
    'exp': DateTime.now().add(const Duration(hours: 1)).millisecondsSinceEpoch ~/ 1000,
  });
  return '$header.$payload.sig';
}

Future<SupabaseClient> _createSignedInMockClient(
  List<Map<String, dynamic>> mathNodes79,
) async {
  final jwt = _fakeJwt();
  final lessonMetaRows = mathNodes79
      .map((n) => {'id': n['target_lesson_id'], 'course_id': 'course_math_01'})
      .toList(growable: false);

  final module12LessonRow = {
    'id': 'lesson_math_integral_concept_01',
    'course_id': 'course_math_01',
    'skill_id': 'skill_math_analysis',
    'title': 'Integral tushunchasi',
    'title_ru': 'Понятие интеграла',
    'summary': 'Antiderivativ va aniq integral.',
    'summary_ru': 'Первообразная и определённый интеграл.',
    'estimated_minutes': 10,
    'is_published': true,
    'is_archived': false,
    'is_locked': false,
    'reinforcement_exercise': null,
    'steps': [
      {
        'id': 'lesson_math_integral_concept_01_m12_hook',
        'stepNumber': 1,
        'type': 'concept',
        'title': 'Maqsad va tushuncha',
        'content': 'Tezlikni bilsak, masofani integral orqali tiklaymiz.',
      },
      for (var i = 1; i <= 5; i++)
        {
          'id': 'lesson_math_integral_concept_01_m12_q$i',
          'stepNumber': i + 1,
          'type': 'interactive_question',
          'title': i <= 3 ? 'Mustaqil mashq' : 'Eslab qo‘llang',
          'content': 'Qoidadan foydalanib javobni tanlang.',
          'masteryCheckpoint': i <= 3 ? 'application' : 'retrieval',
          'interactiveQuestion': {
            'id': 'q_pilot_lesson_math_integral_concept_01_$i',
            'text': 'Integral savoli #$i',
            'textRu': 'Вопрос об интеграле #$i',
            'options': ['Boshlang‘ich funksiya', 'Hosila', 'Limit'],
            'optionsRu': ['Первообразная', 'Производная', 'Предел'],
            'difficulty': 'easy',
          },
        },
    ],
  };

  final mockHttp = MockClient((request) async {
    final path = request.url.path;
    final headers = {'content-type': 'application/json; charset=utf-8'};
    http.Response jsonResp(Object body, [int status = 200]) =>
        http.Response(jsonEncode(body), status, headers: headers, request: request);

    if (path.endsWith('/auth/v1/token')) {
      return jsonResp({
        'access_token': jwt,
        'token_type': 'bearer',
        'expires_in': 3600,
        'refresh_token': 'mock-refresh-token',
        'user': {
          'id': '00000000-0000-0000-0000-000000000791',
          'aud': 'authenticated',
          'role': 'authenticated',
          'email': 'math-parity@example.test',
          'created_at': '2026-12-01T00:00:00Z',
        },
      });
    }

    if (path.endsWith('/rest/v1/courses')) {
      return jsonResp([
        {
          'id': 'course_math_01',
          'title': 'Matematika',
          'title_ru': 'Математика',
          'subject': 'mathematics',
          'description': 'Matematika kursi',
          'description_ru': 'Курс математики',
          'icon_name': 'calculator',
          'primary_color_hex': '#2563EB',
          'secondary_color_hex': '#3B82F6',
          'skills': [
            'skill_math_numbers',
            'skill_math_fractions',
            'skill_math_addition',
            'skill_math_multiplication',
            'skill_math_percent',
            'skill_math_ratio',
            'skill_math_algebra',
            'skill_math_powers',
            'skill_math_roots',
            'skill_math_equations',
            'skill_math_functions',
            'skill_math_graphs',
            'skill_math_probability',
            'skill_math_geometry',
            'skill_math_trigonometry',
            'skill_math_analysis',
          ],
          'starter_lesson_id': 'lesson_math_starter',
          'foundation_lesson_ids': [
            'lesson_math_starter',
            'lesson_math_foundation_02',
          ],
          'total_students_estimate': 1420,
          'is_active': true,
        },
      ]);
    }

    if (path.endsWith('/rest/v1/learner_lessons')) {
      final idFilter = request.url.queryParameters['id'];
      if (idFilter == 'eq.lesson_math_integral_concept_01') {
        return jsonResp(module12LessonRow);
      }
      return jsonResp(lessonMetaRows);
    }

    if (path.endsWith('/rest/v1/rpc/get_math_progression')) {
      return jsonResp(mathNodes79);
    }

    return jsonResp({'error': 'Unexpected path $path'}, 404);
  });

  final client = SupabaseClient(
    'https://mock.supabase.co',
    'mock-anon-key',
    httpClient: mockHttp,
    authOptions: const AuthClientOptions(autoRefreshToken: false),
  );
  await client.auth.signInWithPassword(
    email: 'math-parity@example.test',
    password: 'test-password',
  );
  return client;
}

class _FixedRoadmapNotifier extends RoadmapStateNotifier {
  _FixedRoadmapNotifier(super.ref, LearningPath path) {
    state = AsyncValue.data(path);
  }

  @override
  Future<void> loadRoadmap(String courseId) async {}
}

class _FixedCourseNotifier extends CourseStateNotifier {
  _FixedCourseNotifier(super.ref, Course course) {
    state = CourseState(
      courses: [course],
      activeCourse: course,
      activeSkills: const [],
      isLoading: false,
    );
  }

  @override
  Future<void> init() async {}
}

void main() {
  late bool previousRemote;

  setUp(() {
    previousRemote = SupabaseConfig.hasRemoteConfiguration;
    SupabaseConfig.hasRemoteConfiguration = true;
  });

  tearDown(() {
    SupabaseConfig.hasRemoteConfiguration = previousRemote;
  });

  group('Wave 5 — Flutter Online Math 79-lesson parity (REFUTED gap regression)', () {
    test(
      'SupabaseCourseRepository and SupabaseLessonRepository load all 79 online math lessons and Module 12 content without clipping',
      () async {
        final mathNodes79 = _build79OnlineMathNodes();
        expect(mathNodes79, hasLength(79));

        final client = await _createSignedInMockClient(mathNodes79);
        addTearDown(() async => client.dispose());

        final courseRepo = SupabaseCourseRepository(client: client);
        final lessonRepo = SupabaseLessonRepository(client: client);

        final allCourses = await courseRepo.getAllCourses();
        final mathAll = allCourses.singleWhere((c) => c.id == 'course_math_01');
        expect(mathAll.lessons, hasLength(79));
        expect(mathAll.lessons, contains('lesson_math_starter'));
        expect(mathAll.lessons, contains('lesson_math_counting_01'));
        expect(mathAll.lessons, contains('lesson_math_integral_concept_01'));
        expect(mathAll.starterLessonId, 'lesson_math_starter');

        final mathSingle = await courseRepo.getCourseById('course_math_01');
        expect(mathSingle, isNotNull);
        expect(mathSingle!.lessons, hasLength(79));
        expect(mathSingle.skills, hasLength(16));

        final baseNodes = await lessonRepo.getBaseRoadmapNodes('course_math_01');
        expect(baseNodes, hasLength(79));
        expect(baseNodes.every((n) => n.serverMastery), isTrue);
        expect(baseNodes.first.targetLessonId, 'lesson_math_starter');
        expect(baseNodes.last.targetLessonId, 'lesson_math_integral_concept_01');

        final roadmap = await GetRoadmapUseCase(
          lessonRepo,
          InMemoryLearnerRepository(),
        ).execute('course_math_01');
        expect(roadmap.nodes, hasLength(79));
        expect(roadmap.nodes.last.id, 'node_math_integral_concept');

        final mod12Lesson = await lessonRepo.getLessonById(
          'lesson_math_integral_concept_01',
        );
        expect(mod12Lesson, isNotNull);
        expect(mod12Lesson!.id, 'lesson_math_integral_concept_01');
        expect(mod12Lesson.titleRu, 'Понятие интеграла');
        expect(mod12Lesson.requiresMastery, isTrue);
        expect(mod12Lesson.reinforcementExercise.correctIndex, -1);
        expect(
          mod12Lesson.steps
              .where((s) => s.interactiveQuestion != null)
              .every((s) => s.interactiveQuestion!.correctIndex == -1),
          isTrue,
        );
        expect(
          mod12Lesson.reinforcementExercise.localizedOption(0, 'ru'),
          'Первообразная',
        );
      },
    );

    test(
      'PlacementRpcMapping preserves text_ru, options_ru, spoiler-free formula_latex, and bilingual review without leaking correct_index',
      () {
        final q = PlacementRpcMapping.questionFromRow({
          'id': 'q_live_math_num_place',
          'course_id': 'course_math_01',
          'skill_id': 'skill_math_numbers',
          'text': '4 725 sonida 7 raqami qaysi xonada turadi?',
          'text_ru': 'В каком разряде стоит цифра 7 в числе 4 725?',
          'options': ['Birlar', 'O‘nlar', 'Yuzlar', 'Minglar'],
          'options_ru': ['Единицы', 'Десятки', 'Сотни', 'Тысячи'],
          'difficulty': 'easy',
          'formula_latex': 'f(x) = x^3 - 4x + 7',
          'correct_index': 2,
        });

        expect(q.id, 'q_live_math_num_place');
        expect(q.skillId, 'skill_math_numbers');
        expect(q.textRu, 'В каком разряде стоит цифра 7 в числе 4 725?');
        expect(q.optionsRu, ['Единицы', 'Десятки', 'Сотни', 'Тысячи']);
        expect(q.localizedOption(2, 'ru'), 'Сотни');
        expect(q.localizedOption(2, 'uz'), 'Yuzlar');
        expect(q.difficulty, QuestionDifficulty.easy);
        expect(q.formulaLatex, 'f(x) = x^3 - 4x + 7');
        expect(q.correctIndex, -1);

        final review = PlacementRpcMapping.reviewFromRow({
          'question_id': 'q_live_math_num_place',
          'selected_index': 2,
          'is_correct': true,
          'time_spent_seconds': 6,
          'question_text': '4 725 sonida 7 raqami qaysi xonada turadi?',
          'question_text_ru': 'В каком разряде стоит цифра 7 в числе 4 725?',
          'selected_option': 'Yuzlar',
          'correct_option': 'Yuzlar',
          'explanation': '7 yuzlar xonasida turadi.',
          'explanation_ru': '7 — сотни.',
          'skill_id': 'skill_math_numbers',
          'difficulty': 'easy',
        }, 'course_math_01');

        expect(
          review.localizedQuestion('ru'),
          'В каком разряде стоит цифра 7 в числе 4 725?',
        );
        expect(review.localizedExplanation('ru'), '7 — сотни.');
      },
    );

    testWidgets(
      'RoadmapScreen renders all 79 online math progression nodes with 0 / 79 summary',
      (tester) async {
        final mathNodes79 = _build79OnlineMathNodes()
            .map(
              (raw) => SupabaseLessonRepository.parseRoadmapNode(
                raw,
                fallbackCourseId: 'course_math_01',
              ),
            )
            .toList(growable: false);
        final path = LearningPath(
          id: 'roadmap_course_math_01',
          courseId: 'course_math_01',
          title: 'Moslaşuvçan Yöl Xaritasi',
          nodes: mathNodes79,
          activeNodeId: mathNodes79.first.id,
          updatedAt: 0,
        );
        final mathCourse = Course(
          id: catalogMathCourseId,
          title: catalogMathCourse.title,
          subject: catalogMathCourse.subject,
          description: catalogMathCourse.description,
          iconName: catalogMathCourse.iconName,
          primaryColorHex: catalogMathCourse.primaryColorHex,
          secondaryColorHex: catalogMathCourse.secondaryColorHex,
          skills: const [],
          lessons: mathNodes79
              .map((n) => n.targetLessonId!)
              .toList(growable: false),
          starterLessonId: 'lesson_math_starter',
          foundationLessonIds: const [
            'lesson_math_starter',
            'lesson_math_foundation_02',
          ],
          totalStudentsEstimate: 1420,
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              courseStateNotifierProvider.overrideWith(
                (ref) => _FixedCourseNotifier(ref, mathCourse),
              ),
              roadmapStateNotifierProvider.overrideWith(
                (ref) => _FixedRoadmapNotifier(ref, path),
              ),
            ],
            child: MaterialApp(
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: const RoadmapScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.textContaining('0 / 79'), findsOneWidget);
        expect(find.text('Qöşiş va ayiriş'), findsOneWidget);
      },
    );
  });
}
