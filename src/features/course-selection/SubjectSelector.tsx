import { translate as t } from '@/core/locales/useTranslation';
import { useTranslation } from '@/core/locales/useTranslation';
import type { MessageKey } from '@/core/locales/messages';
import {
  getLocalizedCourseCategory,
  getLocalizedCourseDescription,
  getLocalizedCourseTitle,
} from '@/core/locales/courseLocalization';
import { ArrowRight, Atom, BookOpen, Brain, Calculator, Check, Languages, Monitor, ShieldCheck, type LucideIcon } from 'lucide-react';
import type { Course } from '@/domain/entities/Course';
import { Progress } from '@/presentation/components/Progress';
import { SectionState } from '@/presentation/components/SectionState';
import { getSubjectTone } from '@/presentation/subjectTone';

export type SubjectSelectorLayout = 'grid' | 'compact';

interface SubjectSelectorProps {
  courses: Course[];
  selectedCourseId?: string | null;
  isLoading?: boolean;
  error?: string | null;
  disabled?: boolean;
  layout?: SubjectSelectorLayout;
  progressByCourseId?: Record<string, number | null | undefined>;
  completedByCourseId?: Record<string, number>;
  onSelect: (courseId: string) => void | Promise<void>;
  ariaLabel?: string;
  className?: string;
}

const subjects: Record<Course['subject'], { icon: LucideIcon; category: string }> = {
  mathematics: { icon: Calculator, get category() { return t('courses.science'); } },
  english: { icon: Languages, get category() { return t('courses.foreign'); } },
  it: { icon: Monitor, get category() { return t('courses.digitalSkills'); } },
  logic: { icon: Brain, get category() { return t('shell.thinking'); } },
  physics: { icon: Atom, get category() { return t('courses.science'); } },
  turkish: { icon: Languages, get category() { return t('courses.foreign'); } },
  other: { icon: BookOpen, get category() { return t('courses.general'); } },
};

function getTrackKey(course: Course): MessageKey | null {
  if (course.id === 'course_computer_literacy_01' || course.subject === 'it') return 'elevation.trackComputer';
  if (course.id === 'course_physics_01' || course.subject === 'physics') return 'elevation.trackPhysics';
  if (course.id === 'course_turkish_01' || course.subject === 'turkish') return 'elevation.trackTurkish';
  if (course.subject === 'mathematics') return 'elevation.trackMath';
  if (course.subject === 'english') return 'elevation.trackEnglish';
  if (course.subject === 'logic') return 'elevation.trackLogic';
  return null;
}

export function SubjectSelector({
  courses, selectedCourseId, isLoading, error, disabled, layout = 'grid',
  progressByCourseId, completedByCourseId, onSelect, ariaLabel = t('courses.choose'), className = '',
}: SubjectSelectorProps) {
  const { t } = useTranslation();
  if (isLoading && courses.length === 0) return <SectionState kind="loading" title={t('courses.loading')} />;
  if (error && courses.length === 0) return <SectionState kind="error" title={t('courses.loadFailed')} description={error} />;
  if (courses.length === 0) return <SectionState title={t('courses.empty')} />;

  return (
    <div className={'space-y-4 ' + className} aria-busy={Boolean(isLoading)}>
      {error && (
        <p role="alert" className="rounded-2xl border border-coral/25 bg-rose-50 p-3.5 text-sm font-semibold text-coral dark:bg-rose-950/35">
          {error}
        </p>
      )}
      {isLoading && <p role="status" className="text-xs font-semibold text-brand">{t('courses.switching')}</p>}
      <div
        role="group"
        aria-label={ariaLabel}
        className={
          layout === 'compact'
            ? 'grid gap-3 lg:grid-cols-2'
            : 'grid gap-4 md:grid-cols-2'
        }
      >
        {courses.map((course) => {
          const subjectMeta = subjects[course.subject] ?? subjects.other;
          const Icon =
            course.id === 'course_computer_literacy_01'
              ? Monitor
              : course.id === 'course_physics_01'
              ? Atom
              : course.id === 'course_turkish_01'
              ? Languages
              : subjectMeta.icon;
          const subjectTone = getSubjectTone(course.subject);
          const localizedTitle = getLocalizedCourseTitle(course, t);
          const localizedDescription = getLocalizedCourseDescription(course, t);
          const rawCategory = getLocalizedCourseCategory(course, t);
          const category = rawCategory.trim().toLowerCase() === localizedTitle.trim().toLowerCase()
            ? null
            : rawCategory;
          const trackKey = getTrackKey(course);
          const selected = course.id === selectedCourseId;
          const progress = progressByCourseId?.[course.id];
          const completed = completedByCourseId?.[course.id];
          const lessons = course.lessons.length;
          const pct = progress != null ? Math.round(progress) : 0;

          return (
            <button
              key={course.id}
              type="button"
              disabled={Boolean(disabled || isLoading || course.isActive === false)}
              aria-pressed={selected}
              aria-label={t('dynamic.selectSubject', { title: localizedTitle }) + (selected ? t('dynamic.selectedSuffix') : '')}
              onClick={() => void onSelect(course.id)}
              className={
                'edtech-card-hover group flex min-h-11 min-w-0 cursor-pointer flex-col justify-between gap-4 rounded-2xl border bg-paper p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-65 sm:p-5 ' +
                (selected ? 'border-brand ring-2 ring-brand/25' : 'border-hairline')
              }
            >
              <span className="block min-w-0 space-y-3">
                <span className="flex items-start justify-between gap-3">
                  <span className={'grid size-11 shrink-0 place-items-center rounded-xl ' + subjectTone.tile}>
                    <Icon aria-hidden="true" className="size-5.5" />
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                    {(selected || category) && (
                      <span
                        className={
                          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold ' +
                          (selected ? 'bg-brand-soft text-brand-dark' : 'bg-sand text-slatefine')
                        }
                      >
                        {selected ? (
                          <>
                            <Check aria-hidden="true" className="size-3.5 shrink-0" />
                            {t('courses.selected')}
                          </>
                        ) : (
                          category
                        )}
                      </span>
                    )}
                    {trackKey && (
                      <span className="inline-flex max-w-full items-center rounded-full bg-brand-soft px-2.5 py-0.5 text-[12px] font-bold text-brand-dark">
                        {t(trackKey)}
                      </span>
                    )}
                  </span>
                </span>

                <span className="block min-w-0">
                  <span className="heading line-clamp-2 block break-words text-lg font-extrabold leading-snug text-ink">
                    {localizedTitle}
                  </span>
                  <span className="mt-1.5 line-clamp-2 block text-sm leading-relaxed text-slatefine">
                    {localizedDescription}
                  </span>
                  {course.id === 'course_turkish_01' && (
                    <span
                      data-testid="turkish-catalog-editorial-badge"
                      className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[12px] font-bold text-amber-800 dark:text-amber-200"
                    >
                      <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
                      {t('courses.turkishEditorialNotice')}
                    </span>
                  )}
                </span>
              </span>

              <span className="block min-w-0 space-y-3">
                <span className="block">
                  <span className="mb-1 flex items-center justify-between gap-2 text-xs text-slatefine">
                    <span>{t('courses.mastery')}</span>
                    <span className="font-mono font-bold text-ink">{pct}%</span>
                  </span>
                  <Progress value={pct} size="sm" tone={pct >= 80 ? 'emerald' : 'indigo'} ariaLabel={t('dynamic.lessonsProgress', { title: localizedTitle })} />
                </span>

                <span className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-xs font-semibold text-slatefine">
                  <span>{lessons > 0
                    ? completed == null ? t('dynamic.lessonCount', { count: lessons }) : t('dynamic.lessonCompletion', { done: completed, total: lessons })
                    : t('courses.noLessonCount')}</span>
                  <span className="inline-flex items-center gap-1 rounded-xl bg-brand-soft px-3 py-1.5 font-bold text-brand-dark transition-colors group-hover:bg-[var(--color-cta)] group-hover:text-white">
                    {selected ? t('courses.continue') : t('dynamic.select')}
                    <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
