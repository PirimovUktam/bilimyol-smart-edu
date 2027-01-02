import { useTranslation } from '@/core/locales/useTranslation';
import { getLocalizedCourseDescription, getLocalizedCourseTitle } from '@/core/locales/courseLocalization';
import type { MessageKey } from '@/core/locales/messages';
import { useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import type { Course } from '@/domain/entities/Course';
import { hasStartedCourse } from '@/domain/personalization/learningStart';
import { Button } from '@/presentation/components/Button';
import { PageHeader } from '@/presentation/components/PageHeader';
import { SubjectSelector } from './SubjectSelector';

type CourseCategoryFacet = 'all' | 'stem' | 'languages' | 'digital';

const FACETS: ReadonlyArray<{ id: CourseCategoryFacet; labelKey: MessageKey }> = [
  { id: 'all', labelKey: 'elevation.filterAll' },
  { id: 'stem', labelKey: 'elevation.filterStem' },
  { id: 'languages', labelKey: 'elevation.filterLanguages' },
  { id: 'digital', labelKey: 'elevation.filterDigital' },
];

function matchesFacet(course: Course, facet: CourseCategoryFacet): boolean {
  if (facet === 'all') return true;
  if (facet === 'stem') {
    return course.subject === 'mathematics' || course.subject === 'physics' || course.id === 'course_physics_01';
  }
  if (facet === 'languages') {
    return course.subject === 'english' || course.subject === 'turkish' || course.id === 'course_turkish_01';
  }
  return course.subject === 'it' || course.subject === 'logic' || course.id === 'course_computer_literacy_01';
}

export function CourseSelectionView({ onSelectCourse }: { onSelectCourse: (courseId: string) => void }) {
  const { t } = useTranslation();
  const courses = useCourseStore((state) => state.courses);
  const activeCourseId = useCourseStore((state) => state.activeCourse?.id);
  const isLoading = useCourseStore((state) => state.isLoading);
  const error = useCourseStore((state) => state.error);
  const profile = useLearnerStore((state) => state.profile);
  const [query, setQuery] = useState('');
  const [activeFacet, setActiveFacet] = useState<CourseCategoryFacet>('all');
  const search = query.trim().toLowerCase();
  const isFiltered = search.length > 0 || activeFacet !== 'all';

  const visible = courses.filter((course) => {
    if (!matchesFacet(course, activeFacet)) return false;
    if (!search) return true;
    const localized = `${getLocalizedCourseTitle(course, t)} ${getLocalizedCourseDescription(course, t)} ${course.title} ${course.description}`;
    return localized.toLowerCase().includes(search);
  });

  const facetCounts: Record<CourseCategoryFacet, number> = {
    all: courses.length,
    stem: courses.filter((course) => matchesFacet(course, 'stem')).length,
    languages: courses.filter((course) => matchesFacet(course, 'languages')).length,
    digital: courses.filter((course) => matchesFacet(course, 'digital')).length,
  };

  const selected = courses.find((course) => course.id === activeCourseId);
  const completed = new Set(profile?.completedLessonIds);
  const completedByCourseId = Object.fromEntries(courses.map((course) => [
    course.id, course.lessons.filter((id) => completed.has(id)).length,
  ]));
  const progressByCourseId = Object.fromEntries(courses.filter((course) => course.lessons.length).map((course) => [
    course.id, 100 * completedByCourseId[course.id] / course.lessons.length,
  ]));

  const resetFilters = () => {
    setQuery('');
    setActiveFacet('all');
  };

  const choose = async (courseId: string) => {
    try {
      await useCourseStore.getState().selectCourseById(courseId);
      if (useCourseStore.getState().activeCourse?.id === courseId) onSelectCourse(courseId);
    } catch {
      // The selector displays the store error and remains available for retry.
    }
  };

  return (
    <div className="learning-page space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow={t('courses.subjects')}
        title={t('courses.chooseSubject')}
        highlightWord={t('courses.chooseHighlight')}
        description={t('courses.separateProgress')}
      />

      <div className="space-y-3 rounded-2xl border border-hairline bg-paper p-3.5 shadow-xs sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block min-w-0 flex-1 lg:max-w-sm">
            <span className="sr-only">{t('courses.search')}</span>
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slatefine" />
            <input
              id="course-selection-search"
              name="courseSearch"
              type="search"
              className="form-input min-h-11 w-full pr-4 pl-10"
              placeholder={t('courses.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          <div
            role="group"
            aria-label={t('dashboard.courseFilter')}
            className="flex flex-wrap items-center gap-2"
          >
            {FACETS.map((facet) => {
              const active = activeFacet === facet.id;
              return (
                <button
                  key={facet.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveFacet(facet.id)}
                  className={
                    'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:text-sm ' +
                    (active
                      ? 'border-transparent bg-[var(--color-cta)] text-white shadow-xs'
                      : 'border-hairline bg-sand text-ink hover:border-brand/45 hover:bg-brand-soft/60')
                  }
                >
                  <span>{t(facet.labelKey)}</span>
                  <span
                    className={
                      'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[12px] font-extrabold ' +
                      (active ? 'bg-white/20 text-white' : 'bg-paper text-slatefine')
                    }
                  >
                    {facetCounts[facet.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5 text-xs font-semibold text-slatefine">
          <p role="status" aria-live="polite">
            {t('elevation.coursesShown', { count: visible.length })}
          </p>
          {isFiltered && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-brand-dark transition-colors hover:bg-sand hover:text-ink"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              {t('elevation.resetFilters')}
            </button>
          )}
        </div>
      </div>

      {!isLoading && !error && visible.length === 0 && isFiltered ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-hairline bg-paper p-8 text-center">
          <p className="font-display text-base font-extrabold text-ink">{t('courses.empty')}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={resetFilters}
            leftIcon={<RotateCcw aria-hidden="true" className="size-4" />}
          >
            {t('elevation.resetFilters')}
          </Button>
        </div>
      ) : (
        <SubjectSelector
          courses={visible}
          selectedCourseId={selected && hasStartedCourse(selected, profile) ? selected.id : null}
          isLoading={isLoading}
          error={error}
          completedByCourseId={completedByCourseId}
          progressByCourseId={progressByCourseId}
          onSelect={choose}
          ariaLabel={t('courses.available')}
        />
      )}
    </div>
  );
}
