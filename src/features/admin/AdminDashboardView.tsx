import { translate, useTranslation } from '@/core/locales/useTranslation';
import React, { useEffect, useState, useTransition } from 'react';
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
  Download,
} from 'lucide-react';
import { Button } from '../../presentation/components/Button';
import { Modal } from '../../presentation/components/Modal';
import type { SubjectType } from '@/core/types/common';
import { Card } from '../../presentation/components/Card';
import { Badge } from '../../presentation/components/Badge';
import {
  adminContentService,
  AdminLessonRecord,
  AdminQuestionRecord,
} from '../../data/services/AdminContentService';
import { Course } from '../../domain/entities/Course';
import type { LessonStep, LessonStepType } from '../../domain/entities/Lesson';
import type { Question } from '../../domain/entities/Question';
import { Skill } from '../../domain/entities/Skill';
import { downloadCsv } from '@/core/utils/csv';

type AdminTab = 'courses' | 'skills' | 'lessons' | 'questions';
type ListedLesson = Omit<AdminLessonRecord, 'steps' | 'reinforcementExercise'>;

export interface AdminDashboardViewProps {
  /** Tab to open first. Defaults to courses (previous behaviour). */
  initialTab?: AdminTab;
  /** Inside the admin platform shell: hide the standalone header/tab bar. */
  embedded?: boolean;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ initialTab = 'courses', embedded = false }) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [, startTransition] = useTransition();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // CMS Content States
  const [courses, setCourses] = useState<Course[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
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


  // Filter state for Skills/Lessons/Questions
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>('');
  const [selectedSkillFilter, setSelectedSkillFilter] = useState<string>('');

  // Course Form Modal state
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [courseForm, setCourseForm] = useState<Partial<Course>>({
    id: '',
    title: '',
    description: '',
    subject: 'mathematics',
    primaryColorHex: '#3550d6',
    secondaryColorHex: '#0d9ad6',
    totalStudentsEstimate: 500,
    isActive: true,
  });

  // Skill Form Modal state
  const [showSkillModal, setShowSkillModal] = useState(false);
  const [skillForm, setSkillForm] = useState<Partial<Skill>>({
    id: '',
    courseId: 'course_math_01',
    name: '',
    code: '',
    description: '',
    orderIndex: 1,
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
  // shortcut: exports the currently loaded page only; fetch all pages when admins need full dumps.
  const exportLessons = () => downloadCsv(`lessons-${selectedCourseFilter}.csv`, [
    ['id', 'title', 'summary', 'minutes', 'published', 'archived'],
    ...lessons.map((l) => [l.id, l.title, l.summary, l.estimatedMinutes, l.isPublished, l.isArchived]),
  ]);
  const exportQuestions = () => downloadCsv(`questions-${selectedCourseFilter}.csv`, [
    ['id', 'skill', 'difficulty', 'placement', 'text', 'options', 'correctIndex', 'explanation'],
    ...questions.map((q) => [q.id, q.skillId, q.difficulty, q.isPlacement ?? false, q.text,
      q.options.join(' | '), q.correctIndex ?? '', q.explanation ?? '']),
  ]);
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

  useEffect(() => {
    setListFailed(false);
    setHasMore(false);
    setSkills([]);
    setLessons([]);
    setQuestions([]);
    if (activeTab === 'courses' || !selectedCourseFilter) {
      setIsCmsLoading(false);
      return;
    }
    let active = true;
    setIsCmsLoading(true);
    const update = <Row,>(setRows: (rows: Row[]) => void) => ({ rows, hasMore }: { rows: Row[]; hasMore: boolean }) => {
      if (!active) return;
      if (!rows.length && page > 0) { setPage(page - 1); return; }
      setRows(rows);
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
    if (!courseForm.title?.trim()) return;
    setIsSubmitting(true);
    try {
      await adminContentService.saveCourse(courseForm);
      refresh();
      setShowCourseModal(false);
      setStatusMsg({ text: t('admin.courseSaved'), isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message || t('admin.error'), isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    if (!confirm(t('admin.confirmCourseDelete'))) return;
    try {
      await adminContentService.deleteCourse(courseId);
      refresh();
      setStatusMsg({ text: t('admin.courseDeleted'), isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    }
  };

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
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSkill = async (skillId: string) => {
    if (!confirm(t('admin.confirmSkillDelete'))) return;
    try {
      await adminContentService.deleteSkill(skillId);
      refresh();
      setStatusMsg({ text: t('admin.skillDeleted'), isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    }
  };

  const buildDefaultLessonSteps = (courseId: string, skillId: string): LessonStep[] => [
    {
      id: `step_${Date.now()}_1`,
      stepNumber: 1,
      type: 'concept',
      title: 'Asosiy tuşunça',
      content: '',
    },
    {
      id: `step_${Date.now()}_2`,
      stepNumber: 2,
      type: 'interactive_question',
      title: 'Bilimni tekşiriş',
      content: 'Töğri javobni tanlang.',
      interactiveQuestion: {
        id: `q_step_${Date.now()}_2`,
        courseId,
        skillId,
        text: '',
        options: ['Variant A', 'Variant B', 'Variant C', 'Variant D'],
        correctIndex: 0,
        difficulty: 'medium',
        explanation: '',
      },
    },
  ];

  const buildDefaultReinforcement = (lessonId: string, courseId: string, skillId: string): Question => ({
    id: `q_reinf_${lessonId}`,
    courseId,
    skillId,
    text: 'Mavzuni mustahkamlaş savoli',
    options: ['Ha, töliq', 'Qisman', 'Yana takrorlaş kerak', 'Boşqatdan'],
    correctIndex: 0,
    difficulty: 'medium',
    explanation: 'Mustahkamlaş savoli',
  });

  // Handlers for Lessons CMS
  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonForm.title?.trim() || !lessonForm.skillId) return;
    const targetCourseId = lessonForm.courseId || 'course_math_01';
    const targetSkillId = lessonForm.skillId;
    const steps = (lessonForm.steps ?? []).map((step, index) => {
      if (step.type === 'interactive_question' || step.interactiveQuestion) {
        const q = step.interactiveQuestion ?? {
          id: `q_step_${Date.now()}_${index + 1}`,
          courseId: targetCourseId,
          skillId: targetSkillId,
          text: step.title || 'Savol',
          options: ['Variant A', 'Variant B', 'Variant C', 'Variant D'],
          correctIndex: 0,
          difficulty: 'medium' as const,
          explanation: '',
        };
        const opts = q.options.length >= 2 ? q.options : ['Variant A', 'Variant B', 'Variant C', 'Variant D'];
        const correctIdx = typeof q.correctIndex === 'number' ? q.correctIndex : 0;
        if (!Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx >= opts.length) {
          throw new Error(`${index + 1}-qadam: töğri javob indeksi 0..${opts.length - 1} oraligida bölişi kerak.`);
        }
        return {
          ...step,
          stepNumber: index + 1,
          interactiveQuestion: {
            ...q,
            courseId: targetCourseId,
            skillId: targetSkillId,
            options: opts,
            correctIndex: correctIdx,
          },
        };
      }
      return { ...step, stepNumber: index + 1 };
    });
    const reinf = lessonForm.reinforcementExercise
      ? {
          ...lessonForm.reinforcementExercise,
          courseId: targetCourseId,
          skillId: targetSkillId,
          correctIndex:
            typeof lessonForm.reinforcementExercise.correctIndex === 'number'
              ? lessonForm.reinforcementExercise.correctIndex
              : 0,
        }
      : buildDefaultReinforcement(lessonForm.id || `lesson_${Date.now()}`, targetCourseId, targetSkillId);

    if (
      reinf &&
      Array.isArray(reinf.options) &&
      reinf.options.length > 0 &&
      (!Number.isInteger(reinf.correctIndex) || reinf.correctIndex! < 0 || reinf.correctIndex! >= reinf.options.length)
    ) {
      setStatusMsg({
        text: `Mustahkamlaş savolida töğri javob indeksi 0..${reinf.options.length - 1} oraligida bölişi kerak.`,
        isError: true,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await adminContentService.saveLesson({
        ...lessonForm,
        courseId: targetCourseId,
        skillId: targetSkillId,
        steps: steps.length > 0 ? steps : buildDefaultLessonSteps(targetCourseId, targetSkillId),
        reinforcementExercise: reinf,
      });
      refresh();
      setShowLessonModal(false);
      setStatusMsg({ text: t('admin.lessonSaved'), isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePublish = async (lessonId: string, current: boolean) => {
    try {
      await adminContentService.toggleLessonPublish(lessonId, !current);
      refresh();
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    }
  };

  const handleToggleArchive = async (lessonId: string, current: boolean) => {
    try {
      await adminContentService.toggleLessonArchive(lessonId, !current);
      refresh();
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!confirm(t('admin.confirmLessonDelete'))) return;
    try {
      await adminContentService.deleteLesson(lessonId);
      refresh();
      setStatusMsg({ text: t('admin.lessonDeleted'), isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    }
  };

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
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!confirm(t('admin.confirmQuestionDelete'))) return;
    try {
      await adminContentService.deleteQuestion(questionId);
      refresh();
      setStatusMsg({ text: t('admin.questionDeleted'), isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message, isError: true });
    }
  };



  const formError = statusMsg?.isError && <p role="alert" className="text-sm text-coral">{statusMsg.text}</p>;

  return (
    <div className={embedded ? 'space-y-5' : 'max-w-6xl mx-auto px-4 py-6 space-y-5 sm:px-6'}>
      {/* Header */}
      <div className={embedded ? 'flex justify-end' : 'flex flex-col md:flex-row md:items-center justify-between gap-4'}>
        {!embedded && <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand/10 text-brand-dark dark:text-path border border-brand/20 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />{t('admin.title')}</span>
            <span className="text-xs text-muted-foreground">{t('admin.onlyAdmins')}</span>
          </div>
          <h1 className="text-3xl font-extrabold text-foreground tracking-tight">{t('admin.console')}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t('admin.description')}</p>
        </div>}

        <Button
          variant="outline"
          size="sm"
          onClick={refresh}
          isLoading={courseLoading || isCmsLoading}
          className="flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t('admin.refresh')}</span>
        </Button>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 shadow-sm ${
            statusMsg.isError
              ? 'bg-coral/5 text-coral border border-coral/25'
              : 'bg-mint/10 text-mint border border-mint/25'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMsg.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
            <span>{statusMsg.text}</span>
          </div>
          <button onClick={() => setStatusMsg(null)} className="text-xs underline hover:no-underline cursor-pointer">{t('courses.close')}</button>
        </div>
      )}

      {/* Tab Navigation Navigation Bar */}
      {!embedded && <div className="grid grid-cols-2 gap-1 rounded-xl border border-hairline bg-paper p-1 sm:inline-flex">
        <button
          aria-pressed={activeTab === 'courses'}
          onClick={() => startTransition(() => { setActiveTab('courses'); setPage(0); })}
          className={`min-h-11 px-3 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'courses'
              ? 'bg-sand text-brand-dark underline underline-offset-4 decoration-2'
              : 'text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{t('admin.coursesCount')}{courses.length})</span>
        </button>

        <button
          aria-pressed={activeTab === 'skills'}
          onClick={() => startTransition(() => { setActiveTab('skills'); setPage(0); })}
          className={`min-h-11 px-3 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'skills'
              ? 'bg-sand text-brand-dark underline underline-offset-4 decoration-2'
              : 'text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          <span>{t('path.skills')}</span>
        </button>

        <button
          aria-pressed={activeTab === 'lessons'}
          onClick={() => startTransition(() => { setActiveTab('lessons'); setPage(0); })}
          className={`min-h-11 px-3 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'lessons'
              ? 'bg-sand text-brand-dark underline underline-offset-4 decoration-2'
              : 'text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{t('admin.lessons')}</span>
        </button>

        <button
          aria-pressed={activeTab === 'questions'}
          onClick={() => startTransition(() => { setActiveTab('questions'); setPage(0); })}
          className={`min-h-11 px-3 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'questions'
              ? 'bg-sand text-brand-dark underline underline-offset-4 decoration-2'
              : 'text-slatefine hover:bg-sand hover:text-ink'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>{t('admin.questions')}</span>
        </button>
      </div>}

      {/* ========================================================================= */}
      {/* TAB 1: COURSES CMS (FANLARNI BOŞQARIŞ) */}
      {/* ========================================================================= */}
      {activeTab === 'courses' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-foreground">{t('admin.courseList')}</h2>
              <p className="text-xs text-muted-foreground">{t('admin.courseDescription')}</p>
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
                  totalStudentsEstimate: 1000,
                  isActive: true,
                });
                setStatusMsg(null);
                setShowCourseModal(true);
              }}
              className="gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{t('admin.addCourse')}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((c) => (
              <Card key={c.id} className="p-5 border-border flex flex-col justify-between hover:shadow-md transition-shadow">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white shadow-sm" style={{ backgroundColor: c.primaryColorHex }}>
                      <BookOpen className="w-5 h-5" />
                    </span>
                    <Badge variant={c.isActive ? 'emerald' : 'slate'}>
                      {c.isActive ? t('admin.visible') : t('admin.hidden')}
                    </Badge>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{c.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{c.description || t('admin.noDescription')}</p>
                  <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground font-mono">
                    <span>ID: {c.id}</span>
                    <span>• {c.totalStudentsEstimate}{t('admin.student')}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCourseForm({ ...c });
                      setStatusMsg(null);
                      setShowCourseModal(true);
                    }}
                    className="gap-1 text-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />{t('admin.edit')}</Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteCourse(c.id)}
                    className="text-coral hover:bg-coral/5 dark:hover:bg-coral/30 gap-1 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: SKILLS CMS (KÖNIKMALAR VA MAVZULAR) */}
      {/* ========================================================================= */}
      {activeTab === 'skills' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-foreground">{t('admin.chooseSubject')}</label>
              <select
                value={selectedCourseFilter}
                onChange={(e) => chooseCourse(e.target.value)}
                className="px-3 py-1.5 bg-secondary/60 border border-border rounded-xl text-xs text-foreground font-medium outline-none"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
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
              <PlusCircle className="w-4 h-4" />
              <span>{t('admin.addSkill')}</span>
            </Button>
          </div>

          <Card className="p-6 border-slate-200 dark:border-slate-800">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground uppercase font-bold tracking-wider">
                    <th className="pb-3 pl-2">{t('admin.order')}</th>
                    <th className="pb-3">{t('admin.skillName')}</th>
                    <th className="pb-3">{t('admin.code')}</th>
                    <th className="pb-3">{t('admin.summary')}</th>
                    <th className="pb-3 pr-2 text-right">{t('admin.action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {skills.map((s) => (
                    <tr key={s.id} className="hover:bg-secondary/20 transition-colors">
                      <td className="py-3 pl-2 font-bold text-foreground font-mono">#{s.orderIndex}</td>
                      <td className="py-3 font-bold text-foreground">{s.name}</td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 rounded-md bg-secondary font-mono text-[11px] font-semibold">
                          {s.code}
                        </span>
                      </td>
                      <td className="py-3 text-muted-foreground max-w-xs truncate">{s.description || '—'}</td>
                      <td className="py-3 pr-2 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setSkillForm({ ...s });
                              setShowSkillModal(true);
                            }}
                            className="p-1.5 rounded-lg hover:bg-secondary text-brand transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteSkill(s.id)}
                            className="p-1.5 rounded-lg hover:bg-coral/5 text-coral transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {skills.length === 0 && (
                <div className="p-8 text-center text-xs text-muted-foreground">{t('admin.noSkills')}</div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: LESSONS CMS (DARSLIKLARNI BOŞQARIŞ) */}
      {/* ========================================================================= */}
      {activeTab === 'lessons' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-foreground">{t('admin.filterSubject')}</label>
              <select
                value={selectedCourseFilter}
                onChange={(e) => chooseCourse(e.target.value)}
                className="px-3 py-1.5 bg-secondary/60 border border-border rounded-xl text-xs text-foreground font-medium outline-none"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportLessons} disabled={!lessons.length} className="gap-1.5">
              <Download className="w-4 h-4" />
              <span>{t('admin.exportCsv')}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                const newId = `lesson_${Date.now()}`;
                const targetCourse = selectedCourseFilter || 'course_math_01';
                setLessonForm({
                  id: newId,
                  courseId: targetCourse,
                  skillId: '',
                  title: '',
                  summary: '',
                  estimatedMinutes: 15,
                  isPublished: true,
                  isArchived: false,
                  steps: buildDefaultLessonSteps(targetCourse, ''),
                  reinforcementExercise: buildDefaultReinforcement(newId, targetCourse, ''),
                });
                setShowLessonModal(true);
              }}
              className="gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{t('admin.addLesson')}</span>
            </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {lessons.map((l) => (
              <Card key={l.id} className="p-5 border-border flex flex-col justify-between hover:shadow-md transition-shadow">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono text-muted-foreground">{t('admin.duration')}{l.estimatedMinutes}{t('courses.minutes')}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={l.isPublished ? 'emerald' : 'slate'}>
                        {l.isPublished ? t('admin.published') : t('admin.draftHidden')}
                      </Badge>
                      {l.isArchived && <Badge variant="rose">{t('admin.archived')}</Badge>}
                    </div>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{l.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{l.summary || t('admin.noSummary')}</p>

                </div>

                <div className="flex items-center justify-between pt-4 border-t border-border mt-4">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleTogglePublish(l.id, l.isPublished)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1 cursor-pointer ${
                        l.isPublished
                          ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                          : 'bg-mint/10 text-mint border-mint/25 hover:bg-mint/10'
                      }`}
                    >
                      {l.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{l.isPublished ? t('admin.draftAction') : t('admin.publish')}</span>
                    </button>
                    <button
                      onClick={() => handleToggleArchive(l.id, l.isArchived)}
                      className="p-1.5 rounded-lg border border-border hover:bg-secondary text-muted-foreground transition-colors cursor-pointer"
                      title={l.isArchived ? t('admin.unarchive') : t('admin.archive')}
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={editingLesson}
                      onClick={async () => {
                        setEditingLesson(true);
                        try {
                          const details = await adminContentService.getLessonDetails(l.id);
                          setLessonForm({ ...l, ...details });
                          setShowLessonModal(true);
                        } catch {
                          setStatusMsg({ text: t('admin.loadFailed'), isError: true });
                        } finally { setEditingLesson(false); }
                      }}
                      className="p-1.5 rounded-lg hover:bg-secondary text-brand transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteLesson(l.id)}
                      className="p-1.5 rounded-lg hover:bg-coral/5 text-coral transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {lessons.length === 0 && (
            <Card className="p-8 text-center text-xs text-muted-foreground border-border">{t('admin.noLessons')}</Card>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: QUESTIONS BANK CMS (SAVOLLARNI BOŞQARIŞ) */}
      {/* ========================================================================= */}
      {activeTab === 'questions' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <select
                  value={selectedCourseFilter}
                  onChange={(e) => chooseCourse(e.target.value)}
                  className="px-3 py-1.5 bg-secondary/60 border border-border rounded-xl text-xs text-foreground font-medium outline-none"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={selectedSkillFilter}
                  onChange={(e) => { setSelectedSkillFilter(e.target.value); setPage(0); }}
                  className="px-3 py-1.5 bg-secondary/60 border border-border rounded-xl text-xs text-foreground font-medium outline-none"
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

            <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportQuestions} disabled={!questions.length} className="gap-1.5">
              <Download className="w-4 h-4" />
              <span>{t('admin.exportCsv')}</span>
            </Button>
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
              <PlusCircle className="w-4 h-4" />
              <span>{t('admin.addQuestion')}</span>
            </Button>
            </div>
          </div>

          <div className="space-y-3">
            {questions.map((q, qIdx) => (
              <Card key={q.id} className="p-4 border-border space-y-3 hover:border-brand/25 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-muted-foreground">#{qIdx + 1}</span>
                      <Badge
                        variant={q.difficulty === 'easy' ? 'emerald' : q.difficulty === 'hard' ? 'rose' : 'amber'}
                      >
                        {q.difficulty}
                      </Badge>
                      {q.isPlacement && <Badge variant="indigo">{t('admin.diagnostic')}</Badge>}
                      <span className="text-[11px] font-mono text-muted-foreground">({q.skillId})</span>
                    </div>
                    <p className="text-sm font-semibold text-foreground">{q.text}</p>
                    {q.formulaLatex && (
                      <div className="text-xs font-mono text-brand bg-brand/50 px-2 py-0.5 rounded mt-1 inline-block">
                        {q.formulaLatex}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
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
                      }}
                      className="p-1.5 rounded-lg hover:bg-secondary text-brand cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteQuestion(q.id)}
                      className="p-1.5 rounded-lg hover:bg-coral/5 text-coral cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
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
                            ? 'bg-mint/10 dark:bg-mint/30 border-mint/30 font-bold text-mint dark:text-mint'
                            : 'bg-secondary/30 border-border text-foreground'
                        }`}
                      >
                        <span>
                          {String.fromCharCode(65 + oIdx)}) {opt}
                        </span>
                        {isCorrect && (
                          <span className="flex items-center gap-0.5 text-mint text-[10px] font-black uppercase">
                            <Check className="w-3.5 h-3.5" />{t('assessment.correct')}</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <p className="text-[11px] text-muted-foreground italic border-t border-border/50 pt-2">
                    💡 <strong>{t('admin.explanation')}</strong> {q.explanation}
                  </p>
                )}
              </Card>
            ))}

            {questions.length === 0 && (
              <Card className="p-8 text-center text-xs text-muted-foreground border-border">{t('admin.noQuestions')}</Card>
            )}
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
              <span className="text-sm text-muted-foreground">{page + 1}</span>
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
                  <label htmlFor="admin-course-title" className="font-bold text-foreground block mb-1">{t('admin.courseName')}</label>
                  <input
                    id="admin-course-title"
                    type="text"
                    required
                    value={courseForm.title}
                    onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    placeholder={t('admin.physicsExample')}
                  />
                </div>
                <div>
                  <label htmlFor="admin-course-subject" className="font-bold text-foreground block mb-1">{t('admin.subjectType')}</label>
                  <select id="admin-course-subject" className="form-input px-3" value={courseForm.subject ?? 'other'}
                    onChange={(event) => setCourseForm({ ...courseForm, subject: event.target.value as SubjectType })}>
                    <option value="mathematics">{t('admin.mathematics')}</option>
                    <option value="english">{t('dashboard.english')}</option>
                    <option value="it">{t('admin.computerLiteracy')}</option>
                    <option value="logic">{t('admin.logic')}</option>
                    <option value="physics">Fizika</option>
                    <option value="turkish">Turk tili</option>
                    <option value="other">{t('admin.other')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="admin-course-description" className="font-bold text-foreground block mb-1">{t('admin.summary')}</label>
                  <textarea
                    id="admin-course-description"
                    rows={2}
                    value={courseForm.description}
                    onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    placeholder={t('admin.coursePlaceholder')}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-course-color" className="font-bold text-foreground block mb-1">{t('admin.color')}</label>
                    <input
                      id="admin-course-color"
                      type="text"
                      value={courseForm.primaryColorHex}
                      onChange={(e) => setCourseForm({ ...courseForm, primaryColorHex: e.target.value })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-course-status" className="font-bold text-foreground block mb-1">{t('admin.status')}</label>
                    <select
                      id="admin-course-status"
                      value={courseForm.isActive ? 'true' : 'false'}
                      onChange={(e) => setCourseForm({ ...courseForm, isActive: e.target.value === 'true' })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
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
                  <label className="font-bold text-foreground block mb-1">{t('admin.subject')}</label>
                  <select
                    value={skillForm.courseId}
                    onChange={(e) => setSkillForm({ ...skillForm, courseId: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-foreground block mb-1">{t('admin.skillRequired')}</label>
                  <input
                    type="text"
                    required
                    value={skillForm.name}
                    onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    placeholder={t('admin.quadraticExample')}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('admin.slug')}</label>
                    <input
                      type="text"
                      required
                      value={skillForm.code}
                      onChange={(e) => setSkillForm({ ...skillForm, code: e.target.value })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none font-mono"
                      placeholder="SKILL_MATH_QUAD"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('admin.orderNumber')}</label>
                    <input
                      type="number"
                      value={skillForm.orderIndex}
                      onChange={(e) => setSkillForm({ ...skillForm, orderIndex: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-bold text-foreground block mb-1">{t('admin.summary')}</label>
                  <textarea
                    rows={2}
                    value={skillForm.description}
                    onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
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
          <Modal isOpen onClose={() => setShowLessonModal(false)} title={t('admin.lessonDetails')} maxWidth="lg">
              <form onSubmit={handleSaveLesson} className="space-y-3 text-xs">
                {formError}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('admin.subject')}</label>
                    <select
                      value={lessonForm.courseId}
                      onChange={(e) => setLessonForm({ ...lessonForm, courseId: e.target.value, skillId: '' })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('assessment.skill')}</label>
                    <select
                      value={lessonForm.skillId || ''}
                      required
                      onChange={(e) => setLessonForm({ ...lessonForm, skillId: e.target.value })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    >
                      <option value="">{t('assessment.skill')}</option>
                      {options.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="font-bold text-foreground block mb-1">{t('admin.lessonRequired')}</label>
                  <input
                    type="text"
                    required
                    value={lessonForm.title}
                    onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none font-bold"
                    placeholder={t('admin.linearExample')}
                  />
                </div>
                <div>
                  <label className="font-bold text-foreground block mb-1">{t('admin.shortSummary')}</label>
                  <textarea
                    rows={2}
                    value={lessonForm.summary}
                    onChange={(e) => setLessonForm({ ...lessonForm, summary: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    placeholder={t('admin.lessonPlaceholder')}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('admin.estimatedTime')}</label>
                    <input
                      type="number"
                      value={lessonForm.estimatedMinutes}
                      onChange={(e) => setLessonForm({ ...lessonForm, estimatedMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('admin.publicationStatus')}</label>
                    <select
                      value={lessonForm.isPublished ? 'true' : 'false'}
                      onChange={(e) => setLessonForm({ ...lessonForm, isPublished: e.target.value === 'true' })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    >
                      <option value="true">{t('admin.publishedVisible')}</option>
                      <option value="false">{t('admin.draftHidden')}</option>
                    </select>
                  </div>
                </div>

                {/* Steps & Question Editor */}
                <div
                  data-testid="admin-lesson-steps-editor"
                  className="space-y-2.5 rounded-xl border border-border bg-secondary/20 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-foreground">
                      Dars qadamlari va savollar ({(lessonForm.steps ?? []).length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const existing = lessonForm.steps ?? [];
                        const nextNum = existing.length + 1;
                        setLessonForm({
                          ...lessonForm,
                          steps: [
                            ...existing,
                            {
                              id: `step_${Date.now()}_${nextNum}`,
                              stepNumber: nextNum,
                              type: 'concept',
                              title: `${nextNum}-qadam`,
                              content: '',
                            },
                          ],
                        });
                      }}
                      className="cursor-pointer rounded-lg border border-border bg-paper px-2.5 py-1 text-[11px] font-bold text-brand hover:bg-sand"
                    >
                      + Qadam qöşiş
                    </button>
                  </div>

                  <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                    {(lessonForm.steps ?? []).map((step, sIdx) => {
                      const updateStep = (patch: Partial<LessonStep>) => {
                        const nextSteps = (lessonForm.steps ?? []).map((item, idx) =>
                          idx === sIdx ? { ...item, ...patch } : item,
                        );
                        setLessonForm({ ...lessonForm, steps: nextSteps });
                      };
                      const ensureQuestion = (): Question =>
                        step.interactiveQuestion ?? {
                          id: `q_step_${Date.now()}_${sIdx + 1}`,
                          courseId: lessonForm.courseId || 'course_math_01',
                          skillId: lessonForm.skillId || '',
                          text: '',
                          options: ['Variant A', 'Variant B', 'Variant C', 'Variant D'],
                          correctIndex: 0,
                          difficulty: 'medium',
                          explanation: '',
                        };
                      const q = step.interactiveQuestion;
                      return (
                        <div key={step.id || sIdx} className="space-y-2 rounded-xl border border-border bg-paper p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-brand">#{sIdx + 1}</span>
                            <select
                              aria-label={`${sIdx + 1}-qadam turi`}
                              value={step.type}
                              onChange={(e) => {
                                const nextType = e.target.value as LessonStepType;
                                updateStep({
                                  type: nextType,
                                  interactiveQuestion:
                                    nextType === 'interactive_question' ? ensureQuestion() : step.interactiveQuestion,
                                });
                              }}
                              className="rounded-lg border border-border bg-secondary/50 px-2 py-1 text-[11px] outline-none"
                            >
                              <option value="concept">Nazariya (concept)</option>
                              <option value="visual_example">Misol (visual_example)</option>
                              <option value="formula">Formula (formula)</option>
                              <option value="interactive_question">Test savoli (interactive_question)</option>
                            </select>
                            {(lessonForm.steps ?? []).length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextSteps = (lessonForm.steps ?? [])
                                    .filter((_, idx) => idx !== sIdx)
                                    .map((item, idx) => ({ ...item, stepNumber: idx + 1 }));
                                  setLessonForm({ ...lessonForm, steps: nextSteps });
                                }}
                                className="cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-bold text-coral hover:bg-coral/10"
                              >
                                Öçiriş
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={step.title}
                            onChange={(e) => updateStep({ title: e.target.value })}
                            placeholder="Qadam sarlavhasi"
                            className="w-full rounded-lg border border-border bg-secondary/40 px-2.5 py-1.5 outline-none font-semibold"
                          />
                          <textarea
                            rows={2}
                            value={step.content}
                            onChange={(e) => updateStep({ content: e.target.value })}
                            placeholder="Qadam matni..."
                            className="w-full rounded-lg border border-border bg-secondary/40 px-2.5 py-1.5 outline-none"
                          />
                          {(step.type === 'interactive_question' || q) && (() => {
                            const activeQ = ensureQuestion();
                            const opts = activeQ.options.length >= 2 ? activeQ.options : ['Variant A', 'Variant B', 'Variant C', 'Variant D'];
                            const activeCorrect = typeof activeQ.correctIndex === 'number' ? activeQ.correctIndex : 0;
                            return (
                              <div className="space-y-1.5 rounded-lg border border-brand/25 bg-sand/40 p-2">
                                <input
                                  type="text"
                                  value={activeQ.text}
                                  onChange={(e) =>
                                    updateStep({ interactiveQuestion: { ...activeQ, text: e.target.value } })
                                  }
                                  placeholder="Savol matni"
                                  className="w-full rounded-lg border border-border bg-paper px-2.5 py-1 outline-none font-semibold"
                                />
                                <div className="grid grid-cols-2 gap-1.5">
                                  {opts.map((opt, optIdx) => (
                                    <input
                                      key={optIdx}
                                      type="text"
                                      value={opt}
                                      onChange={(e) => {
                                        const nextOpts = opts.map((v, i) => (i === optIdx ? e.target.value : v));
                                        updateStep({ interactiveQuestion: { ...activeQ, options: nextOpts } });
                                      }}
                                      placeholder={`${String.fromCharCode(65 + optIdx)} variant`}
                                      className="w-full rounded-lg border border-border bg-paper px-2 py-1 outline-none"
                                    />
                                  ))}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select
                                    aria-label={`${sIdx + 1}-qadam töğri javobi`}
                                    value={activeCorrect}
                                    onChange={(e) =>
                                      updateStep({
                                        interactiveQuestion: { ...activeQ, correctIndex: Number(e.target.value) },
                                      })
                                    }
                                    className="rounded-lg border border-border bg-paper px-2 py-1 font-bold outline-none"
                                  >
                                    {opts.map((_, optIdx) => (
                                      <option key={optIdx} value={optIdx}>
                                        Töğri javob: {String.fromCharCode(65 + optIdx)} ({optIdx})
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={activeQ.explanation || ''}
                                    onChange={(e) =>
                                      updateStep({ interactiveQuestion: { ...activeQ, explanation: e.target.value } })
                                    }
                                    placeholder="Izoh"
                                    className="w-full rounded-lg border border-border bg-paper px-2 py-1 outline-none"
                                  />
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>

                  {/* Reinforcement Exercise Editor */}
                  {lessonForm.reinforcementExercise && (() => {
                    const reinf = lessonForm.reinforcementExercise!;
                    const opts = reinf.options.length >= 2 ? reinf.options : ['Ha, töliq', 'Qisman', 'Yana takrorlaş kerak', 'Boşqatdan'];
                    const activeCorrect = typeof reinf.correctIndex === 'number' ? reinf.correctIndex : 0;
                    const updateReinf = (patch: Partial<Question>) =>
                      setLessonForm({ ...lessonForm, reinforcementExercise: { ...reinf, ...patch } });
                    return (
                      <div className="space-y-1.5 rounded-xl border border-border bg-paper p-2.5">
                        <span className="block font-bold text-foreground">Mustahkamlaş savoli (correctIndex)</span>
                        <input
                          type="text"
                          value={reinf.text}
                          onChange={(e) => updateReinf({ text: e.target.value })}
                          placeholder="Mustahkamlaş savoli matni"
                          className="w-full rounded-lg border border-border bg-secondary/40 px-2.5 py-1 outline-none"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          {opts.map((opt, idx) => (
                            <input
                              key={idx}
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                updateReinf({ options: opts.map((v, i) => (i === idx ? e.target.value : v)) })
                              }
                              placeholder={`${String.fromCharCode(65 + idx)} variant`}
                              className="w-full rounded-lg border border-border bg-secondary/40 px-2 py-1 outline-none"
                            />
                          ))}
                        </div>
                        <select
                          aria-label="Mustahkamlaş töğri javobi"
                          value={activeCorrect}
                          onChange={(e) => updateReinf({ correctIndex: Number(e.target.value) })}
                          className="w-full rounded-lg border border-border bg-secondary/40 px-2 py-1 font-bold outline-none"
                        >
                          {opts.map((_, idx) => (
                            <option key={idx} value={idx}>
                              Töğri javob: {String.fromCharCode(65 + idx)} ({idx})
                            </option>
                          ))}
                        </select>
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
                    <label className="font-bold text-foreground block mb-1">{t('admin.subject')}</label>
                    <select
                      value={questionForm.courseId}
                      onChange={(e) => setQuestionForm({ ...questionForm, courseId: e.target.value, skillId: '' })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('assessment.skill')}</label>
                    <select
                      value={questionForm.skillId || ''}
                      required
                      onChange={(e) => setQuestionForm({ ...questionForm, skillId: e.target.value })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    >
                      <option value="">{t('assessment.skill')}</option>
                      {options.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">{t('admin.questionRequired')}</label>
                  <textarea
                    rows={2}
                    required
                    value={questionForm.text}
                    onChange={(e) => setQuestionForm({ ...questionForm, text: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none font-medium"
                    placeholder={t('admin.equationExample')}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('admin.formula')}</label>
                    <input
                      type="text"
                      value={questionForm.formulaLatex}
                      onChange={(e) => setQuestionForm({ ...questionForm, formulaLatex: e.target.value })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none font-mono"
                      placeholder="2x + 6 = 14"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-foreground block mb-1">{t('admin.difficulty')}</label>
                    <select
                      value={questionForm.difficulty}
                      onChange={(e) => setQuestionForm({ ...questionForm, difficulty: e.target.value as any })}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    >
                      <option value="easy">{t('admin.easy')}</option>
                      <option value="medium">{t('admin.medium')}</option>
                      <option value="hard">{t('admin.hard')}</option>
                    </select>
                  </div>
                </div>

                {/* 4 Options and Correct Answer Selector */}
                <div className="space-y-2 pt-2 border-t border-border">
                  <label className="font-bold text-foreground block">{t('admin.options')}</label>

                  {[0, 1, 2, 3].map((idx) => {
                    const key = `option${idx}` as 'option0' | 'option1' | 'option2' | 'option3';
                    const isSelected = questionForm.correctIndex === idx;
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correctOptionRadio"
                          checked={isSelected}
                          onChange={() => setQuestionForm({ ...questionForm, correctIndex: idx })}
                          className="w-4 h-4 text-mint focus:ring-mint cursor-pointer"
                        />
                        <span className="font-bold text-foreground w-4">{String.fromCharCode(65 + idx)})</span>
                        <input
                          type="text"
                          required
                          value={questionForm[key]}
                          onChange={(e) => setQuestionForm({ ...questionForm, [key]: e.target.value })}
                          className={`flex-1 px-3 py-1.5 border rounded-xl bg-secondary/50 outline-none text-xs ${
                            isSelected ? 'border-mint bg-mint/20 font-bold' : 'border-border'
                          }`}
                          placeholder={`Variant ${idx + 1}`}
                        />
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">{t('admin.fullExplanation')}</label>
                  <textarea
                    rows={2}
                    value={questionForm.explanation}
                    onChange={(e) => setQuestionForm({ ...questionForm, explanation: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-secondary/50 outline-none"
                    placeholder={t('admin.solutionExample')}
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="isPlacementCheck"
                    checked={questionForm.isPlacement}
                    onChange={(e) => setQuestionForm({ ...questionForm, isPlacement: e.target.checked })}
                    className="rounded text-brand cursor-pointer"
                  />
                  <label htmlFor="isPlacementCheck" className="text-xs font-semibold text-foreground cursor-pointer">{t('admin.useDiagnostic')}</label>
                </div>

                <div className="flex justify-end gap-2 pt-3">
                  <Button variant="ghost" type="button" onClick={() => setShowQuestionModal(false)}>{t('courses.cancel')}</Button>
                  <Button variant="primary" type="submit" isLoading={isSubmitting}>{t('admin.saveQuestion')}</Button>
                </div>
              </form>
          </Modal>
        )}
    </div>
  );
};
