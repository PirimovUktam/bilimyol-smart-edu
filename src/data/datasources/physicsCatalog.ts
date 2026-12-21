import catalog from '../../../content/physics/catalog.json';
import type { Course } from '@/domain/entities/Course';
import type { PhysicsAssessmentTier } from '@/domain/entities/Question';
import type { Skill } from '@/domain/entities/Skill';

export const PHYSICS_TIER_LABELS: Record<PhysicsAssessmentTier, { uz: string; ru: string }> = {
  beginner: { uz: 'Beginner · Boshlang‘ich', ru: 'Beginner · Базовый' },
  intermediate: { uz: 'Intermediate · O‘rta', ru: 'Intermediate · Средний' },
  advanced: { uz: 'Advanced · Yuqori', ru: 'Advanced · Продвинутый' },
  national_certificate: { uz: 'Milliy sertifikat', ru: 'Национальный сертификат' },
  aplus_challenge: { uz: 'A+ Challenge', ru: 'A+ Challenge' },
};

export const PHYSICS_DOMAIN_LABELS: Record<string, { uz: string; ru: string; shortUz: string; shortRu: string }> = {
  phys_m01: {
    uz: '1-modul · Fizika asoslari',
    ru: 'Модуль 1 · Основы физики',
    shortUz: 'Fizika asoslari',
    shortRu: 'Основы физики',
  },
  phys_m02: {
    uz: '2-modul · Mexanika',
    ru: 'Модуль 2 · Механика',
    shortUz: 'Mexanika',
    shortRu: 'Механика',
  },
  phys_m03: {
    uz: '3-modul · Molekulyar fizika va termodinamika',
    ru: 'Модуль 3 · Молекулярная физика и термодинамика',
    shortUz: 'MKN va Termodinamika',
    shortRu: 'МКТ и Термодинамика',
  },
  phys_m04: {
    uz: '4-modul · Elektr va magnitizm',
    ru: 'Модуль 4 · Электричество и магнетизм',
    shortUz: 'Elektrodinamika',
    shortRu: 'Электродинамика',
  },
  phys_m05: {
    uz: '5-modul · Tebranishlar va to‘lqinlar',
    ru: 'Модуль 5 · Колебания и волны',
    shortUz: 'Tebranish va to‘lqinlar',
    shortRu: 'Колебания и волны',
  },
  phys_m06: {
    uz: '6-modul · Optika',
    ru: 'Модуль 6 · Оптика',
    shortUz: 'Optika',
    shortRu: 'Оптика',
  },
  phys_m07: {
    uz: '7-modul · Nisbiylik nazariyasi',
    ru: 'Модуль 7 · Теория относительности',
    shortUz: 'Nisbiylik nazariyasi',
    shortRu: 'Теория относительности',
  },
  phys_m08: {
    uz: '8-modul · Kvant va yadro fizikasi',
    ru: 'Модуль 8 · Квантовая и ядерная физика',
    shortUz: 'Kvant va yadro',
    shortRu: 'Квант и ядро',
  },
};

export type PhysicsCertificateGradeBand = 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'below';

export interface PhysicsCertificateEstimate {
  band: PhysicsCertificateGradeBand;
  approxScaledScore: number;
  labelUz: string;
  labelRu: string;
}

export function estimatePhysicsCertificateGrade(scorePct: number): PhysicsCertificateEstimate {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(scorePct) ? scorePct : 0));
  if (clamped >= 90) {
    const approx = Math.round(70 + ((clamped - 90) / 10) * 15);
    return {
      band: 'A+',
      approxScaledScore: approx,
      labelUz: `A+ daraja (~${approx} ball · Maksimal imtiyoz, 70+ shkala)`,
      labelRu: `Уровень A+ (~${approx} баллов · Максимальная льгота, шкала 70+)`,
    };
  }
  if (clamped >= 82) {
    const approx = Math.round(65 + ((clamped - 82) / 8) * 4.5);
    return {
      band: 'A',
      approxScaledScore: approx,
      labelUz: `A daraja (~${approx} ball · Maksimal imtiyoz, 65–69,9 shkala)`,
      labelRu: `Уровень A (~${approx} баллов · Максимальная льгота, 65–69,9)`,
    };
  }
  if (clamped >= 74) {
    const approx = Math.round(60 + ((clamped - 74) / 8) * 4.5);
    return {
      band: 'B+',
      approxScaledScore: approx,
      labelUz: `B+ daraja (~${approx} ball · Proporsional ball, 60–64,9 shkala)`,
      labelRu: `Уровень B+ (~${approx} баллов · Пропорциональный балл, 60–64,9)`,
    };
  }
  if (clamped >= 65) {
    const approx = Math.round(55 + ((clamped - 65) / 9) * 4.5);
    return {
      band: 'B',
      approxScaledScore: approx,
      labelUz: `B daraja (~${approx} ball · Proporsional ball, 55–59,9 shkala)`,
      labelRu: `Уровень B (~${approx} баллов · Пропорциональный балл, 55–59,9)`,
    };
  }
  if (clamped >= 55) {
    const approx = Math.round(50 + ((clamped - 55) / 10) * 4.5);
    return {
      band: 'C+',
      approxScaledScore: approx,
      labelUz: `C+ daraja (~${approx} ball · Proporsional ball, 50–54,9 shkala)`,
      labelRu: `Уровень C+ (~${approx} баллов · Пропорциональный балл, 50–54,9)`,
    };
  }
  if (clamped >= 46) {
    const approx = Math.round(46 + ((clamped - 46) / 9) * 3.5);
    return {
      band: 'C',
      approxScaledScore: approx,
      labelUz: `C daraja (~${approx} ball · Sertifikat chegarasi, 46–49,9 shkala)`,
      labelRu: `Уровень C (~${approx} баллов · Базовый сертификат, 46–49,9)`,
    };
  }
  const approx = Math.round((clamped / 46) * 45);
  return {
    band: 'below',
    approxScaledScore: approx,
    labelUz: `Sertifikat chegarasidan past (~${approx} ball < 46 ball)`,
    labelRu: `Ниже порога сертификата (~${approx} баллов < 46)`,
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
  skills: Omit<Skill, 'courseId' | 'iconName'>[];
  lessons: string[];
};

export const PHYSICS_COURSE: Course = {
  id: raw.id,
  title: raw.title,
  ...(raw.titleRu ? { titleRu: raw.titleRu } : {}),
  subject: 'physics',
  description: raw.description,
  ...(raw.descriptionRu ? { descriptionRu: raw.descriptionRu } : {}),
  iconName: raw.iconName,
  primaryColor: raw.primaryColor,
  secondaryColor: raw.secondaryColor,
  skills: raw.skills.map((skill) => skill.id),
  lessons: raw.lessons,
  starterLessonId: raw.starterLessonId,
  foundationLessonIds: raw.foundationLessonIds,
  totalStudentsEstimate: 0,
};

export const PHYSICS_SKILLS: Skill[] = raw.skills.map((skill) => ({
  ...skill,
  courseId: raw.id,
  iconName: 'Atom',
}));
