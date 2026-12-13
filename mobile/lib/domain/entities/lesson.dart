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
  });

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
    required this.steps,
    required this.reinforcementExercise,
    this.alternateExercise,
    this.requiresMastery = false,
  });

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
