import 'logic_curriculum.dart';
import 'english/a1_roadmap_data.dart';
import 'english/a2_roadmap_data.dart';
import 'english/b1_roadmap_data.dart';
import 'english/b2_roadmap_data.dart';
import 'english/c1_roadmap_data.dart';
import 'english/c2_roadmap_data.dart';
import '../../domain/entities/learning_path_node.dart';

const Map<String, List<LearningPathNode>> seedRoadmapNodes = {
  'course_math_01': [
    LearningPathNode(
      id: 'node_math_alg',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      title: 'Algebra asoslari',
      description: 'Qisqa köpaytiriş formulalari va köphadlar ustida amallar.',
      prerequisites: [],
      requiredScore: 50,
      status: NodeStatus.completed,
      score: 82,
      isReinforcement: false,
      targetLessonId: 'lesson_math_algebra_01',
      estimatedMinutes: 15,
      order: 1.0,
    ),
    LearningPathNode(
      id: 'node_math_eq',
      courseId: 'course_math_01',
      skillId: 'skill_math_equations',
      title: 'Tenglamalar',
      description: 'Çiziqli tenglamalarni yeçiş qoidalari.',
      prerequisites: ['node_math_alg'],
      requiredScore: 50,
      status: NodeStatus.completed,
      score: 74,
      isReinforcement: false,
      targetLessonId: 'lesson_math_equations_01',
      estimatedMinutes: 20,
      order: 2.0,
    ),
    LearningPathNode(
      id: 'node_math_func',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      title: 'Funksiyalar',
      description: 'Funksiya tuşunçasi, argument va natijani topiş.',
      prerequisites: ['node_math_eq'],
      requiredScore: 50,
      status: NodeStatus.reinforcement,
      score: 41,
      isReinforcement: false,
      targetLessonId: 'lesson_math_functions_01',
      estimatedMinutes: 10,
      order: 3.0,
    ),
    LearningPathNode(
      id: 'node_math_graphs',
      courseId: 'course_math_01',
      skillId: 'skill_math_graphs',
      title: 'Grafiklar',
      description: 'Koordinata öqlarida funksiya grafiklarini çiziş.',
      prerequisites: ['node_math_func'],
      requiredScore: 70,
      status: NodeStatus.locked,
      score: 68,
      isReinforcement: false,
      targetLessonId: 'lesson_math_functions_03',
      estimatedMinutes: 25,
      order: 4.0,
    ),
  ],

  'course_eng_01': [
    ...a1RoadmapNodes,
    ...a2RoadmapNodes,
    ...b1RoadmapNodes,
    ...b2RoadmapNodes,
    ...c1RoadmapNodes,
    ...c2RoadmapNodes,
  ],

  'course_logic': logicRoadmap,
};
