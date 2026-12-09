import 'logic_curriculum.dart';
import '../../core/utils/question_option_order.dart';
import '../../domain/entities/lesson.dart';
import 'english/a1_lessons_data.dart';
import 'english/a2_lessons_data.dart';
import 'english/b1_lessons_data.dart';
import '../../domain/entities/question.dart';
import 'starter_lessons_data.dart';

LessonStep _permuteStepQuestions(LessonStep step) {
  final question = step.interactiveQuestion;
  if (question == null) return step;
  return LessonStep(
    id: step.id,
    stepNumber: step.stepNumber,
    type: step.type,
    title: step.title,
    titleRu: step.titleRu,
    subtitle: step.subtitle,
    subtitleRu: step.subtitleRu,
    content: step.content,
    contentRu: step.contentRu,
    highlightNotes: step.highlightNotes,
    highlightNotesRu: step.highlightNotesRu,
    masteryCheckpoint: step.masteryCheckpoint,
    formulaData: step.formulaData,
    visualModelData: step.visualModelData,
    media: step.media,
    flashcards: step.flashcards,
    interactiveQuestion: permuteQuestionOptions(question),
  );
}

Lesson _permuteLessonQuestions(Lesson lesson) {
  return Lesson(
    id: lesson.id,
    courseId: lesson.courseId,
    skillId: lesson.skillId,
    skillDomain: lesson.skillDomain,
    communicativeFocus: lesson.communicativeFocus,
    cefrLevel: lesson.cefrLevel,
    moduleId: lesson.moduleId,
    unitId: lesson.unitId,
    canDoObjective: lesson.canDoObjective,
    canDoObjectiveRu: lesson.canDoObjectiveRu,
    prerequisites: lesson.prerequisites,
    title: lesson.title,
    titleRu: lesson.titleRu,
    estimatedMinutes: lesson.estimatedMinutes,
    summary: lesson.summary,
    summaryRu: lesson.summaryRu,
    officialCefrDisclaimerUz: lesson.officialCefrDisclaimerUz,
    officialCefrDisclaimerRu: lesson.officialCefrDisclaimerRu,
    steps: lesson.steps.map(_permuteStepQuestions).toList(growable: false),
    reinforcementExercise: permuteQuestionOptions(lesson.reinforcementExercise),
    alternateExercise: lesson.alternateExercise != null
        ? permuteQuestionOptions(lesson.alternateExercise!)
        : null,
    requiresMastery: lesson.requiresMastery,
  );
}

final Map<String, Lesson> seedLessons = {
  'lesson_math_algebra_01': Lesson(
    id: 'lesson_math_algebra_01',
    courseId: 'course_math_01',
    skillId: 'skill_math_algebra',
    title: 'Kvadratni oçiş',
    estimatedMinutes: 8,
    summary:
        '(a+b)² ni oçişda a² va b² orasidagi 2ab hadini yozing. Bu (a+b)(a+b) ni köpaytirişda hosil böladigan ikki bir xil ab hadining yiğindisi.',
    steps: [
      const LessonStep(
        id: 'lesson_math_algebra_01_concept',
        stepNumber: 1,
        type: LessonStepType.concept,
        title: 'Qoida',
        content:
            '(a+b)² ni oçişda a² va b² orasidagi 2ab hadini yozing. Bu (a+b)(a+b) ni köpaytirişda hosil böladigan ikki bir xil ab hadining yiğindisi.',
      ),
      const LessonStep(
        id: 'lesson_math_algebra_01_example',
        stepNumber: 2,
        type: LessonStepType.visualExample,
        title: 'Işlangan misol',
        content:
            'Masalan, (x+3)² = x² + 6x + 9. Manfiy işorali holatda (x−3)² = x² − 6x + 9.',
      ),
      const LessonStep(
        id: 'lesson_math_algebra_01_test',
        stepNumber: 3,
        type: LessonStepType.interactiveQuestion,
        title: 'Bilimingizni tekşiring',
        content: 'Variantlardan birini tanlang.',
        interactiveQuestion: Question(
          id: 'q_demo_math_algebra_01_quiz',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '(x + 2)² yoyilmasida x oldidagi koeffitsiyent neçaga teng?',
          options: ['2', '4', '8', '1'],
          correctIndex: 1,
          difficulty: QuestionDifficulty.medium,
          explanation: 'Aralaş had 2 · x · 2 = 4x.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_demo_math_algebra_01_practice',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      text: '(x − 5)² ni oçing.',
      options: ['x² − 5x + 25', 'x² + 10x + 25', 'x² − 25', 'x² − 10x + 25'],
      correctIndex: 3,
      difficulty: QuestionDifficulty.medium,
      explanation: 'Örtadagi had −2 · 5 · x = −10x, oxirgi had esa (−5)² = 25.',
    ),
  ),
  'lesson_math_equations_01': Lesson(
    id: 'lesson_math_equations_01',
    courseId: 'course_math_01',
    skillId: 'skill_math_equations',
    title: 'Çiziqli tenglamani yeçiş',
    estimatedMinutes: 9,
    summary:
        'Tenglikni saqlaş uçun ikkala tomonga bir xil amal qöllanadi. Avval noma’lumli hadni ajrating, keyin uning koeffitsiyentiga böling.',
    steps: [
      const LessonStep(
        id: 'lesson_math_equations_01_concept',
        stepNumber: 1,
        type: LessonStepType.concept,
        title: 'Qoida',
        content:
            'Tenglikni saqlaş uçun ikkala tomonga bir xil amal qöllanadi. Avval noma’lumli hadni ajrating, keyin uning koeffitsiyentiga böling.',
      ),
      const LessonStep(
        id: 'lesson_math_equations_01_example',
        stepNumber: 2,
        type: LessonStepType.visualExample,
        title: 'Işlangan misol',
        content:
            '2x + 3 = 11 bölsa, ikkala tomondan 3 ayirib 2x = 8 ni olamiz. Ikkala tomonni 2 ga bölsak, x = 4.',
      ),
      const LessonStep(
        id: 'lesson_math_equations_01_test',
        stepNumber: 3,
        type: LessonStepType.interactiveQuestion,
        title: 'Bilimingizni tekşiring',
        content: 'Variantlardan birini tanlang.',
        interactiveQuestion: Question(
          id: 'q_demo_math_equations_01_quiz',
          courseId: 'course_math_01',
          skillId: 'skill_math_equations',
          text: '5x − 4 = 16 tenglamasini yeçing.',
          options: ['3', '5', '4', '−4'],
          correctIndex: 2,
          difficulty: QuestionDifficulty.medium,
          explanation: 'Ikkala tomonga 4 qöşsak, 5x = 20. Javob 4.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_demo_math_equations_01_practice',
      courseId: 'course_math_01',
      skillId: 'skill_math_equations',
      text: '3x + 8 = −4 tenglamasida x ni toping.',
      options: ['4', '−12', '−4', '−2'],
      correctIndex: 2,
      difficulty: QuestionDifficulty.medium,
      explanation: '8 ni ayirsak, 3x = −12. Demak, x = −4.',
    ),
  ),
  'lesson_math_functions_01': Lesson(
    id: 'lesson_math_functions_01',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    title: 'Funksiya nima? Asosiy tuşunçalar',
    estimatedMinutes: 8,
    summary:
        'Funksiya ta’rifi, erkli va erksiz özgaruvçilar, formulaning mohiyati.',
    steps: [
      const LessonStep(
        id: 'math_step_1',
        stepNumber: 1,
        type: LessonStepType.concept,
        title: '1. Funksiya tuşunçasi',
        subtitle: 'Matematik qoida va moslik',
        content:
            'Funksiya — bu bitta töplamdagi har bir elementga (argument x) ikkinçi töplamdagi yagona elementni (f(x)) mos qöyuvçi qoidadir.',
        highlightNotes: [
          'x — argument (kiruvçi qiymat)',
          'y yoki f(x) — funksiya qiymati (natija)',
          'Har bir argumentga yagona qiymat mos keladi.',
        ],
      ),
      const LessonStep(
        id: 'math_step_2',
        stepNumber: 2,
        type: LessonStepType.formula,
        title: '2. Çiziqli Funksiya Formulasi',
        subtitle: 'f(x) = kx + b körinişi',
        content:
            'Çiziqli funksiyada x argument k ga köpaytiriladi va b ozod soni qöşiladi.',
        formulaData: LessonFormulaData(
          latex: 'f(x) = 2x + 3',
          description: 'Misol uçun f(x) = 2x + 3 funksiyasini körib çiqaylik.',
          variables: [
            {'symbol': 'x', 'meaning': 'Argument (kiruvçi son)'},
            {'symbol': '2', 'meaning': 'Burçak koeffitsiyenti (k)'},
            {'symbol': '+3', 'meaning': 'Ozod had (b)'},
          ],
        ),
      ),
      const LessonStep(
        id: 'math_step_graph',
        stepNumber: 3,
        type: LessonStepType.visualExample,
        title: '3. Interaktiv Funksiya Grafiki',
        subtitle: 'f(x) = 2x + 3 grafigini kuzating',
        content:
            'Slayderni surib, x argumenti özgarganda f(x) qiymati qanday özgarişini grafikda köring.',
        visualModelData: LessonVisualModelData(
          type: 'function_graph',
          functionExpr: 'f(x) = 2x + 3',
        ),
      ),
      const LessonStep(
        id: 'math_step_3',
        stepNumber: 4,
        type: LessonStepType.interactiveQuestion,
        title: '4. Sinov Savoli',
        subtitle: 'Tuşunçani tekşiriş',
        content: 'f(x) = 2x + 3 funksiyasida x = 4 bölsa, f(4) neçaga teng?',
        interactiveQuestion: Question(
          id: 'q_math_func_01_step',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          text: 'f(x) = 2x + 3 funksiyasida x = 4 bölsa, f(4) qiymati qança?',
          formulaLatex: 'f(4) = 2(4) + 3',
          options: ['8', '11', '14', '9'],
          correctIndex: 1, // '11'
          difficulty: QuestionDifficulty.easy,
          explanation: 'f(4) = 2(4) + 3 = 8 + 3 = 11.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_math_reinf_01',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      text:
          'Mustahkamlaş: f(x) = 3x + 2 funksiya berilgan. Agar x = 2 bölsa, f(x) neçaga teng?',
      formulaLatex: 'f(2) = 3(2) + 2',
      options: ['6', '8', '7', '5'],
      correctIndex: 1, // '8'
      difficulty: QuestionDifficulty.easy,
      explanation: 'f(2) = 3(2) + 2 = 6 + 2 = 8.',
    ),
  ),

  'lesson_math_functions_02': Lesson(
    id: 'lesson_math_functions_02',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    title: 'Funksiya qiymatini hisoblaş',
    estimatedMinutes: 10,
    summary: 'Kvadratik funksiyalar va qavsli ifodalarda hisoblaş tartibi.',
    steps: [
      const LessonStep(
        id: 'math_step_2_1',
        stepNumber: 1,
        type: LessonStepType.concept,
        title: '1. Kvadratik ifodada hisoblaş',
        subtitle: 'Amallar tartibi',
        content:
            'f(x) = x² - 4x + 1 kabi ifodalarda avval kvadratga kötariş, söng köpaytiriş va oxirida qöşiş/ayiriş bajariladi.',
        highlightNotes: [
          'x = 3 bölganda: x² = 9',
          '4x = 12',
          'Natija: 9 - 12 + 1 = -2',
        ],
      ),
      const LessonStep(
        id: 'math_step_2_2',
        stepNumber: 2,
        type: LessonStepType.interactiveQuestion,
        title: '2. Amaliy Maşq',
        subtitle: 'Kvadratik funksiya qiymati',
        content: 'f(x) = x² - 4x + 1 funksiya uçun f(3) qiymatini toping.',
        interactiveQuestion: Question(
          id: 'q_math_func_04_step',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          text: 'f(x) = x² - 4x + 1 funksiyada f(3) qiymatini hisoblang.',
          formulaLatex: 'f(3) = 3^2 - 4(3) + 1',
          options: ['-2', '4', '1', '-1'],
          correctIndex: 0, // '-2'
          difficulty: QuestionDifficulty.medium,
          explanation: 'f(3) = 9 - 12 + 1 = -2.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_math_reinf_02',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      text:
          'Mustahkamlaş: f(x) = x² - 2x + 3 funksiyada f(4) ning qiymati qança?',
      formulaLatex: 'f(4) = 4^2 - 2(4) + 3',
      options: ['11', '19', '8', '15'],
      correctIndex: 0, // '11'
      difficulty: QuestionDifficulty.medium,
      explanation: 'f(4) = 16 - 8 + 3 = 11.',
    ),
  ),

  'lesson_math_functions_03': Lesson(
    id: 'lesson_math_functions_03',
    courseId: 'course_math_01',
    skillId: 'skill_math_graphs',
    title: 'Funksiya grafigi va kesişiş nuqtalari',
    estimatedMinutes: 12,
    summary: 'Ox va Oy koordinata öqlari bilan kesişiş nuqtalarini aniqlaş.',
    steps: [
      const LessonStep(
        id: 'math_step_3_1',
        stepNumber: 1,
        type: LessonStepType.concept,
        title: '1. Öqlar bilan kesişiş qoidasi',
        subtitle: 'Ox va Oy öqlari',
        content:
            'Oy öqi bilan kesişganda x = 0 böladi. Ox öqi bilan kesişganda esa y = 0 böladi.',
        highlightNotes: [
          'y = 2x - 4 çiziği Oy öqini (0, -4) da kesadi.',
          'Ox öqini topiş uçun 2x - 4 = 0 => x = 2, nuqta: (2, 0).',
        ],
      ),
      const LessonStep(
        id: 'math_step_3_2',
        stepNumber: 2,
        type: LessonStepType.interactiveQuestion,
        title: '2. Grafik Savoli',
        subtitle: 'Ox öqi bilan kesişiş',
        content: 'y = -3x + 6 çiziği Ox öqini qaysi nuqtada kesib ötadi?',
        interactiveQuestion: Question(
          id: 'q_math_graph_02_step',
          courseId: 'course_math_01',
          skillId: 'skill_math_graphs',
          text: 'y = -3x + 6 çiziği Ox öqini qaysi nuqtada kesib ötadi?',
          formulaLatex: '0 = -3x + 6',
          options: ['(2, 0)', '(0, 6)', '(-2, 0)', '(6, 0)'],
          correctIndex: 0, // '(2, 0)'
          difficulty: QuestionDifficulty.easy,
          explanation: 'y = 0: -3x + 6 = 0 => 3x = 6 => x = 2.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_math_reinf_03',
      courseId: 'course_math_01',
      skillId: 'skill_math_graphs',
      text: 'Mustahkamlaş: y = 4x - 8 çiziği Ox öqini qaysi nuqtada kesadi?',
      formulaLatex: '0 = 4x - 8',
      options: ['(2, 0)', '(0, -8)', '(4, 0)', '(-2, 0)'],
      correctIndex: 0, // '(2, 0)'
      difficulty: QuestionDifficulty.easy,
      explanation: '4x - 8 = 0 => 4x = 8 => x = 2.',
    ),
  ),

  ...a1LessonsData,
  ...a2LessonsData.map(
    (id, lesson) => MapEntry(id, _permuteLessonQuestions(lesson)),
  ),
  ...b1LessonsData.map(
    (id, lesson) => MapEntry(id, _permuteLessonQuestions(lesson)),
  ),

  'lesson_it_python_01': Lesson(
    id: 'lesson_it_python_01',
    courseId: 'course_it',
    skillId: 'skill_it_python',
    title: 'Python’ga kiriş: özgaruvçilar va amallar',
    estimatedMinutes: 12,
    summary:
        'Python’da özgaruvçi e’lon qiliş, ma’lumot turlari va asosiy arifmetika.',
    steps: [
      const LessonStep(
        id: 'it_py_step_1',
        stepNumber: 1,
        type: LessonStepType.concept,
        title: '1. Özgaruvçi nima?',
        subtitle: 'Ma’lumot saqlaş uçun nomlangan joy',
        content:
            'Özgaruvçi — qiymatni saqlaydigan nom. Python’da turini oldindan yoziş şart emas: x = 10 deb yozsangiz, Python özi tuşunadi.',
        highlightNotes: [
          'x = 10 — butun son (int)',
          'ism = "Ali" — matn (string)',
          'ball = 4.5 — önlik son (float)',
        ],
      ),
      const LessonStep(
        id: 'it_py_step_2',
        stepNumber: 2,
        type: LessonStepType.formula,
        title: '2. Asosiy amallar',
        subtitle: 'Arifmetik va matn amallari',
        content:
            'Arifmetik amallar matematikadagidek işlaydi. Satrlarni ham "qöşiş" (birlaştiriş) mumkin.',
        formulaData: LessonFormulaData(
          latex: 'a = 5 + 3    b = 5 * 3    c = 5 / 3',
          description: 'Qöşiş, köpaytiriş, böliş arifmetikasi.',
          variables: [
            {'symbol': '+', 'meaning': 'Qöşiş'},
            {'symbol': '*', 'meaning': 'Köpaytiriş'},
            {'symbol': '/', 'meaning': 'Böliş (önlik natija)'},
          ],
        ),
      ),
      const LessonStep(
        id: 'it_py_step_3',
        stepNumber: 3,
        type: LessonStepType.interactiveQuestion,
        title: '3. Amaliy Maşq',
        subtitle: 'Python’da özgaruvçi',
        content: 'Quyidagi kod nima natija beradi? n = 7 * 3',
        interactiveQuestion: Question(
          id: 'q_it_py_q01',
          courseId: 'course_it',
          skillId: 'skill_it_python',
          text: 'n = 7 * 3 bajarilgaç n ning qiymati qanday?',
          options: ['21', '73', '10', '7*3'],
          correctIndex: 0,
          difficulty: QuestionDifficulty.easy,
          explanation: '7 * 3 = 21 — köpaytiriş amali.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_it_py_reinf_01',
      courseId: 'course_it',
      skillId: 'skill_it_python',
      text: 'Mustahkamlaş: print(10 // 3) nimani çiqaradi?',
      options: ['3', '3.333', '10', '30'],
      correctIndex: 0,
      difficulty: QuestionDifficulty.medium,
      explanation: '// — butun böliş (floor division): 10 // 3 = 3.',
    ),
  ),

  'lesson_it_web_01': Lesson(
    id: 'lesson_it_web_01',
    courseId: 'course_it',
    skillId: 'skill_it_web',
    title: 'Veb sahifa: HTML asoslari',
    estimatedMinutes: 15,
    summary:
        'HTML hujjat tuzilişi, asosiy teglar va sahifa elementlarini joylaştiriş.',
    steps: [
      const LessonStep(
        id: 'it_web_step_1',
        stepNumber: 1,
        type: LessonStepType.concept,
        title: '1. HTML — sahifaning skeleti',
        subtitle: 'Teqlar va ularning ma’nosi',
        content:
            'HTML sahifa tuzilişini teglar orqali belgilaydi. Har bir teg <tagnom> va </tagnom> körinişida oçilib-yopiladi.',
        highlightNotes: [
          '<html> — butun sahifani öraydi',
          '<body> — körinadigan mazmun',
          '<h1>–<h6> — sarlavhalar',
        ],
      ),
      const LessonStep(
        id: 'it_web_step_2',
        stepNumber: 2,
        type: LessonStepType.formula,
        title: '2. Oddiy sahifa namunasi',
        subtitle: 'Sarlavha va xatboşi',
        content:
            'Quyidagi kod sarlavha va bitta xatboşidan iborat minimal sahifa yaratadi.',
        formulaData: LessonFormulaData(
          latex: '<h1>Salom, dunyo!</h1><p>Birinçi sahifam.</p>',
          description: 'Sarlavha va xatboşi teglari.',
          variables: [
            {'symbol': '<h1>', 'meaning': 'Eng katta sarlavha'},
            {'symbol': '<p>', 'meaning': 'Xatboşi (abzats)'},
          ],
        ),
      ),
      const LessonStep(
        id: 'it_web_step_3',
        stepNumber: 3,
        type: LessonStepType.interactiveQuestion,
        title: '3. Amaliy Maşq',
        subtitle: 'HTML teglarni tanlaş',
        content: 'Boşqa sahifaga ötiş (link) uçun qaysi teg kerak?',
        interactiveQuestion: Question(
          id: 'q_it_web_q01',
          courseId: 'course_it',
          skillId: 'skill_it_web',
          text: 'Giperhavola (link) uçun qaysi HTML teği işlatiladi?',
          options: ['<a>', '<link>', '<href>', '<img>'],
          correctIndex: 0,
          difficulty: QuestionDifficulty.medium,
          explanation: '<a href="...">matn</a> — giperhavola yaratadi.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_it_web_reinf_01',
      courseId: 'course_it',
      skillId: 'skill_it_web',
      text: 'Mustahkamlaş: matn rangini özgartiruvçi CSS xossasi qaysi?',
      options: ['color', 'font-color', 'text-color', 'bgcolor'],
      correctIndex: 0,
      difficulty: QuestionDifficulty.easy,
      explanation: 'CSS’da matn rangi color xossasi bilan beriladi.',
    ),
  ),

  ...starterLessons,
  ...logicLessons,
};
