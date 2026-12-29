import englishRoadmapIndex from '../../../content/english/roadmap-index.json';
import logicRoadmapIndex from '../../../content/logic/roadmap-index.json';
import { Course } from '@/domain/entities/Course';
import { COMPUTER_LITERACY_COURSE, COMPUTER_LITERACY_SKILLS } from './computerLiteracyCatalog';
import { PHYSICS_COURSE } from './physicsCatalog';
import { TURKISH_COURSE } from './turkishCatalog';
import { MATH_ALL_LESSON_IDS, MATH_ALL_SKILL_IDS } from './mathCatalog';

export const SEED_COURSES: Course[] = [
  {
    id: 'course_math_01',
    title: 'Matematika',
    subject: 'mathematics',
    description: 'Mantiqiy fikrlaş, masalalar va funksiyalarni çuqur mustahkamlaş kursi.',
    iconName: 'Calculator',
    primaryColor: '#2563EB',
    secondaryColor: '#3B82F6',
    skills: MATH_ALL_SKILL_IDS,
    lessons: MATH_ALL_LESSON_IDS,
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
    skills: englishRoadmapIndex.skills,
    lessons: englishRoadmapIndex.lessonsOrder,
    starterLessonId: englishRoadmapIndex.starterLessonId,
    foundationLessonIds: englishRoadmapIndex.foundationLessonIds,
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
    lessons: logicRoadmapIndex.lessonIds,
    starterLessonId: 'lesson_logic_starter',
    foundationLessonIds: ['lesson_logic_starter', 'lesson_logic_foundation_02'],
    totalStudentsEstimate: 850,
  },
  PHYSICS_COURSE,
  TURKISH_COURSE,
];
