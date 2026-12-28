import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/data/datasources/english/placement_questions_data.dart';
import 'package:bilimyol_mobile/data/datasources/turkish_curriculum.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_course_repository.dart';
import 'package:bilimyol_mobile/domain/entities/placement_session.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/entities/skill_score.dart';
import 'package:bilimyol_mobile/domain/personalization/skill_scoring_engine.dart';
import 'package:bilimyol_mobile/domain/placement/placement_result_scoring.dart';
import 'package:bilimyol_mobile/domain/placement/placement_rpc_mapping.dart';

Map<String, dynamic> _fixtures() {
  final file = File('../content/placement-parity-fixtures.json');
  return jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;
}

Map<String, dynamic> _questionRow({
  required String courseId,
  required String id,
  String? skillId = 'skill_sample',
  String? difficulty = 'easy',
  String? cefrLevel = 'A2',
}) {
  return {
    'id': id,
    'course_id': courseId,
    'skill_id': skillId,
    'text': 'Savol',
    'options': ['A', 'B', 'C', 'D'],
    'difficulty': difficulty,
    'cefr_level': cefrLevel,
  };
}

PlacementReview _review(Map<String, dynamic> answer) {
  return PlacementRpcMapping.reviewFromRow({
    'question_id': answer['questionId'],
    'selected_index': answer['isCorrect'] == true ? 0 : 1,
    'is_correct': answer['isCorrect'],
    'time_spent_seconds': 4,
    'question_text': 'Savol',
    'selected_option': 'A',
    'correct_option': 'A',
    'explanation': 'Izoh',
    'skill_id': answer['skillId'],
    'cefr_level': answer['cefrLevel'],
    'difficulty': answer['difficulty'],
  }, answer['courseId'] as String? ?? 'course_eng_01');
}

void main() {
  const courses = [
    'course_eng_01',
    'course_physics_01',
    'course_logic',
    'course_turkish_01',
  ];

  group('RPC question mapping', () {
    for (final courseId in courses) {
      test('keeps easy, medium, and hard difficulty for $courseId', () {
        for (final difficulty in ['easy', 'medium', 'hard']) {
          final question = PlacementRpcMapping.questionFromRow(
            _questionRow(
              courseId: courseId,
              id: 'q_${courseId}_$difficulty',
              difficulty: difficulty,
            ),
          );
          expect(question.difficulty?.name, difficulty);
        }
      });

      test('keeps a known skill_id for $courseId', () {
        final question = PlacementRpcMapping.questionFromRow(
          _questionRow(courseId: courseId, id: 'q_$courseId', skillId: 'skill_server'),
        );
        expect(question.skillId, 'skill_server');
      });
    }

    test('keeps every supported CEFR level from the RPC', () {
      for (final level in ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
        final question = PlacementRpcMapping.questionFromRow(
          _questionRow(courseId: 'course_eng_01', id: 'q_$level', cefrLevel: level),
        );
        expect(question.cefrLevel, level);
      }
    });

    test('leaves CEFR empty when the server value is null or unknown', () {
      expect(
        PlacementRpcMapping.questionFromRow(
          _questionRow(courseId: 'course_physics_01', id: 'q_phys', cefrLevel: null),
        ).cefrLevel,
        isNull,
      );
      expect(
        PlacementRpcMapping.questionFromRow(
          _questionRow(courseId: 'course_eng_01', id: 'q_bad', cefrLevel: 'Z9'),
        ).cefrLevel,
        isNull,
      );
    });

    test('does not invent a skill when skill_id is missing', () {
      final question = PlacementRpcMapping.questionFromRow(
        _questionRow(courseId: 'course_logic', id: 'q_logic', skillId: null),
      );
      expect(question.skillId, isEmpty);
    });

    test('does not treat an unknown difficulty as a confirmed medium value', () {
      expect(PlacementRpcMapping.readDifficulty('expert'), isNull);
      expect(PlacementRpcMapping.readDifficulty(null), isNull);
    });

    test('questionFromRow still maps cefr_level for learner_questions rows', () {
      final question = SupabaseCourseRepository.questionFromRow(
        _questionRow(
          courseId: 'course_eng_01',
          id: 'q_eng_place_vocab_a1',
          skillId: 'skill_eng_vocab',
          difficulty: 'easy',
          cefrLevel: 'A1',
        ),
      );
      expect(question.cefrLevel, 'A1');
      expect(question.difficulty, QuestionDifficulty.easy);
      expect(question.skillId, 'skill_eng_vocab');
    });
  });

  group('RPC review mapping', () {
    test('keeps skill_id, CEFR, difficulty, and correctness on the review', () {
      final review = PlacementRpcMapping.reviewFromRow({
        'question_id': 'q_eng_place_vocab_c1',
        'selected_index': 1,
        'is_correct': false,
        'time_spent_seconds': 5,
        'question_text': 'Savol',
        'selected_option': 'B',
        'correct_option': 'A',
        'explanation': 'Izoh',
        'skill_id': 'skill_eng_vocab',
        'cefr_level': 'C1',
        'difficulty': 'hard',
      }, 'course_eng_01');

      expect(review.skillId, 'skill_eng_vocab');
      expect(review.cefrLevel, 'C1');
      expect(review.difficulty, QuestionDifficulty.hard);
      expect(review.submission.isCorrect, isFalse);
    });

    test('does not guess skill or CEFR for an unknown review row', () {
      final review = PlacementRpcMapping.reviewFromRow({
        'question_id': 'q_server_only_c2',
        'selected_index': 0,
        'is_correct': true,
        'time_spent_seconds': 3,
        'question_text': 'Savol',
        'selected_option': 'A',
        'correct_option': 'A',
        'explanation': 'Izoh',
      }, 'course_eng_01');

      expect(review.skillId, isNull);
      expect(review.cefrLevel, isNull);
      expect(review.difficulty, isNull);
      expect(review.submission.isCorrect, isTrue);
    });
  });

  group('placement scoring parity', () {
    test('overall accuracy matches ROUND(correct / total * 100)', () {
      expect(SkillScoringEngine.computeOverallAccuracy(2, 3), 67);
      expect(SkillScoringEngine.computeOverallAccuracy(3, 12), 25);
      expect(SkillScoringEngine.computeOverallAccuracy(0, 4), 0);
      expect(SkillScoringEngine.computeOverallAccuracy(0, 0), 0);
    });

    test('skill average is not the placement overall score when skill counts differ', () {
      final scores = {
        'skill_eng_vocab': const SkillScore(
          skillId: 'skill_eng_vocab',
          courseId: 'course_eng_01',
          score: 100,
          lastUpdated: 0,
          masteryLevel: MasteryLevel.mastered,
        ),
        'skill_eng_listening': const SkillScore(
          skillId: 'skill_eng_listening',
          courseId: 'course_eng_01',
          score: 0,
          lastUpdated: 0,
          masteryLevel: MasteryLevel.needsRemediation,
        ),
      };
      expect(SkillScoringEngine.computeOverallScore(scores), 50);
      expect(SkillScoringEngine.computeOverallAccuracy(2, 3), 67);
    });

    for (final entry in _fixtures().entries) {
      test('scores ${entry.key} from the shared Web and Flutter fixture', () {
        final fixture = entry.value as Map<String, dynamic>;
        final courseId = fixture['courseId'] as String;
        final answers = (fixture['answers'] as List).cast<Map<String, dynamic>>();
        final reviews = [
          for (final answer in answers)
            _review({...answer, 'courseId': courseId}),
        ];
        final localBank = courseId == 'course_eng_01'
            ? englishPlacementQuestionsRaw
            : courseId == 'course_turkish_01'
                ? turkishPlacementQuestions
                : const <Question>[];
        final scored = PlacementResultScoring.fromReview(
          courseId: courseId,
          reviews: reviews,
          localBank: localBank,
        );

        expect(scored.overallScore, fixture['expectedOverall']);
        final expectedSkills = Map<String, dynamic>.from(fixture['expectedSkills'] as Map);
        expect(scored.computedScores.keys.toSet(), expectedSkills.keys.toSet());
        for (final skill in expectedSkills.entries) {
          expect(scored.computedScores[skill.key]?.score, skill.value);
        }
        expect(scored.cefrLevel, fixture['expectedCefr']);
        expect(
          scored.submissions.map((item) => item.isCorrect).toList(),
          answers.map((item) => item['isCorrect']).toList(),
        );
      });
    }

    test('unknown skill answers stay in overall accuracy and out of skill mastery', () {
      final scored = PlacementResultScoring.fromReview(
        courseId: 'course_physics_01',
        reviews: [
          _review({
            'questionId': 'q_live_phys_01_easy',
            'skillId': 'skill_phys_01',
            'cefrLevel': null,
            'difficulty': 'easy',
            'isCorrect': true,
            'courseId': 'course_physics_01',
          }),
          _review({
            'questionId': 'q_phys_unknown',
            'skillId': null,
            'cefrLevel': null,
            'difficulty': 'hard',
            'isCorrect': true,
            'courseId': 'course_physics_01',
          }),
        ],
      );
      expect(scored.overallScore, 100);
      expect(scored.computedScores.keys, ['skill_phys_01']);
      expect(scored.computedScores['skill_phys_01']?.score, 100);
    });

    test('server skill_id wins over the local bank skill', () {
      final scored = PlacementResultScoring.fromReview(
        courseId: 'course_eng_01',
        reviews: [
          _review({
            'questionId': 'q_eng_place_vocab_a1',
            'skillId': 'skill_eng_reading',
            'cefrLevel': 'A1',
            'difficulty': 'easy',
            'isCorrect': true,
            'courseId': 'course_eng_01',
          }),
        ],
        localBank: englishPlacementQuestionsRaw,
      );
      expect(scored.computedScores['skill_eng_reading']?.score, 100);
      expect(scored.computedScores.containsKey('skill_eng_vocab'), isFalse);
    });

    test('local CEFR is used only when the question id matches exactly', () {
      final scored = PlacementResultScoring.fromReview(
        courseId: 'course_turkish_01',
        reviews: [
          _review({
            'questionId': 'q_tr_place_01',
            'skillId': 'skill_tr_speaking',
            'cefrLevel': null,
            'difficulty': 'easy',
            'isCorrect': true,
            'courseId': 'course_turkish_01',
          }),
        ],
        localBank: turkishPlacementQuestions,
      );
      expect(scored.cefrLevel, isNotNull);

      final guessed = PlacementResultScoring.fromReview(
        courseId: 'course_turkish_01',
        reviews: [
          _review({
            'questionId': 'q_tr_server_only',
            'skillId': 'skill_tr_speaking',
            'cefrLevel': null,
            'difficulty': 'hard',
            'isCorrect': true,
            'courseId': 'course_turkish_01',
          }),
        ],
        localBank: turkishPlacementQuestions,
      );
      expect(guessed.cefrLevel, isNull);
    });

    test('does not guess English CEFR from hard difficulty', () {
      final scored = PlacementResultScoring.fromReview(
        courseId: 'course_eng_01',
        reviews: [
          _review({
            'questionId': 'q_server_hard_no_cefr',
            'skillId': 'skill_eng_vocab',
            'cefrLevel': null,
            'difficulty': 'hard',
            'isCorrect': true,
            'courseId': 'course_eng_01',
          }),
        ],
        localBank: englishPlacementQuestionsRaw,
      );
      expect(scored.cefrLevel, isNull);
    });

    test('reload scoring ignores historical profile skill scores', () {
      const historical = {
        'skill_phys_01': SkillScore(
          skillId: 'skill_phys_01',
          courseId: 'course_physics_01',
          score: 90,
          lastUpdated: 0,
          masteryLevel: MasteryLevel.mastered,
        ),
      };
      final scored = PlacementResultScoring.fromReview(
        courseId: 'course_physics_01',
        reviews: [
          _review({
            'questionId': 'q_live_phys_01_easy',
            'skillId': 'skill_phys_01',
            'cefrLevel': null,
            'difficulty': 'easy',
            'isCorrect': true,
            'courseId': 'course_physics_01',
          }),
        ],
        historicalScores: historical,
      );
      expect(scored.computedScores['skill_phys_01']?.score, 100);
      expect(scored.overallScore, 100);
    });

    test('consecutive difficulties stay independent', () {
      final mapped = [
        for (final difficulty in ['medium', 'hard', 'easy'])
          PlacementRpcMapping.questionFromRow(
            _questionRow(
              courseId: 'course_turkish_01',
              id: 'q_step_$difficulty',
              difficulty: difficulty,
              cefrLevel: null,
            ),
          ).difficulty?.name,
      ];
      expect(mapped, ['medium', 'hard', 'easy']);
    });
  });
}
