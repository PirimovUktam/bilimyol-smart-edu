import 'dart:convert';

import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/learning_path_node.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill.dart';
import 'computer_literacy_curriculum.g.dart';

const String computerLiteracyCourseId = 'course_computer_literacy_01';

final Map<String, dynamic> _document = Map<String, dynamic>.from(
  normalizeUzbekJson(
    jsonDecode(computerLiteracyCurriculumJson) as Map,
    courseId: computerLiteracyCourseId,
  ) as Map,
);
final Map<String, dynamic> _course = Map<String, dynamic>.from(
  _document['course'] as Map,
);
final List<Map<String, dynamic>> _modules = (_document['modules'] as List)
    .whereType<Map>()
    .map(Map<String, dynamic>.from)
    .toList(growable: false);

List<Map<String, dynamic>> _lessonsFor(Map<String, dynamic> module) =>
    (module['lessons'] as List)
        .whereType<Map>()
        .map(Map<String, dynamic>.from)
        .toList(growable: false);

String _moduleSkillId(int index) =>
    'skill_computer_${index.toString().padLeft(2, '0')}';

String _nodeId(int moduleIndex, int lessonIndex) =>
    'node_computer_${moduleIndex.toString().padLeft(2, '0')}_${lessonIndex.toString().padLeft(2, '0')}';
String _checkpointNodeId(int moduleIndex) =>
    'node_computer_${moduleIndex.toString().padLeft(2, '0')}_checkpoint';
String _checkpointLessonId(int moduleIndex) =>
    'lesson_computer_${moduleIndex.toString().padLeft(2, '0')}_99';

int _int(Object? value, [int fallback = 0]) =>
    value is num ? value.toInt() : fallback;

String _string(Object? value, [String fallback = '']) =>
    value is String ? value : fallback;

List<String> _strings(Object? value) => value is List
    ? value.whereType<String>().toList(growable: false)
    : const [];

Question _question(
  Map<String, dynamic> raw,
  String fallbackSkillId, {
  bool isPlacement = false,
}) {
  final options = _strings(raw['options']);
  final explanations = _strings(raw['explanations']);
  final explanationsRu = _strings(raw['explanationsRu']);
  final correctIndex = _int(raw['correctIndex'], -1);
  final feedback = <String, LocalizedFeedback>{};
  for (var index = 0; index < options.length; index++) {
    if (index == correctIndex || index >= explanations.length) continue;
    feedback[options[index]] = LocalizedFeedback(
      uz: explanations[index],
      ru: index < explanationsRu.length
          ? explanationsRu[index]
          : explanations[index],
    );
  }
  final explanation = correctIndex >= 0 && correctIndex < explanations.length
      ? explanations[correctIndex]
      : _string(raw['explanation']);
  final explanationRu =
      correctIndex >= 0 && correctIndex < explanationsRu.length
      ? explanationsRu[correctIndex]
      : (raw['explanationRu'] as String?);
  final skillId = _string(raw['skillId']).isNotEmpty
      ? _string(raw['skillId'])
      : fallbackSkillId;
  return Question(
    id: _string(raw['id']),
    courseId: computerLiteracyCourseId,
    skillId: skillId,
    text: _string(raw['prompt']).isNotEmpty
        ? _string(raw['prompt'])
        : _string(raw['text']),
    textRu: (raw['promptRu'] ?? raw['textRu']) as String?,
    options: options,
    correctIndex: correctIndex,
    difficulty: QuestionDifficulty.easy,
    explanation: explanation,
    explanationRu: explanationRu,
    mistakeFeedbackByOption: feedback,
    isPlacement: isPlacement || raw['isPlacement'] == true,
  );
}

final List<Question> computerLiteracyPlacementQuestions =
    (_document['placementQuestions'] as List? ?? const [])
        .whereType<Map>()
        .map(
          (item) => _question(
            Map<String, dynamic>.from(item),
            _moduleSkillId(0),
            isPlacement: true,
          ),
        )
        .toList(growable: false);

final List<String> computerLiteracyTeachingLessonIds = _modules
    .expand(
      (module) => _lessonsFor(module).map((lesson) => _string(lesson['id'])),
    )
    .toList(growable: false);
final List<String> computerLiteracyLessonIds = [
  for (final (index, module) in _modules.indexed) ...[
    ..._lessonsFor(module).map((lesson) => _string(lesson['id'])),
    _checkpointLessonId(index),
  ],
  'lesson_computer_11_01',
];

final Course computerLiteracyCourse = Course(
  id: computerLiteracyCourseId,
  title: _string(_course['title']),
  titleRu: _course['titleRu'] as String?,
  subject: SubjectType.it,
  description: _string(_course['description']),
  descriptionRu: _course['descriptionRu'] as String?,
  iconName: _string(_course['iconName'], 'computer'),
  primaryColorHex: _string(_course['primaryColor'], '#0F766E'),
  secondaryColorHex: _string(_course['secondaryColor'], '#14B8A6'),
  skills: List.generate(_modules.length, _moduleSkillId),
  lessons: computerLiteracyLessonIds,
  starterLessonId: _string(_course['starterLessonId']),
  foundationLessonIds: _strings(_course['foundationLessonIds']),
  totalStudentsEstimate: 0,
);

final List<Skill> computerLiteracySkills = [
  for (final (index, module) in _modules.indexed)
    Skill(
      id: _moduleSkillId(index),
      courseId: computerLiteracyCourseId,
      name: _string(module['title']),
      code: 'COMP-${index.toString().padLeft(2, '0')}',
      description: _string(module['description']),
      order: index + 1,
      iconName: 'computer',
    ),
];

final Map<String, Lesson> computerLiteracyLessons = {
  for (final (moduleIndex, module) in _modules.indexed)
    for (final lesson in _lessonsFor(module))
      _string(lesson['id']): _computerLesson(lesson, moduleIndex, module),
  for (final (moduleIndex, module) in _modules.indexed)
    _checkpointLessonId(moduleIndex): _assessmentLesson(
      Map<String, dynamic>.from(module['assessment'] as Map),
      moduleIndex,
      module,
    ),
  'lesson_computer_11_01': _assessmentLesson(
    Map<String, dynamic>.from(_document['finalAssessment'] as Map),
    10,
    _modules[10],
    finalAssessment: true,
  ),
};

Lesson _assessmentLesson(
  Map<String, dynamic> assessment,
  int moduleIndex,
  Map<String, dynamic> module, {
  bool finalAssessment = false,
}) {
  final skillId = _moduleSkillId(moduleIndex);
  final questions = (assessment['questions'] as List)
      .whereType<Map>()
      .map(
        (question) => _question(Map<String, dynamic>.from(question), skillId),
      )
      .toList(growable: false);
  final assessmentId = _string(assessment['id']);
  final steps = <LessonStep>[
    LessonStep(
      id: '${assessmentId}_step_01',
      stepNumber: 1,
      type: LessonStepType.concept,
      title: 'Baholaş maqsadi',
      content:
          '${_string(assessment['description'])} Barça savollarga javob bering; kamida ${_int(assessment['requiredScore'], 80)}% töğri javob kerak.',
    ),
    for (final (index, question) in questions.indexed)
      LessonStep(
        id: '${assessmentId}_step_${(index + 2).toString().padLeft(2, '0')}',
        stepNumber: index + 2,
        type: LessonStepType.interactiveQuestion,
        title: 'Amaliy baholaş',
        content:
            'Vaziyatni öqing, eng xavfsiz va töğri amalni tanlang. Xato javob izohini öqib, qayta urinişingiz mumkin.',
        interactiveQuestion: question,
      ),
    LessonStep(
      id: '${assessmentId}_step_${(questions.length + 2).toString().padLeft(2, '0')}',
      stepNumber: questions.length + 2,
      type: LessonStepType.concept,
      title: 'Baholaş yakuni',
      content:
          'Natijani körib çiqing. Ötiş çegarasiga yetmasangiz, darslarni takrorlab, baholaşni qayta topşiring.',
    ),
  ];
  final lessonId = finalAssessment
      ? 'lesson_computer_11_01'
      : _checkpointLessonId(moduleIndex);
  return Lesson(
    id: lessonId,
    courseId: computerLiteracyCourseId,
    skillId: skillId,
    moduleId: finalAssessment ? 'computer_m10' : _string(module['id']),
    prerequisites: const [],
    title: _string(assessment['title']),
    titleRu: assessment['titleRu'] as String?,
    estimatedMinutes: _int(assessment['estimatedMinutes'], 10),
    summary: _string(assessment['description']),
    summaryRu: assessment['descriptionRu'] as String?,
    translationSource: assessment['translationSource'] as String?,
    steps: steps,
    reinforcementExercise: questions.first,
  );
}

Lesson _computerLesson(
  Map<String, dynamic> authored,
  int moduleIndex,
  Map<String, dynamic> module,
) {
  final skillId = _moduleSkillId(moduleIndex);
  final quiz = (authored['quiz'] as List)
      .whereType<Map>()
      .map(
        (question) => _question(Map<String, dynamic>.from(question), skillId),
      )
      .toList(growable: false);
  final lessonId = _string(authored['id']);
  final demonstrations = (authored['demonstration'] as List)
      .whereType<Map>()
      .map((item) => Map<String, dynamic>.from(item))
      .map(
        (item) =>
            '${item['action']}: ${item['detail']} · ${item['en']} · ${item['ru']}',
      )
      .toList(growable: false);
  final terms = (authored['terms'] as List)
      .whereType<Map>()
      .map((item) => Map<String, dynamic>.from(item))
      .map(
        (item) =>
            '${item['term']}: ${item['meaning']} · EN: ${item['en']} · RU: ${item['ru']}',
      )
      .toList(growable: false);
  final explanation = _strings(authored['explanation']);
  final examples = _strings(authored['examples']);
  final objectives = _strings(authored['objectives']);
  final summary = _strings(authored['summary']);
  final mistakes = _strings(authored['commonMistakes']);
  final assignment = Map<String, dynamic>.from(authored['assignment'] as Map);
  final visual = Map<String, dynamic>.from(authored['visual'] as Map);
  final activity = Map<String, dynamic>.from(authored['activity'] as Map);
  final steps = <LessonStep>[
    LessonStep(
      id: '${lessonId}_step_01',
      stepNumber: 1,
      type: LessonStepType.concept,
      title: 'Kiriş va maqsad',
      content: _string(authored['introduction']),
      highlightNotes: objectives,
    ),
    for (final (index, paragraph) in explanation.indexed)
      LessonStep(
        id: '${lessonId}_step_${(index + 2).toString().padLeft(2, '0')}',
        stepNumber: index + 2,
        type: LessonStepType.concept,
        title: 'Asosiy tuşunça ${index + 1}',
        content: paragraph,
      ),
    LessonStep(
      id: '${lessonId}_terms',
      stepNumber: explanation.length + 2,
      type: LessonStepType.concept,
      title: 'Muhim atamalar',
      content: 'Yangi atamani kundalik vazifadagi misol bilan boğlang.',
      highlightNotes: terms,
    ),
    LessonStep(
      id: '${lessonId}_demo',
      stepNumber: explanation.length + 3,
      type: LessonStepType.visualExample,
      title: 'Birga bajaramiz',
      content:
          'Qadamlarni asta bajaring. Windows yorliqlari til sozlamasiga qarab özgaradi.',
      highlightNotes: demonstrations,
    ),
    LessonStep(
      id: '${lessonId}_visual',
      stepNumber: explanation.length + 4,
      type: LessonStepType.visualExample,
      title: _string(visual['title']),
      content: _string(visual['caption']),
      computerVisual: ComputerLessonVisual(
        kind: _string(visual['kind']),
        title: _string(visual['title']),
        labels: _strings(visual['labels']),
        caption: _string(visual['caption']),
        altText: _string(visual['altText']),
      ),
    ),
    LessonStep(
      id: '${lessonId}_activity',
      stepNumber: explanation.length + 5,
      type: LessonStepType.visualExample,
      title: 'Amaliy simulyatsiya',
      content: _string(activity['goal']),
      computerActivity: ComputerLessonActivity(
        kind: _string(activity['kind']),
        goal: _string(activity['goal']),
        instructions: _strings(activity['instructions']),
        task: _string(activity['task']),
      ),
    ),
    for (final (index, question) in quiz.indexed)
      LessonStep(
        id: '${lessonId}_quiz_${index + 1}',
        stepNumber: explanation.length + 6 + index,
        type: LessonStepType.interactiveQuestion,
        title: 'Bilimingizni tekşiring',
        content:
            'Javobni tanlang. Notöğri javobdan keyin izohni öqib, qayta urinib köring.',
        interactiveQuestion: question,
      ),
    LessonStep(
      id: '${lessonId}_assignment',
      stepNumber: explanation.length + 6 + quiz.length,
      type: LessonStepType.visualExample,
      title: 'Amaliy topşiriq',
      content: _strings(assignment['instructions']).join('\n'),
      highlightNotes: _strings(assignment['criteria']),
    ),
    LessonStep(
      id: '${lessonId}_summary',
      stepNumber: explanation.length + 7 + quiz.length,
      type: LessonStepType.concept,
      title: 'Xulosa va keyingi qadam',
      content: [
        ...summary,
        ...mistakes,
        _string(authored['reminder']),
      ].join('\n'),
      highlightNotes: examples,
    ),
  ];
  return Lesson(
    id: lessonId,
    courseId: computerLiteracyCourseId,
    skillId: skillId,
    moduleId: _string(module['id']),
    prerequisites: _strings(authored['prerequisites']),
    title: _string(authored['title']),
    titleRu: authored['titleRu'] as String?,
    estimatedMinutes: _int(authored['estimatedMinutes'], 10),
    summary: _string(authored['description']),
    summaryRu: authored['descriptionRu'] as String?,
    translationSource: authored['translationSource'] as String?,
    steps: steps,
    reinforcementExercise: quiz.first,
  );
}

final List<LearningPathNode> computerLiteracyRoadmapNodes =
    _buildComputerLiteracyRoadmap();

List<LearningPathNode> _buildComputerLiteracyRoadmap() {
  final nodes = <LearningPathNode>[];
  String? previousNodeId;
  var order = 10.0;
  for (final (moduleIndex, module) in _modules.indexed) {
    for (final (lessonIndex, lesson) in _lessonsFor(module).indexed) {
      final id = _nodeId(moduleIndex, lessonIndex + 1);
      nodes.add(
        LearningPathNode(
          id: id,
          courseId: computerLiteracyCourseId,
          skillId: _moduleSkillId(moduleIndex),
          moduleId: _string(module['id']),
          moduleTitle: _string(module['title']),
          title: _string(lesson['title']),
          description: _string(lesson['description']),
          canDoObjective: _strings(lesson['objectives']).join(' '),
          prerequisites: previousNodeId == null ? const [] : [previousNodeId],
          requiredScore: 80,
          status: NodeStatus.locked,
          isReinforcement: false,
          targetLessonId: _string(lesson['id']),
          estimatedMinutes: _int(lesson['estimatedMinutes'], 10),
          order: order,
        ),
      );
      previousNodeId = id;
      order += 10;
    }
    final assessment = Map<String, dynamic>.from(module['assessment'] as Map);
    final checkpointId = _checkpointNodeId(moduleIndex);
    nodes.add(
      LearningPathNode(
        id: checkpointId,
        courseId: computerLiteracyCourseId,
        skillId: _moduleSkillId(moduleIndex),
        moduleId: _string(module['id']),
        moduleTitle: _string(module['title']),
        nodeKind: LearningNodeKind.unitCheckpoint,
        isCheckpoint: true,
        title: _string(assessment['title']),
        description: _string(assessment['description']),
        canDoObjective:
            'Modul könikmalarini baholaşda kamida ${_int(assessment['requiredScore'], 80)}% töplaydi.',
        prerequisites: previousNodeId == null ? const [] : [previousNodeId],
        requiredScore: _int(assessment['requiredScore'], 80),
        status: NodeStatus.locked,
        isReinforcement: false,
        targetLessonId: _checkpointLessonId(moduleIndex),
        estimatedMinutes: _int(assessment['estimatedMinutes'], 8),
        order: order,
      ),
    );
    previousNodeId = checkpointId;
    order += 10;
  }
  final finalAssessment = Map<String, dynamic>.from(
    _document['finalAssessment'] as Map,
  );
  nodes.add(
    LearningPathNode(
      id: 'node_computer_final_assessment',
      courseId: computerLiteracyCourseId,
      skillId: _moduleSkillId(10),
      moduleId: 'computer_m10',
      moduleTitle: 'Yakuniy baholaş',
      nodeKind: LearningNodeKind.levelAssessment,
      isCheckpoint: true,
      title: _string(finalAssessment['title']),
      description: _string(finalAssessment['description']),
      canDoObjective:
          'Kurs böyiça yakuniy baholaşda kamida ${_int(finalAssessment['requiredScore'], 80)}% töplaydi.',
      prerequisites: previousNodeId == null ? const [] : [previousNodeId],
      requiredScore: _int(finalAssessment['requiredScore'], 80),
      status: NodeStatus.locked,
      isReinforcement: false,
      targetLessonId: 'lesson_computer_11_01',
      estimatedMinutes: _int(finalAssessment['estimatedMinutes'], 15),
      order: order,
    ),
  );
  return nodes;
}
