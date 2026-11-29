import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill.dart';
import 'lessons_data.dart';
import 'questions_data.dart';
import 'skills_data.dart';

class AIDemoFeedbackModel {
  final String courseId;
  final String questionId;
  final String misconceptionTitle;
  final String? misconceptionTitleRu;
  final String explanation;
  final String? explanationRu;
  final String remediationStep;
  final String? remediationStepRu;
  final String suggestedAction;
  final String? suggestedActionRu;

  const AIDemoFeedbackModel({
    required this.courseId,
    required this.questionId,
    required this.misconceptionTitle,
    this.misconceptionTitleRu,
    required this.explanation,
    this.explanationRu,
    required this.remediationStep,
    this.remediationStepRu,
    required this.suggestedAction,
    this.suggestedActionRu,
  });
}

/// Deterministic, offline Yo‘lchi AI mistake explanations keyed by the real
/// assessment ids used in the bundled lesson banks. When a question id is not
/// listed here the AI service looks up A1–B1 English curriculum metadata or
/// produces a generic, still-correct explanation.
const Map<String, AIDemoFeedbackModel> demoAiResponsesData = {
  // Math lesson: selected '8' instead of '11' for f(4) = 2x + 3
  'q_math_func_01_step': AIDemoFeedbackModel(
    courseId: 'course_math_01',
    questionId: 'q_math_func_01_step',
    misconceptionTitle: 'Ozod son (+3) hisobga olinmagan',
    misconceptionTitleRu: 'Не учтён свободный член (+3)',
    explanation:
        'Siz 2 × 4 ni to‘g‘ri hisoblagansiz, lekin formuladagi +3 ozod hadini qo‘shishni unutdingiz. To‘g‘ri natija 11 bo‘ladi.',
    explanationRu:
        'Вы правильно вычислили 2 × 4, но забыли прибавить свободный член +3 из формулы. Верный ответ — 11.',
    remediationStep:
        'f(x) = ax + b ko‘rinishida avval ko‘paytirish, so‘ng qo‘shish bajariladi: f(4) = 2·4 + 3 = 11.',
    remediationStepRu:
        'В функции вида f(x) = ax + b сначала выполняется умножение, затем сложение: f(4) = 2·4 + 3 = 11.',
    suggestedAction:
        'Keling, shu qadamni qisqa mustahkamlash mashqi bilan mustahkamlaymiz.',
    suggestedActionRu:
        'Давайте закрепим этот шаг на коротком дополнительном упражнении.',
  ),
  'q_math_func_01_lesson': AIDemoFeedbackModel(
    courseId: 'course_math_01',
    questionId: 'q_math_func_01_lesson',
    misconceptionTitle: 'Ozod son (+3) hisobga olinmagan',
    misconceptionTitleRu: 'Не учтён свободный член (+3)',
    explanation:
        'Siz 2 × 4 ni to‘g‘ri hisoblagansiz, lekin formuladagi +3 ozod hadini qo‘shishni unutdingiz. To‘g‘ri natija 11 bo‘ladi.',
    explanationRu:
        'Вы правильно вычислили 2 × 4, но забыли прибавить свободный член +3 из формулы. Верный ответ — 11.',
    remediationStep:
        'f(x) = ax + b ko‘rinishida avval ko‘paytirish, so‘ng qo‘shish bajariladi: f(4) = 2·4 + 3 = 11.',
    remediationStepRu:
        'В функции вида f(x) = ax + b сначала выполняется умножение, затем сложение: f(4) = 2·4 + 3 = 11.',
    suggestedAction:
        'Keling, shu qadamni qisqa mustahkamlash mashqi bilan mustahkamlaymiz.',
    suggestedActionRu:
        'Давайте закрепим этот шаг на коротком дополнительном упражнении.',
  ),

  // English listening lesson: "quarter past three" = 15:15 (in the afternoon)
  'q_eng_listening_01_step': AIDemoFeedbackModel(
    courseId: 'course_eng_01',
    questionId: 'q_eng_listening_01_step',
    misconceptionTitle: 'Vaqt iborasi noto‘g‘ri talqin qilindi',
    misconceptionTitleRu: 'Выражение времени понято неверно',
    explanation:
        '"Quarter past three" — soat uchdan 15 daqiqa o‘tganini bildiradi, ya’ni 15:15. "In the afternoon" esa kunduzgi vaqtni anglatadi.',
    explanationRu:
        '«Quarter past three» означает 15 минут после трёх, то есть 15:15. Фраза «in the afternoon» уточняет дневное время.',
    remediationStep:
        '"quarter past [hour]" = soatdan +15 daqiqa; "quarter to [hour]" = keyingi soatga 15 daqiqa qolgan.',
    remediationStepRu:
        '«quarter past [час]» = +15 минут к часу; «quarter to [час]» = без 15 минут следующий час.',
    suggestedAction:
        'Keling, vaqt iboralarini bitta qisqa mashqda mustahkamlaymiz.',
    suggestedActionRu:
        'Давайте закрепим выражения времени в одном коротком упражнении.',
  ),
  'q_eng_listening_01': AIDemoFeedbackModel(
    courseId: 'course_eng_01',
    questionId: 'q_eng_listening_01',
    misconceptionTitle: 'Vaqt iborasi noto‘g‘ri talqin qilindi',
    misconceptionTitleRu: 'Выражение времени понято неверно',
    explanation:
        '"Quarter past three" — soat uchdan 15 daqiqa o‘tganini bildiradi, ya’ni 15:15. "In the afternoon" dalili tufayli bu tonggi 03:15 emas, kunduzgi 15:15.',
    explanationRu:
        '«Quarter past three» означает 15 минут после трёх (15:15). Благодаря уточнению «in the afternoon» это 15:15 дня, а не 03:15 ночи.',
    remediationStep:
        '"quarter past [hour]" = soatdan +15 daqiqa; "in the afternoon" = kunduzi (PM).',
    remediationStepRu:
        '«quarter past [час]» = +15 минут к часу; «in the afternoon» = днём (PM).',
    suggestedAction:
        'Keling, vaqt iboralarini bitta qisqa mashqda mustahkamlaymiz.',
    suggestedActionRu:
        'Давайте закрепим выражения времени в одном коротком упражнении.',
  ),
  'q_it_py_01': AIDemoFeedbackModel(
    courseId: 'course_it',
    questionId: 'q_it_py_01',
    misconceptionTitle: 'Python’da o‘zgaruvchi e’lon qilish sintaksisi',
    misconceptionTitleRu: 'Синтаксис объявления переменной в Python',
    explanation:
        'Python dinamik tiplash tili bo‘lgani uchun o‘zgaruvchidan oldin `int`, `var` yoki `let` yozilmaydi — to‘g‘ridan-to‘g‘ri nom va qiymat beriladi.',
    explanationRu:
        'Python использует динамическую типизацию, поэтому перед переменной не пишутся ключевые слова `int`, `var` или `let` — значение присваивается напрямую.',
    remediationStep:
        'O‘zgaruvchiga qiymat berish tartibi: `nom = qiymat` (masalan, `score = 10`).',
    remediationStepRu:
        'Правильный шаблон присваивания в Python: `имя = значение` (например, `score = 10`).',
    suggestedAction:
        'Keling, Python’da o‘zgaruvchilarni e’lon qilish bo‘yicha qisqa mashq bajaramiz.',
    suggestedActionRu:
        'Давайте закрепим объявление переменных в Python на коротком упражнении.',
  ),
  'q_lesson_it_starter_quiz': AIDemoFeedbackModel(
    courseId: 'course_it',
    questionId: 'q_lesson_it_starter_quiz',
    misconceptionTitle: 'print() funksiyasi va qo‘shtirnoq roli',
    misconceptionTitleRu: 'Функция print() и роль кавычек в Python',
    explanation:
        '`print(...)` funksiyasi qo‘shtirnoq ichidagi matnni ekranga chiqaradi, ammo qo‘shtirnoq belgilarining o‘zi chiqishda ko‘rinmaydi.',
    explanationRu:
        'Функция `print(...)` выводит на экран текст, заключённый в кавычки, без самих кавычек и без имени команды `print`.',
    remediationStep:
        'Qo‘shtirnoq faqat matn chegarasini belgilaydi: `print("Matn")` -> `Matn`.',
    remediationStepRu:
        'Кавычки лишь обозначают границы строки в коде: `print("Текст")` выводит `Текст`.',
    suggestedAction:
        'Satr va sonlarni `print()` bilan chiqarish mashqini sinab ko‘ring.',
    suggestedActionRu:
        'Попробуйте выполнить короткое упражнение на вывод строк и чисел через `print()`.',
  ),
  'q_live_it_web_01_quiz': AIDemoFeedbackModel(
    courseId: 'course_it',
    questionId: 'q_live_it_web_01_quiz',
    misconceptionTitle: 'HTML toq (void) elementlari va juft teglar',
    misconceptionTitleRu: 'Одиночные (void) и парные теги в HTML',
    explanation:
        'HTML5’da `<img>`, `<br>`, `<hr>` va `<input>` toq (void) elementlardir — ularning ichiga matn yozilmagani uchun yopiluvchi tegi bo‘lmaydi.',
    explanationRu:
        'В HTML5 теги `<img>`, `<br>`, `<hr>` и `<input>` являются одиночными (void): у них нет вложенного содержимого, поэтому закрывающий тег не нужен.',
    remediationStep:
        'Rasm yoki kiritish maydoni atributlar (`src`, `alt`, `type`) orqali ishlaydi va yopiluvchi teg talab qilmaydi.',
    remediationStepRu:
        'Картинки и поля ввода настраиваются атрибутами (`src`, `alt`, `type`) и не требуют закрывающего тега.',
    suggestedAction:
        'Semantik HTML va void elementlar bo‘yicha mashqni takrorlang.',
    suggestedActionRu:
        'Закрепите отличие одиночных тегов от парных на следующем упражнении.',
  ),
  'q_live_logic_puzzles_01_quiz': AIDemoFeedbackModel(
    courseId: 'course_logic',
    questionId: 'q_live_logic_puzzles_01_quiz',
    misconceptionTitle: 'Deduktiv xulosa va shartli bog‘lanish',
    misconceptionTitleRu: 'Дедуктивный вывод и логическое следование',
    explanation:
        '«Agar A bo‘lsa, B bo‘ladi» qoidasi A rost bo‘lganda B albatta rost ekanini bildiradi, ammo teskari yo‘nalish (B dan A ga) har doim ham kafolatlanmaydi.',
    explanationRu:
        'Правило «если A, то B» гарантирует B при истинности A, но не позволяет автоматически выводить A из факта B.',
    remediationStep:
        'Avval qaysi hodisa shart (sabab), qaysi biri esa natija ekanini ajratib yozing.',
    remediationStepRu:
        'Сначала чётко разделите посылку (условие) и следствие, не путая прямую и обратную связь.',
    suggestedAction:
        'Deduksiya va mantiqiy jadvallar mashqida yana bir misol yechib ko‘ring.',
    suggestedActionRu:
        'Решите ещё одну задачу на дедуктивные выводы для закрепления правила.',
  ),
};

/// Option-aware deterministic feedback for `q_math_func_01_step` and
/// `q_math_func_01_lesson` (`f(x) = 2x + 3`, `f(4) = 11`) so wrong distractors
/// like `14` or `9` never receive the `8`-specific "forgot +3" hallucination.
AIDemoFeedbackModel? findMathFunc01OptionFeedback(
  String questionId,
  String selectedOption,
) {
  if (questionId != 'q_math_func_01_step' &&
      questionId != 'q_math_func_01_lesson') {
    return null;
  }
  final normalized = selectedOption.trim();
  if (normalized == '8') {
    return demoAiResponsesData[questionId];
  }
  if (normalized == '14') {
    return AIDemoFeedbackModel(
      courseId: 'course_math_01',
      questionId: questionId,
      misconceptionTitle: 'Amallar tartibi chalkashgan',
      misconceptionTitleRu: 'Нарушен порядок действий',
      explanation:
          '14 natijasi avval 4 + 3 = 7 ni qo‘shib, so‘ng 2 ga ko‘paytirishdan chiqadi. Chiziqli funksiyada avval ko‘paytirish bajariladi, keyin +3 qo‘shiladi. To‘g‘ri natija 11 bo‘ladi.',
      explanationRu:
          'Результат 14 получается, если сначала сложить 4 + 3 = 7 и затем умножить на 2. В линейной функции сначала выполняется умножение, затем прибавляется 3. Верный ответ — 11.',
      remediationStep:
          'f(x) = ax + b ko‘rinishida avval ax ko‘paytmasini hisoblang, keyin b ni qo‘shing: f(4) = 2·4 + 3 = 11.',
      remediationStepRu:
          'В выражении f(x) = ax + b сначала вычислите произведение ax, а затем прибавьте b: f(4) = 2·4 + 3 = 11.',
      suggestedAction:
          'Keling, shu qadamni qisqa mustahkamlash mashqi bilan mustahkamlaymiz.',
      suggestedActionRu:
          'Давайте закрепим этот шаг на коротком дополнительном упражнении.',
    );
  }
  if (normalized == '9') {
    return AIDemoFeedbackModel(
      courseId: 'course_math_01',
      questionId: questionId,
      misconceptionTitle: 'Ko‘paytirishda xatolik',
      misconceptionTitleRu: 'Ошибка при умножении',
      explanation:
          '9 olish uchun 2·4 o‘rniga 6 deb hisoblangan (6 + 3 = 9). Aslida 2·4 = 8 bo‘lib, +3 qo‘shilganda to‘g‘ri natija 11 chiqadi.',
      explanationRu:
          'Чтобы получить 9, вместо 2·4 было взято 6 (6 + 3 = 9). На самом деле 2·4 = 8, и после прибавления +3 верный ответ — 11.',
      remediationStep:
          'Ko‘paytirish amalini qayta tekshiring: 2·4 = 8, so‘ng 8 + 3 = 11.',
      remediationStepRu:
          'Перепроверьте умножение: 2·4 = 8, затем 8 + 3 = 11.',
      suggestedAction:
          'Keling, shu qadamni qisqa mustahkamlash mashqi bilan mustahkamlaymiz.',
      suggestedActionRu:
          'Давайте закрепим этот шаг на коротком дополнительном упражнении.',
    );
  }
  return AIDemoFeedbackModel(
    courseId: 'course_math_01',
    questionId: questionId,
    misconceptionTitle: 'Qiymat qo‘yib hisoblashda xatolik',
    misconceptionTitleRu: 'Ошибка при подстановке аргумента',
    explanation:
        'Tanlangan javob ($normalized) f(4) uchun mos kelmadi. Argument x = 4 ni o‘rniga qo‘yib, avval ko‘paytirishni, so‘ng +3 qo‘shishni bajaring — to‘g‘ri natija 11.',
    explanationRu:
        'Выбранный вариант ($normalized) не подходит для f(4). Подставьте x = 4, сначала выполните умножение на 2, затем прибавьте 3 — верный ответ 11.',
    remediationStep:
        'f(x) = ax + b ko‘rinishida avval ko‘paytirish, so‘ng qo‘shish bajariladi: f(4) = 2·4 + 3 = 11.',
    remediationStepRu:
        'В функции вида f(x) = ax + b сначала выполняется умножение, затем сложение: f(4) = 2·4 + 3 = 11.',
    suggestedAction:
        'Keling, shu qadamni qisqa mustahkamlash mashqi bilan mustahkamlaymiz.',
    suggestedActionRu:
        'Давайте закрепим этот шаг на коротком дополнительном упражнении.',
  );
}

({Lesson? lesson, LessonStep? step, Question? question})
findEnglishQuestionContextById(String? questionId) {
  if (questionId == null || questionId.trim().isEmpty) {
    return (lesson: null, step: null, question: null);
  }
  for (final lesson in seedLessons.values) {
    if (lesson.courseId != 'course_eng_01') continue;
    for (final step in lesson.steps) {
      if (step.interactiveQuestion?.id == questionId) {
        return (lesson: lesson, step: step, question: step.interactiveQuestion);
      }
    }
    if (lesson.reinforcementExercise.id == questionId) {
      return (lesson: lesson, step: null, question: lesson.reinforcementExercise);
    }
    if (lesson.alternateExercise?.id == questionId) {
      return (lesson: lesson, step: null, question: lesson.alternateExercise);
    }
  }
  for (final q in placementQuestionsData['course_eng_01'] ?? const <Question>[]) {
    if (q.id == questionId) {
      return (lesson: null, step: null, question: q);
    }
  }
  return (lesson: null, step: null, question: null);
}

Lesson? findEnglishLessonByContext({
  String? lessonId,
  String? skillId,
  String? topic,
}) {
  if (lessonId != null && lessonId.trim().isNotEmpty) {
    final direct = seedLessons[lessonId];
    if (direct != null && direct.courseId == 'course_eng_01') {
      return direct;
    }
  }
  final normTopic = (topic ?? '').trim().toLowerCase();
  if (normTopic.isNotEmpty) {
    for (final lesson in seedLessons.values) {
      if (lesson.courseId != 'course_eng_01') continue;
      if (lesson.title.toLowerCase().contains(normTopic) ||
          (lesson.titleRu ?? '').toLowerCase().contains(normTopic) ||
          (lesson.canDoObjective ?? '').toLowerCase().contains(normTopic)) {
        return lesson;
      }
    }
  }
  if (skillId != null && skillId.trim().isNotEmpty) {
    for (final lesson in seedLessons.values) {
      if (lesson.courseId == 'course_eng_01' && lesson.skillId == skillId) {
        return lesson;
      }
    }
  }
  return null;
}

Skill? findSkillById(String? skillId) {
  if (skillId == null || skillId.trim().isEmpty) return null;
  return seedSkills.where((s) => s.id == skillId).firstOrNull;
}

({Lesson? lesson, Question? question}) findAnyQuestionContextById(
  String? questionId,
) {
  if (questionId == null || questionId.trim().isEmpty) {
    return (lesson: null, question: null);
  }
  for (final lesson in seedLessons.values) {
    for (final step in lesson.steps) {
      if (step.interactiveQuestion?.id == questionId) {
        return (lesson: lesson, question: step.interactiveQuestion);
      }
    }
    if (lesson.reinforcementExercise.id == questionId) {
      return (lesson: lesson, question: lesson.reinforcementExercise);
    }
    if (lesson.alternateExercise?.id == questionId) {
      return (lesson: lesson, question: lesson.alternateExercise);
    }
  }
  for (final list in placementQuestionsData.values) {
    for (final q in list) {
      if (q.id == questionId) {
        return (lesson: null, question: q);
      }
    }
  }
  return (lesson: null, question: null);
}
