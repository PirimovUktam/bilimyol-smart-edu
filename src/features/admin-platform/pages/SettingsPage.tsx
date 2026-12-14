import { useId, useMemo, useState } from 'react';
import {
  Activity, AtSign, Check, Clock, Database, Lock, Minus, RefreshCw, ShieldCheck,
} from 'lucide-react';
import {
  RESERVED_PREFIXES, RESERVED_USERNAMES, USERNAME_MAX, USERNAME_MIN,
} from '@/core/utils/usernameRules';
import { adminPlatformService } from '../adminPlatformService';
import { cn } from '../cn';
import {
  Notice, PageTitle, Pagination, Panel, Pill, Segmented, SkeletonRows, StateBlock,
} from '../components/ui';
import { formatDateTime, formatNumber, PLATFORM_TZ, platformDate } from '../format';
import { adminErrorMessage, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { AppRole } from '../types';
import { useAsync } from '../useAsync';
import {
  AUDIT_PAGE_SIZE, AUDIT_PREFIX_OPTIONS, auditActionLabel, auditTargetLabel, formatAuditDetails,
  shortTargetId,
} from './settings/auditModel';
import {
  MATRIX_ROLES, PERMISSIONS, permissionsForRole, ROLE_SCOPE_NOTES, roleHasPermission,
} from './settings/permissionMatrix';

type SettingsTab = 'roles' | 'usernames' | 'audit' | 'system';

export default function SettingsPage({ ctx, can, navigate, params }: AdminPageProps) {
  const canAudit = can('audit.view');
  const tabs = useMemo(() => {
    const base: { value: SettingsTab; label: string }[] = [
      { value: 'roles', label: 'Rollar va ruxsatlar' },
      { value: 'usernames', label: 'Username siyosati' },
    ];
    if (canAudit) base.push({ value: 'audit', label: 'Audit jurnali' });
    base.push({ value: 'system', label: 'Tizim' });
    return base;
  }, [canAudit]);

  const initialTab = useMemo<SettingsTab>(() => {
    const requested = params.get('tab') as SettingsTab | null;
    if (requested && tabs.some((t) => t.value === requested)) return requested;
    return 'roles';
  }, [params, tabs]);

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const activeTab: SettingsTab = tabs.some((t) => t.value === tab) ? tab : 'roles';

  return (
    <div className="space-y-5">
      <PageTitle
        title="Sozlamalar"
        description="Rollar va ruxsatlar matritsasi, username siyosati, audit jurnali va tizim ta’riflari."
      />

      <div className="overflow-x-auto pb-1">
        <Segmented<SettingsTab>
          label="Sozlamalar bölimlari"
          value={activeTab}
          options={tabs}
          onChange={setTab}
        />
      </div>

      {activeTab === 'roles' && <RolesAndPermissionsTab currentRole={ctx.role} />}
      {activeTab === 'usernames' && <UsernamePolicyTab />}
      {activeTab === 'audit' && canAudit && <AuditLogTab can={can} navigate={navigate} />}
      {activeTab === 'system' && <SystemInfoTab />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Roles & permissions
// ---------------------------------------------------------------------------

function RolesAndPermissionsTab({ currentRole }: { currentRole: AppRole | null }) {
  return (
    <div className="space-y-5">
      <Notice tone="info">
        <div className="flex items-start gap-2.5">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
          <p className="text-xs leading-relaxed">
            <span className="font-bold text-ink">Server darajasida himoya:</span>{' '}
            Barça ruxsatlar PostgreSQL Row Level Security (RLS) siyosatlari va{' '}
            <code className="rounded bg-sand px-1 py-0.5 font-mono text-[11px]">SECURITY DEFINER</code>{' '}
            RPC funksiyalari (<code className="rounded bg-sand px-1 py-0.5 font-mono text-[11px]">admin_has_permission</code>)
            orqali serverda majburiy tekşiriladi. Interfeysdagi çeklovlar faqat qulaylik uçun körsatiladi.
          </p>
        </div>
      </Notice>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {MATRIX_ROLES.map((role) => {
          const isCurrent = role === currentRole;
          const count = permissionsForRole(role).length;
          return (
            <article
              key={role}
              className={cn(
                'flex flex-col justify-between rounded-2xl border bg-paper p-4 transition-colors',
                isCurrent
                  ? 'border-brand bg-brand/[0.03] ring-1 ring-brand/25'
                  : 'border-hairline',
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-ink">{ROLE_LABELS[role]}</h3>
                  {isCurrent && <Pill tone="brand">Siz</Pill>}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slatefine">{ROLE_DESCRIPTIONS[role]}</p>
              </div>
              <p className="mt-3 border-t border-hairline pt-2.5 text-[11px] font-bold tabular-nums text-faint">
                {count} / {PERMISSIONS.length} global ruxsat
              </p>
            </article>
          );
        })}
      </div>

      <Panel
        title="Ruxsatlar matritsasi"
        subtitle="Har bir rol uçun global admin ruxsatlari (SQL admin_has_permission bilan bir xil)"
      >
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Ruxsat</th>
                {MATRIX_ROLES.map((role) => {
                  const isCurrent = role === currentRole;
                  return (
                    <th key={role} className={cn('text-center!', isCurrent && 'text-brand!')}>
                      <span className="inline-flex items-center gap-1">
                        {ROLE_LABELS[role]}
                        {isCurrent && <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((perm) => (
                <tr key={perm.id}>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-sand px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slatefine">
                        {perm.group}
                      </span>
                      <span className="font-semibold text-ink">{perm.label}</span>
                      <code className="font-mono text-[11px] text-faint">{perm.id}</code>
                    </div>
                  </td>
                  {MATRIX_ROLES.map((role) => {
                    const allowed = roleHasPermission(role, perm.id);
                    const isCurrent = role === currentRole;
                    return (
                      <td key={role} className={cn('text-center', isCurrent && 'bg-brand/[0.03]')}>
                        {allowed ? (
                          <span className="inline-grid size-6 place-items-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                            <Check aria-hidden="true" className="size-3.5" />
                            <span className="sr-only">Ruxsat bor</span>
                          </span>
                        ) : (
                          <span className="inline-grid size-6 place-items-center text-faint/60">
                            <Minus aria-hidden="true" className="size-3.5" />
                            <span className="sr-only">Ruxsat yöq</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 space-y-2 border-t border-hairline pt-4">
          {MATRIX_ROLES.filter((r) => ROLE_SCOPE_NOTES[r]).map((role) => (
            <p key={role} className="text-xs leading-relaxed text-slatefine">
              <span className="font-bold text-ink">{ROLE_LABELS[role]}:</span> {ROLE_SCOPE_NOTES[role]}
            </p>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Username policy
// ---------------------------------------------------------------------------

function UsernamePolicyTab() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel
        title="Avtomatik generatsiya va unikal indeks"
        subtitle="Har bir hisob majburiy, noyob username bilan ta’minlanadi"
      >
        <dl className="space-y-3.5 text-sm">
          <div className="rounded-xl border border-hairline bg-canvas p-3.5">
            <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink">
              <Database aria-hidden="true" className="size-3.5 text-brand" /> Serverda avtomatik yaratiş
            </dt>
            <dd className="mt-1.5 text-xs leading-relaxed text-slatefine">
              Röyxatdan ötişda <code className="font-mono text-[11px] text-ink">profiles_username_guard</code> triggeri
              foydalanuvçi ismi (özbek lotin va kirill transliteratsiyasi) yoki email qismidan oqilona bazaviy nom
              yasaydi. Parallel so’rovlar <code className="font-mono text-[11px] text-ink">pg_advisory_xact_lock</code>{' '}
              orqali navbatga qöyiladi, şuning uçun röyxatdan ötiş heç qaçon username töqnaşuvi sababli uzilmaydi.
            </dd>
          </div>

          <div className="rounded-xl border border-hairline bg-canvas p-3.5">
            <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink">
              <AtSign aria-hidden="true" className="size-3.5 text-brand" /> Format va kicik-katta harfga sezgirlik
            </dt>
            <dd className="mt-1.5 space-y-1 text-xs leading-relaxed text-slatefine">
              <p>
                Uzunlik: <span className="font-bold text-ink">{USERNAME_MIN}–{USERNAME_MAX} belgi</span>.
                Ruxsat etilgan belgilar: kiçik lotin harflari{' '}
                <code className="font-mono text-[11px] text-ink">a-z</code>, raqamlar{' '}
                <code className="font-mono text-[11px] text-ink">0-9</code> va pastki çiziq{' '}
                <code className="font-mono text-[11px] text-ink">_</code>.
              </p>
              <p>
                <code className="font-mono text-[11px] text-ink">profiles_username_lower_unique</code> indeksi
                <code className="font-mono text-[11px] text-ink"> lower(username)</code> böyiça mutlaq unikallikni
                kafolatlaydi va ustun <code className="font-mono text-[11px] text-ink">NOT NULL</code> qilib qulflangan.
              </p>
            </dd>
          </div>

          <div className="rounded-xl border border-hairline bg-canvas p-3.5">
            <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink">
              <Lock aria-hidden="true" className="size-3.5 text-brand" /> Öz-özini va admin orqali özgartiriş
            </dt>
            <dd className="mt-1.5 space-y-1 text-xs leading-relaxed text-slatefine">
              <p>
                <span className="font-semibold text-ink">Foydalanuvçi profilida:</span> foydalanuvçi öz username’ini
                istalgan payt özgartirişi mumkin; jonli tekşiruv <code className="font-mono text-[11px] text-ink">check_username_available</code>{' '}
                orqali işlaydi. Böş qoldiriş va band qilingan (reserved) nomlarni oliş taqiqlanadi.
              </p>
              <p>
                <span className="font-semibold text-ink">Admin özgartirişi:</span>{' '}
                <code className="font-mono text-[11px] text-ink">users.manage</code> ruxsatiga ega xodimlar{' '}
                <code className="font-mono text-[11px] text-ink">admin_set_username</code> orqali istalgan hisobning
                username’ini (rasmiy hisoblar uçun reserved nomlar bilan ham) yangilay oladi; har bir özgartiriş audit
                jurnaliga yoziladi.
              </p>
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel
        title="Band qilingan (reserved) nomlar"
        subtitle="Foydalanuvçilar özi tanlay olmaydigan tizim nomlari va prefikslar"
      >
        <div className="space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-faint">Band qilingan prefikslar</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {RESERVED_PREFIXES.map((prefix) => (
                <code key={prefix} className="rounded-lg border border-brand/25 bg-brand/8 px-2.5 py-1 font-mono text-xs font-bold text-brand">
                  {prefix}*
                </code>
              ))}
            </div>
          </div>

          <div className="border-t border-hairline pt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-faint">
              Band qilingan aniq sözlar ({RESERVED_USERNAMES.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {RESERVED_USERNAMES.map((word) => (
                <code key={word} className="rounded-lg border border-hairline bg-canvas px-2 py-1 font-mono text-xs text-ink">
                  {word}
                </code>
              ))}
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Audit log
// ---------------------------------------------------------------------------

function AuditLogTab({ can, navigate }: { can: AdminPageProps['can']; navigate: AdminPageProps['navigate'] }) {
  const [prefix, setPrefix] = useState('');
  const [page, setPage] = useState(0);
  const filterId = useId();

  const audit = useAsync(
    () => adminPlatformService.auditLog(AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE, prefix || undefined),
    [page, prefix],
  );

  const rows = audit.data?.rows ?? [];
  const total = audit.data?.total ?? 0;

  return (
    <Panel
      title="Audit jurnali"
      subtitle={audit.data ? `Jami ${formatNumber(total)} ta yozuv` : 'Audit yozuvlari yuklanmoqda…'}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={filterId} className="sr-only">Amal turi böyiça filtr</label>
          <select
            id={filterId}
            className="admin-select w-48!"
            value={prefix}
            onChange={(e) => { setPrefix(e.target.value); setPage(0); }}
          >
            {AUDIT_PREFIX_OPTIONS.map((opt) => (
              <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={audit.reload} disabled={audit.loading}>
            <RefreshCw aria-hidden="true" className={cn('size-3.5', audit.loading && 'animate-spin')} />
            Yangilaş
          </button>
        </div>
      }
    >
      {audit.error ? (
        <StateBlock kind="error" title="Audit jurnali yuklanmadi"
          description={adminErrorMessage(audit.error)} onRetry={audit.reload} />
      ) : audit.loading && !audit.data ? (
        <SkeletonRows rows={6} />
      ) : rows.length === 0 ? (
        <StateBlock kind="empty" title="Audit yozuvlari topilmadi"
          description={prefix ? 'Tanlangan amal turi böyiça hali yozuv yöq.' : 'Hali birorta admin amali qayd etilmagan.'} />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table admin-table-responsive">
              <thead>
                <tr>
                  <th>Vaqt</th>
                  <th>Ijroçi</th>
                  <th>Amal</th>
                  <th>Obyekt</th>
                  <th>Tafsilotlar</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const roleKey = row.actor_role as AppRole | null;
                  const roleLabel = roleKey && ROLE_LABELS[roleKey] ? ROLE_LABELS[roleKey] : row.actor_role;
                  const canOpenUser = row.target_type === 'user' && Boolean(row.target_id) && can('users.view');
                  const canOpenGroup = row.target_type === 'group' && Boolean(row.target_id) && can('groups.view');
                  return (
                    <tr key={row.id}>
                      <td data-primary className="whitespace-nowrap text-xs font-semibold text-ink">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td data-label="Ijroçi">
                        {row.actor ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:justify-start">
                            <span className="font-mono text-xs font-bold text-ink">@{row.actor.username}</span>
                            {roleLabel && <Pill tone="slate">{roleLabel}</Pill>}
                          </div>
                        ) : (
                          <span className="text-xs text-faint">Tizim</span>
                        )}
                      </td>
                      <td data-label="Amal">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-ink">{auditActionLabel(row.action)}</p>
                          <code className="font-mono text-[11px] text-faint">{row.action}</code>
                        </div>
                      </td>
                      <td data-label="Obyekt">
                        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:justify-start">
                          <span className="text-xs font-semibold text-slatefine">{auditTargetLabel(row.target_type)}</span>
                          {row.target_id && (
                            canOpenUser ? (
                              <button
                                type="button"
                                className="font-mono text-[11px] font-bold text-brand hover:underline"
                                onClick={() => navigate('users', { user: row.target_id! })}
                                title={row.target_id}
                              >
                                {shortTargetId(row.target_id)}
                              </button>
                            ) : canOpenGroup ? (
                              <button
                                type="button"
                                className="font-mono text-[11px] font-bold text-brand hover:underline"
                                onClick={() => navigate('groups', { group: row.target_id! })}
                                title={row.target_id}
                              >
                                {shortTargetId(row.target_id)}
                              </button>
                            ) : (
                              <code className="font-mono text-[11px] text-faint" title={row.target_id}>
                                {shortTargetId(row.target_id)}
                              </code>
                            )
                          )}
                        </div>
                      </td>
                      <td data-label="Tafsilotlar">
                        <span className="block max-w-xs truncate text-xs text-slatefine"
                          title={formatAuditDetails(row.action, row.details)}>
                          {formatAuditDetails(row.action, row.details)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            total={total}
            limit={AUDIT_PAGE_SIZE}
            offset={page * AUDIT_PAGE_SIZE}
            onChange={(nextOffset) => setPage(Math.floor(nextOffset / AUDIT_PAGE_SIZE))}
          />
        </>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 4. System & analytics definitions
// ---------------------------------------------------------------------------

function SystemInfoTab() {
  const definitions = [
    {
      title: 'DAU (Kunlik faol öquvçilar)',
      body: 'Muayyan Asia/Tashkent kunida daily_learning_stats jadvalida real faoliyati qayd etilgan noyob student hisoblar soni (active_seconds > 0 yoki questions_answered > 0 yoki lessons_completed > 0).',
    },
    {
      title: 'MAU (Oylik faol öquvçilar)',
      body: 'Oxirgi 30 ta Asia/Tashkent kalendar kuni (bugun - 29 dan bugungaça) davomida kamida bir marta real öquv faoliyati qayd etilgan noyob student hisoblar soni.',
    },
    {
      title: 'Faol vaqt (5 daqiqalik heartbeat chegarasi)',
      body: 'Öquvçi oynasi faol bölgan paytda yuboriladigan heartbeat signallari orasidagi farq 5 daqiqadan oşmasa faol vaqt sifatida qöşiladi. Oçiq qoldirilgan nofaol sahifa (idle) öqiş vaqtiga hisoblanmaydi.',
    },
    {
      title: 'Sessiya davomiyligi',
      body: 'Tanlangan davrda boşlangan va active_seconds > 0 bölgan learning_sessions yozuvlarining örtaça davomiyligi. 0 soniyalik texnik sessiyalar örtaça qiymatni buzmasligi uçun çiqarib taşlanadi.',
    },
    {
      title: 'Nofaollik filtrlari (inactive_30d / never)',
      body: 'Oxirgi faollik (last_heartbeat_at va last_sign_in_at ning eng yangisi) 30 kundan oldin bölgan yoki mavjud bölmasa hisob 30 kundan beri nofaol deb belgilandi. Yakunlangan darsi va birorta sessiyasi yöq hisoblar "Hali boşlamagan" toifasiga kiradi.',
    },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Panel title="Vaqt mintaqasi" subtitle="Platformaning yagona kalendar chegarasi">
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-xl border border-hairline bg-canvas p-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
              <Clock aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-sm font-extrabold text-ink">{PLATFORM_TZ}</p>
              <p className="text-xs text-slatefine">UTC+5 · Bugungi sana: {platformDate()}</p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-slatefine">
            Barça kunlik, haftalik va oylik grafiklar, DAU/MAU hamda sana filtrlari server RPC funksiyalarida
            va brauzer formatlaşda bir xil <code className="font-mono text-[11px] text-ink">{PLATFORM_TZ}</code>{' '}
            vaqt mintaqasida hisoblanadi.
          </p>
        </div>
      </Panel>

      <Panel
        title="Şaffof analitika ta’riflari"
        subtitle="Dashboard va Analitika sahifalaridagi har bir raqam qanday hisoblanadi"
        className="lg:col-span-2"
      >
        <dl className="divide-y divide-hairline">
          {definitions.map((item) => (
            <div key={item.title} className="py-3 first:pt-0 last:pb-0">
              <dt className="flex items-center gap-2 text-xs font-bold text-ink">
                <Activity aria-hidden="true" className="size-3.5 shrink-0 text-brand" />
                <span>{item.title}</span>
              </dt>
              <dd className="mt-1 pl-5.5 text-xs leading-relaxed text-slatefine">{item.body}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}
