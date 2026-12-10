import { SubjectType } from '@/core/types/common';

export interface Course {
  id: string;
  title: string;
  titleRu?: string;
  subject: SubjectType;
  description: string;
  descriptionRu?: string;
  iconName: string;
  primaryColor: string;
  secondaryColor: string;
  primaryColorHex?: string;
  secondaryColorHex?: string;
  skills: string[]; // skill IDs
  lessons: string[]; // lesson IDs
  starterLessonId?: string;
  foundationLessonIds?: string[];
  totalStudentsEstimate?: number;
  isActive?: boolean;
}

export function getLocalizedCourseTitle(course: Pick<Course, 'title' | 'titleRu'>, language: 'uz' | 'ru' = 'uz'): string {
  return (language === 'ru' && course.titleRu?.trim()) ? course.titleRu.trim() : course.title;
}

export function getLocalizedCourseDescription(course: Pick<Course, 'description' | 'descriptionRu'>, language: 'uz' | 'ru' = 'uz'): string {
  return (language === 'ru' && course.descriptionRu?.trim()) ? course.descriptionRu.trim() : course.description;
}
