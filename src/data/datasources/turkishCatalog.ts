import catalog from '../../../content/turkish/catalog.json';
import type { Course } from '@/domain/entities/Course';
import type { Skill } from '@/domain/entities/Skill';
import {
  computeTysResult,
  formatTysScore,
  type TysBand,
  type TysSectionKey,
  type TysSectionScores,
} from '@/domain/assessment/tysScoring';

export type TurkishTysBand = TysBand;

export interface TurkishTysEstimate {
  band: TurkishTysBand;
  totalScore: number;
  sectionScores: TysSectionScores;
  failedMinimums: TysSectionKey[];
  labelUz: string;
  labelRu: string;
  labelEn: string;
  disclaimerUz: string;
  disclaimerRu: string;
  disclaimerEn: string;
}

/**
 * Computes approximate TYS B2–C1 band using official YEE section minimums
 * (Reading >= 8, Listening >= 6, Writing >= 16, Speaking >= 16).
 */
export function estimateTurkishTysBand(scores: TysSectionScores): TurkishTysEstimate {
  const res = computeTysResult(scores);
  const totalStr = formatTysScore(res.total);
  const disclaimerUz =
    'Çiziqli taxminiy şkala (rasmiy MTT/Rasch kalibrlaş emas). Yazma va Konuşma özini baholaş asosida hisoblanadi va Yunus Emre Enstitüsü rasmiy TYS sertifikatini bermaydi.';
  const disclaimerRu =
    'Линейная оценочная шкала (не официальная калибровка MTT/Rasch). Разделы Yazma и Konuşma основаны на самооценке и не заменяют официальный сертификат TYS (Yunus Emre Enstitüsü).';
  const disclaimerEn =
    'Linear estimated scale (not official MTT/Rasch calibration). Writing and Speaking are self-assessed and do not replace an official TYS certificate (Yunus Emre Enstitüsü).';

  if (res.band === 'below_minimum') {
    const failedStr = res.failedMinimums.join(', ');
    return {
      band: 'below_minimum',
      totalScore: res.total,
      sectionScores: res.sectionScores,
      failedMinimums: res.failedMinimums,
      labelUz: `Minimal bölim çegarasi bajarilmadi (${totalStr}/100 · yetmagan: ${failedStr})`,
      labelRu: `Не выполнен минимальный порог раздела (${totalStr}/100 · ниже порога: ${failedStr})`,
      labelEn: `Minimum section threshold not met (${totalStr}/100 · below threshold: ${failedStr})`,
      disclaimerUz,
      disclaimerRu,
      disclaimerEn,
    };
  }
  if (res.band === 'C1') {
    return {
      band: 'C1',
      totalScore: res.total,
      sectionScores: res.sectionScores,
      failedMinimums: [],
      labelUz: `TYS C1 taxminiy tayyorlik (${totalStr}/100 · 70–100 va barça minimumlar bajarilgan)`,
      labelRu: `Ориентировочный уровень TYS C1 (${totalStr}/100 · 70–100 и все минимумы выполнены)`,
      labelEn: `Estimated TYS C1 readiness (${totalStr}/100 · 70–100 with all minimums met)`,
      disclaimerUz,
      disclaimerRu,
      disclaimerEn,
    };
  }
  if (res.band === 'B2') {
    return {
      band: 'B2',
      totalScore: res.total,
      sectionScores: res.sectionScores,
      failedMinimums: [],
      labelUz: `TYS B2 taxminiy tayyorlik (${totalStr}/100 · 46–69 va barça minimumlar bajarilgan)`,
      labelRu: `Ориентировочный уровень TYS B2 (${totalStr}/100 · 46–69 и все минимумы выполнены)`,
      labelEn: `Estimated TYS B2 readiness (${totalStr}/100 · 46–69 with all minimums met)`,
      disclaimerUz,
      disclaimerRu,
      disclaimerEn,
    };
  }
  return {
    band: 'below_b2',
    totalScore: res.total,
    sectionScores: res.sectionScores,
    failedMinimums: [],
    labelUz: `B2 chegarasidan past (${totalStr}/100 · maqsad ≥ 46)`,
    labelRu: `Ниже порога B2 (${totalStr}/100 · цель ≥ 46)`,
    labelEn: `Below B2 threshold (${totalStr}/100 · target ≥ 46)`,
    disclaimerUz,
    disclaimerRu,
    disclaimerEn,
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
  subject: 'turkish',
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
