import catalog from '../../../content/computer-literacy/catalog.json';
import type { Course } from '@/domain/entities/Course';
import type { Skill } from '@/domain/entities/Skill';

const raw = catalog as unknown as {
  id: string;
  title: string;
  description: string;
  iconName: string;
  primaryColor: string;
  secondaryColor: string;
  starterLessonId: string;
  foundationLessonIds: string[];
  skills: Omit<Skill, 'courseId'>[];
  lessons: string[];
};

export const COMPUTER_LITERACY_COURSE: Course = {
  id: raw.id,
  title: raw.title,
  subject: 'it',
  description: raw.description,
  iconName: raw.iconName,
  primaryColor: raw.primaryColor,
  secondaryColor: raw.secondaryColor,
  skills: raw.skills.map((skill) => skill.id),
  lessons: raw.lessons,
  starterLessonId: raw.starterLessonId,
  foundationLessonIds: raw.foundationLessonIds,
  totalStudentsEstimate: 0,
};

export const COMPUTER_LITERACY_SKILLS: Skill[] = raw.skills.map((skill) => ({
  ...skill,
  courseId: raw.id,
}));
