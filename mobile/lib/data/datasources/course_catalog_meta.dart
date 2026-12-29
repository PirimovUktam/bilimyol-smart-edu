import '../../domain/entities/course.dart';

/// Lightweight course display metadata used by UI screens (e.g. Progress,
/// Roadmap) without pulling any `.g.dart` static curriculum or answer banks.
const String catalogMathCourseId = 'course_math_01';
const String catalogEnglishCourseId = 'course_eng_01';
const String catalogLogicCourseId = 'course_logic';
const String catalogComputerLiteracyCourseId = 'course_computer_literacy_01';
const String catalogPhysicsCourseId = 'course_physics_01';
const String catalogTurkishCourseId = 'course_turkish_01';

const List<String> catalogPhysicsFoundationLessonIds = [
  'lesson_phys_01_01',
  'lesson_phys_01_02',
  'lesson_phys_01_03',
];

const List<String> catalogTurkishFoundationLessonIds = [
  'lesson_tr_a1_01',
  'lesson_tr_a1_02',
];

const Course catalogMathCourse = Course(
  id: catalogMathCourseId,
  title: 'Matematika',
  titleRu: 'Математика',
  subject: SubjectType.mathematics,
  description:
      'Mantiqiy fikrlaş, masalalar va funksiyalarni çuqur mustahkamlaş kursi.',
  descriptionRu:
      'Курс для глубокого закрепления логического мышления, задач и функций.',
  iconName: 'calculator',
  primaryColorHex: '#2563EB',
  secondaryColorHex: '#3B82F6',
  skills: [],
  lessons: [],
  starterLessonId: 'lesson_math_starter',
  foundationLessonIds: ['lesson_math_starter', 'lesson_math_foundation_02'],
  totalStudentsEstimate: 1420,
);

const Course catalogEnglishCourse = Course(
  id: catalogEnglishCourseId,
  title: 'Ingliz tili',
  titleRu: 'Английский язык',
  subject: SubjectType.english,
  description:
      'Luğat, grammatika, tinglab tuşuniş va öqiş könikmalarini rivojlantiriş.',
  descriptionRu:
      'Развитие словарного запаса, грамматики, аудирования и навыков чтения.',
  iconName: 'headphones',
  primaryColorHex: '#14B8A6',
  secondaryColorHex: '#0D9488',
  skills: [],
  lessons: [],
  starterLessonId: 'lesson_eng_starter',
  foundationLessonIds: ['lesson_eng_starter', 'lesson_eng_foundation_02'],
  totalStudentsEstimate: 1890,
);

const Course catalogLogicCourse = Course(
  id: catalogLogicCourseId,
  title: 'Mantiq',
  titleRu: 'Логика',
  subject: SubjectType.logic,
  description:
      'Mulohaza, dalil va qonuniyatlarni 6 bosqiçda amaliy vaziyatlar bilan örganing.',
  descriptionRu:
      'Шесть этапов практики — от высказываний до проверки выводов.',
  iconName: 'brain',
  primaryColorHex: '#10B981',
  secondaryColorHex: '#059669',
  skills: [],
  lessons: [],
  starterLessonId: 'lesson_logic_starter',
  foundationLessonIds: ['lesson_logic_starter', 'lesson_logic_foundation_02'],
  totalStudentsEstimate: 850,
);

const Course catalogComputerLiteracyCourse = Course(
  id: catalogComputerLiteracyCourseId,
  title: 'Kompyuter savodxonligi',
  titleRu: 'Компьютерная грамотность',
  subject: SubjectType.it,
  description:
      'Noldan boşlab Windows, fayllar, internet, ofis dasturlari va raqamli xavfsizlikni amalda örganing.',
  descriptionRu:
      'Изучите с нуля Windows, файлы, интернет, офисные программы и цифровую безопасность на практике.',
  iconName: 'monitor',
  primaryColorHex: '#0F766E',
  secondaryColorHex: '#14B8A6',
  skills: [],
  lessons: [],
  starterLessonId: 'lesson_computer_00_01',
  foundationLessonIds: ['lesson_computer_00_01', 'lesson_computer_00_02'],
  totalStudentsEstimate: 0,
);

const Course catalogPhysicsCourse = Course(
  id: catalogPhysicsCourseId,
  title: 'Fizika',
  titleRu: 'Физика',
  subject: SubjectType.physics,
  description:
      'Fizikani 0 dan Milliy sertifikat A+ darajasigaça interaktiv virtual laboratoriyalar, jonli grafiklar, bosqiçli masalalar va testlar orqali çuqur örganing.',
  descriptionRu:
      'Полный интерактивный курс физики с нуля до уровня A+ Национального сертификата с виртуальными лабораториями и графиками.',
  iconName: 'atom',
  primaryColorHex: '#7C3AED',
  secondaryColorHex: '#4F46E5',
  skills: [],
  lessons: [],
  starterLessonId: 'lesson_phys_01_01',
  foundationLessonIds: catalogPhysicsFoundationLessonIds,
  totalStudentsEstimate: 0,
);

const Course catalogTurkishCourse = Course(
  id: catalogTurkishCourseId,
  title: 'Turk tili',
  titleRu: 'Турецкий язык',
  subject: SubjectType.turkish,
  description:
      'Turk tili: A1–B2 asosiy kurs, C1–C2 kiriş modullari va töliq 180 daqiqalik TYS B2–C1 mock imtihon.',
  descriptionRu:
      'Турецкий язык: базовый курс A1–B2, вводные модули C1–C2 и полный 180-минутный пробный экзамен TYS B2–C1.',
  iconName: 'languages',
  primaryColorHex: '#E11D48',
  secondaryColorHex: '#0284C7',
  skills: [],
  lessons: [],
  starterLessonId: 'lesson_tr_a1_01',
  foundationLessonIds: catalogTurkishFoundationLessonIds,
  totalStudentsEstimate: 0,
);
