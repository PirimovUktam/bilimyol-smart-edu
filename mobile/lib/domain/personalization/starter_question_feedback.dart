import '../entities/question.dart';

/// Input-specific mistake feedback for `q_lesson_eng_starter_quiz` matching Web
/// `InMemoryLearnerRepository` / `demoAiResponses` parity in `uz` and `ru`.
///
/// Returns `null` for generic inputs (including `'sam'`) so callers fall back
/// to `question.localizedWrongFeedback(uiLocale)`.
String? buildStarterFreeTextFeedback({
  required String questionId,
  required String rawAnswer,
  String uiLocale = 'uz',
}) {
  if (questionId != 'q_lesson_eng_starter_quiz') return null;
  final normalized = normalizeTextAnswer(rawAnswer);
  if (normalized == 'goodbye' ||
      normalized == 'bye' ||
      normalized == 'good bye') {
    if (uiLocale == 'ru') {
      return '«Goodbye» означает прощание. На вопрос «What\'s your name?» отвечают представлением: «I\'m ...» или «My name is ...».';
    }
    if (uiLocale == 'en') {
      return '“Goodbye” is used when leaving. Answer “What\'s your name?” by introducing yourself: “I\'m ...” or “My name is ...”.';
    }
    return '«Goodbye» xayrlaşuv sözi. «What\'s your name?» savoliga «I\'m ...» yoki «My name is ...» deb javob beriladi.';
  }
  if (normalized == 'hello' || normalized == 'hi') {
    if (uiLocale == 'ru') {
      return 'Приветствие верное, но собеседник спросил имя. Добавьте «I\'m ...» или «My name is ...».';
    }
    if (uiLocale == 'en') {
      return 'Good greeting, but they asked for your name. Add “I\'m ...” or “My name is ...”.';
    }
    return 'Salomlaşiş töğri, lekin ismingizni ham aytişingiz kerak: «I\'m ...» yoki «My name is ...» şaklida davom ettiring.';
  }
  return null;
}
