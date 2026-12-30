import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  Archive, BookOpen, CalendarClock, CheckCircle2, ClipboardCheck, FolderKanban, GraduationCap,
  LoaderCircle, Pencil, Plus, RotateCcw, Search, Trash2, UserMinus, UserPlus, Users, XCircle,
} from 'lucide-react';
import { adminContentService } from '@/data/services/AdminContentService';
import { adminPlatformService } from '../adminPlatformService';
import { LineChart } from '../components/charts';
import { CHART_COLORS } from '../components/chartColors';
import {
  ConfirmDialog, Dialog, Drawer, Field, Notice, PageTitle, Panel, Pill, Segmented, SkeletonRows,
  StateBlock, UserAvatar,
} from '../components/ui';
import { displayName, formatDateTime, formatDuration, formatNumber, formatRelative } from '../format';
import { adminErrorMessage } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type {
  AssignmentInput, GroupDetail, GroupInput, GroupKind, GroupMember, GroupRow, RecordStatus, UserRef,
} from '../types';
import { useAsync, useDebounced } from '../useAsync';
import {
  activeShare, b2bAccess, cleanAssignment, cleanGroup, completionLabel, completionPercent,
  GROUP_KIND_LABELS, groupActivityPoints, hasErrors, isOverdue, localInputToIso, parseUsernames,
  RECORD_STATUS_LABELS, validateAssignment, validateGroup, type FieldErrors,
} from './b2b/b2bModel';

type StatusFilter = RecordStatus | 'all';

interface GroupFormState {
  id?: string;
  name: string;
  kind: GroupKind;
  grade: string;
  organization_id: string;
  course_id: string;
  description: string;
  status: RecordStatus;
}

const EMPTY_GROUP_FORM: GroupFormState = {
  name: '',
  kind: 'group',
  grade: '',
  organization_id: '',
  course_id: '',
  description: '',
  status: 'active',
};

interface QuickAssignmentForm {
  title: string;
  description: string;
  course_id: string;
  lesson_id: string;
  due_local: string;
}

const EMPTY_ASSIGNMENT_FORM: QuickAssignmentForm = {
  title: '',
  description: '',
  course_id: '',
  lesson_id: '',
  due_local: '',
};

interface ResolvedStudents {
  found: UserRef[];
  notFound: string[];
}

async function resolveUsernames(usernames: string[]): Promise<ResolvedStudents> {
  const found: UserRef[] = [];
  const notFound: string[] = [];
  const chunkSize = 8;
  for (let i = 0; i < usernames.length; i += chunkSize) {
    const batch = usernames.slice(i, i + chunkSize);
    const results = await Promise.all(
      batch.map(async (u) => ({ username: u, user: await adminPlatformService.findStudent(u) })),
    );
    for (const item of results) {
      if (item.user) found.push(item.user);
      else notFound.push(item.username);
    }
  }
  return { found, notFound };
}

export default function GroupsPage({ ctx, can, navigate, params }: AdminPageProps) {
  const access = b2bAccess(ctx, can);
  const paramOrg = params.get('org') ?? '';
  const paramGroup = params.get('group') ?? '';
  const paramQ = params.get('q') ?? '';

  const [orgFilter, setOrgFilter] = useState(paramOrg);
  const [search, setSearch] = useState(paramQ);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const debouncedSearch = useDebounced(search, 300);

  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [drawerGroupId, setDrawerGroupId] = useState<string | null>(paramGroup || null);
  const [drawerNotice, setDrawerNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Create / Edit Group dialog
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupForm, setGroupForm] = useState<GroupFormState>(EMPTY_GROUP_FORM);
  const [groupFieldErrors, setGroupFieldErrors] = useState<FieldErrors<'name' | 'grade' | 'description'>>({});
  const [groupFormError, setGroupFormError] = useState<string | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);

  // Archive / Restore group confirm
  const [archiveGroupTarget, setArchiveGroupTarget] = useState<GroupDetail['group'] | null>(null);
  const [archivingGroup, setArchivingGroup] = useState(false);

  // Add students flow inside Drawer
  const [studentInput, setStudentInput] = useState('');
  const [resolvingStudents, setResolvingStudents] = useState(false);
  const [resolved, setResolved] = useState<ResolvedStudents | null>(null);
  const [studentActionError, setStudentActionError] = useState<string | null>(null);
  const [addingStudents, setAddingStudents] = useState(false);

  // Remove student confirm
  const [removeStudentTarget, setRemoveStudentTarget] = useState<GroupMember | null>(null);
  const [removingStudent, setRemovingStudent] = useState(false);

  // Assign / unassign teacher inside Drawer
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [assigningTeacher, setAssigningTeacher] = useState(false);
  const [unassignTeacherTarget, setUnassignTeacherTarget] = useState<UserRef | null>(null);

  // Quick create assignment inside Drawer
  const [quickAssignOpen, setQuickAssignOpen] = useState(false);
  const [quickAssignForm, setQuickAssignForm] = useState<QuickAssignmentForm>(EMPTY_ASSIGNMENT_FORM);
  const [quickAssignErrors, setQuickAssignErrors] = useState<FieldErrors<'group_id' | 'title' | 'description' | 'due_at'>>({});
  const [quickAssignError, setQuickAssignError] = useState<string | null>(null);
  const [savingQuickAssign, setSavingQuickAssign] = useState(false);

  const searchId = useId();
  const orgFilterId = useId();
  const gNameId = useId();
  const gKindId = useId();
  const gGradeId = useId();
  const gOrgId = useId();
  const gCourseId = useId();
  const gDescId = useId();
  const studentTextareaId = useId();
  const teacherSelectId = useId();
  const qaTitleId = useId();
  const qaDescId = useId();
  const qaCourseId = useId();
  const qaLessonId = useId();
  const qaDueId = useId();

  useEffect(() => {
    setOrgFilter(paramOrg);
  }, [paramOrg]);

  useEffect(() => {
    if (paramQ) setSearch(paramQ);
  }, [paramQ]);

  useEffect(() => {
    if (paramGroup) setDrawerGroupId(paramGroup);
  }, [paramGroup]);

  const orgs = useAsync(
    () => (access.staff ? adminPlatformService.listOrganizations(undefined, null) : Promise.resolve([])),
    [access.staff],
  );

  const groups = useAsync(
    () => adminPlatformService.listGroups({
      organizationId: access.staff ? (orgFilter || undefined) : undefined,
      search: debouncedSearch || undefined,
      status: statusFilter === 'all' ? null : statusFilter,
    }),
    [access.staff, orgFilter, debouncedSearch, statusFilter],
  );

  const detail = useAsync(
    () => (drawerGroupId ? adminPlatformService.groupDetail(drawerGroupId) : Promise.resolve(null)),
    [drawerGroupId],
  );

  const courses = useAsync(
    () => (groupDialogOpen || quickAssignOpen ? adminContentService.getCourses().catch(() => []) : Promise.resolve([])),
    [groupDialogOpen, quickAssignOpen],
  );

  const quickLessons = useAsync(async () => {
    if (!quickAssignOpen || !quickAssignForm.course_id) return [];
    try {
      const page = await adminContentService.getLessons(quickAssignForm.course_id, 0);
      return page.rows.filter((l) => l.isPublished && !l.isArchived);
    } catch {
      return [];
    }
  }, [quickAssignOpen, quickAssignForm.course_id]);

  const canManageDrawerTeachers = Boolean(detail.data?.permissions.teachers && access.canManageTeachers);
  const allTeachers = useAsync(
    () => (drawerGroupId && canManageDrawerTeachers ? adminPlatformService.listTeachers() : Promise.resolve([])),
    [drawerGroupId, canManageDrawerTeachers],
  );

  const openDrawer = (groupId: string) => {
    setDrawerGroupId(groupId);
    setDrawerNotice(null);
    setStudentInput('');
    setResolved(null);
    setStudentActionError(null);
    setSelectedTeacherId('');
  };

  const closeDrawer = () => {
    setDrawerGroupId(null);
    setDrawerNotice(null);
    setResolved(null);
    setStudentActionError(null);
  };

  const openCreateGroup = () => {
    setGroupForm({
      ...EMPTY_GROUP_FORM,
      organization_id: access.canManageGroups ? orgFilter : '',
    });
    setGroupFieldErrors({});
    setGroupFormError(null);
    setGroupDialogOpen(true);
  };

  const openEditGroup = (g: GroupDetail['group']) => {
    setGroupForm({
      id: g.id,
      name: g.name,
      kind: g.kind,
      grade: g.grade ?? '',
      organization_id: g.organization?.id ?? '',
      course_id: g.course?.id ?? '',
      description: g.description ?? '',
      status: g.status,
    });
    setGroupFieldErrors({});
    setGroupFormError(null);
    setGroupDialogOpen(true);
  };

  const submitGroupForm = async (e: FormEvent) => {
    e.preventDefault();
    const input: GroupInput = {
      id: groupForm.id,
      name: groupForm.name,
      kind: groupForm.kind,
      grade: groupForm.grade,
      course_id: groupForm.course_id || null,
      organization_id: groupForm.organization_id || null,
      description: groupForm.description,
      status: groupForm.status,
    };
    const errors = validateGroup(input);
    setGroupFieldErrors(errors);
    if (hasErrors(errors)) return;

    setSavingGroup(true);
    setGroupFormError(null);
    try {
      const payload = cleanGroup(input, { staff: access.canManageGroups });
      const res = await adminPlatformService.saveGroup(payload);
      setGroupDialogOpen(false);
      setNotice({
        tone: 'success',
        text: groupForm.id ? 'Guruh ma’lumotlari yangilandi.' : 'Yangi guruh yaratildi.',
      });
      groups.reload();
      if (drawerGroupId && (drawerGroupId === groupForm.id || drawerGroupId === res.id)) {
        detail.reload();
      }
    } catch (err) {
      setGroupFormError(adminErrorMessage(err));
    } finally {
      setSavingGroup(false);
    }
  };

  const confirmArchiveGroup = async () => {
    if (!archiveGroupTarget) return;
    const nextStatus: RecordStatus = archiveGroupTarget.status === 'active' ? 'archived' : 'active';
    setArchivingGroup(true);
    try {
      await adminPlatformService.saveGroup(
        cleanGroup(
          {
            id: archiveGroupTarget.id,
            name: archiveGroupTarget.name,
            kind: archiveGroupTarget.kind,
            grade: archiveGroupTarget.grade,
            course_id: archiveGroupTarget.course?.id ?? null,
            organization_id: archiveGroupTarget.organization?.id ?? null,
            description: archiveGroupTarget.description,
            status: nextStatus,
          },
          { staff: access.canManageGroups },
        ),
      );
      setDrawerNotice({
        tone: 'success',
        text: nextStatus === 'archived'
          ? `«${archiveGroupTarget.name}» arxivga ötkazildi.`
          : `«${archiveGroupTarget.name}» qayta faollaştirildi.`,
      });
      setArchiveGroupTarget(null);
      groups.reload();
      detail.reload();
    } catch (err) {
      setDrawerNotice({ tone: 'error', text: adminErrorMessage(err) });
      setArchiveGroupTarget(null);
    } finally {
      setArchivingGroup(false);
    }
  };

  const parsedUsernames = useMemo(() => parseUsernames(studentInput), [studentInput]);
  const memberIds = useMemo(
    () => new Set((detail.data?.members ?? []).map((m) => m.id)),
    [detail.data?.members],
  );

  const handleResolveStudents = async (e: FormEvent) => {
    e.preventDefault();
    if (parsedUsernames.valid.length === 0) {
      setStudentActionError('Kamida bitta töğri @username kiriting (3–24 belgi: kiçik harf, raqam, _).');
      return;
    }
    setResolvingStudents(true);
    setStudentActionError(null);
    setResolved(null);
    try {
      const res = await resolveUsernames(parsedUsernames.valid);
      setResolved(res);
    } catch (err) {
      setStudentActionError(adminErrorMessage(err));
    } finally {
      setResolvingStudents(false);
    }
  };

  const handleAddResolvedStudents = async () => {
    if (!drawerGroupId || !resolved || resolved.found.length === 0) return;
    setAddingStudents(true);
    setStudentActionError(null);
    try {
      const ids = resolved.found.map((u) => u.id);
      const res = await adminPlatformService.addGroupStudents(drawerGroupId, ids);
      setDrawerNotice({
        tone: 'success',
        text: `${formatNumber(res.added)} ta öquvçi qöşildi`
          + (res.skipped > 0 ? `, ${formatNumber(res.skipped)} ta ötkazib yuborildi (allaqaçon guruhda).` : '.'),
      });
      setStudentInput('');
      setResolved(null);
      detail.reload();
      groups.reload();
    } catch (err) {
      setStudentActionError(adminErrorMessage(err));
    } finally {
      setAddingStudents(false);
    }
  };

  const confirmRemoveStudent = async () => {
    if (!drawerGroupId || !removeStudentTarget) return;
    setRemovingStudent(true);
    try {
      await adminPlatformService.removeGroupStudent(drawerGroupId, removeStudentTarget.id);
      setDrawerNotice({
        tone: 'success',
        text: `${displayName(removeStudentTarget)} (@${removeStudentTarget.username}) guruhdan çiqarildi.`,
      });
      setRemoveStudentTarget(null);
      detail.reload();
      groups.reload();
    } catch (err) {
      setDrawerNotice({ tone: 'error', text: adminErrorMessage(err) });
      setRemoveStudentTarget(null);
    } finally {
      setRemovingStudent(false);
    }
  };

  const handleAssignTeacher = async () => {
    if (!drawerGroupId || !selectedTeacherId) return;
    setAssigningTeacher(true);
    try {
      await adminPlatformService.assignTeacher(drawerGroupId, selectedTeacherId, true);
      setSelectedTeacherId('');
      setDrawerNotice({ tone: 'success', text: 'Ustoz guruhga biriktirildi.' });
      detail.reload();
      groups.reload();
    } catch (err) {
      setDrawerNotice({ tone: 'error', text: adminErrorMessage(err) });
    } finally {
      setAssigningTeacher(false);
    }
  };

  const confirmUnassignTeacher = async () => {
    if (!drawerGroupId || !unassignTeacherTarget) return;
    setAssigningTeacher(true);
    try {
      await adminPlatformService.assignTeacher(drawerGroupId, unassignTeacherTarget.id, false);
      setDrawerNotice({
        tone: 'success',
        text: `${displayName(unassignTeacherTarget)} guruhdan ajratildi.`,
      });
      setUnassignTeacherTarget(null);
      detail.reload();
      groups.reload();
    } catch (err) {
      setDrawerNotice({ tone: 'error', text: adminErrorMessage(err) });
      setUnassignTeacherTarget(null);
    } finally {
      setAssigningTeacher(false);
    }
  };

  const openQuickAssign = () => {
    setQuickAssignForm({
      ...EMPTY_ASSIGNMENT_FORM,
      course_id: detail.data?.group.course?.id ?? '',
    });
    setQuickAssignErrors({});
    setQuickAssignError(null);
    setQuickAssignOpen(true);
  };

  const submitQuickAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!drawerGroupId) return;
    const dueIso = quickAssignForm.due_local ? localInputToIso(quickAssignForm.due_local) : null;
    const input: AssignmentInput = {
      group_id: drawerGroupId,
      title: quickAssignForm.title,
      description: quickAssignForm.description,
      course_id: quickAssignForm.course_id || null,
      lesson_id: quickAssignForm.lesson_id || null,
      due_at: quickAssignForm.due_local && !dueIso ? 'invalid-date' : dueIso,
      status: 'active',
    };
    const errors = validateAssignment(input);
    setQuickAssignErrors(errors);
    if (hasErrors(errors)) return;

    setSavingQuickAssign(true);
    setQuickAssignError(null);
    try {
      await adminPlatformService.saveAssignment(cleanAssignment(input));
      setQuickAssignOpen(false);
      setDrawerNotice({ tone: 'success', text: 'Guruhga yangi topşiriq yaratildi.' });
      detail.reload();
      groups.reload();
    } catch (err) {
      setQuickAssignError(adminErrorMessage(err));
    } finally {
      setSavingQuickAssign(false);
    }
  };

  const groupRows: GroupRow[] = groups.data ?? [];
  const orgList = orgs.data ?? [];
  const activeOrgList = useMemo(() => (orgs.data ?? []).filter((o) => o.status === 'active'), [orgs.data]);
  const courseList = courses.data ?? [];
  const quickLessonList = quickLessons.data ?? [];

  const assignedTeacherIds = useMemo(
    () => new Set((detail.data?.teachers ?? []).map((t) => t.id)),
    [detail.data?.teachers],
  );
  const availableTeachers = useMemo(
    () => (allTeachers.data ?? []).filter((t) => t.account_status === 'active' && !assignedTeacherIds.has(t.id)),
    [allTeachers.data, assignedTeacherIds],
  );

  const chartPoints = useMemo(
    () => (detail.data ? groupActivityPoints(detail.data) : []),
    [detail.data],
  );

  return (
    <div className="space-y-5">
      <PageTitle
        title={access.teacher ? 'Mening guruhlarim' : 'Guruhlar va sinflar'}
        description={access.teacher
          ? 'Sizga biriktirilgan sinf va guruhlar, öquvçilar faolligi va topşiriqlar.'
          : 'Taşkilotlar va mustaqil ustozlar kesimidagi barça guruh hamda sinflar.'}
        actions={access.canCreateGroup ? (
          <button type="button" className="admin-btn admin-btn-primary" onClick={openCreateGroup}>
            <Plus aria-hidden="true" className="size-4" /> Yangi guruh
          </button>
        ) : undefined}
      />

      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      <Panel
        title="Guruhlar röyxati"
        subtitle={groups.loading ? 'Yuklanmoqda…' : `${formatNumber(groupRows.length)} ta guruh`}
        action={(
          <Segmented<StatusFilter>
            label="Guruh holati filtri"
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
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1 sm:max-w-sm">
            <label htmlFor={searchId} className="sr-only">Guruh nomi böyiça qidiriş</label>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Guruh yoki sinf nomi böyiça qidiriş…"
              className="admin-input pl-9"
            />
          </div>
          {access.staff && (
            <div className="sm:w-64">
              <label htmlFor={orgFilterId} className="sr-only">Taşkilot böyiça filtr</label>
              <select
                id={orgFilterId}
                className="admin-select"
                value={orgFilter}
                onChange={(e) => setOrgFilter(e.target.value)}
              >
                <option value="">Barça taşkilotlar</option>
                {orgList.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}{o.status === 'archived' ? ' (arxiv)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {groups.loading ? (
          <SkeletonRows rows={5} />
        ) : groups.error ? (
          <StateBlock
            kind="error"
            title="Guruhlarni yuklab bölmadi"
            description={adminErrorMessage(groups.error)}
            onRetry={groups.reload}
          />
        ) : groupRows.length === 0 ? (
          <StateBlock
            kind="empty"
            title="Guruh topilmadi"
            description={search.trim() || orgFilter
              ? 'Filtr şartlariga mos guruh yöq.'
              : access.teacher
                ? 'Hozirça sizga biriktirilgan guruh yöq.'
                : 'Hali birorta ham guruh yaratilmagan.'}
          />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table-responsive">
              <thead>
                <tr>
                  <th>Guruh / Sinf</th>
                  <th>Taşkilot</th>
                  <th>Kurs</th>
                  <th className="num">Öquvçilar</th>
                  <th className="num">7k faol</th>
                  <th className="num">Topşiriqlar</th>
                  <th>Ustozlar</th>
                  <th>Holat</th>
                  <th className="num">Amal</th>
                </tr>
              </thead>
              <tbody>
                {groupRows.map((g) => (
                  <tr key={g.id}>
                    <td data-primary="">
                      <button
                        type="button"
                        onClick={() => openDrawer(g.id)}
                        className="group flex items-start gap-2.5 text-left"
                      >
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                          <FolderKanban aria-hidden="true" className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-bold text-ink group-hover:text-brand">{g.name}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slatefine">
                            <Pill tone={g.kind === 'class' ? 'sky' : 'brand'}>
                              {GROUP_KIND_LABELS[g.kind]}{g.grade ? ` · ${g.grade}` : ''}
                            </Pill>
                            {g.description && <span className="max-w-[14rem] truncate">{g.description}</span>}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td data-label="Taşkilot" className="text-slatefine">
                      {g.organization?.name ?? <span className="text-faint">Mustaqil</span>}
                    </td>
                    <td data-label="Kurs" className="text-slatefine">
                      {g.course?.title ?? <span className="text-faint">—</span>}
                    </td>
                    <td data-label="Öquvçilar" className="num font-semibold text-ink">{formatNumber(g.students)}</td>
                    <td data-label="7k faol" className="num">
                      <span className="font-semibold text-ink">{formatNumber(g.active_students_7d)}</span>
                      <span className="ml-1 text-xs text-slatefine">({activeShare(g.active_students_7d, g.students)}%)</span>
                    </td>
                    <td data-label="Topşiriqlar" className="num font-semibold text-ink">{formatNumber(g.assignments)}</td>
                    <td data-label="Ustozlar">
                      {g.teachers.length > 0 ? (
                        <div className="flex items-center justify-end -space-x-1.5 sm:justify-start" title={g.teachers.map((t) => displayName(t)).join(', ')}>
                          {g.teachers.slice(0, 3).map((t) => (
                            <span key={t.id} className="rounded-full ring-2 ring-paper">
                              <UserAvatar name={displayName(t)} url={t.avatar_url} size="sm" />
                            </span>
                          ))}
                          {g.teachers.length > 3 && (
                            <span className="grid size-7 place-items-center rounded-full bg-sand text-[10px] font-bold text-ink ring-2 ring-paper">
                              +{g.teachers.length - 3}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-faint">Biriktirilmagan</span>
                      )}
                    </td>
                    <td data-label="Holat">
                      <Pill tone={g.status === 'active' ? 'green' : 'slate'} dot>
                        {RECORD_STATUS_LABELS[g.status]}
                      </Pill>
                    </td>
                    <td data-label="Amal" className="num">
                      <button
                        type="button"
                        className="admin-btn admin-btn-outline admin-btn-sm"
                        onClick={() => openDrawer(g.id)}
                      >
                        Batafsil
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Group Detail Drawer */}
      <Drawer
        open={Boolean(drawerGroupId)}
        onClose={closeDrawer}
        wide
        title={detail.data ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate">{detail.data.group.name}</span>
            <Pill tone={detail.data.group.kind === 'class' ? 'sky' : 'brand'}>
              {GROUP_KIND_LABELS[detail.data.group.kind]}{detail.data.group.grade ? ` · ${detail.data.group.grade}` : ''}
            </Pill>
            <Pill tone={detail.data.group.status === 'active' ? 'green' : 'slate'} dot>
              {RECORD_STATUS_LABELS[detail.data.group.status]}
            </Pill>
          </span>
        ) : 'Guruh tafsilotlari'}
        footer={detail.data?.permissions.edit ? (
          <>
            <button
              type="button"
              className="admin-btn admin-btn-outline"
              onClick={() => openEditGroup(detail.data!.group)}
            >
              <Pencil aria-hidden="true" className="size-4" /> Taxrirlaş
            </button>
            <button
              type="button"
              className={detail.data.group.status === 'active' ? 'admin-btn admin-btn-danger' : 'admin-btn admin-btn-primary'}
              onClick={() => setArchiveGroupTarget(detail.data!.group)}
            >
              {detail.data.group.status === 'active'
                ? <><Archive aria-hidden="true" className="size-4" /> Arxivlaş</>
                : <><RotateCcw aria-hidden="true" className="size-4" /> Tiklaş</>}
            </button>
          </>
        ) : undefined}
      >
        {detail.loading && !detail.data ? (
          <SkeletonRows rows={6} />
        ) : detail.error ? (
          <StateBlock
            kind="error"
            title="Guruh ma’lumotlarini yuklab bölmadi"
            description={adminErrorMessage(detail.error)}
            onRetry={detail.reload}
          />
        ) : detail.data ? (
          <div className="space-y-6">
            {drawerNotice && (
              <Notice tone={drawerNotice.tone} onClose={() => setDrawerNotice(null)}>
                {drawerNotice.text}
              </Notice>
            )}

            {/* Metadata summary */}
            <section className="rounded-2xl border border-hairline bg-canvas p-4">
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="font-semibold text-faint">Taşkilot</p>
                  <p className="mt-0.5 font-bold text-ink">{detail.data.group.organization?.name ?? 'Mustaqil'}</p>
                </div>
                <div>
                  <p className="font-semibold text-faint">Kurs</p>
                  <p className="mt-0.5 font-bold text-ink">{detail.data.group.course?.title ?? 'Biriktirilmagan'}</p>
                </div>
                <div>
                  <p className="font-semibold text-faint">Öquvçilar</p>
                  <p className="mt-0.5 font-bold tabular-nums text-ink">{formatNumber(detail.data.members.length)}</p>
                </div>
                <div>
                  <p className="font-semibold text-faint">Yaratilgan</p>
                  <p className="mt-0.5 font-bold tabular-nums text-ink">{formatDateTime(detail.data.group.created_at)}</p>
                </div>
              </div>
              {detail.data.group.description && (
                <p className="mt-3 border-t border-hairline pt-3 text-xs leading-relaxed text-slatefine">
                  {detail.data.group.description}
                </p>
              )}
            </section>

            {/* 14-day Activity LineChart */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Oxirgi 14 kunlik faollik</h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slatefine">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ background: CHART_COLORS[0] }} />
                    Faol öquvçilar
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ background: CHART_COLORS[2] }} />
                    Foydalaniş vaqti
                  </span>
                </div>
              </div>
              <div className="rounded-2xl border border-hairline bg-paper p-3">
                <LineChart
                  points={chartPoints}
                  height={200}
                  ariaLabel="Oxirgi 14 kunlik guruh faolligi: faol öquvçilar va foydalaniş vaqti"
                  series={[
                    { key: 'active_users', label: 'Faol öquvçilar', color: CHART_COLORS[0], format: (v) => formatNumber(v) },
                    { key: 'active_seconds', label: 'Foydalaniş vaqti', color: CHART_COLORS[2], format: (v) => formatDuration(v) },
                  ]}
                />
              </div>
            </section>

            {/* Members + Add Students */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Users aria-hidden="true" className="size-4 text-brand" />
                  Öquvçilar ({formatNumber(detail.data.members.length)})
                </h3>
              </div>

              {detail.data.permissions.students && (
                detail.data.group.status === 'active' ? (
                  <div className="rounded-2xl border border-hairline bg-canvas p-4 space-y-3">
                    <form onSubmit={handleResolveStudents} className="space-y-2.5">
                      <Field
                        label="Öquvçi qöşiş (@username orqali)"
                        htmlFor={studentTextareaId}
                        hint="Bitta yoki bir neçta aniq username kiriting (vergul, böş joy yoki yangi qator bilan ajratilgan)."
                      >
                        <textarea
                          id={studentTextareaId}
                          className="admin-textarea min-h-[4.5rem]"
                          value={studentInput}
                          onChange={(e) => { setStudentInput(e.target.value); setResolved(null); setStudentActionError(null); }}
                          placeholder="@ali_01, @madina_k"
                        />
                      </Field>

                      {(parsedUsernames.valid.length > 0 || parsedUsernames.invalid.length > 0) && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slatefine">
                          <span>Töğri format: <strong className="text-ink">{parsedUsernames.valid.length}</strong></span>
                          {parsedUsernames.duplicates > 0 && (
                            <span>· Takroriy: {parsedUsernames.duplicates}</span>
                          )}
                          {parsedUsernames.invalid.length > 0 && (
                            <span className="text-rose-600">
                              · Notöğri: {parsedUsernames.invalid.slice(0, 5).join(', ')}
                              {parsedUsernames.invalid.length > 5 ? '…' : ''}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          className="admin-btn admin-btn-outline admin-btn-sm"
                          disabled={resolvingStudents || parsedUsernames.valid.length === 0}
                        >
                          {resolvingStudents
                            ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                            : <Search aria-hidden="true" className="size-3.5" />}
                          Tekşiriş
                        </button>
                      </div>
                    </form>

                    {studentActionError && <Notice tone="error">{studentActionError}</Notice>}

                    {resolved && (
                      <div className="space-y-3 border-t border-hairline pt-3">
                        {resolved.found.length > 0 && (
                          <div className="space-y-2">
                            <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 aria-hidden="true" className="size-3.5" />
                              Topildi ({resolved.found.length})
                            </p>
                            <ul className="space-y-1.5">
                              {resolved.found.map((u) => {
                                const alreadyIn = memberIds.has(u.id);
                                return (
                                  <li key={u.id} className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-paper px-3 py-2 text-xs">
                                    <div className="flex min-w-0 items-center gap-2">
                                      <UserAvatar name={displayName(u)} url={u.avatar_url} size="sm" />
                                      <span className="truncate font-bold text-ink">{displayName(u)}</span>
                                      <span className="text-slatefine">@{u.username}</span>
                                    </div>
                                    {alreadyIn
                                      ? <Pill tone="slate">Allaqaçon guruhda</Pill>
                                      : <Pill tone="green">Qöşişga tayyor</Pill>}
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        {resolved.notFound.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                              <XCircle aria-hidden="true" className="size-3.5" />
                              Topilmadi ({resolved.notFound.length})
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {resolved.notFound.map((u) => (
                                <Pill key={u} tone="red">@{u}</Pill>
                              ))}
                            </div>
                          </div>
                        )}

                        {resolved.found.length > 0 && (
                          <button
                            type="button"
                            className="admin-btn admin-btn-primary admin-btn-sm"
                            disabled={addingStudents}
                            onClick={handleAddResolvedStudents}
                          >
                            {addingStudents
                              ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                              : <UserPlus aria-hidden="true" className="size-3.5" />}
                            Guruhga qöşiş ({resolved.found.length})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <Notice tone="info">Arxivlangan guruhga yangi öquvçi qöşib bölmaydi.</Notice>
                )
              )}

              {detail.data.members.length === 0 ? (
                <StateBlock kind="empty" compact title="Guruhda hali öquvçi yöq" />
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table admin-table-responsive">
                    <thead>
                      <tr>
                        <th>Öquvçi</th>
                        <th>Oxirgi faollik</th>
                        <th className="num">Darslar</th>
                        <th>Faol vaqt (7k / 30k)</th>
                        <th className="num">Aniqlik</th>
                        {detail.data.permissions.students && <th className="num">Amal</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.data.members.map((m) => (
                        <tr key={m.id}>
                          <td data-primary="">
                            <div className="flex items-center gap-2">
                              <UserAvatar name={displayName(m)} url={m.avatar_url} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate font-bold text-ink">{displayName(m)}</p>
                                <p className="text-xs text-slatefine">@{m.username}</p>
                              </div>
                            </div>
                          </td>
                          <td data-label="Oxirgi faollik" className="text-xs text-slatefine">
                            {formatRelative(m.last_active_at)}
                          </td>
                          <td data-label="Darslar" className="num font-semibold text-ink">
                            {formatNumber(m.lessons_completed)}
                          </td>
                          <td data-label="Faol vaqt (7k / 30k)" className="text-xs tabular-nums text-slatefine">
                            {formatDuration(m.active_seconds_7d)} / {formatDuration(m.active_seconds_30d)}
                          </td>
                          <td data-label="Aniqlik" className="num font-semibold text-ink">
                            {m.accuracy !== null ? `${m.accuracy}%` : '—'}
                          </td>
                          {detail.data!.permissions.students && (
                            <td data-label="Amal" className="num">
                              <button
                                type="button"
                                className="admin-icon-btn text-rose-600"
                                aria-label={`${displayName(m)} — guruhdan çiqariş`}
                                title="Guruhdan çiqariş"
                                onClick={() => setRemoveStudentTarget(m)}
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Teachers section */}
            <section className="space-y-3 border-t border-hairline pt-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <GraduationCap aria-hidden="true" className="size-4 text-brand" />
                Biriktirilgan ustozlar ({formatNumber(detail.data.teachers.length)})
              </h3>

              {detail.data.permissions.teachers && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={teacherSelectId} className="sr-only">Ustoz tanlaş</label>
                    <select
                      id={teacherSelectId}
                      className="admin-select"
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                      disabled={allTeachers.loading || availableTeachers.length === 0}
                    >
                      <option value="">
                        {allTeachers.loading
                          ? 'Ustozlar yuklanmoqda…'
                          : availableTeachers.length === 0
                            ? 'Biriktiriş uçun boşqa faol ustoz yöq'
                            : 'Ustozni tanlang…'}
                      </option>
                      {availableTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {displayName(t)} (@{t.username})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="admin-btn admin-btn-outline shrink-0"
                    disabled={!selectedTeacherId || assigningTeacher}
                    onClick={handleAssignTeacher}
                  >
                    <UserPlus aria-hidden="true" className="size-4" /> Biriktiriş
                  </button>
                </div>
              )}

              {detail.data.teachers.length === 0 ? (
                <p className="text-xs text-slatefine">Bu guruhga hali ustoz biriktirilmagan.</p>
              ) : (
                <ul className="space-y-2">
                  {detail.data.teachers.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-canvas px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar name={displayName(t)} url={t.avatar_url} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink">{displayName(t)}</p>
                          <p className="text-xs text-slatefine">@{t.username}</p>
                        </div>
                      </div>
                      {detail.data!.permissions.teachers && (
                        <button
                          type="button"
                          className="admin-btn admin-btn-ghost admin-btn-sm text-rose-600"
                          onClick={() => setUnassignTeacherTarget(t)}
                        >
                          <UserMinus aria-hidden="true" className="size-3.5" /> Ajratiş
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Assignments section */}
            <section className="space-y-3 border-t border-hairline pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <ClipboardCheck aria-hidden="true" className="size-4 text-brand" />
                  Topşiriqlar ({formatNumber(detail.data.assignments.length)})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="admin-btn admin-btn-ghost admin-btn-sm"
                    onClick={() => navigate('assignments', { group: detail.data!.group.id })}
                  >
                    Barçasi
                  </button>
                  {detail.data.permissions.assignments && (
                    <button
                      type="button"
                      className="admin-btn admin-btn-primary admin-btn-sm"
                      onClick={openQuickAssign}
                    >
                      <Plus aria-hidden="true" className="size-3.5" /> Topşiriq beriş
                    </button>
                  )}
                </div>
              </div>

              {detail.data.assignments.length === 0 ? (
                <p className="text-xs text-slatefine">Bu guruhga hali topşiriq berilmagan.</p>
              ) : (
                <ul className="space-y-2.5">
                  {detail.data.assignments.map((a) => {
                    const totalMembers = detail.data!.members.length;
                    const pct = completionPercent(a.completed, totalMembers);
                    const overdue = a.status === 'active' && isOverdue(a.due_at);
                    return (
                      <li key={a.id} className="rounded-xl border border-hairline bg-canvas p-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink">{a.title}</p>
                            {a.lesson_title && (
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-slatefine">
                                <BookOpen aria-hidden="true" className="size-3 text-faint" />
                                {a.lesson_title}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {overdue && <Pill tone="red">Muddati ötgan</Pill>}
                            <Pill tone={a.status === 'active' ? 'green' : 'slate'} dot>
                              {RECORD_STATUS_LABELS[a.status]}
                            </Pill>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slatefine">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarClock aria-hidden="true" className="size-3.5 text-faint" />
                            {a.due_at ? formatDateTime(a.due_at) : 'Muddatsiz'}
                          </span>
                          <span className="font-bold tabular-nums text-ink">
                            Bajarildi: {completionLabel(a.completed, totalMembers)}
                            {pct !== null ? ` (${pct}%)` : ''}
                          </span>
                        </div>
                        {pct !== null && (
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-sand">
                            <div
                              className={`h-full rounded-full ${pct >= 100 ? 'bg-emerald-500' : 'bg-brand'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </Drawer>

      {/* Create / Edit Group Dialog */}
      <Dialog
        open={groupDialogOpen}
        onClose={savingGroup ? () => undefined : () => setGroupDialogOpen(false)}
        title={groupForm.id ? 'Guruhni taxrirlaş' : 'Yangi guruh yoki sinf yaratiş'}
        footer={(
          <>
            <button type="button" className="admin-btn admin-btn-outline" onClick={() => setGroupDialogOpen(false)} disabled={savingGroup}>
              Bekor qiliş
            </button>
            <button type="submit" form="group-form" className="admin-btn admin-btn-primary" disabled={savingGroup}>
              {savingGroup ? 'Saqlanmoqda…' : 'Saqlaş'}
            </button>
          </>
        )}
      >
        <form id="group-form" onSubmit={submitGroupForm} className="space-y-4">
          {groupFormError && <Notice tone="error">{groupFormError}</Notice>}

          <Field label="Guruh yoki sinf nomi" htmlFor={gNameId} error={groupFieldErrors.name}>
            <input
              id={gNameId}
              className="admin-input"
              aria-invalid={Boolean(groupFieldErrors.name)}
              value={groupForm.name}
              onChange={(e) => setGroupForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Masalan: 11-A sinf yoki Fizika B2 guruhi"
              maxLength={80}
              required
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Turi" htmlFor={gKindId}>
              <select
                id={gKindId}
                className="admin-select"
                value={groupForm.kind}
                onChange={(e) => setGroupForm((f) => ({ ...f, kind: e.target.value as GroupKind }))}
              >
                <option value="class">{GROUP_KIND_LABELS.class}</option>
                <option value="group">{GROUP_KIND_LABELS.group}</option>
              </select>
            </Field>
            <Field label="Sinf / Daraja (ixtiyoriy)" htmlFor={gGradeId} error={groupFieldErrors.grade}>
              <input
                id={gGradeId}
                className="admin-input"
                aria-invalid={Boolean(groupFieldErrors.grade)}
                value={groupForm.grade}
                onChange={(e) => setGroupForm((f) => ({ ...f, grade: e.target.value }))}
                placeholder="Masalan: 11-A"
                maxLength={20}
              />
            </Field>
          </div>

          {access.canManageGroups ? (
            <Field label="Taşkilot (ixtiyoriy)" htmlFor={gOrgId}>
              <select
                id={gOrgId}
                className="admin-select"
                value={groupForm.organization_id}
                onChange={(e) => setGroupForm((f) => ({ ...f, organization_id: e.target.value }))}
              >
                <option value="">Taşkilotsiz (mustaqil)</option>
                {(groupForm.id ? orgList : activeOrgList).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}{o.status === 'archived' ? ' (arxiv)' : ''}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <p className="text-xs text-slatefine">
              Guruh avtomatik ravişda sizning ustoz hisobingiz va taşkilotingizga (agar mavjud bölsa) biriktiriladi.
            </p>
          )}

          <Field label="Asosiy kurs (ixtiyoriy)" htmlFor={gCourseId}>
            <select
              id={gCourseId}
              className="admin-select"
              value={groupForm.course_id}
              onChange={(e) => setGroupForm((f) => ({ ...f, course_id: e.target.value }))}
            >
              <option value="">Tanlanmagan</option>
              {courseList.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </Field>

          <Field label="Tavsif (ixtiyoriy)" htmlFor={gDescId} error={groupFieldErrors.description}>
            <textarea
              id={gDescId}
              className="admin-textarea"
              value={groupForm.description}
              onChange={(e) => setGroupForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Guruh maqsadi yoki jadval haqida qisqa izoh…"
              maxLength={500}
            />
          </Field>
        </form>
      </Dialog>

      {/* Quick Create Assignment Dialog */}
      <Dialog
        open={quickAssignOpen}
        onClose={savingQuickAssign ? () => undefined : () => setQuickAssignOpen(false)}
        title="Guruhga topşiriq beriş"
        footer={(
          <>
            <button type="button" className="admin-btn admin-btn-outline" onClick={() => setQuickAssignOpen(false)} disabled={savingQuickAssign}>
              Bekor qiliş
            </button>
            <button type="submit" form="quick-assign-form" className="admin-btn admin-btn-primary" disabled={savingQuickAssign}>
              {savingQuickAssign ? 'Saqlanmoqda…' : 'Topşiriq yaratiş'}
            </button>
          </>
        )}
      >
        <form id="quick-assign-form" onSubmit={submitQuickAssign} className="space-y-4">
          {quickAssignError && <Notice tone="error">{quickAssignError}</Notice>}

          <Field label="Sarlavha" htmlFor={qaTitleId} error={quickAssignErrors.title}>
            <input
              id={qaTitleId}
              className="admin-input"
              aria-invalid={Boolean(quickAssignErrors.title)}
              value={quickAssignForm.title}
              onChange={(e) => setQuickAssignForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Masalan: Kinematika mavzusini yakunlaş"
              maxLength={160}
              required
            />
          </Field>

          <Field label="Tavsif (ixtiyoriy)" htmlFor={qaDescId} error={quickAssignErrors.description}>
            <textarea
              id={qaDescId}
              className="admin-textarea"
              value={quickAssignForm.description}
              onChange={(e) => setQuickAssignForm((f) => ({ ...f, description: e.target.value }))}
              maxLength={2000}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Kurs (ixtiyoriy)" htmlFor={qaCourseId}>
              <select
                id={qaCourseId}
                className="admin-select"
                value={quickAssignForm.course_id}
                onChange={(e) => setQuickAssignForm((f) => ({ ...f, course_id: e.target.value, lesson_id: '' }))}
              >
                <option value="">Tanlanmagan</option>
                {courseList.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </Field>
            <Field label="Naşr qilingan dars" htmlFor={qaLessonId}>
              <select
                id={qaLessonId}
                className="admin-select"
                value={quickAssignForm.lesson_id}
                disabled={!quickAssignForm.course_id || quickLessons.loading}
                onChange={(e) => setQuickAssignForm((f) => ({ ...f, lesson_id: e.target.value }))}
              >
                <option value="">{quickLessons.loading ? 'Yuklanmoqda…' : 'Tanlanmagan'}</option>
                {quickLessonList.map((l) => (
                  <option key={l.id} value={l.id}>{l.title}</option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            label="Muddat (ixtiyoriy)"
            htmlFor={qaDueId}
            error={quickAssignErrors.due_at}
            hint="Toşkent vaqti (UTC+5) böyiça."
          >
            <input
              id={qaDueId}
              type="datetime-local"
              className="admin-input"
              aria-invalid={Boolean(quickAssignErrors.due_at)}
              value={quickAssignForm.due_local}
              onChange={(e) => setQuickAssignForm((f) => ({ ...f, due_local: e.target.value }))}
            />
          </Field>
        </form>
      </Dialog>

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={Boolean(archiveGroupTarget)}
        title={archiveGroupTarget?.status === 'active' ? 'Guruhni arxivlaş' : 'Guruhni tiklaş'}
        description={archiveGroupTarget?.status === 'active'
          ? `«${archiveGroupTarget.name}» arxivga ötkaziladi. Arxivlangan guruhga yangi öquvçi qöşib bölmaydi.`
          : `«${archiveGroupTarget?.name ?? ''}» qayta faollaştiriladi.`}
        confirmLabel={archiveGroupTarget?.status === 'active' ? 'Arxivlaş' : 'Tiklaş'}
        danger={archiveGroupTarget?.status === 'active'}
        busy={archivingGroup}
        onConfirm={confirmArchiveGroup}
        onClose={() => setArchiveGroupTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(removeStudentTarget)}
        title="Öquvçini guruhdan çiqariş"
        description={removeStudentTarget
          ? `${displayName(removeStudentTarget)} (@${removeStudentTarget.username}) bu guruhdan olib taşlanadi. Uning platformadagi dars natijalari saqlanib qoladi.`
          : undefined}
        confirmLabel="Çiqariş"
        danger
        busy={removingStudent}
        onConfirm={confirmRemoveStudent}
        onClose={() => setRemoveStudentTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(unassignTeacherTarget)}
        title="Ustozni guruhdan ajratiş"
        description={unassignTeacherTarget
          ? `${displayName(unassignTeacherTarget)} (@${unassignTeacherTarget.username}) bu guruhni boşqariş va köriş huquqidan ajratiladi.`
          : undefined}
        confirmLabel="Ajratiş"
        danger
        busy={assigningTeacher}
        onConfirm={confirmUnassignTeacher}
        onClose={() => setUnassignTeacherTarget(null)}
      />
    </div>
  );
}
