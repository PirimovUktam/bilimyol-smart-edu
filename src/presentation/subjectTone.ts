import type { Course } from '@/domain/entities/Course';

export interface SubjectTone {
  tile: string;
  bar: string;
}

export const SUBJECT_TONES: Record<Course['subject'], SubjectTone> = {
  mathematics: {
    tile: 'bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300',
    bar: 'bg-indigo-500',
  },
  english: {
    tile: 'bg-rose-500/12 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300',
    bar: 'bg-rose-500',
  },
  physics: {
    tile: 'bg-cyan-500/12 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300',
    bar: 'bg-cyan-500',
  },
  logic: {
    tile: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
    bar: 'bg-amber-500',
  },
  it: {
    tile: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
    bar: 'bg-emerald-500',
  },
  turkish: {
    tile: 'bg-violet-500/12 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300',
    bar: 'bg-violet-500',
  },
  other: {
    tile: 'bg-brand-soft text-brand-dark',
    bar: 'bg-brand',
  },
};

export function getSubjectTone(subject: Course['subject'] | undefined): SubjectTone {
  return (subject ? SUBJECT_TONES[subject] : undefined) ?? SUBJECT_TONES.other;
}
