import 'package:flutter_test/flutter_test.dart';

import 'package:bilimyol_mobile/data/datasources/roadmaps_data.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';

void main() {
  group('Math seed roadmap node localization', () {
    test('returns uz, ru, and en titles and descriptions for all 4 math seed nodes', () {
      final nodes = seedRoadmapNodes['course_math_01']!;
      expect(nodes, hasLength(4));

      final byId = {for (final node in nodes) node.id: node};

      expect(byId['node_math_alg']!.localizedTitle('uz'), 'Algebra asoslari');
      expect(byId['node_math_alg']!.localizedTitle('ru'), 'Основы алгебры');
      expect(byId['node_math_alg']!.localizedTitle('en'), 'Algebra basics');

      expect(byId['node_math_eq']!.localizedTitle('ru'), 'Уравнения');
      expect(byId['node_math_eq']!.localizedTitle('en'), 'Equations');

      expect(byId['node_math_func']!.localizedTitle('uz'), 'Funksiyalar');
      expect(byId['node_math_func']!.localizedTitle('ru'), 'Функции');
      expect(byId['node_math_func']!.localizedTitle('en'), 'Functions');

      expect(byId['node_math_graphs']!.localizedTitle('ru'), 'Графики');
      expect(byId['node_math_graphs']!.localizedTitle('en'), 'Graphs');

      for (final node in nodes) {
        expect(node.localizedDescription('ru'), isNot(equals(node.description)));
        expect(node.localizedDescription('en'), isNot(equals(node.description)));
      }
    });

    test('falls back to uz title and description when ru/en overrides are absent', () {
      const node = LearningPathNode(
        id: 'node_fallback_test',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'Funksiyalar',
        description: 'Tavsif',
        prerequisites: [],
        requiredScore: 50,
        status: NodeStatus.available,
        isReinforcement: false,
        estimatedMinutes: 10,
        order: 1.0,
      );

      expect(node.localizedTitle('en'), 'Funksiyalar');
      expect(node.localizedTitle('ru'), 'Funksiyalar');
      expect(node.localizedDescription('en'), 'Tavsif');
      expect(node.localizedDescription('ru'), 'Tavsif');

      final updated = node.copyWith(titleEn: 'Functions', descriptionEn: 'Function concepts.');
      expect(updated.localizedTitle('en'), 'Functions');
      expect(updated.localizedDescription('en'), 'Function concepts.');
    });
  });
}
