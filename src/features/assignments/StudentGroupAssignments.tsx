import { useEffect, useState } from 'react';
import { ArrowRight, CalendarClock, CheckCircle2, ClipboardList, Users } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/core/config/supabase';
import { useAuth } from '@/core/context/AuthContext';
import { useTranslation } from '@/core/locales/useTranslation';
import type { Language } from '@/core/preferences/preferences';
import { Button } from '@/presentation/components/Button';

export interface StudentGroupAssignment {
  id: string;
  groupId: string;
  groupName?: string;
  title: string;
  description?: string | null;
  courseId?: string | null;
  lessonId?: string | null;
  dueAt?: string | null;
  status: 'active' | 'archived';
}

async function fetchStudentGroupAssignments(
  courseId?: string | null,
): Promise<StudentGroupAssignment[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase
    .from('group_assignments')
    .select('id, group_id, title, description, course_id, lesson_id, due_at, status, created_at')
    .eq('status', 'active')
    .order('due_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(20);

  if (courseId) {
    query = query.or(`course_id.eq.${courseId},course_id.is.null`);
  }

  const { data, error } = await query;
  if (error || !Array.isArray(data) || data.length === 0) return [];

  const groupIds = Array.from(
    new Set(data.map((row) => row.group_id).filter((id): id is string => typeof id === 'string')),
  );
  const groupNames = new Map<string, string>();
  if (groupIds.length > 0) {
    const { data: groups } = await supabase
      .from('learning_groups')
      .select('id, name')
      .in('id', groupIds);
    for (const grp of groups ?? []) {
      if (typeof grp.id === 'string' && typeof grp.name === 'string') {
        groupNames.set(grp.id, grp.name);
      }
    }
  }

  return data.map((row) => ({
    id: String(row.id),
    groupId: String(row.group_id),
    groupName: groupNames.get(String(row.group_id)),
    title: String(row.title),
    description: typeof row.description === 'string' ? row.description : null,
    courseId: typeof row.course_id === 'string' ? row.course_id : null,
    lessonId: typeof row.lesson_id === 'string' ? row.lesson_id : null,
    dueAt: typeof row.due_at === 'string' ? row.due_at : null,
    status: row.status === 'archived' ? 'archived' : 'active',
  }));
}

function formatDueDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
}

const ASSIGNMENT_COPY: Record<
  Language,
  {
    eyebrow: string;
    heading: string;
    defaultGroup: string;
    completed: string;
    duePrefix: string;
    repeat: string;
    open: string;
  }
> = {
  uz: {
    eyebrow: 'B2B Guruh',
    heading: 'Guruh topşiriqlari',
    defaultGroup: 'Öquv guruhi',
    completed: 'Bajarildi',
    duePrefix: 'Muddat',
    repeat: 'Takrorlaş',
    open: 'Topşiriqni oçiş',
  },
  ru: {
    eyebrow: 'Класс и группа',
    heading: 'Задания группы',
    defaultGroup: 'Учебная группа',
    completed: 'Выполнено',
    duePrefix: 'Срок',
    repeat: 'Повторить',
    open: 'Открыть задание',
  },
  en: {
    eyebrow: 'Class & group',
    heading: 'Group assignments',
    defaultGroup: 'Study group',
    completed: 'Completed',
    duePrefix: 'Due',
    repeat: 'Review',
    open: 'Open assignment',
  },
};

export interface StudentGroupAssignmentsCardProps {
  assignments: StudentGroupAssignment[];
  completedLessonIds: string[];
  language: Language;
  onOpenAssignment?: (assignment: StudentGroupAssignment) => void;
}

export function StudentGroupAssignmentsCard({
  assignments,
  completedLessonIds,
  language,
  onOpenAssignment,
}: StudentGroupAssignmentsCardProps) {
  if (assignments.length === 0) return null;
  const copy = ASSIGNMENT_COPY[language] ?? ASSIGNMENT_COPY.uz;
  const headingText = copy.heading;
  const eyebrowText = copy.eyebrow;

  return (
    <section
      aria-labelledby="student-group-assignments-heading"
      data-testid="student-group-assignments"
      className="fade-up space-y-3.5 rounded-2xl border border-hairline bg-paper p-5 shadow-[var(--surface-shadow)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <span className="highlight">
            <Users aria-hidden="true" className="size-3.5" />
            {eyebrowText}
          </span>
          <h2
            id="student-group-assignments-heading"
            className="heading text-lg font-extrabold tracking-tight text-ink sm:text-xl"
          >
            {headingText}
          </h2>
        </div>
        <span className="rounded-full bg-brand/10 px-3 py-1 font-mono text-xs font-extrabold text-brand-dark">
          {assignments.length}
        </span>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {assignments.map((item) => {
          const isCompleted = Boolean(item.lessonId && completedLessonIds.includes(item.lessonId));
          const dueLabel = formatDueDate(item.dueAt);
          const isOverdue = Boolean(
            item.dueAt && !isCompleted && Date.parse(item.dueAt) < Date.now(),
          );
          return (
            <li
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-hairline bg-canvas/70 p-4 transition-all hover:border-brand/40"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-dark">
                    <ClipboardList aria-hidden="true" className="size-3.5" />
                    {item.groupName || copy.defaultGroup}
                  </span>
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 aria-hidden="true" className="size-3.5" />
                      {copy.completed}
                    </span>
                  ) : dueLabel ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                        isOverdue
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <CalendarClock aria-hidden="true" className="size-3" />
                      {`${copy.duePrefix}: ${dueLabel}`}
                    </span>
                  ) : null}
                </div>
                <h3 className="font-display text-sm font-extrabold text-ink sm:text-base">
                  {item.title}
                </h3>
                {item.description && (
                  <p className="line-clamp-2 text-xs leading-relaxed text-slatefine">
                    {item.description}
                  </p>
                )}
              </div>

              {(item.lessonId || item.courseId) && onOpenAssignment && (
                <div className="pt-1">
                  <Button
                    variant={isCompleted ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => onOpenAssignment(item)}
                    rightIcon={<ArrowRight aria-hidden="true" className="size-3.5" />}
                    className="min-h-10"
                  >
                    {isCompleted ? copy.repeat : copy.open}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function StudentGroupAssignments({
  courseId,
  completedLessonIds = [],
  onOpenAssignment,
}: {
  courseId?: string | null;
  completedLessonIds?: string[];
  onOpenAssignment?: (assignment: StudentGroupAssignment) => void;
}) {
  const { language } = useTranslation();
  const { profile: account, isDemoMode } = useAuth();
  const [assignments, setAssignments] = useState<StudentGroupAssignment[]>([]);
  const accountId = account?.id;

  useEffect(() => {
    if (isDemoMode || !isSupabaseConfigured || !accountId) {
      setAssignments([]);
      return;
    }
    let active = true;
    void fetchStudentGroupAssignments(courseId).then(
      (rows) => {
        if (active) setAssignments(rows);
      },
      () => {
        if (active) setAssignments([]);
      },
    );
    return () => {
      active = false;
    };
  }, [accountId, isDemoMode, courseId]);

  if (isDemoMode || !accountId || assignments.length === 0) return null;

  return (
    <StudentGroupAssignmentsCard
      assignments={assignments}
      completedLessonIds={completedLessonIds}
      language={language}
      onOpenAssignment={onOpenAssignment}
    />
  );
}
