import { translate, useTranslation } from '@/core/locales/useTranslation';
import { AppLogger } from '@/core/runtime/appLogger';
import React, { memo, useCallback, useEffect, useRef, useState, useTransition } from 'react';
import {
  ShieldAlert,
  PlusCircle,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  BookOpen,
  Target,
  FileText,
  HelpCircle,
  Edit3,
  Trash2,
  Archive,
  Eye,
  EyeOff,
  Check,
} from 'lucide-react';
import { Button } from '../../presentation/components/Button';
import { Modal } from '../../presentation/components/Modal';
import type { SubjectType } from '@/core/types/common';
import { Card } from '../../presentation/components/Card';
import { Badge } from '../../presentation/components/Badge';
import {
  adminContentService,
  AdminCourseRecord,
  AdminSkillRecord,
  AdminLessonRecord,
  AdminQuestionRecord,
} from '@/app/services/adminCmsClient';
import { getLocalizedCourseDescription, getLocalizedCourseTitle } from '../../domain/entities/Course';
import { Skill } from '../../domain/entities/Skill';
import type { LessonStep, LessonStepType } from '../../domain/entities/Lesson';
import type { Question } from '../../domain/entities/Question';

type AdminTab = 'courses' | 'skills' | 'lessons' | 'questions';
type ListedLesson = Omit<AdminLessonRecord, 'steps' | 'reinforcementExercise'>;
type PendingDelete = {
  kind: 'course' | 'skill' | 'lesson' | 'question';
  id: string;
  message: string;
};

const STEP_TYPE_VALUES: LessonStepType[] = [
  'concept',
  'formula',
  'visual_example',
  'audio_simulation',
  'flashcard',
  'interactive_question',
];

function createEmptyLessonStep(stepNumber: number): LessonStep {
  return {
    id: `step_${Date.now()}_${stepNumber}`,
    stepNumber,
    type: 'concept',
    title: '',
    content: '',
  };
}

function createEmptyLessonQuestion(id: string, courseId: string, skillId: string): Question {
  return {
    id,
    courseId,
    skillId,
    text: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    difficulty: 'medium',
    explanation: '',
  };
}

type TranslateFn = ReturnType<typeof useTranslation>['t'];

interface AdminCourseCardProps {
  course: AdminCourseRecord;
  language: 'uz' | 'ru';
  t: TranslateFn;
  onToggleArchive: (courseId: string, currentArchived: boolean) => void;
  onEdit: (course: AdminCourseRecord) => void;
  onDelete: (courseId: string) => void;
}

const AdminCourseCard = memo<AdminCourseCardProps>(function AdminCourseCard({
  course: c,
  language,
  t,
  onToggleArchive,
  onEdit,
  onDelete,
}) {
  return (
    <Card className="p-5 border-hairline flex flex-col justify-between hover:shadow-md transition-shadow">
      <div>
        <div className="flex items-center justify-between mb-3">
          <span
            className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white shadow-sm"
            style={{ backgroundColor: c.primaryColorHex }}
          >
            <BookOpen className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="flex items-center gap-1.5">
            <Badge variant={c.isActive ? 'emerald' : 'slate'}>
              {c.isActive ? t('admin.visible') : t('admin.hidden')}
            </Badge>
            {c.isArchived && <Badge variant="rose">{t('admin.archived')}</Badge>}
          </div>
        </div>
        <h3 className="text-base font-bold text-ink">{getLocalizedCourseTitle(c, language)}</h3>
        <p className="text-xs text-slatefine mt-1 line-clamp-2">
          {getLocalizedCourseDescription(c, language) || t('admin.noDescription')}
        </p>
        <div className="mt-4 flex items-center gap-3 text-xs text-slatefine font-mono">
          <span>ID: {c.id}</span>
          {c.lessons.length > 0 ? (
            <span>• {t('dynamic.lessonCount', { count: c.lessons.length })}</span>
          ) : c.skills.length > 0 ? (
            <span>
              • {t('admin.skillsCount')}
              {c.skills.length})
            </span>
          ) : (
            <span>• {c.subject}</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-4 border-t border-hairline mt-4">
        <button
          type="button"
          onClick={() => onToggleArchive(c.id, Boolean(c.isArchived))}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-hairline hover:bg-sand text-slatefine transition-colors cursor-pointer"
          title={c.isArchived ? t('admin.unarchive') : t('admin.archive')}
          aria-label={c.isArchived ? t('admin.unarchive') : t('admin.archive')}
        >
          <Archive className="w-4 h-4" aria-hidden="true" />
        </button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onEdit(c)}
          className="min-h-11 gap-1 text-xs"
        >
          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
          {t('admin.edit')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t('admin.delete')}
          title={t('admin.delete')}
          onClick={() => onDelete(c.id)}
          className="min-h-11 min-w-11 text-coral hover:bg-coral/5 dark:hover:bg-coral/30 gap-1 text-xs"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
});

interface AdminSkillRowProps {
  skill: AdminSkillRecord;
  t: TranslateFn;
  onToggleArchive: (skillId: string, currentArchived: boolean) => void;
  onEdit: (skill: AdminSkillRecord) => void;
  onDelete: (skillId: string) => void;
}

const AdminSkillRow = memo<AdminSkillRowProps>(function AdminSkillRow({
  skill: s,
  t,
  onToggleArchive,
  onEdit,
  onDelete,
}) {
  return (
    <tr className="hover:bg-sand/40 transition-colors">
      <td className="py-3 pl-2 font-bold text-ink font-mono">#{s.orderIndex}</td>
      <td className="py-3 font-bold text-ink">
        <div className="flex items-center gap-1.5">
          <span>{s.name}</span>
          {s.isArchived && <Badge variant="rose">{t('admin.archived')}</Badge>}
        </div>
      </td>
      <td className="py-3">
        <span className="px-2 py-0.5 rounded-md bg-sand font-mono text-[11px] font-semibold text-ink">
          {s.code}
        </span>
      </td>
      <td className="py-3 text-slatefine max-w-xs truncate">{s.description || '—'}</td>
      <td className="py-3 pr-2 text-right">
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => onToggleArchive(s.id, Boolean(s.isArchived))}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-hairline hover:bg-sand text-slatefine transition-colors cursor-pointer"
            title={s.isArchived ? t('admin.unarchive') : t('admin.archive')}
            aria-label={s.isArchived ? t('admin.unarchive') : t('admin.archive')}
          >
            <Archive className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t('admin.edit')}
            title={t('admin.edit')}
            onClick={() => onEdit(s)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-sand text-brand transition-colors cursor-pointer"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t('admin.delete')}
            title={t('admin.delete')}
            onClick={() => onDelete(s.id)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-coral/5 text-coral transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
});

interface AdminLessonCardProps {
  lesson: ListedLesson;
  editingLesson: boolean;
  t: TranslateFn;
  onTogglePublish: (lessonId: string, currentPublished: boolean) => void;
  onToggleArchive: (lessonId: string, currentArchived: boolean) => void;
  onEdit: (lesson: ListedLesson) => void;
  onDelete: (lessonId: string) => void;
}

const AdminLessonCard = memo<AdminLessonCardProps>(function AdminLessonCard({
  lesson: l,
  editingLesson,
  t,
  onTogglePublish,
  onToggleArchive,
  onEdit,
  onDelete,
}) {
  return (
    <Card className="p-5 border-hairline flex flex-col justify-between hover:shadow-md transition-shadow">
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-mono text-slatefine">
            {t('admin.duration')}
            {l.estimatedMinutes} {t('courses.minutes')}
          </span>
          <div className="flex items-center gap-1.5">
            <Badge variant={l.isPublished ? 'emerald' : 'slate'}>
              {l.isPublished ? t('admin.published') : t('admin.draftHidden')}
            </Badge>
            {l.isArchived && <Badge variant="rose">{t('admin.archived')}</Badge>}
          </div>
        </div>
        <h3 className="text-base font-bold text-ink">{l.title}</h3>
        <p className="text-xs text-slatefine mt-1 line-clamp-2">{l.summary || t('admin.noSummary')}</p>
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-hairline mt-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTogglePublish(l.id, l.isPublished)}
            className={`min-h-11 px-3 py-1 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1 cursor-pointer ${
              l.isPublished
                ? 'bg-[var(--status-amber-bg)] text-[var(--status-amber-fg)] border-[var(--status-amber-border)] hover:opacity-90'
                : 'bg-[var(--status-emerald-bg)] text-[var(--status-emerald-fg)] border-[var(--status-emerald-border)] hover:opacity-90'
            }`}
          >
            {l.isPublished ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{l.isPublished ? t('admin.draftAction') : t('admin.publish')}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleArchive(l.id, l.isArchived)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-hairline hover:bg-sand text-slatefine transition-colors cursor-pointer"
            title={l.isArchived ? t('admin.unarchive') : t('admin.archive')}
            aria-label={l.isArchived ? t('admin.unarchive') : t('admin.archive')}
          >
            <Archive className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={editingLesson}
            aria-label={t('admin.edit')}
            title={t('admin.edit')}
            onClick={() => onEdit(l)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-sand text-brand transition-colors cursor-pointer"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t('admin.delete')}
            title={t('admin.delete')}
            onClick={() => onDelete(l.id)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-coral/5 text-coral transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </Card>
  );
});

interface AdminQuestionCardProps {
  question: AdminQuestionRecord;
  index: number;
  t: TranslateFn;
  onToggleArchive: (questionId: string, currentArchived: boolean) => void;
  onEdit: (question: AdminQuestionRecord) => void;
  onDelete: (questionId: string) => void;
}

const AdminQuestionCard = memo<AdminQuestionCardProps>(function AdminQuestionCard({
  question: q,
  index: qIdx,
  t,
  onToggleArchive,
  onEdit,
  onDelete,
}) {
  return (
    <Card className="p-4 border-hairline space-y-3 hover:border-brand/25 transition-colors">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs font-bold text-slatefine">#{qIdx + 1}</span>
            <Badge variant={q.difficulty === 'easy' ? 'emerald' : q.difficulty === 'hard' ? 'rose' : 'amber'}>
              {q.difficulty}
            </Badge>
            {q.isPlacement && <Badge variant="indigo">{t('admin.diagnostic')}</Badge>}
            {q.isArchived && <Badge variant="rose">{t('admin.archived')}</Badge>}
            <span className="text-[11px] font-mono text-slatefine">({q.skillId})</span>
          </div>
          <p className="text-sm font-semibold text-ink">{q.text}</p>
          {q.formulaLatex && (
            <div className="text-xs font-mono text-[var(--status-blue-fg)] bg-[var(--status-blue-bg)] px-2 py-0.5 rounded mt-1 inline-block">
              {q.formulaLatex}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleArchive(q.id, Boolean(q.isArchived))}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-hairline hover:bg-sand text-slatefine transition-colors cursor-pointer"
            title={q.isArchived ? t('admin.unarchive') : t('admin.archive')}
            aria-label={q.isArchived ? t('admin.unarchive') : t('admin.archive')}
          >
            <Archive className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t('admin.edit')}
            title={t('admin.edit')}
            onClick={() => onEdit(q)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-sand text-brand cursor-pointer"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t('admin.delete')}
            title={t('admin.delete')}
            onClick={() => onDelete(q.id)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-coral/5 text-coral cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Question Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
        {q.options.map((opt, oIdx) => {
          const isCorrect = q.correctIndex === oIdx;
          return (
            <div
              key={oIdx}
              className={`p-2 rounded-lg border flex items-center justify-between ${
                isCorrect
                  ? 'bg-[var(--status-emerald-bg)] border-[var(--status-emerald-border)] font-bold text-[var(--status-emerald-fg)]'
                  : 'bg-sand/50 border-hairline text-ink'
              }`}
            >
              <span>
                {String.fromCharCode(65 + oIdx)}) {opt}
              </span>
              {isCorrect && (
                <span className="flex items-center gap-0.5 text-[var(--status-emerald-fg)] text-[10px] font-black uppercase">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('assessment.correct')}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {q.explanation && (
        <p className="text-[11px] text-slatefine italic border-t border-hairline/50 pt-2">
          💡 <strong>{t('admin.explanation')}</strong> {q.explanation}
        </p>
      )}
    </Card>
  );
});

export const AdminDashboardView: React.FC = () => {
  const { language, t } = useTranslation();
  const [activeTab, setActiveTab] = useState<AdminTab>('courses');
  const [, startTransition] = useTransition();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // CMS Content States
  const [courses, setCourses] = useState<AdminCourseRecord[]>([]);
  const [skills, setSkills] = useState<AdminSkillRecord[]>([]);
  const [lessons, setLessons] = useState<ListedLesson[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionRecord[]>([]);
  const [isCmsLoading, setIsCmsLoading] = useState(true);
  const [courseLoading, setCourseLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [listFailed, setListFailed] = useState(false);
  const [editingLesson, setEditingLesson] = useState(false);
  const [skillChoices, setSkillChoices] = useState<{ courseId: string; rows: Pick<Skill, 'id' | 'name'>[] }>();
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const deletingRef = useRef(false);


  // Filter state for Skills/Lessons/Questions
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>('');
  const [selectedSkillFilter, setSelectedSkillFilter] = useState<string>('');

  // Course Form Modal state
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [courseForm, setCourseForm] = useState<Partial<AdminCourseRecord>>({
    id: '',
    title: '',
    description: '',
    subject: 'mathematics',
    primaryColorHex: '#3550d6',
    secondaryColorHex: '#0d9ad6',
    isActive: true,
    isArchived: false,
  });

  // Skill Form Modal state
  const [showSkillModal, setShowSkillModal] = useState(false);
  const [skillForm, setSkillForm] = useState<Partial<AdminSkillRecord>>({
    id: '',
    courseId: 'course_math_01',
    name: '',
    code: '',
    description: '',
    orderIndex: 1,
    isArchived: false,
  });

  // Lesson Form Modal state
  const [showLessonModal, setShowLessonModal] = useState(false);
  const [lessonForm, setLessonForm] = useState<Partial<AdminLessonRecord>>({
    id: '',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    title: '',
    summary: '',
    estimatedMinutes: 15,
    steps: [],
    reinforcementExercise: null,
    isPublished: true,
    isArchived: false,
  });

  // Question Form Modal state
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [questionForm, setQuestionForm] = useState<{
    id: string;
    courseId: string;
    skillId: string;
    text: string;
    option0: string;
    option1: string;
    option2: string;
    option3: string;
    correctIndex: number;
    difficulty: 'easy' | 'medium' | 'hard';
    explanation: string;
    formulaLatex: string;
    isPlacement: boolean;
  }>({
    id: '',
    courseId: 'course_math_01',
    skillId: 'skill_math_algebra',
    text: '',
    option0: '',
    option1: '',
    option2: '',
    option3: '',
    correctIndex: 0,
    difficulty: 'medium',
    explanation: '',
    formulaLatex: '',
    isPlacement: false,
  });

  const refresh = () => setReload((value) => value + 1);
  const chooseCourse = (id: string) => {
    setSelectedCourseFilter(id);
    setSelectedSkillFilter('');
    setPage(0);
  };

  useEffect(() => {
    let active = true;
    setCourseLoading(true);
    void adminContentService.getCourses().then((items) => {
      if (!active) return;
      setCourses(items);
      setSelectedCourseFilter((id) => items.some((item) => item.id === id) ? id : items[0]?.id ?? '');
    }, () => {
      if (active) setStatusMsg({ text: translate('admin.loadFailed'), isError: true });
    }).finally(() => { if (active) setCourseLoading(false); });
    return () => { active = false; };
  }, [reload]);

  const prevListScopeRef = useRef<string>('');
  useEffect(() => {
    const scopeKey = `${activeTab}|${selectedCourseFilter}|${selectedSkillFilter}|${page}`;
    const scopeChanged = prevListScopeRef.current !== scopeKey;
    prevListScopeRef.current = scopeKey;
    setListFailed(false);
    if (scopeChanged) {
      setHasMore(false);
      setSkills([]);
      setLessons([]);
      setQuestions([]);
    }
    if (activeTab === 'courses' || !selectedCourseFilter) {
      setIsCmsLoading(false);
      return;
    }
    let active = true;
    if (scopeChanged) {
      setIsCmsLoading(true);
    }
    const reconcileRows = <Row extends { id: string }>(prev: Row[], next: Row[]): Row[] => {
      if (prev.length === 0) return next;
      const prevById = new Map(prev.map((item) => [item.id, item]));
      return next.map((item) => {
        const existing = prevById.get(item.id);
        if (!existing) return item;
        const keys = Object.keys(item) as Array<keyof Row>;
        const prevKeys = Object.keys(existing) as Array<keyof Row>;
        if (
          keys.length === prevKeys.length &&
          keys.every((k) => {
            const a = existing[k];
            const b = item[k];
            if (Object.is(a, b)) return true;
            if (Array.isArray(a) && Array.isArray(b)) {
              return a.length === b.length && a.every((v, idx) => Object.is(v, b[idx]));
            }
            return false;
          })
        ) {
          return existing;
        }
        return item;
      });
    };
    const update =
      <Row extends { id: string }>(setRows: React.Dispatch<React.SetStateAction<Row[]>>) =>
      ({ rows, hasMore }: { rows: Row[]; hasMore: boolean }) => {
        if (!active) return;
        if (!rows.length && page > 0) {
          setPage(page - 1);
          return;
        }
        setRows((prev) => reconcileRows(prev, rows));
        setHasMore(hasMore);
      };
    const request = activeTab === 'skills'
      ? adminContentService.getSkills(selectedCourseFilter, page).then(update(setSkills))
      : activeTab === 'lessons'
        ? adminContentService.getLessons(selectedCourseFilter, page).then(update(setLessons))
        : adminContentService.getQuestions(selectedCourseFilter, selectedSkillFilter, page).then(update(setQuestions));
    void request.catch(() => { if (active) setListFailed(true); })
      .finally(() => { if (active) setIsCmsLoading(false); });
    return () => { active = false; };
  }, [activeTab, selectedCourseFilter, selectedSkillFilter, page, reload]);

  const optionCourse = showLessonModal ? lessonForm.courseId : showQuestionModal ? questionForm.courseId
    : activeTab === 'questions' ? selectedCourseFilter : undefined;
  useEffect(() => {
    if (!optionCourse) return;
    let active = true;
    void adminContentService.getSkillOptions(optionCourse).then((rows) => {
      if (active) setSkillChoices({ courseId: optionCourse, rows });
    }, () => {
      if (active) setStatusMsg({ text: translate('admin.loadFailed'), isError: true });
    });
    return () => { active = false; };
  }, [optionCourse, reload]);
  const options = skillChoices?.courseId === optionCourse ? skillChoices?.rows ?? [] : [];

  // Handlers for Course CMS
  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const readAdminError = (err: unknown, fallback = t('admin.error')): string =>
      err instanceof Error && err.message ? err.message : fallback;

    if (!courseForm.title?.trim()) return;
    setIsSubmitting(true);
    try {
      await adminContentService.saveCourse(courseForm);
      refresh();
      setShowCourseModal(false);
      setStatusMsg({ text: t('admin.courseSaved'), isError: false });
    } catch (err: unknown) {
      setStatusMsg({ text: readAdminError(err), isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleCourseArchive = useCallback(async (courseId: string, current: boolean) => {
    try {
      await adminContentService.toggleCourseArchive(courseId, !current);
      setCourses((prev) =>
        prev.map((c) => (c.id === courseId ? { ...c, isArchived: !current, isActive: current } : c)),
      );
      refresh();
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    }
  }, [t]);

  const handleEditCourse = useCallback((c: AdminCourseRecord) => {
    setCourseForm({ ...c });
    setStatusMsg(null);
    setShowCourseModal(true);
  }, []);

  const handleDeleteCourse = useCallback((courseId: string) => {
    setStatusMsg(null);
    setPendingDelete({
      kind: 'course',
      id: courseId,
      message: t('admin.confirmCourseDelete'),
    });
  }, [t]);

  // Handlers for Skills CMS
  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillForm.name?.trim()) return;
    setIsSubmitting(true);
    try {
      await adminContentService.saveSkill(skillForm);
      refresh();
      setShowSkillModal(false);
      setStatusMsg({ text: t('admin.skillSaved'), isError: false });
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleSkillArchive = useCallback(async (skillId: string, current: boolean) => {
    try {
      await adminContentService.toggleSkillArchive(skillId, !current);
      setSkills((prev) => prev.map((s) => (s.id === skillId ? { ...s, isArchived: !current } : s)));
      refresh();
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    }
  }, [t]);

  const handleEditSkill = useCallback((s: AdminSkillRecord) => {
    setSkillForm({ ...s });
    setShowSkillModal(true);
  }, []);

  const handleDeleteSkill = useCallback((skillId: string) => {
    setStatusMsg(null);
    setPendingDelete({
      kind: 'skill',
      id: skillId,
      message: t('admin.confirmSkillDelete'),
    });
  }, [t]);

  // Handlers for Lessons CMS
  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonForm.title?.trim() || !lessonForm.skillId) {
      setStatusMsg({
        text: language === 'ru' ? 'Заполните название урока и навык.' : 'Dars nomi va ko‘nikmani tanlang.',
        isError: true,
      });
      return;
    }
    const courseId = lessonForm.courseId || 'course_math_01';
    const skillId = lessonForm.skillId;
    const syncedSteps = (lessonForm.steps ?? []).map((step, index) => {
      const { interactiveQuestion: currentIq, ...stepWithoutIq } = step;
      return {
        ...stepWithoutIq,
        stepNumber: index + 1,
        ...(step.type === 'interactive_question' && currentIq
          ? {
              interactiveQuestion: {
                ...currentIq,
                courseId,
                skillId,
              },
            }
          : {}),
      };
    });
    const syncedReinforcement = lessonForm.reinforcementExercise
      ? {
          ...lessonForm.reinforcementExercise,
          courseId,
          skillId,
        }
      : null;
    setIsSubmitting(true);
    try {
      await adminContentService.saveLesson({
        ...lessonForm,
        courseId,
        skillId,
        steps: syncedSteps,
        reinforcementExercise: syncedReinforcement,
      });
      refresh();
      setShowLessonModal(false);
      setStatusMsg({ text: t('admin.lessonSaved'), isError: false });
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePublish = useCallback(async (lessonId: string, current: boolean) => {
    try {
      await adminContentService.toggleLessonPublish(lessonId, !current);
      setLessons((prev) => prev.map((l) => (l.id === lessonId ? { ...l, isPublished: !current } : l)));
      refresh();
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    }
  }, [t]);

  const handleToggleArchive = useCallback(async (lessonId: string, current: boolean) => {
    try {
      await adminContentService.toggleLessonArchive(lessonId, !current);
      setLessons((prev) => prev.map((l) => (l.id === lessonId ? { ...l, isArchived: !current } : l)));
      refresh();
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    }
  }, [t]);

  const handleEditLesson = useCallback(async (l: ListedLesson) => {
    setEditingLesson(true);
    setStatusMsg(null);
    try {
      const details = await adminContentService.getLessonDetails(l.id);
      setLessonForm({
        ...l,
        steps: details.steps,
        reinforcementExercise: details.reinforcementExercise,
      });
      setShowLessonModal(true);
    } catch (err) {
      AppLogger.warn('AdminDashboardView', 'Failed to load lesson details for editing', err);
      setStatusMsg({ text: t('admin.loadFailed'), isError: true });
    } finally {
      setEditingLesson(false);
    }
  }, [t]);

  const handleDeleteLesson = useCallback((lessonId: string) => {
    setStatusMsg(null);
    setPendingDelete({
      kind: 'lesson',
      id: lessonId,
      message: t('admin.confirmLessonDelete'),
    });
  }, [t]);

  // Handlers for Questions CMS
  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionForm.text?.trim()) return;
    const options = [
      questionForm.option0.trim() || t('admin.option1'),
      questionForm.option1.trim() || t('admin.option2'),
      questionForm.option2.trim() || t('admin.option3'),
      questionForm.option3.trim() || t('admin.option4'),
    ];
    setIsSubmitting(true);
    try {
      await adminContentService.saveQuestion({
        id: questionForm.id || undefined,
        courseId: questionForm.courseId,
        skillId: questionForm.skillId,
        text: questionForm.text,
        options,
        correctIndex: questionForm.correctIndex,
        difficulty: questionForm.difficulty,
        explanation: questionForm.explanation,
        formulaLatex: questionForm.formulaLatex || undefined,
        isPlacement: questionForm.isPlacement,
      });
      refresh();
      setShowQuestionModal(false);
      setStatusMsg({ text: t('admin.questionSaved'), isError: false });
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleQuestionArchive = useCallback(async (questionId: string, current: boolean) => {
    try {
      await adminContentService.toggleQuestionArchive(questionId, !current);
      setQuestions((prev) => prev.map((q) => (q.id === questionId ? { ...q, isArchived: !current } : q)));
      refresh();
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    }
  }, [t]);

  const handleEditQuestion = useCallback((q: AdminQuestionRecord) => {
    setQuestionForm({
      id: q.id,
      courseId: q.courseId,
      skillId: q.skillId,
      text: q.text,
      option0: q.options[0] || '',
      option1: q.options[1] || '',
      option2: q.options[2] || '',
      option3: q.options[3] || '',
      correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
      difficulty: (q.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
      explanation: q.explanation || '',
      formulaLatex: q.formulaLatex || '',
      isPlacement: q.isPlacement ?? false,
    });
    setShowQuestionModal(true);
  }, []);

  const handleDeleteQuestion = useCallback((questionId: string) => {
    setStatusMsg(null);
    setPendingDelete({
      kind: 'question',
      id: questionId,
      message: t('admin.confirmQuestionDelete'),
    });
  }, [t]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deletingRef.current) return;
    const target = pendingDelete;
    deletingRef.current = true;
    setIsDeleting(true);
    setStatusMsg(null);
    try {
      if (target.kind === 'course') {
        await adminContentService.deleteCourse(target.id);
        setStatusMsg({ text: t('admin.courseDeleted'), isError: false });
      } else if (target.kind === 'skill') {
        await adminContentService.deleteSkill(target.id);
        setStatusMsg({ text: t('admin.skillDeleted'), isError: false });
      } else if (target.kind === 'lesson') {
        await adminContentService.deleteLesson(target.id);
        setStatusMsg({ text: t('admin.lessonDeleted'), isError: false });
      } else {
        await adminContentService.deleteQuestion(target.id);
        setStatusMsg({ text: t('admin.questionDeleted'), isError: false });
      }
      setPendingDelete(null);
      refresh();
    } catch (err: unknown) {
      setStatusMsg({ text: err instanceof Error ? err.message : t('admin.error'), isError: true });
    } finally {
      deletingRef.current = false;
      setIsDeleting(false);
    }
  };

  const switchTab = (next: AdminTab) => {
    if (next !== 'courses') setIsCmsLoading(true);
    startTransition(() => {
      setActiveTab(next);
      setPage(0);
    });
  };

  const showCmsLoading = isCmsLoading || (courseLoading && !selectedCourseFilter);
  const isModalOpen = showCourseModal || showSkillModal || showLessonModal || showQuestionModal || Boolean(pendingDelete);
  const formError = statusMsg?.isError && <p role="alert" className="text-sm text-coral">{statusMsg.text}</p>;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand/10 text-brand-dark dark:text-path border border-brand/20 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />{t('admin.title')}</span>
            <span className="text-xs text-slatefine">{t('admin.onlyAdmins')}</span>
          </div>
          <h1 className="text-3xl font-extrabold text-ink tracking-tight">{t('admin.console')}</h1>
          <p className="text-slatefine text-sm mt-1">{t('admin.description')}</p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={refresh}
          isLoading={courseLoading || isCmsLoading}
          className="flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('admin.refresh')}</span>
        </Button>
      </div>

      {statusMsg && !(statusMsg.isError && isModalOpen) && (
        <div
          role={statusMsg.isError ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 shadow-sm ${
            statusMsg.isError
              ? 'bg-[var(--status-rose-bg)] text-[var(--status-rose-fg)] border border-[var(--status-rose-border)]'
              : 'bg-[var(--status-emerald-bg)] text-[var(--status-emerald-fg)] border border-[var(--status-emerald-border)]'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMsg.isError ? <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" /> : <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />}
            <span>{statusMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="inline-flex min-h-11 items-center px-2 text-xs underline hover:no-underline cursor-pointer"
          >
            {t('courses.close')}
          </button>
        </div>
      )}

      {/* Tab Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-hairline pb-3">
        <button
          type="button"
          aria-pressed={activeTab === 'courses'}
          onClick={() => switchTab('courses')}
          className={`min-h-11 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'courses'
              ? 'bg-[var(--cta-primary)] text-white shadow-md shadow-brand/20'
              : 'bg-sand/80 text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('admin.coursesCount')}{courses.length})</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'skills'}
          onClick={() => switchTab('skills')}
          className={`min-h-11 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'skills'
              ? 'bg-[#0E7490] text-white shadow-md shadow-path/20'
              : 'bg-sand/80 text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <Target className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('path.skills')}</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'lessons'}
          onClick={() => switchTab('lessons')}
          className={`min-h-11 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'lessons'
              ? 'bg-[#047857] text-white shadow-md shadow-mint/20'
              : 'bg-sand/80 text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('admin.lessons')}</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'questions'}
          onClick={() => switchTab('questions')}
          className={`min-h-11 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'questions'
              ? 'bg-[#B45309] text-white shadow-md shadow-amber-600/20'
              : 'bg-sand/80 text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('admin.questions')}</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: COURSES CMS (FANLARNI BOSHQARISH) */}
      {/* ========================================================================= */}
      {activeTab === 'courses' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-ink">{t('admin.courseList')}</h2>
              <p className="text-xs text-slatefine">{t('admin.courseDescription')}</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setCourseForm({
                  id: `course_${Date.now()}`,
                  title: '',
                  description: '',
                  subject: 'other',
                  primaryColorHex: '#3550d6',
                  secondaryColorHex: '#0d9ad6',
                  isActive: true,
                });
                setStatusMsg(null);
                setShowCourseModal(true);
              }}
              className="gap-1.5"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>{t('admin.addCourse')}</span>
            </Button>
          </div>

          {courseLoading && courses.length === 0 ? (
            <Card className="p-8 text-center text-xs text-slatefine border-hairline">
              <div role="status">{t('common.loading')}</div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {courses.map((c) => (
                <AdminCourseCard
                  key={c.id}
                  course={c}
                  language={language}
                  t={t}
                  onToggleArchive={handleToggleCourseArchive}
                  onEdit={handleEditCourse}
                  onDelete={handleDeleteCourse}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: SKILLS CMS (KO‘NIKMALAR VA MAVZULAR) */}
      {/* ========================================================================= */}
      {activeTab === 'skills' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label htmlFor="admin-skills-course-filter" className="text-xs font-bold text-ink">{t('admin.chooseSubject')}</label>
              <select
                id="admin-skills-course-filter"
                value={selectedCourseFilter}
                onChange={(e) => chooseCourse(e.target.value)}
                className="min-h-11 px-3 py-1.5 bg-sand/80 border border-hairline rounded-xl text-xs text-ink font-medium outline-none"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalizedCourseTitle(c, language)}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSkillForm({
                  id: `skill_${Date.now()}`,
                  courseId: selectedCourseFilter,
                  name: '',
                  code: 'SKILL_',
                  description: '',
                  orderIndex: skills.length + 1,
                });
                setShowSkillModal(true);
              }}
              className="gap-1.5"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>{t('admin.addSkill')}</span>
            </Button>
          </div>

          <Card className="p-6 border-hairline">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline text-slatefine uppercase font-bold tracking-wider">
                    <th className="pb-3 pl-2">{t('admin.order')}</th>
                    <th className="pb-3">{t('admin.skillName')}</th>
                    <th className="pb-3">{t('admin.code')}</th>
                    <th className="pb-3">{t('admin.summary')}</th>
                    <th className="pb-3 pr-2 text-right">{t('admin.action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/40">
                  {skills.map((s) => (
                    <AdminSkillRow
                      key={s.id}
                      skill={s}
                      t={t}
                      onToggleArchive={handleToggleSkillArchive}
                      onEdit={handleEditSkill}
                      onDelete={handleDeleteSkill}
                    />
                  ))}
                </tbody>
              </table>
              {showCmsLoading ? (
                <div role="status" className="p-8 text-center text-xs text-slatefine">{t('common.loading')}</div>
              ) : !listFailed && skills.length === 0 ? (
                <div className="p-8 text-center text-xs text-slatefine">{t('admin.noSkills')}</div>
              ) : null}
            </div>
          </Card>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: LESSONS CMS (DARSLIKLARNI BOSHQARISH) */}
      {/* ========================================================================= */}
      {activeTab === 'lessons' && (
        <div className="space-y-6">
          <h2 className="sr-only">{t('admin.lessons')}</h2>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label htmlFor="admin-lessons-course-filter" className="text-xs font-bold text-ink">{t('admin.filterSubject')}</label>
              <select
                id="admin-lessons-course-filter"
                value={selectedCourseFilter}
                onChange={(e) => chooseCourse(e.target.value)}
                className="min-h-11 px-3 py-1.5 bg-sand/80 border border-hairline rounded-xl text-xs text-ink font-medium outline-none"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalizedCourseTitle(c, language)}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                const newLessonId = `lesson_${Date.now()}`;
                const courseId = selectedCourseFilter || 'course_math_01';
                setStatusMsg(null);
                setLessonForm({
                  id: newLessonId,
                  courseId,
                  skillId: '',
                  title: '',
                  summary: '',
                  estimatedMinutes: 15,
                  steps: [createEmptyLessonStep(1)],
                  reinforcementExercise: createEmptyLessonQuestion(`q_reinf_${newLessonId}`, courseId, ''),
                  isPublished: true,
                  isArchived: false,
                });
                setShowLessonModal(true);
              }}
              className="gap-1.5"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>{t('admin.addLesson')}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {lessons.map((l) => (
              <AdminLessonCard
                key={l.id}
                lesson={l}
                editingLesson={editingLesson}
                t={t}
                onTogglePublish={handleTogglePublish}
                onToggleArchive={handleToggleArchive}
                onEdit={handleEditLesson}
                onDelete={handleDeleteLesson}
              />
            ))}
          </div>

          {showCmsLoading ? (
            <Card className="p-8 text-center text-xs text-slatefine border-hairline">
              <div role="status">{t('common.loading')}</div>
            </Card>
          ) : !listFailed && lessons.length === 0 ? (
            <Card className="p-8 text-center text-xs text-slatefine border-hairline">{t('admin.noLessons')}</Card>
          ) : null}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: QUESTIONS BANK CMS (SAVOLLARNI BOSHQARISH) */}
      {/* ========================================================================= */}
      {activeTab === 'questions' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <select
                  aria-label={t('admin.filterSubject')}
                  value={selectedCourseFilter}
                  onChange={(e) => chooseCourse(e.target.value)}
                  className="min-h-11 px-3 py-1.5 bg-sand/80 border border-hairline rounded-xl text-xs text-ink font-medium outline-none"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getLocalizedCourseTitle(c, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  aria-label={t('assessment.skill')}
                  value={selectedSkillFilter}
                  onChange={(e) => { setSelectedSkillFilter(e.target.value); setPage(0); }}
                  className="min-h-11 px-3 py-1.5 bg-sand/80 border border-hairline rounded-xl text-xs text-ink font-medium outline-none"
                >
                  <option value="">{t('admin.allSkills')}</option>
                  {options.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setQuestionForm({
                  id: `q_${Date.now()}`,
                  courseId: selectedCourseFilter || 'course_math_01',
                  skillId: selectedSkillFilter,
                  text: '',
                  option0: '',
                  option1: '',
                  option2: '',
                  option3: '',
                  correctIndex: 0,
                  difficulty: 'medium',
                  explanation: '',
                  formulaLatex: '',
                  isPlacement: false,
                });
                setShowQuestionModal(true);
              }}
              className="gap-1.5"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>{t('admin.addQuestion')}</span>
            </Button>
          </div>

          <div className="space-y-3">
            {questions.map((q, qIdx) => (
              <AdminQuestionCard
                key={q.id}
                question={q}
                index={qIdx}
                t={t}
                onToggleArchive={handleToggleQuestionArchive}
                onEdit={handleEditQuestion}
                onDelete={handleDeleteQuestion}
              />
            ))}

            {showCmsLoading ? (
              <Card className="p-8 text-center text-xs text-slatefine border-hairline">
                <div role="status">{t('common.loading')}</div>
              </Card>
            ) : !listFailed && questions.length === 0 ? (
              <Card className="p-8 text-center text-xs text-slatefine border-hairline">{t('admin.noQuestions')}</Card>
            ) : null}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODALS */}
      {/* ========================================================================= */}
      {activeTab !== 'courses' && (
        <div className="flex flex-wrap items-center justify-between gap-3" aria-busy={isCmsLoading}>
          {listFailed && <p role="alert" className="text-sm text-coral">{t('admin.loadFailed')}</p>}
          {(page > 0 || hasMore) && (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={!page || isCmsLoading} onClick={() => setPage(page - 1)}>{t('admin.previousPage')}</Button>
              <span className="text-sm text-slatefine">{page + 1}</span>
              <Button size="sm" variant="outline" disabled={!hasMore || isCmsLoading} onClick={() => setPage(page + 1)}>{t('admin.nextPage')}</Button>
            </div>
          )}
        </div>
      )}


        {/* Course Modal */}
        {showCourseModal && (
          <Modal isOpen onClose={() => setShowCourseModal(false)} title={t('admin.courseDetails')} maxWidth="md" dismissable={!isSubmitting}>
              <form onSubmit={handleSaveCourse} className="space-y-3 text-xs">
                {formError}
                <div>
                  <label htmlFor="admin-course-title" className="font-bold text-ink block mb-1">{t('admin.courseName')}</label>
                  <input
                    id="admin-course-title"
                    type="text"
                    required
                    value={courseForm.title}
                    onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                    className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    placeholder={t('admin.physicsExample')}
                  />
                </div>
                <div>
                  <label htmlFor="admin-course-subject" className="font-bold text-ink block mb-1">{t('admin.subjectType')}</label>
                  <select id="admin-course-subject" className="form-input px-3" value={courseForm.subject ?? 'other'}
                    onChange={(event) => setCourseForm({ ...courseForm, subject: event.target.value as SubjectType })}>
                    <option value="mathematics">{t('admin.mathematics')}</option>
                    <option value="english">{t('dashboard.english')}</option>
                    <option value="it">{t('admin.programming')}</option>
                    <option value="logic">{t('admin.logic')}</option>
                    <option value="other">{t('admin.other')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="admin-course-description" className="font-bold text-ink block mb-1">{t('admin.summary')}</label>
                  <textarea
                    id="admin-course-description"
                    rows={2}
                    value={courseForm.description}
                    onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    placeholder={t('admin.coursePlaceholder')}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-course-color" className="font-bold text-ink block mb-1">{t('admin.color')}</label>
                    <input
                      id="admin-course-color"
                      type="text"
                      value={courseForm.primaryColorHex}
                      onChange={(e) => setCourseForm({ ...courseForm, primaryColorHex: e.target.value })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-course-status" className="font-bold text-ink block mb-1">{t('admin.status')}</label>
                    <select
                      id="admin-course-status"
                      value={courseForm.isActive ? 'true' : 'false'}
                      onChange={(e) => setCourseForm({ ...courseForm, isActive: e.target.value === 'true' })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    >
                      <option value="true">{t('admin.visible')}</option>
                      <option value="false">{t('admin.inactive')}</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <Button variant="ghost" type="button" disabled={isSubmitting} onClick={() => setShowCourseModal(false)}>{t('courses.cancel')}</Button>
                  <Button variant="primary" type="submit" isLoading={isSubmitting}>{t('courses.save')}</Button>
                </div>
              </form>
          </Modal>
        )}

        {/* Skill Modal */}
        {showSkillModal && (
          <Modal isOpen onClose={() => setShowSkillModal(false)} title={t('admin.skillDetails')} maxWidth="md">
              <form onSubmit={handleSaveSkill} className="space-y-3 text-xs">
                {formError}
                <div>
                  <label htmlFor="admin-skill-course" className="font-bold text-ink block mb-1">{t('admin.subject')}</label>
                  <select
                    id="admin-skill-course"
                    value={skillForm.courseId}
                    onChange={(e) => setSkillForm({ ...skillForm, courseId: e.target.value })}
                    className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{getLocalizedCourseTitle(c, language)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="admin-skill-name" className="font-bold text-ink block mb-1">{t('admin.skillRequired')}</label>
                  <input
                    id="admin-skill-name"
                    type="text"
                    required
                    value={skillForm.name}
                    onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })}
                    className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    placeholder={t('admin.quadraticExample')}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-skill-code" className="font-bold text-ink block mb-1">{t('admin.slug')}</label>
                    <input
                      id="admin-skill-code"
                      type="text"
                      required
                      value={skillForm.code}
                      onChange={(e) => setSkillForm({ ...skillForm, code: e.target.value })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none font-mono"
                      placeholder="SKILL_MATH_QUAD"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-skill-order" className="font-bold text-ink block mb-1">{t('admin.orderNumber')}</label>
                    <input
                      id="admin-skill-order"
                      type="number"
                      value={skillForm.orderIndex}
                      onChange={(e) => setSkillForm({ ...skillForm, orderIndex: Number(e.target.value) })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="admin-skill-desc" className="font-bold text-ink block mb-1">{t('admin.summary')}</label>
                  <textarea
                    id="admin-skill-desc"
                    rows={2}
                    value={skillForm.description}
                    onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    placeholder={t('admin.skillPlaceholder')}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <Button variant="ghost" type="button" onClick={() => setShowSkillModal(false)}>{t('courses.cancel')}</Button>
                  <Button variant="primary" type="submit" isLoading={isSubmitting}>{t('courses.save')}</Button>
                </div>
              </form>
          </Modal>
        )}

        {/* Lesson Modal */}
        {showLessonModal && (
          <Modal isOpen onClose={() => setShowLessonModal(false)} title={t('admin.lessonDetails')} maxWidth="xl">
              <form onSubmit={handleSaveLesson} className="space-y-4 text-xs">
                {formError}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-lesson-course" className="font-bold text-ink block mb-1">{t('admin.subject')}</label>
                    <select
                      id="admin-lesson-course"
                      value={lessonForm.courseId}
                      onChange={(e) => setLessonForm({ ...lessonForm, courseId: e.target.value, skillId: '' })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{getLocalizedCourseTitle(c, language)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="admin-lesson-skill" className="font-bold text-ink block mb-1">{t('assessment.skill')}</label>
                    <select
                      id="admin-lesson-skill"
                      value={lessonForm.skillId || ''}
                      required
                      onChange={(e) => setLessonForm({ ...lessonForm, skillId: e.target.value })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    >
                      <option value="">{t('assessment.skill')}</option>
                      {options.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="admin-lesson-title" className="font-bold text-ink block mb-1">{t('admin.lessonRequired')}</label>
                  <input
                    id="admin-lesson-title"
                    type="text"
                    required
                    value={lessonForm.title ?? ''}
                    onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                    className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none font-bold"
                    placeholder={t('admin.linearExample')}
                  />
                </div>
                <div>
                  <label htmlFor="admin-lesson-summary" className="font-bold text-ink block mb-1">{t('admin.shortSummary')}</label>
                  <textarea
                    id="admin-lesson-summary"
                    rows={2}
                    value={lessonForm.summary ?? ''}
                    onChange={(e) => setLessonForm({ ...lessonForm, summary: e.target.value })}
                    className="w-full px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    placeholder={t('admin.lessonPlaceholder')}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-lesson-minutes" className="font-bold text-ink block mb-1">{t('admin.estimatedTime')}</label>
                    <input
                      id="admin-lesson-minutes"
                      type="number"
                      value={lessonForm.estimatedMinutes ?? 15}
                      onChange={(e) => setLessonForm({ ...lessonForm, estimatedMinutes: Number(e.target.value) })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-lesson-published" className="font-bold text-ink block mb-1">{t('admin.publicationStatus')}</label>
                    <select
                      id="admin-lesson-published"
                      value={lessonForm.isPublished ? 'true' : 'false'}
                      onChange={(e) => setLessonForm({ ...lessonForm, isPublished: e.target.value === 'true' })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    >
                      <option value="true">{t('admin.publishedVisible')}</option>
                      <option value="false">{t('admin.draftHidden')}</option>
                    </select>
                  </div>
                </div>

                {/* Structured Lesson Steps Editor */}
                <div className="space-y-3 pt-3 border-t border-hairline">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      {language === 'ru'
                        ? `Шаги урока (${lessonForm.steps?.length ?? 0})`
                        : `Dars qadamlari (${lessonForm.steps?.length ?? 0})`}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const nextSteps = [
                          ...(lessonForm.steps ?? []),
                          createEmptyLessonStep((lessonForm.steps?.length ?? 0) + 1),
                        ];
                        setLessonForm({ ...lessonForm, steps: nextSteps });
                      }}
                    >
                      {language === 'ru' ? '+ Добавить шаг' : '+ Qadam qo‘shish'}
                    </Button>
                  </div>

                  {(lessonForm.steps ?? []).length === 0 && (
                    <p className="text-slatefine italic">
                      {language === 'ru'
                        ? 'Шаги ещё не добавлены. Опубликованный урок должен содержать минимум 1 шаг.'
                        : 'Hali qadam qo‘shilmagan. Nashr qilinadigan darsda kamida 1 ta qadam bo‘lishi shart.'}
                    </p>
                  )}

                  {(lessonForm.steps ?? []).map((step, sIdx) => {
                    const stepNum = sIdx + 1;
                    const updateStep = (patch: Partial<LessonStep>) => {
                      const next = (lessonForm.steps ?? []).map((item, idx) =>
                        idx === sIdx ? { ...item, ...patch, stepNumber: idx + 1 } : item,
                      );
                      setLessonForm({ ...lessonForm, steps: next });
                    };
                    return (
                      <div key={step.id || sIdx} className="p-3 rounded-xl border border-hairline bg-sand/40 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-ink">
                            {language === 'ru' ? `Шаг ${stepNum}` : `${stepNum}-qadam`}
                          </span>
                          <div className="flex items-center gap-2">
                            <label htmlFor={`admin-lesson-step-type-${sIdx}`} className="sr-only">
                              {language === 'ru' ? `Тип шага ${stepNum}` : `${stepNum}-qadam turi`}
                            </label>
                            <select
                              id={`admin-lesson-step-type-${sIdx}`}
                              value={step.type}
                              onChange={(e) => {
                                const nextType = e.target.value as LessonStepType;
                                updateStep({
                                  type: nextType,
                                  interactiveQuestion:
                                    nextType === 'interactive_question'
                                      ? (step.interactiveQuestion ??
                                        createEmptyLessonQuestion(
                                          `q_step_${step.id || sIdx}`,
                                          lessonForm.courseId || 'course_math_01',
                                          lessonForm.skillId || '',
                                        ))
                                      : undefined,
                                });
                              }}
                              className="min-h-11 px-2 py-1 border border-hairline rounded-lg bg-paper text-ink outline-none"
                            >
                              {STEP_TYPE_VALUES.map((stepType) => (
                                <option key={stepType} value={stepType}>{stepType}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                const next = (lessonForm.steps ?? [])
                                  .filter((_, idx) => idx !== sIdx)
                                  .map((item, idx) => ({ ...item, stepNumber: idx + 1 }));
                                setLessonForm({ ...lessonForm, steps: next });
                              }}
                              className="inline-flex min-h-11 items-center px-3 py-1 rounded-lg text-coral hover:bg-coral/10 cursor-pointer"
                            >
                              {language === 'ru' ? 'Удалить' : 'Olib tashlash'}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label htmlFor={`admin-lesson-step-title-${sIdx}`} className="font-semibold text-ink block mb-1">
                            {language === 'ru' ? `Заголовок шага ${stepNum}` : `${stepNum}-qadam sarlavhasi`}
                          </label>
                          <input
                            id={`admin-lesson-step-title-${sIdx}`}
                            type="text"
                            value={step.title}
                            onChange={(e) => updateStep({ title: e.target.value })}
                            className="w-full min-h-11 px-3 py-1.5 border border-hairline rounded-xl bg-paper text-ink outline-none"
                          />
                        </div>

                        <div>
                          <label htmlFor={`admin-lesson-step-content-${sIdx}`} className="font-semibold text-ink block mb-1">
                            {language === 'ru' ? `Текст шага ${stepNum}` : `${stepNum}-qadam matni`}
                          </label>
                          <textarea
                            id={`admin-lesson-step-content-${sIdx}`}
                            rows={2}
                            value={step.content}
                            onChange={(e) => updateStep({ content: e.target.value })}
                            className="w-full px-3 py-1.5 border border-hairline rounded-xl bg-paper text-ink outline-none"
                          />
                        </div>

                        {step.type === 'interactive_question' && (() => {
                          const iq =
                            step.interactiveQuestion ??
                            createEmptyLessonQuestion(
                              `q_step_${step.id || sIdx}`,
                              lessonForm.courseId || 'course_math_01',
                              lessonForm.skillId || '',
                            );
                          const iqType = iq.questionType ?? 'multiple_choice';
                          const isMcqStepQuestion =
                            iqType === 'multiple_choice' ||
                            iqType === 'error_correction' ||
                            iqType === 'conversation_completion';
                          const hasStepOptions = Array.isArray(iq.options) && iq.options.length >= 2;
                          const iqOptions = hasStepOptions ? iq.options : ['', '', '', ''];
                          const updateIq = (patch: Partial<Question>) =>
                            updateStep({ interactiveQuestion: { ...iq, ...patch } });
                          return (
                            <div className="pt-2 border-t border-hairline/60 space-y-2">
                              <div>
                                <label htmlFor={`admin-lesson-step-q-text-${sIdx}`} className="font-semibold text-ink block mb-1">
                                  {language === 'ru' ? `Интерактивный вопрос шага ${stepNum}` : `${stepNum}-qadam savoli`}
                                </label>
                                <input
                                  id={`admin-lesson-step-q-text-${sIdx}`}
                                  type="text"
                                  value={iq.text ?? ''}
                                  onChange={(e) => updateIq({ text: e.target.value })}
                                  className="w-full min-h-11 px-3 py-1.5 border border-hairline rounded-xl bg-paper text-ink outline-none"
                                />
                              </div>
                              {isMcqStepQuestion || hasStepOptions ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {iqOptions.map((opt, oIdx) => (
                                    <div key={oIdx} className="flex items-center gap-1.5">
                                      <label className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center">
                                        <input
                                          type="radio"
                                          name={`step-q-correct-${sIdx}`}
                                          checked={(iq.correctIndex ?? 0) === oIdx}
                                          onChange={() => updateIq({ correctIndex: oIdx })}
                                          aria-label={language === 'ru' ? `Правильный вариант ${oIdx + 1}` : `To‘g‘ri variant ${oIdx + 1}`}
                                        />
                                      </label>
                                      <input
                                        type="text"
                                        value={opt}
                                        aria-label={language === 'ru' ? `Шаг ${stepNum} вариант ${oIdx + 1}` : `${stepNum}-qadam varianti ${oIdx + 1}`}
                                        onChange={(e) => {
                                          const nextOpts = [...iqOptions];
                                          nextOpts[oIdx] = e.target.value;
                                          updateIq({ options: nextOpts });
                                        }}
                                        className="flex-1 min-h-11 px-2.5 py-1 border border-hairline rounded-lg bg-paper text-ink outline-none"
                                      />
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-slatefine italic">
                                  {language === 'ru'
                                    ? `Тип вопроса (${iqType}) не использует варианты ответа; текущая структура задания сохраняется.`
                                    : `Savol turi (${iqType}) uchun variantlar talab qilinmaydi; mavjud topshiriq tuzilmasi saqlanadi.`}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>

                {/* Structured Reinforcement Exercise Editor */}
                <div className="space-y-2 pt-3 border-t border-hairline">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      {language === 'ru' ? 'Вопрос на закрепление' : 'Mustahkamlash savoli'}
                    </span>
                    {!lessonForm.reinforcementExercise ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setLessonForm({
                            ...lessonForm,
                            reinforcementExercise: createEmptyLessonQuestion(
                              `q_reinf_${lessonForm.id || Date.now()}`,
                              lessonForm.courseId || 'course_math_01',
                              lessonForm.skillId || '',
                            ),
                          })
                        }
                      >
                        {language === 'ru' ? '+ Добавить вопрос' : '+ Savol qo‘shish'}
                      </Button>
                    ) : (
                      lessonForm.isPublished === false && (
                        <button
                          type="button"
                          onClick={() => setLessonForm({ ...lessonForm, reinforcementExercise: null })}
                          className="inline-flex min-h-11 items-center px-3 py-1 rounded-lg text-coral hover:bg-coral/10 cursor-pointer"
                        >
                          {language === 'ru' ? 'Убрать (черновик)' : 'Olib tashlash (qoralama)'}
                        </button>
                      )
                    )}
                  </div>

                  {lessonForm.reinforcementExercise && (() => {
                    const reinf = lessonForm.reinforcementExercise;
                    const reinfType = reinf.questionType ?? 'multiple_choice';
                    const isMcqReinf =
                      reinfType === 'multiple_choice' ||
                      reinfType === 'error_correction' ||
                      reinfType === 'conversation_completion';
                    const hasReinfOptions = Array.isArray(reinf.options) && reinf.options.length >= 2;
                    const reinfOptions = hasReinfOptions ? reinf.options : ['', '', '', ''];
                    const updateReinf = (patch: Partial<Question>) =>
                      setLessonForm({
                        ...lessonForm,
                        reinforcementExercise: { ...reinf, ...patch },
                      });
                    return (
                      <div className="p-3 rounded-xl border border-hairline bg-sand/40 space-y-2">
                        <div>
                          <label htmlFor="admin-lesson-reinf-text" className="font-semibold text-ink block mb-1">
                            {language === 'ru' ? 'Текст вопроса закрепления' : 'Mustahkamlash savoli matni'}
                          </label>
                          <textarea
                            id="admin-lesson-reinf-text"
                            rows={2}
                            value={reinf.text ?? ''}
                            onChange={(e) => updateReinf({ text: e.target.value })}
                            className="w-full px-3 py-1.5 border border-hairline rounded-xl bg-paper text-ink outline-none"
                          />
                        </div>

                        {isMcqReinf || hasReinfOptions ? (
                          <div className="space-y-1.5">
                            <span className="font-semibold text-ink block">{t('admin.options')}</span>
                            {reinfOptions.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-2">
                                <label className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center">
                                  <input
                                    type="radio"
                                    name="lessonReinfCorrectRadio"
                                    checked={(reinf.correctIndex ?? 0) === oIdx}
                                    onChange={() => updateReinf({ correctIndex: oIdx })}
                                    aria-label={
                                      language === 'ru'
                                        ? `Правильный ответ закрепления ${oIdx + 1}`
                                        : `To‘g‘ri mustahkamlash javobi ${oIdx + 1}`
                                    }
                                    className="w-4 h-4 text-mint focus:ring-mint cursor-pointer"
                                  />
                                </label>
                                <label htmlFor={`admin-lesson-reinf-opt-${oIdx}`} className="sr-only">
                                  {language === 'ru' ? `Вариант закрепления ${oIdx + 1}` : `Mustahkamlash varianti ${oIdx + 1}`}
                                </label>
                                <input
                                  id={`admin-lesson-reinf-opt-${oIdx}`}
                                  type="text"
                                  value={opt}
                                  onChange={(e) => {
                                    const nextOpts = [...reinfOptions];
                                    nextOpts[oIdx] = e.target.value;
                                    updateReinf({ options: nextOpts });
                                  }}
                                  className="flex-1 min-h-11 px-3 py-1.5 border border-hairline rounded-xl bg-paper text-ink outline-none"
                                  placeholder={language === 'ru' ? `Вариант ${oIdx + 1}` : `Variant ${oIdx + 1}`}
                                />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-slatefine italic">
                            {language === 'ru'
                              ? `Тип вопроса (${reinfType}) не использует варианты ответа; текущая структура задания сохраняется.`
                              : `Savol turi (${reinfType}) uchun variantlar talab qilinmaydi; mavjud topshiriq tuzilmasi saqlanadi.`}
                          </p>
                        )}

                        <div>
                          <label htmlFor="admin-lesson-reinf-explanation" className="font-semibold text-ink block mb-1">
                            {language === 'ru' ? 'Пояснение к закреплению' : 'Mustahkamlash tushuntirishi'}
                          </label>
                          <input
                            id="admin-lesson-reinf-explanation"
                            type="text"
                            value={reinf.explanation ?? ''}
                            onChange={(e) => updateReinf({ explanation: e.target.value })}
                            className="w-full min-h-11 px-3 py-1.5 border border-hairline rounded-xl bg-paper text-ink outline-none"
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex justify-end gap-2 pt-3">
                  <Button variant="ghost" type="button" onClick={() => setShowLessonModal(false)}>{t('courses.cancel')}</Button>
                  <Button variant="primary" type="submit" isLoading={isSubmitting}>{t('admin.saveLesson')}</Button>
                </div>
              </form>
          </Modal>
        )}

        {/* Question Modal */}
        {showQuestionModal && (
          <Modal isOpen onClose={() => setShowQuestionModal(false)} title={t('admin.questionDetails')} maxWidth="lg">
              <form onSubmit={handleSaveQuestion} className="space-y-3 text-xs">
                {formError}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-question-course" className="font-bold text-ink block mb-1">{t('admin.subject')}</label>
                    <select
                      id="admin-question-course"
                      value={questionForm.courseId}
                      onChange={(e) => setQuestionForm({ ...questionForm, courseId: e.target.value, skillId: '' })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{getLocalizedCourseTitle(c, language)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="admin-question-skill" className="font-bold text-ink block mb-1">{t('assessment.skill')}</label>
                    <select
                      id="admin-question-skill"
                      value={questionForm.skillId || ''}
                      required
                      onChange={(e) => setQuestionForm({ ...questionForm, skillId: e.target.value })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    >
                      <option value="">{t('assessment.skill')}</option>
                      {options.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-question-text" className="font-bold text-ink block mb-1">{t('admin.questionRequired')}</label>
                  <textarea
                    id="admin-question-text"
                    rows={2}
                    required
                    value={questionForm.text}
                    onChange={(e) => setQuestionForm({ ...questionForm, text: e.target.value })}
                    className="w-full px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none font-medium"
                    placeholder={t('admin.equationExample')}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-question-formula" className="font-bold text-ink block mb-1">{t('admin.formula')}</label>
                    <input
                      id="admin-question-formula"
                      type="text"
                      value={questionForm.formulaLatex}
                      onChange={(e) => setQuestionForm({ ...questionForm, formulaLatex: e.target.value })}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none font-mono"
                      placeholder="2x + 6 = 14"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-question-difficulty" className="font-bold text-ink block mb-1">{t('admin.difficulty')}</label>
                    <select
                      id="admin-question-difficulty"
                      value={questionForm.difficulty}
                      onChange={(e) => {
                        const nextDiff =
                          e.target.value === 'easy' || e.target.value === 'hard' ? e.target.value : 'medium';
                        setQuestionForm({ ...questionForm, difficulty: nextDiff });
                      }}
                      className="w-full min-h-11 px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    >
                      <option value="easy">{t('admin.easy')}</option>
                      <option value="medium">{t('admin.medium')}</option>
                      <option value="hard">{t('admin.hard')}</option>
                    </select>
                  </div>
                </div>

                {/* 4 Options and Correct Answer Selector */}
                <div className="space-y-2 pt-2 border-t border-hairline">
                  <span className="font-bold text-ink block">{t('admin.options')}</span>

                  {[0, 1, 2, 3].map((idx) => {
                    const key = `option${idx}` as 'option0' | 'option1' | 'option2' | 'option3';
                    const isSelected = questionForm.correctIndex === idx;
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <label className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center">
                          <input
                            type="radio"
                            name="correctOptionRadio"
                            checked={isSelected}
                            onChange={() => setQuestionForm({ ...questionForm, correctIndex: idx })}
                            aria-label={language === 'ru' ? `Правильный вариант ${idx + 1}` : `To‘g‘ri variant ${idx + 1}`}
                            className="w-4 h-4 text-mint focus:ring-mint cursor-pointer"
                          />
                        </label>
                        <span className="font-bold text-ink w-4">{String.fromCharCode(65 + idx)})</span>
                        <input
                          type="text"
                          required
                          aria-label={language === 'ru' ? `Вариант ${idx + 1}` : `Variant ${idx + 1}`}
                          value={questionForm[key]}
                          onChange={(e) => setQuestionForm({ ...questionForm, [key]: e.target.value })}
                          className={`flex-1 min-h-11 px-3 py-1.5 border rounded-xl bg-sand/70 text-ink outline-none text-xs ${
                            isSelected ? 'border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] font-bold' : 'border-hairline'
                          }`}
                          placeholder={language === 'ru' ? `Вариант ${idx + 1}` : `Variant ${idx + 1}`}
                        />
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label htmlFor="admin-question-explanation" className="font-bold text-ink block mb-1">{t('admin.fullExplanation')}</label>
                  <textarea
                    id="admin-question-explanation"
                    rows={2}
                    value={questionForm.explanation}
                    onChange={(e) => setQuestionForm({ ...questionForm, explanation: e.target.value })}
                    className="w-full px-3 py-2 border border-hairline rounded-xl bg-sand/70 text-ink outline-none"
                    placeholder={t('admin.solutionExample')}
                  />
                </div>

                <label htmlFor="isPlacementCheck" className="flex min-h-11 items-center gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    id="isPlacementCheck"
                    checked={questionForm.isPlacement}
                    onChange={(e) => setQuestionForm({ ...questionForm, isPlacement: e.target.checked })}
                    className="rounded text-brand cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-ink">{t('admin.useDiagnostic')}</span>
                </label>

                <div className="flex justify-end gap-2 pt-3">
                  <Button variant="ghost" type="button" onClick={() => setShowQuestionModal(false)}>{t('courses.cancel')}</Button>
                  <Button variant="primary" type="submit" isLoading={isSubmitting}>{t('admin.saveQuestion')}</Button>
                </div>
              </form>
          </Modal>
        )}

        {/* Accessible Delete Confirmation Modal */}
        {pendingDelete && (
          <Modal
            isOpen
            onClose={() => !isDeleting && setPendingDelete(null)}
            title={t('admin.confirmDeleteTitle')}
            maxWidth="sm"
            dismissable={!isDeleting}
          >
            <div className="space-y-4">
              {formError}
              <p className="text-sm text-graphite leading-relaxed">{pendingDelete.message}</p>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setPendingDelete(null)}
                >
                  {t('courses.cancel')}
                </Button>
                <Button
                  variant="danger"
                  type="button"
                  isLoading={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                >
                  {t('admin.delete')}
                </Button>
              </div>
            </div>
          </Modal>
        )}
    </div>
  );
};
