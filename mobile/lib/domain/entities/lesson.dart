import 'lesson_media.dart';
import 'question.dart';

enum LessonStepType {
  concept,
  formula,
  visualExample,
  audioSimulation,
  flashcard,
  interactiveQuestion,
}

class LessonFormulaData {
  final String latex;
  final String description;
  final List<Map<String, String>> variables;

  const LessonFormulaData({
    required this.latex,
    required this.description,
    required this.variables,
  });
}

class LessonVisualModelData {
  final String type; // 'function_graph' | 'audio_wave'
  final String? functionExpr;
  final List<Map<String, dynamic>>? points;
  final String? audioTranscript;
  final String? speakerName;

  const LessonVisualModelData({
    required this.type,
    this.functionExpr,
    this.points,
    this.audioTranscript,
    this.speakerName,
  });
}

class ComputerLessonVisual {
  final String kind;
  final String title;
  final List<String> labels;
  final String caption;
  final String altText;

  const ComputerLessonVisual({
    required this.kind,
    required this.title,
    required this.labels,
    required this.caption,
    this.altText = '',
  });
}

class ComputerLessonActivity {
  final String kind;
  final String goal;
  final List<String> instructions;
  final String task;

  const ComputerLessonActivity({
    required this.kind,
    required this.goal,
    required this.instructions,
    required this.task,
  });
}

class PhysicsLessonCallout {
  final String symbol;
  final String label;
  final String? valueHint;

  const PhysicsLessonCallout({
    required this.symbol,
    required this.label,
    this.valueHint,
  });
}

class PhysicsLessonVisual {
  final String kind;
  final String simKind;
  final String title;
  final String caption;
  final String altText;
  final List<PhysicsLessonCallout> callouts;

  const PhysicsLessonVisual({
    required this.kind,
    required this.simKind,
    required this.title,
    required this.caption,
    required this.altText,
    this.callouts = const [],
  });
}

class PhysicsLessonLab {
  final String simKind;
  final String title;
  final String goal;
  final String formulaLatex;
  final String predictionPrompt;
  final List<String> predictionOptions;
  final int correctPredictionIndex;
  final String predictionExplanation;
  final List<String> instructions;
  final String conclusion;
  final String safetyLevel;
  final String safetyNote;

  const PhysicsLessonLab({
    required this.simKind,
    required this.title,
    required this.goal,
    required this.formulaLatex,
    required this.predictionPrompt,
    required this.predictionOptions,
    required this.correctPredictionIndex,
    required this.predictionExplanation,
    required this.instructions,
    required this.conclusion,
    required this.safetyLevel,
    required this.safetyNote,
  });
}

class LessonFlashcard {
  final String id;
  final String front;
  final String backUz;
  final String backRu;
  final String? partOfSpeech;
  final String? ipa;
  final String? ipaAmE;
  final String? cefrLevel;
  final String example;
  final String exampleUz;
  final String exampleRu;
  final String? audioSrc;
  final String? imageSrc;
  final String? alt;
  final String? altRu;

  const LessonFlashcard({
    required this.id,
    required this.front,
    required this.backUz,
    this.backRu = '',
    this.partOfSpeech,
    this.ipa,
    this.ipaAmE,
    this.cefrLevel,
    required this.example,
    this.exampleUz = '',
    this.exampleRu = '',
    this.audioSrc,
    this.imageSrc,
    this.alt,
    this.altRu,
  });

  String? localizedAlt(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = altRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    final uz = alt?.trim();
    return (uz != null && uz.isNotEmpty) ? uz : null;
  }
}

class TurkishCarouselSlide {
  final String kind;
  final String badgeUz;
  final String badgeRu;
  final String title;
  final String? titleRu;
  final String turkishText;
  final String? pronunciation;
  final String uzExplanation;
  final String ruExplanation;
  final String? wrongUzbekTransfer;
  final String? naturalTurkish;

  const TurkishCarouselSlide({
    required this.kind,
    required this.badgeUz,
    required this.badgeRu,
    required this.title,
    this.titleRu,
    required this.turkishText,
    this.pronunciation,
    required this.uzExplanation,
    required this.ruExplanation,
    this.wrongUzbekTransfer,
    this.naturalTurkish,
  });
}

class TurkishGrammarChainStep {
  final String suffix;
  final String surfaceForm;
  final String triggerVowel;
  final String ruleNoteUz;
  final String ruleNoteRu;
  final String meaningUz;
  final String meaningRu;

  const TurkishGrammarChainStep({
    required this.suffix,
    required this.surfaceForm,
    required this.triggerVowel,
    required this.ruleNoteUz,
    required this.ruleNoteRu,
    required this.meaningUz,
    required this.meaningRu,
  });
}

class TurkishGrammarLab {
  final String title;
  final String? titleRu;
  final String root;
  final String rootMeaningUz;
  final String rootMeaningRu;
  final String harmonyType;
  final List<TurkishGrammarChainStep> chain;
  final String challengePromptUz;
  final String challengePromptRu;
  final String challengeStem;
  final List<String> challengeOptions;
  final int correctOptionIndex;
  final String explanationUz;
  final String explanationRu;

  const TurkishGrammarLab({
    required this.title,
    this.titleRu,
    required this.root,
    required this.rootMeaningUz,
    required this.rootMeaningRu,
    required this.harmonyType,
    required this.chain,
    required this.challengePromptUz,
    required this.challengePromptRu,
    required this.challengeStem,
    required this.challengeOptions,
    required this.correctOptionIndex,
    required this.explanationUz,
    required this.explanationRu,
  });
}

class TurkishSpeakingActivity {
  final String scenario;
  final String? scenarioRu;
  final String targetPhrase;
  final String pronunciationGuide;
  final String meaningUz;
  final String meaningRu;
  final String? audioSrc;
  final String? slowAudioSrc;
  final String roleplayPromptTr;
  final String roleplayPromptUz;
  final String roleplayPromptRu;
  final List<String> modelReplies;
  final List<String> tipsUz;
  final List<String> tipsRu;

  const TurkishSpeakingActivity({
    required this.scenario,
    this.scenarioRu,
    required this.targetPhrase,
    required this.pronunciationGuide,
    required this.meaningUz,
    required this.meaningRu,
    this.audioSrc,
    this.slowAudioSrc,
    required this.roleplayPromptTr,
    required this.roleplayPromptUz,
    required this.roleplayPromptRu,
    this.modelReplies = const [],
    this.tipsUz = const [],
    this.tipsRu = const [],
  });
}

class TurkishVocabBankItem {
  final String id;
  final String lemma;
  final String pos;
  final String uz;
  final String ru;
  final String exampleTr;
  final String exampleUz;
  final String exampleRu;
  final String topic;
  final String cefrLevel;

  const TurkishVocabBankItem({
    required this.id,
    required this.lemma,
    required this.pos,
    required this.uz,
    required this.ru,
    required this.exampleTr,
    required this.exampleUz,
    required this.exampleRu,
    required this.topic,
    required this.cefrLevel,
  });
}

class TurkishVocabBank {
  final String? audioSrc;
  final List<TurkishVocabBankItem> items;

  const TurkishVocabBank({this.audioSrc, required this.items});
}

class LessonStep {
  final String id;
  final int stepNumber;
  final LessonStepType type;
  final String title;
  final String? titleRu;
  final String? subtitle;
  final String? subtitleRu;
  final String content;
  final String? contentRu;
  final List<String>? highlightNotes;
  final List<String>? highlightNotesRu;
  final String? masteryCheckpoint;
  final LessonFormulaData? formulaData;
  final LessonVisualModelData? visualModelData;
  final LessonMedia? media;
  final List<LessonFlashcard>? flashcards;
  final Question? interactiveQuestion;
  final ComputerLessonVisual? computerVisual;
  final ComputerLessonActivity? computerActivity;
  final PhysicsLessonVisual? physicsVisual;
  final PhysicsLessonLab? physicsLab;
  final List<TurkishCarouselSlide>? turkishCarousel;
  final TurkishGrammarLab? turkishGrammarLab;
  final TurkishSpeakingActivity? turkishSpeaking;
  final TurkishVocabBank? turkishVocabBank;

  const LessonStep({
    required this.id,
    required this.stepNumber,
    required this.type,
    required this.title,
    this.titleRu,
    this.subtitle,
    this.subtitleRu,
    required this.content,
    this.contentRu,
    this.highlightNotes,
    this.highlightNotesRu,
    this.masteryCheckpoint,
    this.formulaData,
    this.visualModelData,
    this.media,
    this.flashcards,
    this.interactiveQuestion,
    this.computerVisual,
    this.computerActivity,
    this.physicsVisual,
    this.physicsLab,
    this.turkishCarousel,
    this.turkishGrammarLab,
    this.turkishSpeaking,
    this.turkishVocabBank,
  });

  LessonStep copyWithQuestion(Question nextQuestion) {
    return LessonStep(
      id: id,
      stepNumber: stepNumber,
      type: type,
      title: title,
      titleRu: titleRu,
      subtitle: subtitle,
      subtitleRu: subtitleRu,
      content: content,
      contentRu: contentRu,
      highlightNotes: highlightNotes,
      highlightNotesRu: highlightNotesRu,
      masteryCheckpoint: masteryCheckpoint,
      formulaData: formulaData,
      visualModelData: visualModelData,
      media: media,
      flashcards: flashcards,
      interactiveQuestion: nextQuestion,
      computerVisual: computerVisual,
      computerActivity: computerActivity,
      physicsVisual: physicsVisual,
      physicsLab: physicsLab,
      turkishCarousel: turkishCarousel,
      turkishGrammarLab: turkishGrammarLab,
      turkishSpeaking: turkishSpeaking,
      turkishVocabBank: turkishVocabBank,
    );
  }

  String localizedTitle(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = titleRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return title;
  }

  String? localizedSubtitle(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = subtitleRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return subtitle;
  }

  String localizedContent(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = contentRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return content;
  }

  List<String>? localizedHighlightNotes(String uiLocale) {
    if (uiLocale == 'ru' &&
        highlightNotesRu != null &&
        highlightNotesRu!.isNotEmpty) {
      return highlightNotesRu;
    }
    return highlightNotes;
  }
}

class TurkishEditorialStatus {
  final String aiQaStatus;
  final String aiQaVersion;
  final int aiFindingsFixed;
  final String humanReviewStatus;
  final String? humanReviewer;
  final String? humanReviewedAt;

  const TurkishEditorialStatus({
    required this.aiQaStatus,
    required this.aiQaVersion,
    this.aiFindingsFixed = 0,
    required this.humanReviewStatus,
    this.humanReviewer,
    this.humanReviewedAt,
  });

  bool get isHumanApproved =>
      humanReviewStatus == 'approved' &&
      humanReviewer != null &&
      humanReviewer!.trim().isNotEmpty &&
      humanReviewedAt != null &&
      humanReviewedAt!.trim().isNotEmpty;

  static TurkishEditorialStatus? tryParse(Object? raw) {
    if (raw is! Map) return null;
    final m = Map<String, dynamic>.from(raw);
    final aiStatus = (m['aiQaStatus'] ?? m['ai_qa_status'])?.toString().trim();
    final humanStatus = (m['humanReviewStatus'] ?? m['human_review_status'])
        ?.toString()
        .trim();
    if (aiStatus == null ||
        aiStatus.isEmpty ||
        humanStatus == null ||
        humanStatus.isEmpty) {
      return null;
    }
    return TurkishEditorialStatus(
      aiQaStatus: aiStatus,
      aiQaVersion: (m['aiQaVersion'] ?? m['ai_qa_version'])?.toString() ?? '',
      aiFindingsFixed:
          ((m['aiFindingsFixed'] ?? m['ai_findings_fixed']) as num?)?.toInt() ??
          0,
      humanReviewStatus: humanStatus,
      humanReviewer: (m['humanReviewer'] ?? m['human_reviewer'])?.toString(),
      humanReviewedAt: (m['humanReviewedAt'] ?? m['human_reviewed_at'])
          ?.toString(),
    );
  }
}

class Lesson {
  final String id;
  final String courseId;
  final String skillId;
  final String? skillDomain;
  final String? communicativeFocus;
  final String? cefrLevel;
  final String? moduleId;
  final String? unitId;
  final String? canDoObjective;
  final String? canDoObjectiveRu;
  final List<String> prerequisites;
  final String title;
  final String? titleRu;
  final int estimatedMinutes;
  final String summary;
  final String? summaryRu;
  final String? officialCefrDisclaimerUz;
  final String? officialCefrDisclaimerRu;
  final String? translationSource;
  final TurkishEditorialStatus? turkishEditorial;
  final bool isTysMockExam;
  final List<LessonStep> steps;
  final Question reinforcementExercise;
  final Question? alternateExercise;
  final bool requiresMastery;

  const Lesson({
    required this.id,
    required this.courseId,
    required this.skillId,
    this.skillDomain,
    this.communicativeFocus,
    this.cefrLevel,
    this.moduleId,
    this.unitId,
    this.canDoObjective,
    this.canDoObjectiveRu,
    this.prerequisites = const [],
    required this.title,
    this.titleRu,
    required this.estimatedMinutes,
    required this.summary,
    this.summaryRu,
    this.officialCefrDisclaimerUz,
    this.officialCefrDisclaimerRu,
    this.translationSource,
    this.turkishEditorial,
    this.isTysMockExam = false,
    required this.steps,
    required this.reinforcementExercise,
    this.alternateExercise,
    this.requiresMastery = false,
  });

  Lesson copyWithSteps(List<LessonStep> nextSteps) {
    return Lesson(
      id: id,
      courseId: courseId,
      skillId: skillId,
      skillDomain: skillDomain,
      communicativeFocus: communicativeFocus,
      cefrLevel: cefrLevel,
      moduleId: moduleId,
      unitId: unitId,
      canDoObjective: canDoObjective,
      canDoObjectiveRu: canDoObjectiveRu,
      prerequisites: prerequisites,
      title: title,
      titleRu: titleRu,
      estimatedMinutes: estimatedMinutes,
      summary: summary,
      summaryRu: summaryRu,
      officialCefrDisclaimerUz: officialCefrDisclaimerUz,
      officialCefrDisclaimerRu: officialCefrDisclaimerRu,
      translationSource: translationSource,
      turkishEditorial: turkishEditorial,
      isTysMockExam: isTysMockExam,
      steps: nextSteps,
      reinforcementExercise: reinforcementExercise,
      alternateExercise: alternateExercise,
      requiresMastery: requiresMastery,
    );
  }

  String localizedTitle(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = titleRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return title;
  }

  String localizedSummary(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = summaryRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return summary;
  }

  String? localizedCanDo(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = canDoObjectiveRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    final uz = canDoObjective?.trim();
    return (uz != null && uz.isNotEmpty) ? uz : null;
  }

  String? localizedDisclaimer(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = officialCefrDisclaimerRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    final uz = officialCefrDisclaimerUz?.trim();
    return (uz != null && uz.isNotEmpty) ? uz : null;
  }
}

bool isTurkishTysMock(Lesson? lesson) => lesson?.isTysMockExam ?? false;
