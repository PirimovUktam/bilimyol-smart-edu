import { useId, useState, type FormEvent } from 'react';
import { Check, LoaderCircle, Search, Settings2, ShieldCheck, UserPlus } from 'lucide-react';
import { adminPlatformService } from '../adminPlatformService';
import {
  ConfirmDialog, Dialog, Field, Notice, PageTitle, Panel, Pill, SkeletonRows, StateBlock, UserAvatar,
} from '../components/ui';
import { displayName, formatNumber, formatRelative } from '../format';
import { adminErrorMessage } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { TeacherPermissionInput, TeacherRow, UserRef } from '../types';
import { useAsync, useDebounced } from '../useAsync';
import { b2bAccess } from './b2b/b2bModel';

export default function TeachersPage({ ctx, can }: AdminPageProps) {
  const access = b2bAccess(ctx, can);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search, 300);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Edit teacher permissions state
  const [editTeacher, setEditTeacher] = useState<TeacherRow | null>(null);
  const [permForm, setPermForm] = useState<TeacherPermissionInput>({
    can_create_groups: false,
    can_add_students: true,
    can_manage_assignments: true,
    organization_id: null,
  });
  const [permError, setPermError] = useState<string | null>(null);
  const [savingPerm, setSavingPerm] = useState(false);

  // Promote existing student to teacher state
  const [addOpen, setAddOpen] = useState(false);
  const [lookupInput, setLookupInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupResult, setLookupResult] = useState<UserRef | null>(null);
  const [lookupNotFound, setLookupNotFound] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [promoteConfirmOpen, setPromoteConfirmOpen] = useState(false);
  const [promoting, setPromoting] = useState(false);

  const searchId = useId();
  const orgSelectId = useId();
  const lookupId = useId();

  const teachers = useAsync(() => adminPlatformService.listTeachers(debouncedSearch), [debouncedSearch]);
  const orgs = useAsync(() => adminPlatformService.listOrganizations(undefined, null), []);

  const openPermDialog = (teacher: TeacherRow) => {
    setEditTeacher(teacher);
    setPermForm({
      can_create_groups: teacher.permissions.can_create_groups,
      can_add_students: teacher.permissions.can_add_students,
      can_manage_assignments: teacher.permissions.can_manage_assignments,
      organization_id: teacher.permissions.organization_id,
    });
    setPermError(null);
  };

  const submitPermissions = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTeacher) return;
    setSavingPerm(true);
    setPermError(null);
    try {
      await adminPlatformService.setTeacherPermissions(editTeacher.id, permForm);
      setNotice({
        tone: 'success',
        text: `${displayName(editTeacher)} uçun ustoz ruxsatlari saqlandi.`,
      });
      setEditTeacher(null);
      teachers.reload();
    } catch (err) {
      setPermError(adminErrorMessage(err));
    } finally {
      setSavingPerm(false);
    }
  };

  const openAddTeacher = () => {
    setLookupInput('');
    setLookupResult(null);
    setLookupNotFound(false);
    setLookupError(null);
    setAddOpen(true);
  };

  const runLookup = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().replace(/^@/, '');
    if (!cleaned) {
      setLookupError('Aniq username kiriting.');
      return;
    }
    setLookupBusy(true);
    setLookupError(null);
    setLookupNotFound(false);
    setLookupResult(null);
    try {
      const found = await adminPlatformService.findStudent(cleaned);
      if (found) setLookupResult(found);
      else setLookupNotFound(true);
    } catch (err) {
      setLookupError(adminErrorMessage(err));
    } finally {
      setLookupBusy(false);
    }
  };

  const confirmPromote = async () => {
    if (!lookupResult) return;
    setPromoting(true);
    setLookupError(null);
    try {
      await adminPlatformService.setUserRole(lookupResult.id, 'teacher');
      setNotice({
        tone: 'success',
        text: `${displayName(lookupResult)} (@${lookupResult.username}) ustoz etib tayinlandi.`,
      });
      setPromoteConfirmOpen(false);
      setAddOpen(false);
      setLookupResult(null);
      setLookupInput('');
      teachers.reload();
    } catch (err) {
      setLookupError(adminErrorMessage(err));
      setPromoteConfirmOpen(false);
    } finally {
      setPromoting(false);
    }
  };

  const rows = teachers.data ?? [];
  const orgList = orgs.data ?? [];

  return (
    <div className="space-y-5">
      <PageTitle
        title="Ustozlar"
        description="Ustozlar röyxati, biriktirilgan guruhlar soni va B2B maxsus huquqlarini boşqariş."
        actions={access.canAssignRoles ? (
          <button type="button" className="admin-btn admin-btn-primary" onClick={openAddTeacher}>
            <UserPlus aria-hidden="true" className="size-4" /> Yangi ustoz qöşiş
          </button>
        ) : undefined}
      />

      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      <Notice tone="info">
        Ustozlar faqat özlariga biriktirilgan guruhlar, ularning öquvçilari va topşiriqlarini köra oladilar — platformaning umumiy foydalanuvçilar bazasiga kira olmaydilar.
      </Notice>

      <Panel
        title="Faol ustozlar"
        subtitle={teachers.loading ? 'Yuklanmoqda…' : `${formatNumber(rows.length)} ta ustoz`}
      >
        <div className="mb-4 max-w-md">
          <label htmlFor={searchId} className="sr-only">Ustoz ismi yoki username böyiça qidiriş</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ism yoki @username böyiça qidiriş…"
              className="admin-input pl-9"
            />
          </div>
        </div>

        {teachers.loading ? (
          <SkeletonRows rows={5} />
        ) : teachers.error ? (
          <StateBlock
            kind="error"
            title="Ustozlarni yuklab bölmadi"
            description={adminErrorMessage(teachers.error)}
            onRetry={teachers.reload}
          />
        ) : rows.length === 0 ? (
          <StateBlock
            kind="empty"
            title="Ustoz topilmadi"
            description={search.trim()
              ? 'Qidiruv söröviga mos ustoz topilmadi.'
              : 'Hali ustoz roli berilgan foydalanuvçi yöq.'}
          />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table-responsive">
              <thead>
                <tr>
                  <th>Ustoz</th>
                  <th className="num">Guruhlar</th>
                  <th className="num">Öquvçilar</th>
                  <th>Oxirgi faollik</th>
                  <th>Ruxsatlar va taşkilot</th>
                  {access.canManageTeachers && <th className="num">Amallar</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const fullName = displayName(t);
                  const hasAnyPerm =
                    t.permissions.can_create_groups
                    || t.permissions.can_add_students
                    || t.permissions.can_manage_assignments;
                  return (
                    <tr key={t.id}>
                      <td data-primary="">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar name={fullName} url={t.avatar_url} />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-ink">{fullName}</p>
                            <p className="truncate text-xs text-slatefine">
                              @{t.username}
                              {t.email ? ` · ${t.email}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td data-label="Guruhlar" className="num font-semibold text-ink">{formatNumber(t.groups)}</td>
                      <td data-label="Öquvçilar" className="num font-semibold text-ink">{formatNumber(t.students)}</td>
                      <td data-label="Oxirgi faollik" className="text-xs text-slatefine">{formatRelative(t.last_active_at)}</td>
                      <td data-label="Ruxsatlar">
                        <div className="flex flex-wrap justify-end gap-1 sm:justify-start">
                          {t.permissions.organization && (
                            <Pill tone="amber">{t.permissions.organization}</Pill>
                          )}
                          {t.permissions.can_create_groups && <Pill tone="brand">Guruh yaratiş</Pill>}
                          {t.permissions.can_add_students && <Pill tone="sky">Öquvçi qöşiş</Pill>}
                          {t.permissions.can_manage_assignments && <Pill tone="green">Topşiriqlar</Pill>}
                          {!hasAnyPerm && <Pill tone="slate">Faqat köriş</Pill>}
                        </div>
                      </td>
                      {access.canManageTeachers && (
                        <td data-label="Amallar" className="num">
                          <button
                            type="button"
                            className="admin-btn admin-btn-outline admin-btn-sm"
                            onClick={() => openPermDialog(t)}
                          >
                            <Settings2 aria-hidden="true" className="size-3.5" /> Ruxsatlar
                          </button>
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

      {/* Edit teacher permissions Dialog */}
      <Dialog
        open={Boolean(editTeacher)}
        onClose={savingPerm ? () => undefined : () => setEditTeacher(null)}
        title="Ustoz ruxsatlarini sozlaş"
        footer={(
          <>
            <button type="button" className="admin-btn admin-btn-outline" onClick={() => setEditTeacher(null)} disabled={savingPerm}>
              Bekor qiliş
            </button>
            <button type="submit" form="teacher-perm-form" className="admin-btn admin-btn-primary" disabled={savingPerm}>
              {savingPerm ? 'Saqlanmoqda…' : 'Saqlaş'}
            </button>
          </>
        )}
      >
        {editTeacher && (
          <form id="teacher-perm-form" onSubmit={submitPermissions} className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-hairline bg-canvas p-3">
              <UserAvatar name={displayName(editTeacher)} url={editTeacher.avatar_url} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{displayName(editTeacher)}</p>
                <p className="text-xs text-slatefine">@{editTeacher.username}</p>
              </div>
            </div>

            {permError && <Notice tone="error">{permError}</Notice>}

            <div className="space-y-2.5">
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-hairline p-3 hover:bg-canvas">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[var(--color-brand)]"
                  checked={permForm.can_create_groups}
                  onChange={(e) => setPermForm((f) => ({ ...f, can_create_groups: e.target.checked }))}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Guruh yaratiş</span>
                  <span className="block text-xs text-slatefine">Ustoz özi yangi sinf yoki guruh oça oladi (taşkiloti avtomatik biriktiriladi).</span>
                </span>
              </label>

              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-hairline p-3 hover:bg-canvas">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[var(--color-brand)]"
                  checked={permForm.can_add_students}
                  onChange={(e) => setPermForm((f) => ({ ...f, can_add_students: e.target.checked }))}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Öquvçi qöşiş va çiqariş</span>
                  <span className="block text-xs text-slatefine">Öz guruhlariga aniq @username orqali öquvçi qöşişi va olib taşlaşi mumkin.</span>
                </span>
              </label>

              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-hairline p-3 hover:bg-canvas">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[var(--color-brand)]"
                  checked={permForm.can_manage_assignments}
                  onChange={(e) => setPermForm((f) => ({ ...f, can_manage_assignments: e.target.checked }))}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Topşiriqlarni boşqariş</span>
                  <span className="block text-xs text-slatefine">Biriktirilgan guruhlarda topşiriq yaratiş, taxrirlaş va arxivlaş.</span>
                </span>
              </label>
            </div>

            <Field
              label="Taşkilot (ixtiyoriy)"
              htmlFor={orgSelectId}
              hint="Agar tanlansa, ustoz yaratadigan yangi guruhlar şunga boğlanadi."
            >
              <select
                id={orgSelectId}
                className="admin-select"
                value={permForm.organization_id ?? ''}
                onChange={(e) => setPermForm((f) => ({ ...f, organization_id: e.target.value || null }))}
              >
                <option value="">Taşkilotsiz (mustaqil ustoz)</option>
                {orgList.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}{o.status === 'archived' ? ' (arxiv)' : ''}
                  </option>
                ))}
              </select>
            </Field>
          </form>
        )}
      </Dialog>

      {/* Add new teacher Dialog */}
      <Dialog
        open={addOpen}
        onClose={promoting ? () => undefined : () => setAddOpen(false)}
        title="Yangi ustoz qöşiş"
        footer={(
          <button type="button" className="admin-btn admin-btn-outline" onClick={() => setAddOpen(false)} disabled={promoting}>
            Yopiş
          </button>
        )}
      >
        <div className="space-y-4">
          <Notice tone="info">
            Ustoz roli berilgan foydalanuvçi faqat öziga biriktirilgan guruhlarni köradi. Mavjud faol öquvçi hisobini aniq username böyiça toping.
          </Notice>

          <form onSubmit={runLookup} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Field label="Foydalanuvçi username’i" htmlFor={lookupId}>
                <input
                  id={lookupId}
                  className="admin-input"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="@ali_ustoz"
                  autoComplete="off"
                />
              </Field>
            </div>
            <button type="submit" className="admin-btn admin-btn-outline shrink-0" disabled={lookupBusy}>
              {lookupBusy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Search aria-hidden="true" className="size-4" />}
              Qidiriş
            </button>
          </form>

          {lookupError && <Notice tone="error">{lookupError}</Notice>}

          {lookupNotFound && (
            <Notice tone="error">
              Bu username böyiça faol öquvçi topilmadi. Username aniq va töğri kiritilganini tekşiring.
            </Notice>
          )}

          {lookupResult && (
            <div className="rounded-xl border border-hairline bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <UserAvatar name={displayName(lookupResult)} url={lookupResult.avatar_url} />
                  <div className="min-w-0">
                    <p className="font-bold text-ink">{displayName(lookupResult)}</p>
                    <p className="text-xs text-slatefine">@{lookupResult.username}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="admin-btn admin-btn-primary"
                  onClick={() => setPromoteConfirmOpen(true)}
                >
                  <ShieldCheck aria-hidden="true" className="size-4" /> Ustoz etib tayinlaş
                </button>
              </div>
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slatefine">
                <Check aria-hidden="true" className="size-3.5 text-emerald-600" />
                Hisob topildi. Tasdiqlangandan söng roli <strong className="text-ink">Ustoz</strong>ga özgaradi.
              </p>
            </div>
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        open={promoteConfirmOpen}
        title="Ustoz rolini berişni tasdiqlang"
        description={lookupResult
          ? `${displayName(lookupResult)} (@${lookupResult.username}) hisobiga Ustoz roli beriladi. U faqat öziga biriktirilgan guruhlarni köra oladi.`
          : undefined}
        confirmLabel="Ustoz qiliş"
        busy={promoting}
        onConfirm={confirmPromote}
        onClose={() => setPromoteConfirmOpen(false)}
      />
    </div>
  );
}
