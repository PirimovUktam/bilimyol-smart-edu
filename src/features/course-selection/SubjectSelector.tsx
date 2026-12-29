import { translate as t } from '@/core/locales/useTranslation';
import { useTranslation } from '@/core/locales/useTranslation';
import {
  getLocalizedCourseCategory,
  getLocalizedCourseDescription,
  getLocalizedCourseTitle,
} from '@/core/locales/courseLocalization';
import { ArrowRight, Atom, BookOpen, Brain, Calculator, Check, Languages, Monitor, ShieldCheck, type LucideIcon } from 'lucide-react';
import type { Course } from '@/domain/entities/Course';
import { Progress } from '@/presentation/components/Progress';
import { SectionState } from '@/presentation/components/SectionState';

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

const subjects: Record<Course['subject'], { icon: LucideIcon; tone: string; category: string }> = {
  mathematics: { icon: Calculator, tone: 'bg-sand text-brand-dark', get category() { return t('courses.science'); } },
  english: { icon: Languages, tone: 'bg-sand text-brand-dark', get category() { return t('courses.foreign'); } },
  it: { icon: Monitor, tone: 'bg-sand text-brand-dark', get category() { return t('courses.digitalSkills'); } },
  logic: { icon: Brain, tone: 'bg-sand text-brand-dark', get category() { return t('shell.thinking'); } },
  physics: { icon: Atom, tone: 'bg-sand text-brand-dark', get category() { return t('courses.science'); } },
  turkish: { icon: Languages, tone: 'bg-sand text-brand-dark', get category() { return t('courses.foreign'); } },
  other: { icon: BookOpen, tone: 'bg-sand text-brand-dark', get category() { return t('courses.general'); } },
};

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
        <p role="alert" className="rounded-2xl border border-coral/25 bg-rose-50 p-3.5 text-sm font-semibold text-coral">
          {error}
        </p>
      )}
      {isLoading && <p role="status" className="text-xs font-semibold text-brand">{t('courses.switching')}</p>}
      <div
        role="group"
        aria-label={ariaLabel}
        className={
          layout === 'compact'
            ? 'grid divide-y divide-hairline border-y border-hairline lg:grid-cols-2 lg:gap-x-6'
            : 'grid divide-y divide-hairline border-y border-hairline'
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
          const { tone } = subjectMeta;
          const localizedTitle = getLocalizedCourseTitle(course, t);
          const localizedDescription = getLocalizedCourseDescription(course, t);
          const rawCategory = getLocalizedCourseCategory(course, t);
          const category = rawCategory.trim().toLowerCase() === localizedTitle.trim().toLowerCase()
            ? null
            : rawCategory;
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
                'group grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-2 py-3 text-left transition-colors hover:bg-sand disabled:cursor-not-allowed disabled:opacity-65 sm:px-4 ' +
                (layout === 'grid' ? 'md:grid-cols-[auto_minmax(0,1fr)_10rem_7rem] md:items-center md:[&>span]:col-auto ' : '') +
                (selected ? 'bg-brand/8' : '')
              }
            >
              <span className={'grid size-10 place-items-center rounded-xl ' + tone}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <span className="min-w-0">
                {(selected || category) && (
                  <span className="block text-xs font-semibold text-slatefine">
                    {selected ? (
                      <span className="inline-flex items-center gap-1 text-brand-dark">
                        <Check aria-hidden="true" className="size-3.5" />
                        {t('courses.selected')}
                      </span>
                    ) : (
                      category
                    )}
                  </span>
                )}
                <span className="heading line-clamp-2 block break-words text-lg font-extrabold leading-snug text-ink">{localizedTitle}</span>
                <span className="mt-1 block text-sm leading-snug text-slatefine">{localizedDescription}</span>
                {course.id === 'course_turkish_01' && (
                  <span
                    data-testid="turkish-catalog-editorial-badge"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200"
                  >
                    <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
                    {t('courses.turkishEditorialNotice')}
                  </span>
                )}
              </span>
              <span className="col-start-2 block">
                <span className="mb-1 flex items-center justify-between gap-2 text-xs text-slatefine">
                  <span>{t('courses.mastery')}</span><span className="font-mono font-bold text-ink">{pct}%</span>
                </span>
                <Progress value={pct} size="sm" tone={pct >= 80 ? 'emerald' : 'indigo'} ariaLabel={t('dynamic.lessonsProgress', { title: localizedTitle })} />
              </span>
              <span className="col-start-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slatefine">
                <span>{lessons > 0
                  ? completed == null ? t('dynamic.lessonCount', { count: lessons }) : t('dynamic.lessonCompletion', { done: completed, total: lessons })
                  : t('courses.noLessonCount')}</span>
                <span className="inline-flex items-center gap-1 font-bold text-brand-dark">
                  {selected ? t('courses.continue') : t('dynamic.select')}<ArrowRight aria-hidden="true" className="size-4" />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
