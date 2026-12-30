import '../../core/l10n/uzbek_alphabet.dart';
import '../entities/lesson_media.dart';
import '../entities/placement_session.dart';
import '../entities/question.dart';
import 'placement_difficulty.dart';

class PlacementRpcMapping {
  static const cefrLevels = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

  static String? readSkillId(Object? value) {
    if (value is! String) return null;
    final skillId = value.trim();
    return skillId.isEmpty ? null : skillId;
  }

  static String? readCefr(Object? value) {
    if (value is! String) return null;
    final level = value.trim();
    return cefrLevels.contains(level) ? level : null;
  }

  static QuestionDifficulty? readDifficulty(Object? value) {
    return switch (parsePlacementDifficulty(value)) {
      'easy' => QuestionDifficulty.easy,
      'medium' => QuestionDifficulty.medium,
      'hard' => QuestionDifficulty.hard,
      _ => null,
    };
  }

  static Question questionFromRow(
    Map<String, dynamic> row, {
    Question? localQuestion,
  }) {
    final courseId = (row['course_id'] ?? row['courseId'] ?? localQuestion?.courseId ?? '')
        .toString();
    final serverSkill = readSkillId(row['skill_id'] ?? row['skillId']);
    final localSkill = readSkillId(localQuestion?.skillId);
    final serverCefr = readCefr(row['cefr_level'] ?? row['cefrLevel']);
    final serverDifficulty = readDifficulty(row.containsKey('difficulty') ? row['difficulty'] : null);
    final localDifficulty = localQuestion?.difficulty;
    final optionsRaw = row['options'];
    final options = optionsRaw is List
        ? optionsRaw
            .map((text) => updatedCourseText(text.toString(), courseId))
            .toList(growable: false)
        : (localQuestion?.options ?? const <String>[]);
    final optionsRuRaw = row['options_ru'] ?? row['optionsRu'];
    final optionsRu = optionsRuRaw is List
        ? optionsRuRaw.map((text) => text.toString()).toList(growable: false)
        : (localQuestion?.optionsRu ?? const <String>[]);

    return Question(
      id: (row['id'] ?? localQuestion?.id ?? '').toString(),
      courseId: courseId,
      skillId: serverSkill ?? localSkill ?? '',
      text: updatedCourseText(
        (row['text'] as String?) ?? localQuestion?.text ?? '',
        courseId,
      ),
      textRu:
          (row['text_ru'] as String?) ??
          (row['textRu'] as String?) ??
          localQuestion?.textRu,
      contextSnippet: row['context_snippet'] as String? ?? localQuestion?.contextSnippet,
      options: options,
      optionsRu: optionsRu,
      correctIndex: -1,
      cefrLevel: serverCefr ?? localQuestion?.cefrLevel,
      media: LessonMedia.tryParse(row['media']) ?? localQuestion?.media,
      difficulty: serverDifficulty ?? localDifficulty,
      explanation: '',
      formulaLatex: row['formula_latex'] as String? ?? localQuestion?.formulaLatex,
      audioSimText: row['audio_sim_text'] as String? ?? localQuestion?.audioSimText,
      audioSimSpeaker: row['audio_sim_speaker'] as String? ?? localQuestion?.audioSimSpeaker,
      isPlacement: true,
    );
  }

  static PlacementReview reviewFromRow(Map<String, dynamic> row, String courseId) {
    return PlacementReview(
      submission: QuestionAnswerSubmission(
        questionId: row['question_id'] as String,
        selectedIndex: row['selected_index'] as int,
        isCorrect: row['is_correct'] as bool,
        timeSpentSeconds: row['time_spent_seconds'] as int,
      ),
      question: updatedCourseText(row['question_text'] as String? ?? '', courseId),
      questionRu:
          (row['question_text_ru'] as String?) ??
          (row['questionTextRu'] as String?),
      selected: updatedCourseText(row['selected_option'] as String? ?? '', courseId),
      correct: updatedCourseText(row['correct_option'] as String? ?? '', courseId),
      explanation: updatedCourseText(row['explanation'] as String? ?? '', courseId),
      explanationRu:
          (row['explanation_ru'] as String?) ??
          (row['explanationRu'] as String?),
      skillId: readSkillId(row['skill_id'] ?? row['skillId']),
      cefrLevel: readCefr(row['cefr_level'] ?? row['cefrLevel']),
      difficulty: readDifficulty(row['difficulty']),
    );
  }
}
