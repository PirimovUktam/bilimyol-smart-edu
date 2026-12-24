import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/placement_session.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/personalization/adaptive_question_selector.dart';
import 'package:bilimyol_mobile/domain/placement/placement_difficulty.dart';
import 'package:bilimyol_mobile/domain/placement/placement_rpc_mapping.dart';

class _OnlineUnknownDifficultyRepository extends InMemoryLearnerRepository {
  _OnlineUnknownDifficultyRepository(this.session);

  final PlacementSession session;

  @override
  bool get supportsPlacementSessions => true;

  @override
  Future<PlacementSession> advancePlacement(
    String courseId, {
    String? sessionId,
    String? questionId,
    int? selectedIndex,
    bool restart = false,
  }) async {
    return session;
  }
}

Map<String, dynamic> _fixture() {
  return jsonDecode(
    File('../content/placement-difficulty-contract-fixtures.json').readAsStringSync(),
  ) as Map<String, dynamic>;
}

void main() {
  final fixture = _fixture();

  test('parses every shared fixture value the same way as the contract', () {
    for (final row in (fixture['parseCases'] as List).cast<Map<String, dynamic>>()) {
      expect(
        parsePlacementDifficulty(row['input']),
        row['expected'],
        reason: 'input=${row['input']}',
      );
    }
    expect(parsePlacementDifficulty(null), isNull);
  });

  test('resolves every shared fixture case', () {
    for (final row in (fixture['resolveCases'] as List).cast<Map<String, dynamic>>()) {
      final server = row['serverMissing'] == true ? null : row['server'];
      final local = row['localIdMatch'] == true ? row['local'] as String? : null;
      expect(
        resolvePlacementDifficulty(server, local),
        row['expected'],
        reason: 'case ${row['id']}',
      );
    }
  });

  test('maps canonical and case-folded server values onto the question', () {
    final question = PlacementRpcMapping.questionFromRow({
      'id': 'q_live_phys_01_hard',
      'course_id': 'course_physics_01',
      'skill_id': 'skill_phys_01',
      'text': 'Savol',
      'options': ['A', 'B'],
      'difficulty': 'HARD',
    });
    expect(question.difficulty, QuestionDifficulty.hard);
  });

  test('does not map an unknown server difficulty to medium', () {
    final question = PlacementRpcMapping.questionFromRow({
      'id': 'q_server_only_physics',
      'course_id': 'course_physics_01',
      'skill_id': 'skill_phys_01',
      'text': 'Savol',
      'options': ['A', 'B'],
      'difficulty': 'expert',
    });
    expect(parsePlacementDifficulty(question.difficulty?.name), isNull);
  });

  test('uses the exact local difficulty when the server value is unknown', () {
    final local = Question(
      id: 'q_live_phys_01_hard',
      courseId: 'course_physics_01',
      skillId: 'skill_phys_01',
      text: 'Savol',
      options: const ['A', 'B'],
      difficulty: QuestionDifficulty.hard,
      explanation: '',
    );
    final question = PlacementRpcMapping.questionFromRow({
      'id': 'q_live_phys_01_hard',
      'course_id': 'course_physics_01',
      'skill_id': 'skill_phys_01',
      'text': 'Savol',
      'options': ['A', 'B'],
      'difficulty': null,
    }, localQuestion: local);
    expect(question.difficulty, QuestionDifficulty.hard);
  });

  test('keeps review readable when difficulty is unknown', () {
    final review = PlacementRpcMapping.reviewFromRow({
      'question_id': 'q_server_only_physics',
      'selected_index': 0,
      'is_correct': true,
      'time_spent_seconds': 4,
      'question_text': 'Savol',
      'selected_option': 'A',
      'correct_option': 'A',
      'explanation': 'Izoh',
      'skill_id': 'skill_phys_01',
      'difficulty': 'expert',
    }, 'course_physics_01');
    expect(review.question, 'Savol');
    expect(review.submission.isCorrect, isTrue);
    expect(review.difficulty, isNull);
  });

  test('stops active placement when difficulty stays unknown and keeps the session', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    SharedPreferences.setMockInitialValues({});
    final session = PlacementSession(
      id: 'session-unknown',
      questionNumber: 1,
      totalQuestions: 4,
      question: Question(
        id: 'q_server_only_physics',
        courseId: 'course_physics_01',
        skillId: 'skill_phys_01',
        text: 'Savol',
        options: const ['A', 'B'],
        explanation: '',
      ),
    );
    final container = ProviderContainer(
      overrides: [
        learnerRepositoryProvider.overrideWithValue(
          _OnlineUnknownDifficultyRepository(session),
        ),
        courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
        lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
      ],
    );
    addTearDown(container.dispose);

    await container
        .read(placementStateNotifierProvider.notifier)
        .loadQuestions('course_physics_01');
    final state = container.read(placementStateNotifierProvider);
    expect(state.currentQuestion, isNull);
    expect(state.sessionId, 'session-unknown');
    expect(state.history, isEmpty);
    expect(state.submissions, isEmpty);
    expect(state.notice, isNotNull);
  });

  test('does not treat a coerced medium history item as a hard answer', () {
    final bank = [
      Question(id: 'e', courseId: 'course_physics_01', skillId: 'skill_phys_01', text: 'e', options: const ['A'], difficulty: QuestionDifficulty.easy, explanation: ''),
      Question(id: 'm', courseId: 'course_physics_01', skillId: 'skill_phys_01', text: 'm', options: const ['A'], difficulty: QuestionDifficulty.medium, explanation: ''),
      Question(id: 'h', courseId: 'course_physics_01', skillId: 'skill_phys_01', text: 'h', options: const ['A'], difficulty: QuestionDifficulty.hard, explanation: ''),
    ];
    final afterHard = AdaptiveQuestionSelector.getNextQuestion(
      bank,
      ['skill_phys_01'],
      [const AnswerHistoryItem(questionId: 'h', skillId: 'skill_phys_01', difficulty: QuestionDifficulty.hard, isCorrect: false)],
      2,
    );
    final afterMedium = AdaptiveQuestionSelector.getNextQuestion(
      bank,
      ['skill_phys_01'],
      [const AnswerHistoryItem(questionId: 'h', skillId: 'skill_phys_01', difficulty: QuestionDifficulty.medium, isCorrect: false)],
      2,
    );
    expect(afterHard?.difficulty, QuestionDifficulty.medium);
    expect(afterMedium?.difficulty, QuestionDifficulty.easy);
  });
}
