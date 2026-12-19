import logic from '../../../content/logic/published.json';
import { Course } from '@/domain/entities/Course';
import { ENGLISH_A1_CURRICULUM_META } from './english/a1';
import { ENGLISH_ALL_LESSONS_ORDER } from './english';
import { COMPUTER_LITERACY_COURSE, COMPUTER_LITERACY_SKILLS } from './computerLiteracyCatalog';
import { PHYSICS_COURSE } from './physicsCatalog';
import { TURKISH_COURSE } from './turkishCatalog';

export const SEED_COURSES: Course[] = [
  {
    id: 'course_math_01',
    title: 'Matematika',
    subject: 'mathematics',
    description: 'Mantiqiy fikrlaş, masalalar va funksiyalarni çuqur mustahkamlaş kursi.',
    iconName: 'Calculator',
    primaryColor: '#2563EB',
    secondaryColor: '#3B82F6',
    skills: ['skill_math_algebra', 'skill_math_equations', 'skill_math_functions', 'skill_math_graphs'],
    lessons: ['lesson_math_algebra_01', 'lesson_math_equations_01', 'lesson_math_functions_01', 'lesson_math_functions_02', 'lesson_math_functions_03', 'lesson_math_starter', 'lesson_math_foundation_02'],
    starterLessonId: 'lesson_math_starter',
    foundationLessonIds: ['lesson_math_starter', 'lesson_math_foundation_02'],
    totalStudentsEstimate: 1420,
  },
  {
    id: 'course_eng_01',
    title: 'Ingliz tili',
    subject: 'english',
    description: 'Luğat, grammatika, tinglab tuşuniş va öqiş könikmalarini rivojlantiriş.',
    iconName: 'Headphones',
    primaryColor: '#14B8A6',
    secondaryColor: '#0D9488',
    skills: ENGLISH_A1_CURRICULUM_META.skills,
    lessons: ENGLISH_ALL_LESSONS_ORDER,
    starterLessonId: ENGLISH_A1_CURRICULUM_META.starterLessonId,
    foundationLessonIds: ENGLISH_A1_CURRICULUM_META.foundationLessonIds,
    totalStudentsEstimate: 1890,
  },
  {
    ...COMPUTER_LITERACY_COURSE,
    subject: 'it',
    skills: COMPUTER_LITERACY_SKILLS.map((skill) => skill.id),
    lessons: COMPUTER_LITERACY_COURSE.lessons,
    totalStudentsEstimate: 0,
  },
  {
    id: 'course_logic',
    title: 'Mantiq',
    subject: 'logic',
    description: 'Mulohaza, dalil va qonuniyatlarni 6 bosqiçda amaliy vaziyatlar bilan örganing.',
    iconName: 'Brain',
    primaryColor: '#10B981',
    secondaryColor: '#059669',
    skills: ['skill_logic_puzzles', 'skill_logic_patterns'],
    lessons: logic.lessons.map((lesson) => lesson.id),
    starterLessonId: 'lesson_logic_starter',
    foundationLessonIds: ['lesson_logic_starter', 'lesson_logic_foundation_02'],
    totalStudentsEstimate: 850,
  },
  PHYSICS_COURSE,
  TURKISH_COURSE,
];
