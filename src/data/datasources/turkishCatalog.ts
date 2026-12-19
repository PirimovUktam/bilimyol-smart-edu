import catalog from '../../../content/turkish/catalog.json';
import type { Course } from '@/domain/entities/Course';
import type { Skill } from '@/domain/entities/Skill';

export type TurkishTysBand = 'C1' | 'B2' | 'below_b2';

export interface TurkishTysEstimate {
  band: TurkishTysBand;
  scorePct: number;
  labelUz: string;
  labelRu: string;
  disclaimerUz: string;
  disclaimerRu: string;
}

export function estimateTurkishTysBand(scorePct: number): TurkishTysEstimate {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(scorePct) ? scorePct : 0)));
  const disclaimerUz =
    'Bu natija BilimYo‘l ichki diagnostikasi bo‘lib, rasmiy Yunus Emre Enstitüsü TYS sertifikatini bermaydi.';
  const disclaimerRu =
    'Это внутренняя диагностика BilimYo‘l; она не заменяет официальный сертификат TYS (Yunus Emre Enstitüsü).';

  if (clamped >= 70) {
    return {
      band: 'C1',
      scorePct: clamped,
      labelUz: `TYS C1 tayyorlik darajasi (${clamped}/100 · 70–100 oraliq)`,
      labelRu: `Уровень готовности TYS C1 (${clamped}/100 · диапазон 70–100)`,
      disclaimerUz,
      disclaimerRu,
    };
  }
  if (clamped >= 46) {
    return {
      band: 'B2',
      scorePct: clamped,
      labelUz: `TYS B2 tayyorlik darajasi (${clamped}/100 · 46–69 oraliq)`,
      labelRu: `Уровень готовности TYS B2 (${clamped}/100 · диапазон 46–69)`,
      disclaimerUz,
      disclaimerRu,
    };
  }
  return {
    band: 'below_b2',
    scorePct: clamped,
    labelUz: `B2 chegarasidan past (${clamped}/100 · maqsad ≥ 46)`,
    labelRu: `Ниже порога B2 (${clamped}/100 · цель ≥ 46)`,
    disclaimerUz,
    disclaimerRu,
  };
}

const raw = catalog as unknown as {
  id: string;
  title: string;
  titleRu?: string;
  description: string;
  descriptionRu?: string;
  iconName: string;
  primaryColor: string;
  secondaryColor: string;
  starterLessonId: string;
  foundationLessonIds: string[];
  skills: string[];
  skillsMeta: Skill[];
  lessons: string[];
};

export const TURKISH_COURSE: Course = {
  id: raw.id,
  title: raw.title,
  ...(raw.titleRu ? { titleRu: raw.titleRu } : {}),
  subject: 'other',
  description: raw.description,
  ...(raw.descriptionRu ? { descriptionRu: raw.descriptionRu } : {}),
  iconName: raw.iconName,
  primaryColor: raw.primaryColor,
  secondaryColor: raw.secondaryColor,
  skills: raw.skills,
  lessons: raw.lessons,
  starterLessonId: raw.starterLessonId,
  foundationLessonIds: raw.foundationLessonIds,
  totalStudentsEstimate: 0,
};

export const TURKISH_SKILLS: Skill[] = raw.skillsMeta.map((skill) => ({
  ...skill,
  courseId: raw.id,
}));
