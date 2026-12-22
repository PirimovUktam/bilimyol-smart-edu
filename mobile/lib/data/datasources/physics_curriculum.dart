import 'dart:convert';

import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/learning_path_node.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill.dart';
import 'physics_curriculum.g.dart';

const String physicsCourseId = 'course_physics_01';

final Map<String, dynamic> _document = Map<String, dynamic>.from(
  normalizeUzbekJson(
    jsonDecode(physicsCurriculumJson) as Map,
    courseId: physicsCourseId,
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

String _moduleNum(int moduleIndex) =>
    (moduleIndex + 1).toString().padLeft(2, '0');

String _moduleSkillId(int moduleIndex) => 'skill_phys_${_moduleNum(moduleIndex)}';

String _nodeId(int moduleIndex, int lessonNumber) =>
    'node_phys_${_moduleNum(moduleIndex)}_${lessonNumber.toString().padLeft(2, '0')}';

String _checkpointNodeId(int moduleIndex) =>
    'node_phys_${_moduleNum(moduleIndex)}_checkpoint';

String _checkpointLessonId(int moduleIndex) =>
    'lesson_phys_${_moduleNum(moduleIndex)}_99';

int _int(Object? value, [int fallback = 0]) =>
    value is num ? value.toInt() : fallback;

String _string(Object? value, [String fallback = '']) =>
    value is String ? value : fallback;

List<String> _strings(Object? value) => value is List
    ? value.whereType<String>().toList(growable: false)
    : const [];

QuestionDifficulty _difficulty(Object? raw) {
  switch (_string(raw)) {
    case 'hard':
      return QuestionDifficulty.hard;
    case 'medium':
      return QuestionDifficulty.medium;
    case 'easy':
    default:
      return QuestionDifficulty.easy;
  }
}

String _tierLabelUz(Object? raw) {
  switch (_string(raw)) {
    case 'beginner':
      return 'Boşlanğiç';
    case 'intermediate':
      return 'Örta';
    case 'advanced':
      return 'Yuqori';
    case 'national_certificate':
      return 'Milliy sertifikat';
    case 'aplus_challenge':
      return 'A+ Challenge';
    default:
      return 'Milliy sertifikat';
  }
}

Question _question(
  Map<String, dynamic> raw,
  String fallbackSkillId, {
  String? fallbackSkillDomain,
  String? topic,
  bool isPlacement = false,
}) {
  final options = _strings(raw['options']);
  final explanations = _strings(raw['explanations']);
  final explanationsRu = _strings(raw['explanationsRu']);
  final correctIndex = _int(raw['correctIndex'], 0);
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
      : '';
  final skillId = _string(raw['skillId']).isNotEmpty
      ? _string(raw['skillId'])
      : fallbackSkillId;
  final rawDomain = _string(raw['skillDomain']);
  final skillDomain = rawDomain.isNotEmpty ? rawDomain : fallbackSkillDomain;
  final tier = _string(raw['tier']);
  return Question(
    id: _string(raw['id']),
    courseId: physicsCourseId,
    skillId: skillId,
    skillDomain: skillDomain,
    physicsTier: tier.isEmpty ? null : tier,
    topic: topic,
    text: _string(raw['prompt']),
    textRu: raw['promptRu'] as String?,
    options: options,
    correctIndex: correctIndex,
    difficulty: _difficulty(raw['difficulty']),
    explanation: explanation,
    explanationRu: correctIndex >= 0 && correctIndex < explanationsRu.length
        ? explanationsRu[correctIndex]
        : null,
    mistakeFeedbackByOption: feedback,
    isPlacement: isPlacement,
  );
}

final List<String> physicsTeachingLessonIds = _modules
    .expand(
      (module) => _lessonsFor(module).map((lesson) => _string(lesson['id'])),
    )
    .toList(growable: false);

final List<String> physicsLessonIds = [
  for (final (index, module) in _modules.indexed) ...[
    ..._lessonsFor(module).map((lesson) => _string(lesson['id'])),
    _checkpointLessonId(index),
  ],
  'lesson_phys_09_01',
];

final Course physicsCourse = Course(
  id: physicsCourseId,
  title: _string(_course['title'], 'Fizika'),
  titleRu: _course['titleRu'] as String?,
  subject: SubjectType.physics,
  description: _string(_course['description']),
  descriptionRu: _course['descriptionRu'] as String?,
  iconName: _string(_course['iconName'], 'science'),
  primaryColorHex: _string(_course['primaryColor'], '#7C3AED'),
  secondaryColorHex: _string(_course['secondaryColor'], '#4F46E5'),
  skills: List.generate(_modules.length, _moduleSkillId),
  lessons: physicsLessonIds,
  starterLessonId: _string(_course['starterLessonId'], 'lesson_phys_01_01'),
  foundationLessonIds: _strings(_course['foundationLessonIds']),
  totalStudentsEstimate: 0,
);

final List<Skill> physicsSkills = [
  for (final (index, module) in _modules.indexed)
    Skill(
      id: _moduleSkillId(index),
      courseId: physicsCourseId,
      name: _string(module['title']),
      code: 'PHYS-${_moduleNum(index)}',
      description: _string(module['description']),
      order: index + 1,
      iconName: 'science',
    ),
];

final List<Question> physicsPlacementQuestions =
    (_document['placementQuestions'] as List)
        .whereType<Map>()
        .map(
          (item) => _question(
            Map<String, dynamic>.from(item),
            'skill_phys_01',
            topic: 'placement',
            isPlacement: true,
          ),
        )
        .toList(growable: false);

final Map<String, Lesson> physicsLessons = {
  for (final (moduleIndex, module) in _modules.indexed)
    for (final lesson in _lessonsFor(module))
      _string(lesson['id']): _physicsLesson(lesson, moduleIndex, module),
  for (final (moduleIndex, module) in _modules.indexed)
    _checkpointLessonId(moduleIndex): _assessmentLesson(
      Map<String, dynamic>.from(module['assessment'] as Map),
      moduleIndex,
      module,
    ),
  'lesson_phys_09_01': _assessmentLesson(
    Map<String, dynamic>.from(_document['finalAssessment'] as Map),
    _modules.length - 1,
    _modules.last,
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
  final assessmentId = _string(assessment['id']);
  final fallbackDomain = finalAssessment ? null : _string(module['id']);
  final questions = (assessment['questions'] as List)
      .whereType<Map>()
      .map(
        (question) => _question(
          Map<String, dynamic>.from(question),
          skillId,
          fallbackSkillDomain: fallbackDomain,
          topic: assessmentId,
        ),
      )
      .toList(growable: false);
  final steps = <LessonStep>[
    LessonStep(
      id: '${assessmentId}_step_01',
      stepNumber: 1,
      type: LessonStepType.concept,
      title: 'Sinov yöriqnomasi va Milliy sertifikat mezonlari',
      content:
          '${_string(assessment['description'])}\n\nStandart doimiylar: g = 10 m/s², c = 3·10⁸ m/s, R = 8,31 J/(mol·K). Ötiş çegarasi: kamida ${_int(assessment['requiredScore'], 80)}%.',
    ),
    for (final (index, question) in questions.indexed)
      LessonStep(
        id: '${assessmentId}_step_${(index + 2).toString().padLeft(2, '0')}',
        stepNumber: index + 2,
        type: LessonStepType.interactiveQuestion,
        title: '${index + 1}-savol',
        content: 'Şartni va SI ölçov birliklarini tekşirib javobni tanlang.',
        masteryCheckpoint: 'application',
        interactiveQuestion: question,
      ),
    LessonStep(
      id: '${assessmentId}_step_${(questions.length + 2).toString().padLeft(2, '0')}',
      stepNumber: questions.length + 2,
      type: LessonStepType.concept,
      title: 'Sinov yakuni va xatolar tahlili',
      content:
          'Barça yeçim izohlarini közdan keçiring. Agar natija 80% dan past bölsa, tegişli dars va virtual laboratoriyani qayta işlab sinovni qayta topşiring.',
    ),
  ];
  final lessonId = finalAssessment
      ? 'lesson_phys_09_01'
      : _checkpointLessonId(moduleIndex);
  return Lesson(
    id: lessonId,
    courseId: physicsCourseId,
    skillId: skillId,
    moduleId: finalAssessment ? 'phys_m08' : _string(module['id']),
    prerequisites: const [],
    title: _string(assessment['title']),
    titleRu: assessment['titleRu'] as String?,
    estimatedMinutes: _int(assessment['estimatedMinutes'], 12),
    summary: _string(assessment['description']),
    summaryRu: assessment['descriptionRu'] as String?,
    translationSource: assessment['translationSource'] as String?,
    steps: steps,
    reinforcementExercise: questions.first,
    requiresMastery: false,
  );
}

Lesson _physicsLesson(
  Map<String, dynamic> authored,
  int moduleIndex,
  Map<String, dynamic> module,
) {
  final skillId = _moduleSkillId(moduleIndex);
  final moduleId = _string(module['id']);
  final lessonId = _string(authored['id']);
  final rawQuiz = (authored['quiz'] as List)
      .whereType<Map>()
      .map(Map<String, dynamic>.from)
      .toList(growable: false);
  final quiz = rawQuiz
      .map(
        (item) => _question(
          item,
          skillId,
          fallbackSkillDomain: moduleId,
          topic: lessonId,
        ),
      )
      .toList(growable: false);
  final rawReinf = Map<String, dynamic>.from(authored['reinforcement'] as Map);
  final reinforcement = _question(
    rawReinf,
    skillId,
    fallbackSkillDomain: moduleId,
    topic: lessonId,
  );

  final priorKnowledge = _strings(authored['priorKnowledge']);
  final objectives = _strings(authored['objectives']);
  final explanation = _strings(authored['explanation']);
  final terms = (authored['terms'] as List)
      .whereType<Map>()
      .map(Map<String, dynamic>.from)
      .map((item) {
        final symbol = _string(item['symbol']);
        final siUnit = _string(item['siUnit']);
        final symPart = symbol.isNotEmpty ? ' ($symbol)' : '';
        final unitPart = siUnit.isNotEmpty ? ' [$siUnit]' : '';
        return '${item['term']}$symPart$unitPart: ${item['meaning']} · EN: ${item['en']} · RU: ${item['ru']}';
      })
      .toList(growable: false);

  final formulaRaw = Map<String, dynamic>.from(authored['formula'] as Map);
  final formulaData = LessonFormulaData(
    latex: _string(formulaRaw['latex']),
    description: _string(formulaRaw['description']),
    variables: (formulaRaw['variables'] as List)
        .whereType<Map>()
        .map(
          (v) => <String, String>{
            'symbol': _string(v['symbol']),
            'meaning': _string(v['meaning']),
          },
        )
        .toList(growable: false),
  );

  final workedText = (authored['workedExamples'] as List)
      .whereType<Map>()
      .map(Map<String, dynamic>.from)
      .map((we) {
        final solSteps = _strings(we['solutionSteps']);
        final numbered = [
          for (final (idx, s) in solSteps.indexed) '${idx + 1}) $s',
        ].join('\n');
        return '${_string(we['title'])}\n'
            'Şart: ${_string(we['problem'])}\n'
            'Berilgan: ${_string(we['given'])}\n'
            '$numbered\n'
            'Javob: ${_string(we['answer'])}';
      })
      .join('\n\n');

  final visualRaw = Map<String, dynamic>.from(authored['visual'] as Map);
  final physicsVisual = PhysicsLessonVisual(
    kind: _string(visualRaw['kind']),
    simKind: _string(visualRaw['simKind']),
    title: _string(visualRaw['title']),
    caption: _string(visualRaw['caption']),
    altText: _string(visualRaw['altText']),
    callouts: (visualRaw['callouts'] as List)
        .whereType<Map>()
        .map(
          (c) => PhysicsLessonCallout(
            symbol: _string(c['symbol']),
            label: _string(c['label']),
            valueHint: c['valueHint'] as String?,
          ),
        )
        .toList(growable: false),
  );

  final labRaw = Map<String, dynamic>.from(authored['lab'] as Map);
  final physicsLab = PhysicsLessonLab(
    simKind: _string(labRaw['simKind']),
    title: _string(labRaw['title']),
    goal: _string(labRaw['goal']),
    formulaLatex: _string(labRaw['formulaLatex']),
    predictionPrompt: _string(labRaw['predictionPrompt']),
    predictionOptions: _strings(labRaw['predictionOptions']),
    correctPredictionIndex: _int(labRaw['correctPredictionIndex'], 0),
    predictionExplanation: _string(labRaw['predictionExplanation']),
    instructions: _strings(labRaw['instructions']),
    conclusion: _string(labRaw['conclusion']),
    safetyLevel: _string(labRaw['safetyLevel'], 'safe_home'),
    safetyNote: _string(labRaw['safetyNote']),
  );

  final practical = Map<String, dynamic>.from(
    authored['practicalActivity'] as Map,
  );
  final flashcards = (authored['flashcards'] as List)
      .whereType<Map>()
      .map(
        (card) => LessonFlashcard(
          id: _string(card['id']),
          front: _string(card['front']),
          backUz: _string(card['backUz']),
          backRu: _string(card['backRu']),
          example: _string(card['example']),
          exampleUz: _string(card['exampleUz']),
          exampleRu: _string(card['exampleRu']),
        ),
      )
      .toList(growable: false);

  final steps = <LessonStep>[
    LessonStep(
      id: '${lessonId}_step_01',
      stepNumber: 1,
      type: LessonStepType.concept,
      title: '1. Fizik hodisa va dars maqsadi',
      subtitle: 'Tayanch bilimlar: ${priorKnowledge.join(' · ')}',
      content: _string(authored['phenomenon']),
      highlightNotes: objectives,
    ),
    LessonStep(
      id: '${lessonId}_step_02',
      stepNumber: 2,
      type: LessonStepType.visualExample,
      title: '2. Fizik model: ${physicsVisual.title}',
      content: physicsVisual.caption,
      physicsVisual: physicsVisual,
    ),
    LessonStep(
      id: '${lessonId}_step_03',
      stepNumber: 3,
      type: LessonStepType.concept,
      title: '3. Sodda va çuqur ilmiy tuşuntiriş',
      content: explanation.join('\n\n'),
    ),
    LessonStep(
      id: '${lessonId}_step_04',
      stepNumber: 4,
      type: LessonStepType.concept,
      title: '4. Qonunning kelib çiqişi, çegarasi va atamalar',
      content: _string(authored['lawOriginAndLimits']),
      highlightNotes: terms,
    ),
    LessonStep(
      id: '${lessonId}_step_05',
      stepNumber: 5,
      type: LessonStepType.formula,
      title: '5. Formulalar, kattaliklar va SI birliklari',
      content: formulaData.description,
      formulaData: formulaData,
    ),
    LessonStep(
      id: '${lessonId}_step_06',
      stepNumber: 6,
      type: LessonStepType.concept,
      title: '6. Bosqiçma-bosqiç yeçilgan masalalar',
      content: workedText,
    ),
    LessonStep(
      id: '${lessonId}_step_07',
      stepNumber: 7,
      type: LessonStepType.visualExample,
      title: '7. Virtual laboratoriya: ${physicsLab.title}',
      content: physicsLab.goal,
      physicsLab: physicsLab,
    ),
    LessonStep(
      id: '${lessonId}_step_08',
      stepNumber: 8,
      type: LessonStepType.concept,
      title: '8. Grafik tahlil va amaliy tadqiqot',
      content:
          '${_string(authored['graphAnalysis'])}\n\nAmaliy örganiş — ${_string(practical['title'])}: ${_string(practical['goal'])}',
      highlightNotes: [
        for (final rule in _strings(practical['safetyRules']))
          'Xavfsizlik: $rule',
        ..._strings(practical['steps']),
        'Kutilayotgan natija: ${_string(practical['expectedOutcome'])}',
      ],
    ),
    LessonStep(
      id: '${lessonId}_step_09',
      stepNumber: 9,
      type: LessonStepType.concept,
      title: '9. Tipik xatolar va notöğri tasavvurlar',
      content:
          'Masalalar yeçiş va Milliy sertifikat sinovlarida öquvçilar eng köp yöl qöyadigan xatolarni diqqat bilan körib çiqing:',
      highlightNotes: _strings(authored['commonMistakes']),
    ),
    LessonStep(
      id: '${lessonId}_step_10',
      stepNumber: 10,
      type: LessonStepType.interactiveQuestion,
      title:
          '10. Mustahkamlaş maşqlari — amaliy maşq (${_tierLabelUz(rawReinf['tier'])})',
      content:
          'Asosiy fizik qonun va SI birliklarini qöllab mustahkamlaş maşqini yeçing. Javobdan keyin töliq yeçim izohini tahlil qiling.',
      masteryCheckpoint: 'retrieval',
      interactiveQuestion: reinforcement,
    ),
    LessonStep(
      id: '${lessonId}_step_11',
      stepNumber: 11,
      type: LessonStepType.flashcard,
      title: '11. Flashcardlar — faol xotira maşqi',
      content:
          'Kartoçkalarni aylantirib asosiy fizik qonunlar, formulalar va birliklarni eslab qoling.',
      flashcards: flashcards,
    ),
    for (final (qIndex, question) in quiz.indexed)
      LessonStep(
        id: '${lessonId}_step_${(12 + qIndex).toString().padLeft(2, '0')}',
        stepNumber: 12 + qIndex,
        type: LessonStepType.interactiveQuestion,
        title:
            '${12 + qIndex}. Bilim tekşiruvi (${_tierLabelUz(rawQuiz[qIndex]['tier'])})',
        content:
            'Masalani SI birliklarida tahlil qilib töğri javobni belgilang. Har bir javobdan keyin fizik yeçim izohini körib çiqing.',
        masteryCheckpoint: qIndex >= 3 ? 'application' : 'retrieval',
        interactiveQuestion: question,
      ),
    LessonStep(
      id: '${lessonId}_step_17',
      stepNumber: 17,
      type: LessonStepType.concept,
      title: '17. Yakuniy xulosa va keyingi qadam',
      content:
          '${_strings(authored['summary']).join('\n\n')}\n\nKeyingi qadam: ${_string(authored['nextStepBridge'])}',
      highlightNotes: objectives,
    ),
  ];

  return Lesson(
    id: lessonId,
    courseId: physicsCourseId,
    skillId: skillId,
    moduleId: _string(module['id']),
    canDoObjective: objectives.join(' '),
    prerequisites: _strings(authored['prerequisites']),
    title: _string(authored['title']),
    titleRu: authored['titleRu'] as String?,
    estimatedMinutes: _int(authored['estimatedMinutes'], 15),
    summary: _string(authored['description']),
    summaryRu: authored['descriptionRu'] as String?,
    translationSource: authored['translationSource'] as String?,
    steps: steps,
    reinforcementExercise: reinforcement,
    requiresMastery: false,
  );
}

final List<LearningPathNode> physicsRoadmapNodes = _buildPhysicsRoadmap();

List<LearningPathNode> _buildPhysicsRoadmap() {
  final nodes = <LearningPathNode>[];
  String? previousNodeId;
  var order = 10.0;
  for (final (moduleIndex, module) in _modules.indexed) {
    for (final (lessonIndex, lesson) in _lessonsFor(module).indexed) {
      final id = _nodeId(moduleIndex, lessonIndex + 1);
      nodes.add(
        LearningPathNode(
          id: id,
          courseId: physicsCourseId,
          skillId: _moduleSkillId(moduleIndex),
          moduleId: _string(module['id']),
          moduleTitle: _string(module['title']),
          title: _string(lesson['title']),
          description: _string(lesson['description']),
          canDoObjective: _strings(lesson['objectives']).join(' '),
          prerequisites: previousNodeId == null ? const [] : [previousNodeId],
          requiredScore: 80,
          status: previousNodeId == null
              ? NodeStatus.available
              : NodeStatus.locked,
          isReinforcement: false,
          targetLessonId: _string(lesson['id']),
          estimatedMinutes: _int(lesson['estimatedMinutes'], 15),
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
        courseId: physicsCourseId,
        skillId: _moduleSkillId(moduleIndex),
        moduleId: _string(module['id']),
        moduleTitle: _string(module['title']),
        nodeKind: LearningNodeKind.unitCheckpoint,
        isCheckpoint: true,
        title: _string(assessment['title']),
        description: _string(assessment['description']),
        canDoObjective:
            'Modul böyiça fizik qonunlar va Milliy sertifikat masalalarida kamida ${_int(assessment['requiredScore'], 80)}% töplaydi.',
        prerequisites: previousNodeId == null ? const [] : [previousNodeId],
        requiredScore: _int(assessment['requiredScore'], 80),
        status: NodeStatus.locked,
        isReinforcement: false,
        targetLessonId: _checkpointLessonId(moduleIndex),
        estimatedMinutes: _int(assessment['estimatedMinutes'], 12),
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
      id: 'node_phys_final_assessment',
      courseId: physicsCourseId,
      skillId: _moduleSkillId(_modules.length - 1),
      moduleId: 'phys_m08',
      moduleTitle: 'Milliy Sertifikat A+ Mock',
      nodeKind: LearningNodeKind.levelAssessment,
      isCheckpoint: true,
      title: _string(finalAssessment['title']),
      description: _string(finalAssessment['description']),
      canDoObjective:
          'Fizika kursi böyiça Milliy sertifikat A+ yakuniy mock imtihonida kamida ${_int(finalAssessment['requiredScore'], 80)}% töplaydi.',
      prerequisites: previousNodeId == null ? const [] : [previousNodeId],
      requiredScore: _int(finalAssessment['requiredScore'], 80),
      status: NodeStatus.locked,
      isReinforcement: false,
      targetLessonId: 'lesson_phys_09_01',
      estimatedMinutes: _int(finalAssessment['estimatedMinutes'], 35),
      order: order,
    ),
  );
  return nodes;
}
