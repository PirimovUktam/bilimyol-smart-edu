import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Archive, BookOpen, CalendarClock, FolderKanban, Pencil, Plus, RotateCcw } from 'lucide-react';
import { adminContentService } from '@/data/services/AdminContentService';
import { adminPlatformService } from '../adminPlatformService';
import {
  ConfirmDialog, Dialog, Field, Notice, PageTitle, Panel, Pill, Segmented, SkeletonRows, StateBlock,
} from '../components/ui';
import { formatDateTime, formatNumber } from '../format';
import { adminErrorMessage } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { AssignmentInput, AssignmentRow, RecordStatus } from '../types';
import { useAsync } from '../useAsync';
import {
  b2bAccess, cleanAssignment, completionLabel, completionPercent, hasErrors, isoToLocalInput,
  isOverdue, localInputToIso, RECORD_STATUS_LABELS, validateAssignment, type FieldErrors,
} from './b2b/b2bModel';

type StatusFilter = RecordStatus | 'all';

interface AssignmentFormState {
  id?: string;
  group_id: string;
  title: string;
  description: string;
  course_id: string;
  lesson_id: string;
  existing_lesson_title: string | null;
  due_local: string;
  status: RecordStatus;
}

const EMPTY_FORM: AssignmentFormState = {
  group_id: '',
  title: '',
  description: '',
  course_id: '',
  lesson_id: '',
  existing_lesson_title: null,
  due_local: '',
  status: 'active',
};

export default function AssignmentsPage({ ctx, can, navigate, params }: AdminPageProps) {
  const access = b2bAccess(ctx, can);
  const paramGroup = params.get('group') ?? '';
  const [groupFilter, setGroupFilter] = useState(paramGroup);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<AssignmentFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<'group_id' | 'title' | 'description' | 'due_at'>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<AssignmentRow | null>(null);
  const [archiving, setArchiving] = useState(false);

  const groupFilterId = useId();
  const groupFieldId = useId();
  const titleId = useId();
  const descId = useId();
  const courseId = useId();
  const lessonId = useId();
  const dueId = useId();

  useEffect(() => {
    setGroupFilter(paramGroup);
  }, [paramGroup]);

  const groups = useAsync(() => adminPlatformService.listGroups({ status: null }), []);
  const assignments = useAsync(
    () => adminPlatformService.listAssignments(groupFilter || undefined, statusFilter === 'all' ? null : statusFilter),
    [groupFilter, statusFilter],
  );
  const courses = useAsync(
    () => (dialogOpen ? adminContentService.getCourses().catch(() => []) : Promise.resolve([])),
    [dialogOpen],
  );
  const lessons = useAsync(async () => {
    if (!dialogOpen || !form.course_id) return [];
    try {
      const page = await adminContentService.getLessons(form.course_id, 0);
      return page.rows.filter((l) => l.isPublished && !l.isArchived);
    } catch {
      return [];
    }
  }, [dialogOpen, form.course_id]);

  const groupList = groups.data ?? [];
  const activeGroups = useMemo(() => (groups.data ?? []).filter((g) => g.status === 'active'), [groups.data]);
  const rows = assignments.data ?? [];
  const courseList = courses.data ?? [];
  const lessonList = lessons.data ?? [];

  const openCreate = () => {
    const defaultGroup = (groupFilter && activeGroups.some((g) => g.id === groupFilter))
      ? groupFilter
      : (activeGroups[0]?.id ?? '');
    const selectedGroupObj = activeGroups.find((g) => g.id === defaultGroup);
    setForm({
      ...EMPTY_FORM,
      group_id: defaultGroup,
      course_id: selectedGroupObj?.course?.id ?? '',
    });
    setFieldErrors({});
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (row: AssignmentRow) => {
    setForm({
      id: row.id,
      group_id: row.group.id,
      title: row.title,
      description: row.description ?? '',
      course_id: row.course?.id ?? '',
      lesson_id: row.lesson_id ?? '',
      existing_lesson_title: row.lesson_title,
      due_local: isoToLocalInput(row.due_at),
      status: row.status,
    });
    setFieldErrors({});
    setFormError(null);
    setDialogOpen(true);
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    const dueIso = form.due_local ? localInputToIso(form.due_local) : null;
    const input: AssignmentInput = {
      id: form.id,
      group_id: form.group_id,
      title: form.title,
      description: form.description,
      course_id: form.course_id || null,
      lesson_id: form.lesson_id || null,
      due_at: form.due_local && !dueIso ? 'invalid-date' : dueIso,
      status: form.status,
    };
    const errors = validateAssignment(input);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;

    setSaving(true);
    setFormError(null);
    try {
      await adminPlatformService.saveAssignment(cleanAssignment(input));
      setDialogOpen(false);
      setNotice({
        tone: 'success',
        text: form.id ? 'Topşiriq yangilandi.' : 'Yangi topşiriq yaratildi.',
      });
      assignments.reload();
    } catch (err) {
      setFormError(adminErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmArchiveToggle = async () => {
    if (!archiveTarget) return;
    const nextStatus: RecordStatus = archiveTarget.status === 'active' ? 'archived' : 'active';
    setArchiving(true);
    try {
      await adminPlatformService.saveAssignment(
        cleanAssignment({
          id: archiveTarget.id,
          group_id: archiveTarget.group.id,
          title: archiveTarget.title,
          description: archiveTarget.description,
          course_id: archiveTarget.course?.id ?? null,
          lesson_id: archiveTarget.lesson_id,
          due_at: archiveTarget.due_at,
          status: nextStatus,
        }),
      );
      setNotice({
        tone: 'success',
        text: nextStatus === 'archived'
          ? `«${archiveTarget.title}» arxivga ötkazildi.`
          : `«${archiveTarget.title}» qayta faollaştirildi.`,
      });
      setArchiveTarget(null);
      assignments.reload();
    } catch (err) {
      setNotice({ tone: 'error', text: adminErrorMessage(err) });
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  const missingSelectedLesson = Boolean(
    form.lesson_id && !lessonList.some((l) => l.id === form.lesson_id),
  );

  return (
    <div className="space-y-5">
      <PageTitle
        title="Topşiriqlar"
        description="Guruhlarga biriktirilgan dars topşiriqlari, muddatlar va bajariliş körsatkiçlari."
        actions={access.canManageAssignments ? (
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={openCreate}
            disabled={activeGroups.length === 0 && !groups.loading}
          >
            <Plus aria-hidden="true" className="size-4" /> Yangi topşiriq
          </button>
        ) : undefined}
      />

      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      {!access.canManageAssignments && (
        <Notice tone="info">
          Topşiriqlarni faqat köriş rejimi. Topşiriq yaratiş yoki taxrirlaş uçun tegişli ruxsat talab qilinadi.
        </Notice>
      )}

      <Panel
        title="Topşiriqlar röyxati"
        subtitle={assignments.loading ? 'Yuklanmoqda…' : `${formatNumber(rows.length)} ta topşiriq`}
        action={(
          <Segmented<StatusFilter>
            label="Topşiriq holati filtri"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'active', label: RECORD_STATUS_LABELS.active },
              { value: 'archived', label: RECORD_STATUS_LABELS.archived },
              { value: 'all', label: 'Barçasi' },
            ]}
          />
        )}
      >
        <div className="mb-4 max-w-sm">
          <label htmlFor={groupFilterId} className="sr-only">Guruh böyiça filtr</label>
          <select
            id={groupFilterId}
            className="admin-select"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
          >
            <option value="">Barça guruhlar</option>
            {groupList.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}{g.status === 'archived' ? ' (arxiv)' : ''}
              </option>
            ))}
          </select>
        </div>

        {assignments.loading ? (
          <SkeletonRows rows={5} />
        ) : assignments.error ? (
          <StateBlock
            kind="error"
            title="Topşiriqlarni yuklab bölmadi"
            description={adminErrorMessage(assignments.error)}
            onRetry={assignments.reload}
          />
        ) : rows.length === 0 ? (
          <StateBlock
            kind="empty"
            title="Topşiriq topilmadi"
            description={groupFilter
              ? 'Bu guruhda tanlangan holat böyiça topşiriq yöq.'
              : 'Hali topşiriq yaratilmagan.'}
          />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table-responsive">
              <thead>
                <tr>
                  <th>Topşiriq</th>
                  <th>Guruh</th>
                  <th>Kurs / Dars</th>
                  <th>Muddat</th>
                  <th>Bajarilişi</th>
                  <th>Yaratuvçi</th>
                  <th>Holat</th>
                  {access.canManageAssignments && <th className="num">Amallar</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const pct = completionPercent(a.completed, a.students);
                  const overdue = a.status === 'active' && isOverdue(a.due_at);
                  return (
                    <tr key={a.id}>
                      <td data-primary="">
                        <p className="font-bold text-ink">{a.title}</p>
                        {a.description && (
                          <p className="mt-0.5 line-clamp-2 max-w-xs text-xs text-slatefine">{a.description}</p>
                        )}
                      </td>
                      <td data-label="Guruh">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 text-left font-semibold text-brand hover:underline"
                          onClick={() => navigate('groups', { group: a.group.id })}
                        >
                          <FolderKanban aria-hidden="true" className="size-3.5 shrink-0" />
                          <span>{a.group.name}</span>
                        </button>
                      </td>
                      <td data-label="Kurs / Dars">
                        {a.course || a.lesson_title ? (
                          <div className="space-y-0.5 text-xs">
                            {a.course && <p className="font-semibold text-ink">{a.course.title}</p>}
                            {a.lesson_title && (
                              <p className="flex items-center justify-end gap-1 text-slatefine sm:justify-start">
                                <BookOpen aria-hidden="true" className="size-3 shrink-0 text-faint" />
                                <span>{a.lesson_title}</span>
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-faint">—</span>
                        )}
                      </td>
                      <td data-label="Muddat">
                        <div className="flex flex-col items-end gap-1 sm:items-start">
                          <span className="inline-flex items-center gap-1 text-xs text-slatefine tabular-nums">
                            {a.due_at ? (
                              <>
                                <CalendarClock aria-hidden="true" className="size-3.5 shrink-0 text-faint" />
                                {formatDateTime(a.due_at)}
                              </>
                            ) : 'Muddatsiz'}
                          </span>
                          {overdue && <Pill tone="red">Muddati ötgan</Pill>}
                        </div>
                      </td>
                      <td data-label="Bajarilişi">
                        {pct !== null ? (
                          <div className="min-w-[7.5rem]">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold tabular-nums text-ink">{completionLabel(a.completed, a.students)}</span>
                              <span className="tabular-nums text-slatefine">{pct}%</span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-sand">
                              <div
                                className={`h-full rounded-full transition-[width] duration-300 ${pct >= 100 ? 'bg-emerald-500' : 'bg-brand'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-faint" title={a.lesson_id ? 'Guruhda öquvçi yöq' : 'Dars biriktirilmagan'}>
                            {completionLabel(a.completed, a.students)}
                          </span>
                        )}
                      </td>
                      <td data-label="Yaratuvçi" className="text-xs text-slatefine">
                        {a.created_by ? `@${a.created_by}` : '—'}
                      </td>
                      <td data-label="Holat">
                        <Pill tone={a.status === 'active' ? 'green' : 'slate'} dot>
                          {RECORD_STATUS_LABELS[a.status]}
                        </Pill>
                      </td>
                      {access.canManageAssignments && (
                        <td data-label="Amallar">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className="admin-icon-btn"
                              aria-label={`${a.title} — taxrirlaş`}
                              title="Taxrirlaş"
                              onClick={() => openEdit(a)}
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              className="admin-icon-btn"
                              aria-label={a.status === 'active' ? `${a.title} — arxivlaş` : `${a.title} — tiklaş`}
                              title={a.status === 'active' ? 'Arxivlaş' : 'Qayta faollaştiriş'}
                              onClick={() => setArchiveTarget(a)}
                            >
                              {a.status === 'active' ? <Archive className="size-4" /> : <RotateCcw className="size-4" />}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        open={dialogOpen}
        onClose={saving ? () => undefined : () => setDialogOpen(false)}
        title={form.id ? 'Topşiriqni taxrirlaş' : 'Yangi topşiriq yaratiş'}
        footer={(
          <>
            <button type="button" className="admin-btn admin-btn-outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Bekor qiliş
            </button>
            <button type="submit" form="assignment-form" className="admin-btn admin-btn-primary" disabled={saving}>
              {saving ? 'Saqlanmoqda…' : 'Saqlaş'}
            </button>
          </>
        )}
      >
        <form id="assignment-form" onSubmit={submitForm} className="space-y-4">
          {formError && <Notice tone="error">{formError}</Notice>}

          <Field label="Guruh" htmlFor={groupFieldId} error={fieldErrors.group_id}>
            <select
              id={groupFieldId}
              className="admin-select"
              value={form.group_id}
              disabled={Boolean(form.id)}
              onChange={(e) => setForm((f) => ({ ...f, group_id: e.target.value }))}
              required
            >
              <option value="">Guruhni tanlang…</option>
              {(form.id ? groupList : activeGroups).map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </Field>

          <Field label="Topşiriq sarlavhasi" htmlFor={titleId} error={fieldErrors.title}>
            <input
              id={titleId}
              className="admin-input"
              aria-invalid={Boolean(fieldErrors.title)}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Masalan: 3-bob darsini yakunlaş"
              maxLength={160}
              required
            />
          </Field>

          <Field label="Tavsif (ixtiyoriy)" htmlFor={descId} error={fieldErrors.description}>
            <textarea
              id={descId}
              className="admin-textarea"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Öquvçilar uçun qöşimça körsatmalar…"
              maxLength={2000}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Kurs (ixtiyoriy)" htmlFor={courseId}>
              <select
                id={courseId}
                className="admin-select"
                value={form.course_id}
                onChange={(e) => setForm((f) => ({ ...f, course_id: e.target.value, lesson_id: '' }))}
              >
                <option value="">Tanlanmagan</option>
                {courseList.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </Field>

            <Field
              label="Naşr qilingan dars (ixtiyoriy)"
              htmlFor={lessonId}
              hint="Dars tanlansa, bajariliş foizi avtomatik hisoblanadi."
            >
              <select
                id={lessonId}
                className="admin-select"
                value={form.lesson_id}
                disabled={!form.course_id || lessons.loading}
                onChange={(e) => setForm((f) => ({ ...f, lesson_id: e.target.value }))}
              >
                <option value="">{lessons.loading ? 'Darslar yuklanmoqda…' : 'Tanlanmagan'}</option>
                {missingSelectedLesson && (
                  <option value={form.lesson_id}>{form.existing_lesson_title ?? form.lesson_id}</option>
                )}
                {lessonList.map((l) => (
                  <option key={l.id} value={l.id}>{l.title}</option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            label="Topşiriş muddati (ixtiyoriy)"
            htmlFor={dueId}
            error={fieldErrors.due_at}
            hint="Vaqt Toşkent (UTC+5) böyiça saqlanadi."
          >
            <input
              id={dueId}
              type="datetime-local"
              className="admin-input"
              aria-invalid={Boolean(fieldErrors.due_at)}
              value={form.due_local}
              onChange={(e) => setForm((f) => ({ ...f, due_local: e.target.value }))}
            />
          </Field>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.status === 'active' ? 'Topşiriqni arxivlaş' : 'Topşiriqni tiklaş'}
        description={archiveTarget?.status === 'active'
          ? `«${archiveTarget.title}» arxivga ötkaziladi va faol topşiriqlar röyxatidan olib taşlanadi.`
          : `«${archiveTarget?.title ?? ''}» yana faol topşiriqlar röyxatiga qaytariladi.`}
        confirmLabel={archiveTarget?.status === 'active' ? 'Arxivlaş' : 'Tiklaş'}
        danger={archiveTarget?.status === 'active'}
        busy={archiving}
        onConfirm={confirmArchiveToggle}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}
