import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown, ArrowUp, ArrowUpDown, Award, BookOpen, Calendar, Clock, Download, FilterX,
  FolderKanban, History, Lock, RefreshCw, Search, Shield, Target, UserCheck, UserX,
} from 'lucide-react';
import { downloadCsv } from '@/core/utils/csv';
import { normalizeUsername, USERNAME_MAX, validateUsername } from '@/core/utils/usernameRules';
import { adminContentService } from '@/data/services/AdminContentService';
import type { Course } from '@/domain/entities/Course';
import { adminPlatformService } from '../adminPlatformService';
import { cn } from '../cn';
import {
  ConfirmDialog, Drawer, Field, Notice, PageTitle, Pagination, Panel, Pill, SkeletonRows,
  StateBlock, UserAvatar,
} from '../components/ui';
import {
  displayName, formatDateTime, formatDay, formatDuration, formatNumber, formatRelative, platformDate,
} from '../format';
import { adminErrorMessage, ROLE_LABELS } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { AccountStatus, ActivityFilter, AdminUserDetail, AdminUserRow, AppRole, UserSort } from '../types';
import { useAsync, useDebounced } from '../useAsync';
import { auditActionLabel, formatAuditDetails } from './settings/auditModel';
import {
  activeFilterCount, ACTIVITY_LABELS, answerAccuracy, assignableRoles, BLOCK_REASON, buildUserListQuery,
  clampPercent, courseChips, courseCompletion, DEFAULT_SORT, EMPTY_FILTERS, patchUserRow, REASON_MAX,
  ROLE_ORDER, roleChangeBlock, STATUS_LABELS, statusChangeBlock, toggleSort, USERS_PAGE_SIZE,
  usersCsvRows, type UsersFilters, type UsersSortState,
} from './users/usersModel';

function rolePillTone(role: AppRole): 'brand' | 'sky' | 'amber' | 'slate' {
  if (role === 'super_admin' || role === 'admin') return 'brand';
  if (role === 'moderator') return 'sky';
  if (role === 'teacher') return 'amber';
  return 'slate';
}

function SortableHeader({ label, sortKey, current, onSort, className }: {
  label: string; sortKey: UserSort; current: UsersSortState; onSort: (key: UserSort) => void; className?: string;
}) {
  const active = current.key === sortKey;
  const Icon = !active ? ArrowUpDown : current.desc ? ArrowDown : ArrowUp;
  return (
    <th aria-sort={active ? (current.desc ? 'descending' : 'ascending') : 'none'} className={className}>
      <button type="button" onClick={() => onSort(sortKey)}
        className={cn('inline-flex items-center gap-1 uppercase tracking-[0.02em] transition-colors hover:text-ink',
          active ? 'text-brand' : 'text-faint')}>
        <span>{label}</span>
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      </button>
    </th>
  );
}

export default function UsersPage({ ctx, can, navigate, params }: AdminPageProps) {
  const paramQ = params.get('q') ?? '';
  const paramUser = params.get('user');

  const [filters, setFilters] = useState<UsersFilters>(() => ({ ...EMPTY_FILTERS, search: paramQ }));
  const [sort, setSort] = useState<UsersSortState>(DEFAULT_SORT);
  const [page, setPage] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(() => paramUser);
  const [courses, setCourses] = useState<Course[]>([]);

  useEffect(() => {
    setFilters((prev) => (prev.search === paramQ ? prev : { ...prev, search: paramQ }));
    setPage(0);
  }, [paramQ]);

  useEffect(() => {
    if (paramUser) setSelectedUserId(paramUser);
  }, [paramUser]);

  useEffect(() => {
    let mounted = true;
    void adminContentService.getCourses().then(
      (list) => { if (mounted) setCourses(list); },
      () => { if (mounted) setCourses([]); },
    );
    return () => { mounted = false; };
  }, []);

  const courseTitleById = useMemo(
    () => new Map(courses.map((c) => [c.id, c.title])),
    [courses],
  );

  const debouncedSearch = useDebounced(filters.search, 300);
  const effectiveFilters = useMemo<UsersFilters>(
    () => ({ ...filters, search: debouncedSearch }),
    [filters, debouncedSearch],
  );
  const query = useMemo(
    () => buildUserListQuery(effectiveFilters, sort, page, USERS_PAGE_SIZE),
    [effectiveFilters, sort, page],
  );

  const list = useAsync(
    () => adminPlatformService.listUsers(query),
    [
      query.search, query.role, query.status, query.course, query.activity,
      query.joinedFrom, query.joinedTo, query.sort, query.desc, query.limit, query.offset,
    ],
  );

  const updateFilter = <K extends keyof UsersFilters>(key: K, value: UsersFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(0);
  };

  const handleSort = (key: UserSort) => {
    setSort((prev) => toggleSort(prev, key));
    setPage(0);
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(0);
  };

  const rows = list.data?.rows ?? [];
  const total = list.data?.total ?? 0;
  const filterCount = activeFilterCount(filters);
  const today = platformDate();
  const isUsernamePrefix = filters.search.trim().startsWith('@');

  const handleExportCsv = () => {
    if (!rows.length) return;
    downloadCsv(`bilimyol-foydalanuvchilar-${today}.csv`, usersCsvRows(rows));
  };

  const handleUserMutated = (
    userId: string,
    patch: Partial<Pick<AdminUserRow, 'role' | 'account_status' | 'username'>>,
  ) => {
    list.setData((prev) => (prev ? { ...prev, rows: patchUserRow(prev.rows, userId, patch) } : { total: 0, rows: [] }));
    list.reload();
  };

  const searchId = useId();
  const roleId = useId();
  const statusId = useId();
  const courseId = useId();
  const activityId = useId();
  const fromId = useId();
  const toId = useId();

  return (
    <div className="space-y-5">
      <PageTitle
        title="Foydalanuvçilar"
        description="Öquvçilar, ustozlar va xodimlar röyxati, faolligi va hisob boşqaruvi."
        actions={
          <>
            <button type="button" className="admin-btn admin-btn-outline" onClick={list.reload} disabled={list.loading}>
              <RefreshCw aria-hidden="true" className={cn('size-4', list.loading && 'animate-spin')} />
              Yangilaş
            </button>
            <button type="button" className="admin-btn admin-btn-outline" onClick={handleExportCsv} disabled={!rows.length}>
              <Download aria-hidden="true" className="size-4" />
              CSV eksport
            </button>
          </>
        }
      />

      <Panel bodyClassName="space-y-3">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label htmlFor={searchId} className="block text-[11px] font-bold uppercase tracking-wide text-faint">Qidiriş</label>
            <div className="relative mt-1">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
              <input
                id={searchId}
                type="search"
                className="admin-input pl-9!"
                placeholder="Ism, email yoki @username…"
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
              />
            </div>
            {isUsernamePrefix && (
              <p className="mt-1 text-[11px] font-semibold text-brand">Faqat @username böyiça qidirilmoqda</p>
            )}
          </div>

          <div className="lg:col-span-2">
            <label htmlFor={roleId} className="block text-[11px] font-bold uppercase tracking-wide text-faint">Rol</label>
            <select id={roleId} className="admin-select mt-1" value={filters.role}
              onChange={(e) => updateFilter('role', e.target.value as AppRole | '')}>
              <option value="">Barça rollar</option>
              {ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor={statusId} className="block text-[11px] font-bold uppercase tracking-wide text-faint">Holat</label>
            <select id={statusId} className="admin-select mt-1" value={filters.status}
              onChange={(e) => updateFilter('status', e.target.value as AccountStatus | '')}>
              <option value="">Barça holatlar</option>
              <option value="active">{STATUS_LABELS.active}</option>
              <option value="suspended">{STATUS_LABELS.suspended}</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor={courseId} className="block text-[11px] font-bold uppercase tracking-wide text-faint">Fan</label>
            <select id={courseId} className="admin-select mt-1" value={filters.course}
              onChange={(e) => updateFilter('course', e.target.value)}>
              <option value="">Barça fanlar</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor={activityId} className="block text-[11px] font-bold uppercase tracking-wide text-faint">Faollik</label>
            <select id={activityId} className="admin-select mt-1" value={filters.activity}
              onChange={(e) => updateFilter('activity', e.target.value as ActivityFilter | '')}>
              <option value="">Barça faollik</option>
              {(Object.keys(ACTIVITY_LABELS) as ActivityFilter[]).map((k) => (
                <option key={k} value={k}>{ACTIVITY_LABELS[k]}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-hairline pt-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor={fromId} className="block text-[11px] font-bold uppercase tracking-wide text-faint">Röyxatdan ötgan (dan)</label>
              <input id={fromId} type="date" max={today} className="admin-input mt-1 w-40!"
                value={filters.joinedFrom} onChange={(e) => updateFilter('joinedFrom', e.target.value)} />
            </div>
            <div>
              <label htmlFor={toId} className="block text-[11px] font-bold uppercase tracking-wide text-faint">Röyxatdan ötgan (gaça)</label>
              <input id={toId} type="date" max={today} className="admin-input mt-1 w-40!"
                value={filters.joinedTo} onChange={(e) => updateFilter('joinedTo', e.target.value)} />
            </div>
          </div>

          {filterCount > 0 && (
            <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={clearFilters}>
              <FilterX aria-hidden="true" className="size-3.5" />
              Filtrlarni tozalaş ({filterCount})
            </button>
          )}
        </div>
      </Panel>

      <Panel
        title="Foydalanuvçilar röyxati"
        subtitle={list.data ? `Jami ${formatNumber(total)} ta hisob` : 'Ma’lumotlar yuklanmoqda…'}
        action={list.loading && list.data ? <span className="text-xs font-semibold text-faint">Yangilanmoqda…</span> : undefined}
      >
        {list.error ? (
          <StateBlock kind="error" title="Foydalanuvçilarni yuklab bölmadi"
            description={adminErrorMessage(list.error)} onRetry={list.reload} />
        ) : list.loading && !list.data ? (
          <SkeletonRows rows={6} />
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center">
            <StateBlock
              kind="empty"
              title="Foydalanuvçilar topilmadi"
              description={filterCount > 0
                ? 'Tanlangan filtr va qidiriş şartlariga mos hisob mavjud emas.'
                : 'Hali röyxatdan ötgan foydalanuvçilar yöq.'}
            />
            {filterCount > 0 && (
              <button type="button" className="admin-btn admin-btn-outline admin-btn-sm -mt-4 mb-4" onClick={clearFilters}>
                Filtrlarni tozalaş
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="admin-table-wrap">
              <table className="admin-table admin-table-responsive">
                <thead>
                  <tr>
                    <SortableHeader label="Foydalanuvçi" sortKey="name" current={sort} onSort={handleSort} />
                    <SortableHeader label="Username" sortKey="username" current={sort} onSort={handleSort} />
                    <th>Email</th>
                    <SortableHeader label="Röyxatdan ötgan" sortKey="created_at" current={sort} onSort={handleSort} />
                    <SortableHeader label="Oxirgi faollik" sortKey="last_active" current={sort} onSort={handleSort} />
                    <th>Fanlar</th>
                    <SortableHeader label="Progress" sortKey="progress" current={sort} onSort={handleSort} />
                    <th>Rol</th>
                    <th>Holat</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const name = displayName(row);
                    const chips = courseChips(row.courses, 2);
                    const pct = clampPercent(row.avg_progress);
                    const isSelf = row.id === ctx.user_id;
                    return (
                      <tr key={row.id} onClick={() => setSelectedUserId(row.id)} className="cursor-pointer">
                        <td data-primary>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <UserAvatar name={name} url={row.avatar_url} size="sm" />
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setSelectedUserId(row.id); }}
                              className="min-w-0 truncate text-left font-bold text-ink hover:text-brand focus-visible:underline"
                            >
                              {name}
                            </button>
                            {isSelf && <Pill tone="brand">Siz</Pill>}
                          </div>
                        </td>
                        <td data-label="Username">
                          <span className="font-mono text-xs text-slatefine">@{row.username}</span>
                        </td>
                        <td data-label="Email">
                          {row.email ? (
                            <span className="block max-w-[190px] truncate text-xs text-slatefine" title={row.email}>{row.email}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-faint">
                              <Lock aria-hidden="true" className="size-3" /> Yaşirin
                            </span>
                          )}
                        </td>
                        <td data-label="Röyxatdan ötgan" title={formatDateTime(row.created_at)}>
                          <span className="whitespace-nowrap text-xs text-slatefine">{formatDay(platformDate(new Date(row.created_at)), true)}</span>
                        </td>
                        <td data-label="Oxirgi faollik" title={formatDateTime(row.last_active_at)}>
                          <span className="whitespace-nowrap text-xs text-slatefine">{formatRelative(row.last_active_at)}</span>
                        </td>
                        <td data-label="Fanlar">
                          {chips.visible.length > 0 ? (
                            <div className="flex flex-wrap justify-end gap-1 sm:justify-start">
                              {chips.visible.map((c) => (
                                <span key={c.id} className="inline-block max-w-[110px] truncate rounded-md bg-sand px-2 py-0.5 text-[11px] font-semibold text-ink" title={c.title}>
                                  {c.title}
                                </span>
                              ))}
                              {chips.extra > 0 && (
                                <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-[11px] font-bold text-brand">
                                  +{chips.extra}
                                </span>
                              )}
                            </div>
                          ) : <span className="text-xs text-faint">—</span>}
                        </td>
                        <td data-label="Progress">
                          <div className="min-w-[100px] space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                              <span className="font-semibold text-ink">{formatNumber(row.lessons_completed)} dars</span>
                              <span className="text-faint">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sand">
                              <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td data-label="Rol">
                          <Pill tone={rolePillTone(row.role)}>{ROLE_LABELS[row.role] ?? row.role}</Pill>
                        </td>
                        <td data-label="Holat">
                          <Pill dot tone={row.account_status === 'active' ? 'green' : 'red'}>
                            {STATUS_LABELS[row.account_status] ?? row.account_status}
                          </Pill>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              total={total}
              limit={USERS_PAGE_SIZE}
              offset={page * USERS_PAGE_SIZE}
              onChange={(nextOffset) => setPage(Math.floor(nextOffset / USERS_PAGE_SIZE))}
            />
          </>
        )}
      </Panel>

      {selectedUserId && (
        <UserDetailDrawer
          key={selectedUserId}
          userId={selectedUserId}
          ctx={ctx}
          can={can}
          navigate={navigate}
          courseTitleById={courseTitleById}
          onClose={() => setSelectedUserId(null)}
          onMutated={(patch) => handleUserMutated(selectedUserId, patch)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// User Detail Drawer
// ---------------------------------------------------------------------------

function UserDetailDrawer({ userId, ctx, can, navigate, courseTitleById, onClose, onMutated }: {
  userId: string;
  ctx: AdminPageProps['ctx'];
  can: AdminPageProps['can'];
  navigate: AdminPageProps['navigate'];
  courseTitleById: Map<string, string>;
  onClose: () => void;
  onMutated: (patch: Partial<Pick<AdminUserRow, 'role' | 'account_status' | 'username'>>) => void;
}) {
  const detail = useAsync(() => adminPlatformService.userDetail(userId), [userId]);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [usernameDraft, setUsernameDraft] = useState<string | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);

  const [roleDraft, setRoleDraft] = useState<AppRole | null>(null);
  const [confirmRoleOpen, setConfirmRoleOpen] = useState(false);
  const [savingRole, setSavingRole] = useState(false);

  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  const usernameFieldId = useId();
  const roleFieldId = useId();
  const reasonFieldId = useId();

  const data = detail.data;
  const profile = data?.profile;
  const title = profile ? displayName(profile) : 'Foydalanuvçi profili';

  const currentUsername = profile?.username ?? '';
  const usernameValue = usernameDraft ?? currentUsername;
  const normalizedUsername = normalizeUsername(usernameValue);
  const usernameChanged = profile !== undefined && normalizedUsername !== currentUsername;
  const usernameProblem = usernameDraft !== null ? validateUsername(normalizedUsername, { allowReserved: true }) : null;
  const usernameErrorText = usernameProblem === 'empty'
    ? 'Username böş bölişi mumkin emas.'
    : usernameProblem === 'invalid'
      ? 'Username 3–24 ta kiçik lotin harfi, raqam yoki _ belgisidan iborat bölişi kerak.'
      : null;

  const allowedRoles = useMemo(() => assignableRoles(can), [can]);
  const roleBlock = profile ? roleChangeBlock(can, ctx.user_id, profile) : 'no_permission';
  const statusBlock = profile ? statusChangeBlock(can, ctx.user_id, profile) : 'no_permission';
  const selectedRole = roleDraft ?? profile?.role ?? 'student';
  const roleChanged = profile !== undefined && selectedRole !== profile.role;

  const handleSaveUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !usernameChanged || usernameProblem) return;
    setNotice(null);
    setSavingUsername(true);
    try {
      const res = await adminPlatformService.setUsername(profile.id, normalizedUsername);
      const next = res.username || normalizedUsername;
      setUsernameDraft(null);
      setNotice({ tone: 'success', text: `Username @${next} ga yangilandi.` });
      onMutated({ username: next });
      detail.reload();
    } catch (err) {
      setNotice({ tone: 'error', text: adminErrorMessage(err) });
    } finally {
      setSavingUsername(false);
    }
  };

  const handleConfirmRole = async () => {
    if (!profile || !roleChanged) return;
    setNotice(null);
    setSavingRole(true);
    try {
      await adminPlatformService.setUserRole(profile.id, selectedRole);
      setConfirmRoleOpen(false);
      setRoleDraft(null);
      setNotice({ tone: 'success', text: `Rol ${ROLE_LABELS[selectedRole]} ga özgartirildi.` });
      onMutated({ role: selectedRole });
      detail.reload();
    } catch (err) {
      setConfirmRoleOpen(false);
      setNotice({ tone: 'error', text: adminErrorMessage(err) });
    } finally {
      setSavingRole(false);
    }
  };

  const nextStatus: AccountStatus = profile?.account_status === 'active' ? 'suspended' : 'active';
  const handleConfirmStatus = async () => {
    if (!profile) return;
    setNotice(null);
    setSavingStatus(true);
    try {
      const reason = nextStatus === 'suspended' ? suspendReason.trim() || undefined : undefined;
      await adminPlatformService.setUserStatus(profile.id, nextStatus, reason);
      setConfirmStatusOpen(false);
      setSuspendReason('');
      setNotice({
        tone: 'success',
        text: nextStatus === 'suspended' ? 'Hisob bloklandi.' : 'Hisob qayta faollaştirildi.',
      });
      onMutated({ account_status: nextStatus });
      detail.reload();
    } catch (err) {
      setConfirmStatusOpen(false);
      setNotice({ tone: 'error', text: adminErrorMessage(err) });
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <Drawer open onClose={onClose} title={title} wide>
      {detail.error ? (
        <StateBlock kind="error" title="Foydalanuvçi ma’lumotlari yuklanmadi"
          description={adminErrorMessage(detail.error)} onRetry={detail.reload} />
      ) : detail.loading && !data ? (
        <SkeletonRows rows={6} />
      ) : data && profile ? (
        <div className="space-y-6">
          {notice && (
            <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>
          )}

          {/* Profile header */}
          <div className="rounded-2xl border border-hairline bg-canvas p-4">
            <div className="flex flex-wrap items-start gap-3.5">
              <UserAvatar name={title} url={profile.avatar_url} size="lg" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-base font-extrabold text-ink">{title}</h3>
                  <Pill tone={rolePillTone(profile.role)}>{ROLE_LABELS[profile.role] ?? profile.role}</Pill>
                  <Pill dot tone={profile.account_status === 'active' ? 'green' : 'red'}>
                    {STATUS_LABELS[profile.account_status] ?? profile.account_status}
                  </Pill>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slatefine">
                  <span className="font-mono font-semibold text-ink">@{profile.username}</span>
                  <span>·</span>
                  {profile.email ? (
                    <span className="break-all">{profile.email}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-faint">
                      <Lock aria-hidden="true" className="size-3" /> Email yaşirin
                    </span>
                  )}
                </div>
                <dl className="grid grid-cols-1 gap-2 pt-2 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-[11px] text-faint">Röyxatdan ötgan</dt>
                    <dd className="font-semibold text-ink">{formatDateTime(profile.created_at)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-faint">Oxirgi kiriş</dt>
                    <dd className="font-semibold text-ink" title={formatDateTime(profile.last_sign_in_at)}>
                      {formatRelative(profile.last_sign_in_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-faint">Oxirgi faol sessiya</dt>
                    <dd className="font-semibold text-ink" title={formatDateTime(profile.last_heartbeat_at)}>
                      {formatRelative(profile.last_heartbeat_at)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
            {profile.account_status === 'suspended' && (
              <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/8 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                <span className="font-bold">Bloklaş sababi:</span> {profile.status_reason || 'Körsatilmagan'}
                {profile.status_changed_at && (
                  <span className="ml-2 opacity-75">({formatDateTime(profile.status_changed_at)})</span>
                )}
              </div>
            )}
          </div>

          {/* Totals KPIs */}
          <UserTotalsGrid data={data} />

          {/* 14-day activity bar chart */}
          <Activity14dChart items={data.activity_14d} />

          {/* Per-course progress */}
          <section className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-faint">
              <BookOpen aria-hidden="true" className="size-3.5" /> Fanlar böyiça progress
            </h4>
            {data.courses.length === 0 ? (
              <p className="rounded-xl border border-hairline bg-canvas px-3.5 py-3 text-xs text-slatefine">
                Hali birorta fan boşlanmagan.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {data.courses.map((c) => {
                  const pct = courseCompletion(c.lessons_completed, c.lessons_published);
                  return (
                    <li key={c.course_id} className="rounded-xl border border-hairline bg-paper p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-ink">{c.title}</span>
                        <span className="tabular-nums text-slatefine">
                          {formatNumber(c.lessons_completed)} / {formatNumber(c.lessons_published)} dars ({pct}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-sand">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[11px] text-faint">
                        <span>Öqiş vaqti: {formatDuration(c.active_seconds)}</span>
                        <span>Oxirgi faollik: {formatRelative(c.last_activity_at)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* B2B groups */}
          <section className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-faint">
              <FolderKanban aria-hidden="true" className="size-3.5" /> Guruhlar va sinflar ({data.groups.length})
            </h4>
            {data.groups.length === 0 ? (
              <p className="rounded-xl border border-hairline bg-canvas px-3.5 py-3 text-xs text-slatefine">
                Heç qanday guruhga a’zo emas.
              </p>
            ) : (
              <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-paper">
                {data.groups.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      {can('groups.view') ? (
                        <button type="button" onClick={() => { onClose(); navigate('groups', { group: g.id }); }}
                          className="font-bold text-ink hover:text-brand">
                          {g.name}
                        </button>
                      ) : (
                        <span className="font-bold text-ink">{g.name}</span>
                      )}
                      {g.organization && <p className="text-[11px] text-slatefine">{g.organization}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Pill tone="slate">{g.kind === 'class' ? 'Sinf' : 'Guruh'}</Pill>
                      <span className="text-[11px] text-faint">{formatDay(platformDate(new Date(g.joined_at)), true)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recent sessions */}
          <section className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-faint">
              <Clock aria-hidden="true" className="size-3.5" /> Sönggi sessiyalar
            </h4>
            {data.recent_sessions.length === 0 ? (
              <p className="rounded-xl border border-hairline bg-canvas px-3.5 py-3 text-xs text-slatefine">
                Öqiş sessiyalari qayd etilmagan.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-hairline">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Fan</th>
                      <th>Boşlangan</th>
                      <th className="num">Faol vaqt</th>
                      <th>Platforma</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_sessions.map((s) => (
                      <tr key={s.id}>
                        <td className="font-semibold text-ink">{courseTitleById.get(s.course_id) ?? s.course_id}</td>
                        <td className="whitespace-nowrap text-xs text-slatefine">{formatDateTime(s.started_at)}</td>
                        <td className="num whitespace-nowrap font-semibold text-ink">{formatDuration(s.active_seconds)}</td>
                        <td><Pill tone="slate">{s.platform || 'web'}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Management actions */}
          {(can('users.manage') || can('roles.assign')) && (
            <section className="space-y-4 rounded-2xl border border-hairline bg-canvas p-4">
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink">
                <Shield aria-hidden="true" className="size-3.5 text-brand" /> Boşqaruv amallari
              </h4>

              {can('users.manage') && (
                <form onSubmit={(e) => void handleSaveUsername(e)} className="space-y-2">
                  <Field
                    label="Username özgartiriş"
                    htmlFor={usernameFieldId}
                    error={usernameErrorText}
                    hint="3–24 ta kiçik lotin harfi, raqam yoki _. Admin özgartirişi audit jurnaliga yoziladi."
                  >
                    <div className="flex flex-wrap gap-2">
                      <div className="relative min-w-[180px] flex-1">
                        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-faint">@</span>
                        <input
                          id={usernameFieldId}
                          className="admin-input pl-7! font-mono"
                          maxLength={USERNAME_MAX + 1}
                          autoCapitalize="none"
                          spellCheck={false}
                          aria-invalid={Boolean(usernameErrorText)}
                          value={usernameValue}
                          disabled={savingUsername}
                          onChange={(e) => setUsernameDraft(e.target.value)}
                        />
                      </div>
                      <button
                        type="submit"
                        className="admin-btn admin-btn-primary"
                        disabled={!usernameChanged || Boolean(usernameProblem) || savingUsername}
                      >
                        Saqlaş
                      </button>
                    </div>
                  </Field>
                </form>
              )}

              {can('roles.assign') && (
                <div className="border-t border-hairline pt-3">
                  <Field
                    label="Rolni özgartiriş"
                    htmlFor={roleFieldId}
                    hint={roleBlock ? BLOCK_REASON[roleBlock] : 'Rol özgartirişi serverda tekşiriladi va audit jurnaliga yoziladi.'}
                  >
                    <div className="flex flex-wrap gap-2">
                      <select
                        id={roleFieldId}
                        className="admin-select min-w-[180px] flex-1"
                        value={selectedRole}
                        disabled={roleBlock !== null || savingRole}
                        onChange={(e) => setRoleDraft(e.target.value as AppRole)}
                      >
                        {!allowedRoles.includes(profile.role) && (
                          <option value={profile.role}>{ROLE_LABELS[profile.role] ?? profile.role}</option>
                        )}
                        {allowedRoles.map((r) => (
                          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="admin-btn admin-btn-outline"
                        disabled={roleBlock !== null || !roleChanged || savingRole}
                        onClick={() => setConfirmRoleOpen(true)}
                      >
                        Rolni saqlaş
                      </button>
                    </div>
                  </Field>
                </div>
              )}

              {can('users.manage') && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">
                      {profile.account_status === 'active' ? 'Hisobni bloklaş' : 'Hisobni faollaştiriş'}
                    </p>
                    <p className="text-xs text-slatefine">
                      {statusBlock
                        ? BLOCK_REASON[statusBlock]
                        : profile.account_status === 'active'
                          ? 'Bloklangan hisobda admin/ustoz huquqlari töxtatiladi.'
                          : 'Blokni olib taşlaş va hisobni yana faol holatga qaytarish.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={cn('admin-btn', profile.account_status === 'active' ? 'admin-btn-danger' : 'admin-btn-outline')}
                    disabled={statusBlock !== null || savingStatus}
                    onClick={() => { setSuspendReason(''); setConfirmStatusOpen(true); }}
                  >
                    {profile.account_status === 'active'
                      ? <><UserX aria-hidden="true" className="size-4" /> Bloklaş</>
                      : <><UserCheck aria-hidden="true" className="size-4" /> Faollaştiriş</>}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* User audit history (only when permitted / non-null) */}
          {data.audit !== null && (
            <section className="space-y-2.5">
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-faint">
                <History aria-hidden="true" className="size-3.5" /> Audit tarixi
              </h4>
              {data.audit.length === 0 ? (
                <p className="rounded-xl border border-hairline bg-canvas px-3.5 py-3 text-xs text-slatefine">
                  Bu hisob böyiça audit yozuvlari yöq.
                </p>
              ) : (
                <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-paper">
                  {data.audit.map((entry, idx) => (
                    <li key={`${entry.at}-${idx}`} className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-ink">{auditActionLabel(entry.action)}</p>
                        <p className="text-slatefine">{formatAuditDetails(entry.action, entry.details)}</p>
                      </div>
                      <div className="text-right text-[11px] text-faint">
                        <p>{formatDateTime(entry.at)}</p>
                        <p className="font-mono">{entry.actor ? `@${entry.actor}` : 'Tizim'}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Role change confirmation */}
          <ConfirmDialog
            open={confirmRoleOpen}
            title="Rolni özgartirişni tasdiqlang"
            description={
              <p>
                <span className="font-bold text-ink">{title}</span> (@{profile.username}) roli{' '}
                <span className="font-bold text-ink">{ROLE_LABELS[profile.role]}</span> dan{' '}
                <span className="font-bold text-brand">{ROLE_LABELS[selectedRole]}</span> ga özgartiriladi.
              </p>
            }
            confirmLabel="Tasdiqlaş"
            busy={savingRole}
            onConfirm={() => void handleConfirmRole()}
            onClose={() => setConfirmRoleOpen(false)}
          />

          {/* Status change confirmation */}
          <ConfirmDialog
            open={confirmStatusOpen}
            title={nextStatus === 'suspended' ? 'Hisobni bloklaş' : 'Hisobni faollaştiriş'}
            description={
              nextStatus === 'suspended'
                ? <p><span className="font-bold text-ink">{title}</span> (@{profile.username}) hisobini bloklamoqçisiz.</p>
                : <p><span className="font-bold text-ink">{title}</span> (@{profile.username}) hisobi qayta faol holatga ötkaziladi.</p>
            }
            confirmLabel={nextStatus === 'suspended' ? 'Bloklaş' : 'Faollaştiriş'}
            danger={nextStatus === 'suspended'}
            confirmText={nextStatus === 'suspended' ? 'BLOKLAŞ' : undefined}
            busy={savingStatus}
            onConfirm={() => void handleConfirmStatus()}
            onClose={() => setConfirmStatusOpen(false)}
          >
            {nextStatus === 'suspended' && (
              <div className="mt-3">
                <label htmlFor={reasonFieldId} className="flex items-center justify-between text-xs font-bold text-ink">
                  <span>Sabab (ixtiyoriy)</span>
                  <span className="font-normal tabular-nums text-faint">{suspendReason.length} / {REASON_MAX}</span>
                </label>
                <textarea
                  id={reasonFieldId}
                  className="admin-textarea mt-1.5 min-h-20!"
                  maxLength={REASON_MAX}
                  placeholder="Masalan: qoidalarni buziş yoki spam faoliyat…"
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                />
              </div>
            )}
          </ConfirmDialog>
        </div>
      ) : null}
    </Drawer>
  );
}

function UserTotalsGrid({ data }: { data: AdminUserDetail }) {
  const accuracy = answerAccuracy(data.totals);
  const items = [
    { label: 'Faol vaqt', value: formatDuration(data.totals.active_seconds), icon: Clock, meta: `${formatNumber(data.totals.sessions)} sessiya` },
    { label: 'Faol kunlar', value: formatNumber(data.totals.active_days), icon: Calendar, meta: 'jami faol kun' },
    {
      label: 'Aniqlik',
      value: accuracy !== null ? `${accuracy}%` : '—',
      icon: Target,
      meta: data.totals.questions_answered > 0
        ? `${formatNumber(data.totals.correct_answers)} / ${formatNumber(data.totals.questions_answered)} javob`
        : 'javoblar yöq',
    },
    {
      label: 'XP va Streak',
      value: data.gamification ? `${formatNumber(data.gamification.xp)} XP` : '—',
      icon: Award,
      meta: data.gamification ? `${formatNumber(data.gamification.streak_days)} kun streak` : 'gamifikatsiya yöq',
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.label} className="rounded-xl border border-hairline bg-paper p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slatefine">
              <Icon aria-hidden="true" className="size-3.5 text-brand" />
              <span>{item.label}</span>
            </div>
            <p className="mt-1.5 text-base font-extrabold tabular-nums text-ink">{item.value}</p>
            <p className="mt-0.5 truncate text-[11px] text-faint">{item.meta}</p>
          </div>
        );
      })}
    </div>
  );
}

function Activity14dChart({ items }: { items: AdminUserDetail['activity_14d'] }) {
  const maxSec = Math.max(1, ...items.map((d) => d.active_seconds));
  const totalSec = items.reduce((sum, d) => sum + d.active_seconds, 0);
  const totalLessons = items.reduce((sum, d) => sum + d.lessons_completed, 0);

  return (
    <section className="rounded-2xl border border-hairline bg-paper p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-faint">Oxirgi 14 kunlik faollik</h4>
        <p className="text-xs tabular-nums text-slatefine">
          {formatDuration(totalSec)} · {formatNumber(totalLessons)} dars
        </p>
      </div>
      {items.length === 0 ? (
        <p className="mt-3 text-xs text-slatefine">Ma’lumot yöq.</p>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Oxirgi 14 kunlik faol vaqt: jami ${formatDuration(totalSec)}`}
            className="mt-3 flex h-24 items-end gap-1.5"
          >
            {items.map((d) => {
              const pct = d.active_seconds > 0 ? Math.max(10, Math.round((d.active_seconds / maxSec) * 100)) : 4;
              const title = `${formatDay(d.date, true)}: ${formatDuration(d.active_seconds)}, ${d.lessons_completed} dars, ${d.questions_answered} savol`;
              return (
                <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end" title={title}>
                  <div
                    className={cn(
                      'w-full rounded-t-md transition-[height] duration-300 motion-reduce:transition-none',
                      d.active_seconds > 0 ? 'bg-brand hover:bg-brand/85' : 'bg-sand',
                    )}
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] tabular-nums text-faint">
            <span>{formatDay(items[0]?.date)}</span>
            <span>{formatDay(items[Math.floor(items.length / 2)]?.date)}</span>
            <span>{formatDay(items[items.length - 1]?.date)}</span>
          </div>
          <table className="sr-only">
            <caption>Oxirgi 14 kunlik faollik</caption>
            <thead><tr><th>Sana</th><th>Faol vaqt</th><th>Darslar</th><th>Savollar</th></tr></thead>
            <tbody>
              {items.map((d) => (
                <tr key={d.date}>
                  <td>{formatDay(d.date, true)}</td>
                  <td>{formatDuration(d.active_seconds)}</td>
                  <td>{d.lessons_completed}</td>
                  <td>{d.questions_answered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
