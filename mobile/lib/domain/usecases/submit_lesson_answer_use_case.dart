import 'dart:convert';
import '../entities/question.dart';
import '../personalization/starter_question_feedback.dart';
import '../repositories/i_learner_repository.dart';

class LessonAnswerResult {
  final bool isCorrect;
  final String selectedOption;
  final String correctOption;
  final String explanation;
  final String? optionFeedback;

  const LessonAnswerResult({
    required this.isCorrect,
    required this.selectedOption,
    required this.correctOption,
    required this.explanation,
    this.optionFeedback,
  });
}

class SubmitLessonAnswerUseCase {
  final ILearnerRepository learnerRepository;

  const SubmitLessonAnswerUseCase(this.learnerRepository);

  Future<LessonAnswerResult> execute({
    required Question question,
    required String lessonId,
    int? selectedIndex,
    String? selectedText,
    Map<String, String>? matchedPairs,
    List<String>? orderedTokens,
    String uiLocale = 'uz',
  }) async {
    if (question.usesTextEvaluation) {
      final answerText = (selectedText ?? '').trim();
      if (answerText.isEmpty) {
        throw ArgumentError.value(selectedText, 'selectedText');
      }
      final effectiveIndex = selectedIndex ?? 0;
      final attempt = await learnerRepository.recordAnswerAttempt(
        courseId: question.courseId,
        skillId: question.skillId,
        lessonId: lessonId,
        questionId: question.id,
        selectedIndex: effectiveIndex,
        selectedAnswer: answerText,
        isCorrect: question.isTextAnswerCorrect(answerText),
      );
      final isCorrect = attempt.isCorrect;
      final starterFeedback = isCorrect
          ? null
          : buildStarterFreeTextFeedback(
              questionId: question.id,
              rawAnswer: answerText,
              uiLocale: uiLocale,
            );
      final wrongExplanation =
          starterFeedback ??
          question.localizedWrongFeedback(uiLocale) ??
          switch (uiLocale) {
            'ru' => 'Проверьте правило и попробуйте ещё раз.',
            'en' => 'Review the rule and try again.',
            _ => 'Qoidani tekşirib, qayta urinib köring.',
          };

      return LessonAnswerResult(
        isCorrect: isCorrect,
        selectedOption: answerText,
        correctOption: '',
        explanation: isCorrect
            ? (attempt.explanation ?? question.localizedExplanation(uiLocale))
            : (attempt.explanation ?? wrongExplanation),
        optionFeedback: starterFeedback,
      );
    }

    if (question.mode == QuestionMode.wordMatch) {
      final pairs = matchedPairs ?? const <String, String>{};
      if (pairs.isEmpty) {
        throw ArgumentError.value(matchedPairs, 'matchedPairs');
      }
      final serialized = jsonEncode(pairs);
      final summary = pairs.entries
          .map((e) {
            final left = question.matchPairs
                .where((p) => p.id == e.key)
                .map((p) => p.left)
                .firstOrNull ?? e.key;
            return '$left → ${e.value}';
          })
          .join(', ');
      final isLocallyCorrect = question.isWordMatchCorrect(pairs);
      final attempt = await learnerRepository.recordAnswerAttempt(
        courseId: question.courseId,
        skillId: question.skillId,
        lessonId: lessonId,
        questionId: question.id,
        selectedIndex: 0,
        selectedAnswer: serialized,
        isCorrect: isLocallyCorrect,
      );
      final isPartial = pairs.length < question.matchPairs.length;
      final partialHint = isPartial
          ? switch (uiLocale) {
              'ru' =>
                'Сопоставьте все пары (${pairs.length}/${question.matchPairs.length}). ',
              'en' =>
                'Match all pairs (${pairs.length}/${question.matchPairs.length}). ',
              _ =>
                'Barça juftliklarni moslang (${pairs.length}/${question.matchPairs.length}). ',
            }
          : '';
      final feedbackText = '$partialHint${question.localizedWrongFeedback(uiLocale) ?? ''}'.trim();
      final wrongExplanation = feedbackText.isNotEmpty
          ? feedbackText
          : switch (uiLocale) {
              'ru' => 'Проверьте пары слов и попробуйте ещё раз.',
              'en' => 'Check the word pairs and try again.',
              _ => 'Juftliklarni tekşirib, qayta urinib köring.',
            };
      return LessonAnswerResult(
        isCorrect: attempt.isCorrect,
        selectedOption: summary.isEmpty ? '—' : summary,
        correctOption: '',
        explanation: attempt.isCorrect
            ? (attempt.explanation ?? question.localizedExplanation(uiLocale))
            : (attempt.explanation ?? wrongExplanation),
        optionFeedback: !attempt.isCorrect && partialHint.isNotEmpty
            ? feedbackText
            : null,
      );
    }

    if (question.mode == QuestionMode.sentenceOrder) {
      final tokens = orderedTokens ?? const <String>[];
      if (tokens.isEmpty) {
        throw ArgumentError.value(orderedTokens, 'orderedTokens');
      }
      final joined = tokens.join(' ').trim();
      final isLocallyCorrect = question.isSentenceOrderCorrect(tokens);
      final attempt = await learnerRepository.recordAnswerAttempt(
        courseId: question.courseId,
        skillId: question.skillId,
        lessonId: lessonId,
        questionId: question.id,
        selectedIndex: 0,
        selectedAnswer: joined,
        isCorrect: isLocallyCorrect,
      );
      final isPartial = tokens.length < question.orderedTokens.length;
      final partialHint = isPartial
          ? switch (uiLocale) {
              'ru' =>
                'Расставьте все слова предложения (${tokens.length}/${question.orderedTokens.length}). ',
              'en' =>
                'Arrange all words in the sentence (${tokens.length}/${question.orderedTokens.length}). ',
              _ =>
                'Gapdagi barça sözlarni tartiblang (${tokens.length}/${question.orderedTokens.length}). ',
            }
          : '';
      final feedbackText = '$partialHint${question.localizedWrongFeedback(uiLocale) ?? ''}'.trim();
      final wrongExplanation = feedbackText.isNotEmpty
          ? feedbackText
          : switch (uiLocale) {
              'ru' => 'Проверьте порядок слов и попробуйте ещё раз.',
              'en' => 'Check the word order and try again.',
              _ => 'Söz tartibini tekşirib, qayta urinib köring.',
            };
      return LessonAnswerResult(
        isCorrect: attempt.isCorrect,
        selectedOption: joined.isEmpty ? '—' : joined,
        correctOption: '',
        explanation: attempt.isCorrect
            ? (attempt.explanation ?? question.localizedExplanation(uiLocale))
            : (attempt.explanation ?? wrongExplanation),
        optionFeedback: !attempt.isCorrect && partialHint.isNotEmpty
            ? feedbackText
            : null,
      );
    }

    if (question.isSelfAssessed) {
      final responseText = (selectedText ?? '').trim();
      final attempt = await learnerRepository.recordAnswerAttempt(
        courseId: question.courseId,
        skillId: question.skillId,
        lessonId: lessonId,
        questionId: question.id,
        selectedIndex: 0,
        selectedAnswer: responseText,
        isCorrect: responseText.isNotEmpty,
      );
      return LessonAnswerResult(
        isCorrect: attempt.isCorrect,
        selectedOption: responseText,
        correctOption: '',
        explanation: attempt.explanation ?? question.localizedExplanation(uiLocale),
      );
    }

    final idx = selectedIndex!;
    final selectedOption = question.options[idx];
    final attempt = await learnerRepository.recordAnswerAttempt(
      courseId: question.courseId,
      skillId: question.skillId,
      lessonId: lessonId,
      questionId: question.id,
      selectedIndex: idx,
      selectedAnswer: selectedOption,
      // Used only by the offline repository. Authenticated scoring is returned
      // by the server RPC and is read from `attempt.isCorrect` below.
      isCorrect: idx == question.correctIndex,
    );
    final isCorrect = attempt.isCorrect;
    // Server-authoritative repositories may return the correct option directly;
    // otherwise fall back to the question's own answer key. This guarantees a
    // wrong answer can always reveal "Töğri javob: …" to the learner.
    final serverCorrectOption = attempt.correctOption;
    final correctIndex = question.correctIndex;
    final localCorrectOption =
        (correctIndex >= 0 && correctIndex < question.options.length)
        ? question.options[correctIndex]
        : '';
    final correctOption =
        (serverCorrectOption != null && serverCorrectOption.isNotEmpty)
        ? serverCorrectOption
        : localCorrectOption;

    return LessonAnswerResult(
      isCorrect: isCorrect,
      selectedOption: selectedOption,
      correctOption: correctOption,
      explanation: attempt.explanation ?? question.localizedExplanation(uiLocale),
      optionFeedback: isCorrect
          ? null
          : question.localizedOptionFeedback(selectedOption, uiLocale),
    );
  }
}
