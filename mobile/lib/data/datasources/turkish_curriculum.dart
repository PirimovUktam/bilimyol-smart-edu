import 'dart:convert';

import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/learning_path_node.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/lesson_media.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill.dart';
import 'turkish_curriculum.g.dart';

const String turkishCourseId = 'course_turkish_01';

final Map<String, dynamic> _document = Map<String, dynamic>.from(
  normalizeUzbekJson(
    jsonDecode(turkishCurriculumJson) as Map,
    courseId: turkishCourseId,
  ) as Map,
);
final Map<String, dynamic> _course = Map<String, dynamic>.from(
  _document['course'] as Map,
);

int _int(Object? value, [int fallback = 0]) =>
    value is num ? value.toInt() : fallback;

double _double(Object? value, [double fallback = 0]) =>
    value is num ? value.toDouble() : fallback;

String _string(Object? value, [String fallback = '']) =>
    value is String ? value : fallback;

String? _optString(Object? value) {
  if (value is! String) return null;
  final trimmed = value.trim();
  return trimmed.isEmpty ? null : trimmed;
}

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

QuestionMode _questionMode(Object? raw) {
  switch (_string(raw)) {
    case 'text_input':
      return QuestionMode.textInput;
    case 'fill_blank':
      return QuestionMode.fillBlank;
    case 'word_match':
      return QuestionMode.wordMatch;
    case 'sentence_order':
      return QuestionMode.sentenceOrder;
    case 'error_correction':
      return QuestionMode.errorCorrection;
    case 'conversation_completion':
      return QuestionMode.conversationCompletion;
    case 'speaking_prompt':
      return QuestionMode.speakingPrompt;
    case 'writing_prompt':
      return QuestionMode.writingPrompt;
    case 'multiple_choice':
    default:
      return QuestionMode.multipleChoice;
  }
}

LessonStepType _stepType(Object? raw) {
  switch (_string(raw)) {
    case 'formula':
      return LessonStepType.formula;
    case 'visual_example':
      return LessonStepType.visualExample;
    case 'audio_simulation':
      return LessonStepType.audioSimulation;
    case 'flashcard':
      return LessonStepType.flashcard;
    case 'interactive_question':
      return LessonStepType.interactiveQuestion;
    case 'concept':
    default:
      return LessonStepType.concept;
  }
}

Question _parseQuestion(Map<String, dynamic> raw, {bool isPlacement = false}) {
  final feedback = <String, LocalizedFeedback>{};
  final rawFeedback = raw['mistakeFeedbackByOption'];
  if (rawFeedback is Map) {
    rawFeedback.forEach((key, value) {
      if (key is String && value is Map) {
        feedback[key] = LocalizedFeedback.fromJson(
          Map<String, dynamic>.from(value),
        );
      }
    });
  }

  final matchPairs = (raw['matchPairs'] as List? ?? const [])
      .whereType<Map>()
      .map((e) => WordMatchPair.fromJson(Map<String, dynamic>.from(e)))
      .toList(growable: false);

  final rubricCriteria = (raw['rubricCriteria'] as List? ?? const [])
      .whereType<Map>()
      .map((e) => RubricCriterion.fromJson(Map<String, dynamic>.from(e)))
      .toList(growable: false);

  return Question(
    id: _string(raw['id']),
    courseId: _string(raw['courseId'], turkishCourseId),
    skillId: _string(raw['skillId'], 'skill_tr_speaking'),
    skillDomain: _optString(raw['skillDomain']),
    cefrLevel: _optString(raw['cefrLevel']),
    topic: _optString(raw['topic']),
    evaluationMode: _string(raw['evaluationMode'], 'deterministic'),
    text: _string(raw['text']),
    textRu: _optString(raw['textRu']),
    contextSnippet: _optString(raw['contextSnippet']),
    mode: _questionMode(raw['questionType']),
    options: _strings(raw['options']),
    correctIndex: _int(raw['correctIndex'], 0),
    acceptedAnswers: _strings(raw['acceptedAnswers']),
    blankTemplate: _optString(raw['blankTemplate']),
    sentenceWithError: _optString(raw['sentenceWithError']),
    dialogueContext: _strings(raw['dialogueContext']),
    matchPairs: matchPairs,
    orderedTokens: _strings(raw['orderedTokens']),
    sampleResponse: _optString(raw['sampleResponse']),
    minWords: raw['minWords'] is num ? (raw['minWords'] as num).toInt() : null,
    points: raw['points'] is num ? (raw['points'] as num).toDouble() : null,
    rubricCriteria: rubricCriteria,
    selfAssessmentNoticeUz: _optString(raw['selfAssessmentNoticeUz']),
    selfAssessmentNoticeRu: _optString(raw['selfAssessmentNoticeRu']),
    mistakeFeedbackByOption: feedback,
    media: LessonMedia.tryParse(raw['media']),
    difficulty: _difficulty(raw['difficulty']),
    explanation: _string(raw['explanation']),
    explanationRu: _optString(raw['explanationRu']),
    wrongFeedback: _optString(raw['wrongFeedback']),
    wrongFeedbackRu: _optString(raw['wrongFeedbackRu']),
    isPlacement: isPlacement || raw['isPlacement'] == true,
  );
}

LessonFlashcard _parseFlashcard(Map<String, dynamic> raw) => LessonFlashcard(
  id: _string(raw['id']),
  front: _string(raw['front']),
  backUz: _string(raw['backUz']),
  backRu: _string(raw['backRu']),
  partOfSpeech: _optString(raw['partOfSpeech']),
  ipa: _optString(raw['ipa']),
  cefrLevel: _optString(raw['cefrLevel']),
  example: _string(raw['example']),
  exampleUz: _string(raw['exampleUz']),
  exampleRu: _string(raw['exampleRu']),
  audioSrc: _optString(raw['audioSrc']),
  imageSrc: _optString(raw['imageSrc']),
  alt: _optString(raw['alt']),
  altRu: _optString(raw['altRu']),
);

List<TurkishCarouselSlide>? _parseCarousel(Object? raw) {
  if (raw is! List || raw.isEmpty) return null;
  final slides = raw
      .whereType<Map>()
      .map((item) {
        final m = Map<String, dynamic>.from(item);
        return TurkishCarouselSlide(
          kind: _string(m['kind'], 'vocab'),
          badgeUz: _string(m['badgeUz']),
          badgeRu: _string(m['badgeRu']),
          title: _string(m['title']),
          titleRu: _optString(m['titleRu']),
          turkishText: _string(m['turkishText']),
          pronunciation: _optString(m['pronunciation']),
          uzExplanation: _string(m['uzExplanation']),
          ruExplanation: _string(m['ruExplanation']),
          wrongUzbekTransfer: _optString(m['wrongUzbekTransfer']),
          naturalTurkish: _optString(m['naturalTurkish']),
        );
      })
      .toList(growable: false);
  return slides.isEmpty ? null : slides;
}

TurkishGrammarLab? _parseGrammarLab(Object? raw) {
  if (raw is! Map) return null;
  final m = Map<String, dynamic>.from(raw);
  final chain = (m['chain'] as List? ?? const [])
      .whereType<Map>()
      .map((entry) {
        final c = Map<String, dynamic>.from(entry);
        return TurkishGrammarChainStep(
          suffix: _string(c['suffix']),
          surfaceForm: _string(c['surfaceForm']),
          triggerVowel: _string(c['triggerVowel']),
          ruleNoteUz: _string(c['ruleNoteUz']),
          ruleNoteRu: _string(c['ruleNoteRu']),
          meaningUz: _string(c['meaningUz']),
          meaningRu: _string(c['meaningRu']),
        );
      })
      .toList(growable: false);
  if (chain.isEmpty) return null;
  return TurkishGrammarLab(
    title: _string(m['title']),
    titleRu: _optString(m['titleRu']),
    root: _string(m['root']),
    rootMeaningUz: _string(m['rootMeaningUz']),
    rootMeaningRu: _string(m['rootMeaningRu']),
    harmonyType: _string(m['harmonyType'], '2-way'),
    chain: chain,
    challengePromptUz: _string(m['challengePromptUz']),
    challengePromptRu: _string(m['challengePromptRu']),
    challengeStem: _string(m['challengeStem']),
    challengeOptions: _strings(m['challengeOptions']),
    correctOptionIndex: _int(m['correctOptionIndex'], 0),
    explanationUz: _string(m['explanationUz']),
    explanationRu: _string(m['explanationRu']),
  );
}

TurkishSpeakingActivity? _parseSpeaking(Object? raw) {
  if (raw is! Map) return null;
  final m = Map<String, dynamic>.from(raw);
  if (_string(m['roleplayPromptTr']).isEmpty) return null;
  return TurkishSpeakingActivity(
    scenario: _string(m['scenario']),
    scenarioRu: _optString(m['scenarioRu']),
    targetPhrase: _string(m['targetPhrase']),
    pronunciationGuide: _string(m['pronunciationGuide']),
    meaningUz: _string(m['meaningUz']),
    meaningRu: _string(m['meaningRu']),
    audioSrc: _optString(m['audioSrc']),
    slowAudioSrc: _optString(m['slowAudioSrc']),
    roleplayPromptTr: _string(m['roleplayPromptTr']),
    roleplayPromptUz: _string(m['roleplayPromptUz']),
    roleplayPromptRu: _string(m['roleplayPromptRu']),
    modelReplies: _strings(m['modelReplies']),
    tipsUz: _strings(m['tipsUz']),
    tipsRu: _strings(m['tipsRu']),
  );
}

TurkishVocabBank? _parseVocabBank(Object? raw) {
  if (raw is! Map) return null;
  final m = Map<String, dynamic>.from(raw);
  final rawItems = m['items'];
  if (rawItems is! List || rawItems.isEmpty) return null;
  final items = rawItems
      .whereType<Map>()
      .map((entry) {
        final item = Map<String, dynamic>.from(entry);
        return TurkishVocabBankItem(
          id: _string(item['id']),
          lemma: _string(item['lemma']),
          pos: _string(item['pos']),
          uz: _string(item['uz']),
          ru: _string(item['ru']),
          exampleTr: _string(item['exampleTr'] ?? item['example_tr']),
          exampleUz: _string(item['exampleUz'] ?? item['example_uz']),
          exampleRu: _string(item['exampleRu'] ?? item['example_ru']),
          topic: _string(item['topic']),
          cefrLevel: _string(item['cefrLevel'] ?? item['cefr_level']),
        );
      })
      .where((e) => e.lemma.isNotEmpty)
      .toList(growable: false);
  if (items.isEmpty) return null;
  return TurkishVocabBank(
    audioSrc: _optString(m['audioSrc'] ?? m['audio_src']),
    items: items,
  );
}

LessonStep _parseStep(Map<String, dynamic> raw) {
  final rawCards = raw['flashcards'];
  final cards = rawCards is List && rawCards.isNotEmpty
      ? rawCards
            .whereType<Map>()
            .map((c) => _parseFlashcard(Map<String, dynamic>.from(c)))
            .toList(growable: false)
      : null;
  final rawInteractive = raw['interactiveQuestion'];
  final interactiveQuestion = rawInteractive is Map
      ? _parseQuestion(Map<String, dynamic>.from(rawInteractive))
      : null;

  final notes = _strings(raw['highlightNotes']);
  final notesRu = _strings(raw['highlightNotesRu']);

  return LessonStep(
    id: _string(raw['id']),
    stepNumber: _int(raw['stepNumber'], 1),
    type: _stepType(raw['type']),
    title: _string(raw['title']),
    titleRu: _optString(raw['titleRu']),
    subtitle: _optString(raw['subtitle']),
    subtitleRu: _optString(raw['subtitleRu']),
    content: _string(raw['content']),
    contentRu: _optString(raw['contentRu']),
    highlightNotes: notes.isEmpty ? null : notes,
    highlightNotesRu: notesRu.isEmpty ? null : notesRu,
    masteryCheckpoint: _optString(raw['masteryCheckpoint']),
    media: LessonMedia.tryParse(raw['media']),
    flashcards: cards,
    interactiveQuestion: interactiveQuestion,
    turkishCarousel: _parseCarousel(raw['turkishCarousel']),
    turkishGrammarLab: _parseGrammarLab(raw['turkishGrammarLab']),
    turkishSpeaking: _parseSpeaking(raw['turkishSpeaking']),
    turkishVocabBank: _parseVocabBank(raw['turkishVocabBank']),
  );
}

Lesson _parseLesson(Map<String, dynamic> raw) {
  final steps = (raw['steps'] as List? ?? const [])
      .whereType<Map>()
      .map((s) => _parseStep(Map<String, dynamic>.from(s)))
      .toList(growable: false);
  final reinf = _parseQuestion(
    Map<String, dynamic>.from(raw['reinforcementExercise'] as Map),
  );
  final turkishContent = raw['turkishContent'] is Map
      ? Map<String, dynamic>.from(raw['turkishContent'] as Map)
      : null;
  final id = _string(raw['id']);
  return Lesson(
    id: id,
    courseId: _string(raw['courseId'], turkishCourseId),
    skillId: _string(raw['skillId'], 'skill_tr_speaking'),
    skillDomain: _optString(raw['skillDomain']),
    cefrLevel: _optString(raw['cefrLevel']),
    moduleId: _optString(raw['moduleId']),
    canDoObjective: _optString(raw['canDoObjective']),
    canDoObjectiveRu: _optString(raw['canDoObjectiveRu']),
    prerequisites: _strings(raw['prerequisites']),
    title: _string(raw['title']),
    titleRu: _optString(raw['titleRu']),
    estimatedMinutes: _int(raw['estimatedMinutes'], 11),
    summary: _string(raw['summary']),
    summaryRu: _optString(raw['summaryRu']),
    officialCefrDisclaimerUz: _optString(raw['officialCefrDisclaimerUz']),
    officialCefrDisclaimerRu: _optString(raw['officialCefrDisclaimerRu']),
    translationSource: _optString(raw['translationSource']),
    turkishEditorial: TurkishEditorialStatus.tryParse(
      turkishContent?['editorial'],
    ),
    isTysMockExam: turkishContent?['tysExam'] != null,
    steps: steps,
    reinforcementExercise: reinf,
    requiresMastery: false,
  );
}

final List<Skill> turkishSkills = (_document['skills'] as List)
    .whereType<Map>()
    .map((item) {
      final m = Map<String, dynamic>.from(item);
      return Skill(
        id: _string(m['id']),
        courseId: turkishCourseId,
        name: _string(m['name']),
        code: _string(m['code']),
        description: _string(m['description']),
        order: _int(m['order'], 1),
        iconName: _string(m['iconName'], 'translate'),
      );
    })
    .toList(growable: false);

final Map<String, Lesson> turkishLessons = {
  for (final item in (_document['lessons'] as List).whereType<Map>())
    _string(item['id']): _parseLesson(Map<String, dynamic>.from(item)),
};

final List<String> turkishLessonIds = turkishLessons.keys.toList(
  growable: false,
);

final List<String> turkishTeachingLessonIds = turkishLessons.keys
    .where((id) => !id.endsWith('_99') && !id.contains('tys_mock'))
    .toList(growable: false);

final Course turkishCourse = Course(
  id: turkishCourseId,
  title: _string(_course['title'], 'Turk tili'),
  titleRu: _optString(_course['titleRu']) ?? 'Турецкий язык',
  subject: SubjectType.turkish,
  description: _string(_course['description']),
  descriptionRu: _optString(_course['descriptionRu']),
  iconName: _string(_course['iconName'], 'languages'),
  primaryColorHex: _string(_course['primaryColor'], '#E11D48'),
  secondaryColorHex: _string(_course['secondaryColor'], '#0284C7'),
  skills: turkishSkills.map((s) => s.id).toList(growable: false),
  lessons: turkishLessonIds,
  starterLessonId: _string(_course['starterLessonId'], 'lesson_tr_a1_01'),
  foundationLessonIds: _strings(_course['foundationLessonIds']),
  totalStudentsEstimate: 0,
);

final List<LearningPathNode> turkishRoadmapNodes = (_document['roadmap'] as List)
    .whereType<Map>()
    .map((item) {
      final m = Map<String, dynamic>.from(item);
      final targetLessonId = _optString(m['targetLessonId']);
      final isCheckpoint =
          targetLessonId != null &&
          (targetLessonId.endsWith('_99') || targetLessonId.contains('tys_mock'));
      return LearningPathNode(
        id: _string(m['id']),
        courseId: turkishCourseId,
        skillId: _string(m['skillId'], 'skill_tr_speaking'),
        skillDomain: _optString(m['skillDomain']),
        cefrLevel: _optString(m['cefrLevel']),
        moduleId: _optString(m['moduleId']),
        moduleTitle: _optString(m['moduleTitle']),
        moduleTitleRu: _optString(m['moduleTitleRu']),
        canDoObjective: _optString(m['canDoObjective']),
        nodeKind: isCheckpoint
            ? LearningNodeKind.levelAssessment
            : LearningNodeKind.lesson,
        isCheckpoint: isCheckpoint,
        hasRichExercise: true,
        title: _string(m['title']),
        titleRu: _optString(m['titleRu']),
        description: _string(m['description']),
        descriptionRu: _optString(m['descriptionRu']),
        prerequisites: _strings(m['prerequisites']),
        requiredScore: _int(m['requiredScore'], 80),
        status: _string(m['status']) == 'available'
            ? NodeStatus.available
            : NodeStatus.locked,
        isReinforcement: m['isReinforcement'] == true,
        targetLessonId: targetLessonId,
        estimatedMinutes: _int(m['estimatedMinutes'], 11),
        order: _double(m['order'], 1),
      );
    })
    .toList(growable: false);

final List<Question> turkishPlacementQuestions =
    (_document['placementQuestions'] as List)
        .whereType<Map>()
        .map(
          (item) => _parseQuestion(
            Map<String, dynamic>.from(item),
            isPlacement: true,
          ),
        )
        .toList(growable: false);

final List<LessonFlashcard> turkishAllFlashcards =
    (_document['flashcards'] as List)
        .whereType<Map>()
        .map((entry) => _parseFlashcard(Map<String, dynamic>.from(entry['card'] as Map)))
        .toList(growable: false);

final Map<String, String> turkishCardLessonIdMap = {
  for (final entry in (_document['flashcards'] as List).whereType<Map>())
    _string((entry['card'] as Map)['id']): _string(entry['lessonId']),
};
