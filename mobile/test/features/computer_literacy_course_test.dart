import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/data/datasources/computer_literacy_curriculum.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';

void main() {
  test('bundled course has 11 complete modules and 50 linked lessons', () {
    expect(computerLiteracyCourse.id, computerLiteracyCourseId);
    expect(computerLiteracyTeachingLessonIds.length, 50);
    expect(computerLiteracyCourse.lessons.length, 62);
    expect(computerLiteracyCourse.skills.length, 11);
    expect(computerLiteracyCourse.foundationLessonIds.length, 2);
    expect(
      computerLiteracyLessons.keys.toSet(),
      computerLiteracyCourse.lessons.toSet(),
    );
    expect(computerLiteracySkills.length, 11);
    expect(computerLiteracyRoadmapNodes.length, 62);

    final moduleTitles = computerLiteracyRoadmapNodes
        .where((node) => node.nodeKind != LearningNodeKind.levelAssessment)
        .map((node) => node.moduleTitle)
        .toSet();
    expect(moduleTitles.length, 11);

    for (final lesson in computerLiteracyLessons.values) {
      expect(lesson.courseId, computerLiteracyCourseId, reason: lesson.id);
      if (lesson.id.endsWith('_checkpoint') ||
          lesson.id.endsWith('_99') ||
          lesson.id == 'lesson_computer_11_01') {
        continue;
      }
      expect(
        lesson.steps.where((step) => step.computerVisual != null),
        hasLength(1),
        reason: lesson.id,
      );
      expect(
        lesson.steps.where((step) => step.computerActivity != null),
        hasLength(1),
        reason: lesson.id,
      );
      final questions = lesson.steps
          .map((step) => step.interactiveQuestion)
          .whereType<Question>()
          .toList();
      expect(questions, hasLength(5), reason: lesson.id);
      for (final question in questions) {
        expect(question.options, hasLength(4), reason: question.id);
        expect(
          question.correctIndex,
          inInclusiveRange(0, 3),
          reason: question.id,
        );
        expect(question.mistakeFeedbackByOption.length, 3, reason: question.id);
      }
    }

    final checkpoints = computerLiteracyRoadmapNodes
        .where((node) => node.nodeKind == LearningNodeKind.unitCheckpoint)
        .toList();
    final finalAssessments = computerLiteracyRoadmapNodes
        .where((node) => node.nodeKind == LearningNodeKind.levelAssessment)
        .toList();
    expect(checkpoints.length, 11);
    expect(finalAssessments.length, 1);
    for (final node in [...checkpoints, ...finalAssessments]) {
      expect(node.isCheckpoint, isTrue);
      expect(
        node.requiredScore,
        node.nodeKind == LearningNodeKind.levelAssessment ? 80 : 70,
      );
      final assessmentLesson = computerLiteracyLessons[node.targetLessonId]!;
      final questions = assessmentLesson.steps
          .map((step) => step.interactiveQuestion)
          .whereType<Question>()
          .toList();
      expect(questions.length, greaterThanOrEqualTo(5));
      expect(
        questions.every(
          (question) => question.skillId == assessmentLesson.skillId,
        ),
        isTrue,
      );
    }

    for (final (index, node) in computerLiteracyRoadmapNodes.indexed) {
      expect(node.order, (index + 1) * 10.0);
      if (index == 0) {
        expect(node.prerequisites, isEmpty);
      } else {
        expect(node.prerequisites, hasLength(1));
        expect(
          node.prerequisites.single,
          computerLiteracyRoadmapNodes[index - 1].id,
        );
      }
      expect(node.status, NodeStatus.locked);
    }
  });
}
