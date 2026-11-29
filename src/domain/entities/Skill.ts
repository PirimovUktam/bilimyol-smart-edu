export type SkillId = string;

export interface Skill {
  id: SkillId;
  courseId: string;
  name: string;
  nameRu?: string;
  code: string;
  description: string;
  descriptionRu?: string;
  order: number;
  orderIndex?: number;
  iconName: string;
}

export function getLocalizedSkillName(skill: Pick<Skill, 'name' | 'nameRu'>, language: 'uz' | 'ru' = 'uz'): string {
  return (language === 'ru' && skill.nameRu?.trim()) ? skill.nameRu.trim() : skill.name;
}

export function getLocalizedSkillDescription(skill: Pick<Skill, 'description' | 'descriptionRu'>, language: 'uz' | 'ru' = 'uz'): string {
  return (language === 'ru' && skill.descriptionRu?.trim()) ? skill.descriptionRu.trim() : skill.description;
}

export interface SkillScore {
  skillId: SkillId;
  courseId: string;
  score: number; // 0 to 100
  lastUpdated: number;
  masteryLevel: 'needs_remediation' | 'developing' | 'proficient' | 'mastered';
  isWeakestFocus?: boolean;
}
