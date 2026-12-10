import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:flutter_test/flutter_test.dart';

LearnerProfile _profile({
  required String name,
  String firstName = '',
  String lastName = '',
}) {
  return LearnerProfile(
    id: 'user-1',
    name: name,
    firstName: firstName,
    lastName: lastName,
    selectedCourseId: 'course_math_01',
    goal: OnboardingGoal.mastery,
    dailyMinutes: 15,
    initialLevel: InitialLevel.beginner,
    xp: 0,
    streakDays: 0,
    lastActiveDate: '2026-12-10',
    scoresByCourse: const {},
    completedLessonIds: const [],
    completedNodeIds: const [],
    completedReinforcementIds: const [],
    createdAt: 0,
  );
}

void main() {
  group('LearnerProfile.fullName', () {
    test('does not duplicate trailing lastName already present in display name', () {
      expect(
        _profile(name: 'Flutter QA Sinov', firstName: 'Flutter QA', lastName: 'Sinov').fullName,
        'Flutter QA Sinov',
      );
    });

    test('joins distinct name and lastName with a single space', () {
      expect(
        _profile(name: 'Flutter QA', firstName: 'Flutter', lastName: 'Sinov').fullName,
        'Flutter QA Sinov',
      );
    });

    test('preserves identical given name and family name without collapsing', () {
      expect(
        _profile(name: 'Sinov', firstName: 'Sinov', lastName: 'Sinov').fullName,
        'Sinov Sinov',
      );
    });

    test('handles blank name or lastName cleanly', () {
      expect(_profile(name: 'Aziza', lastName: '  ').fullName, 'Aziza');
      expect(_profile(name: '  ', lastName: 'Karimova').fullName, 'Karimova');
    });
  });
}
