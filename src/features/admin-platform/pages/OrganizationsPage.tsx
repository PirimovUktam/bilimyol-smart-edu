import { useId, useState, type FormEvent } from 'react';
import { Archive, Building2, FolderKanban, Pencil, Plus, RotateCcw, Search } from 'lucide-react';
import { adminPlatformService } from '../adminPlatformService';
import {
  ConfirmDialog, Dialog, Field, Notice, PageTitle, Panel, Pill, Segmented, SkeletonRows, StateBlock,
} from '../components/ui';
import { formatNumber } from '../format';
import { adminErrorMessage, ORG_KIND_LABELS } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { Organization, OrganizationInput, OrganizationKind, RecordStatus } from '../types';
import { useAsync, useDebounced } from '../useAsync';
import {
  b2bAccess, cleanOrganization, hasErrors, ORG_KINDS, RECORD_STATUS_LABELS, validateOrganization,
  type FieldErrors,
} from './b2b/b2bModel';

type StatusFilter = RecordStatus | 'all';

interface OrgFormState {
  id?: string;
  name: string;
  kind: OrganizationKind;
  region: string;
  address: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  status: RecordStatus;
}

const EMPTY_FORM: OrgFormState = {
  name: '',
  kind: 'school',
  region: '',
  address: '',
  contact_name: '',
  contact_phone: '',
  contact_email: '',
  status: 'active',
};

function orgToForm(org: Organization): OrgFormState {
  return {
    id: org.id,
    name: org.name,
    kind: org.kind,
    region: org.region ?? '',
    address: org.address ?? '',
    contact_name: org.contact_name ?? '',
    contact_phone: org.contact_phone ?? '',
    contact_email: org.contact_email ?? '',
    status: org.status,
  };
}

export default function OrganizationsPage({ ctx, can, navigate }: AdminPageProps) {
  const access = b2bAccess(ctx, can);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  const debouncedSearch = useDebounced(search, 300);

  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<OrgFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<'name' | 'contact_email'>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<Organization | null>(null);
  const [archiving, setArchiving] = useState(false);

  const searchId = useId();
  const nameId = useId();
  const kindId = useId();
  const regionId = useId();
  const addressId = useId();
  const contactNameId = useId();
  const contactPhoneId = useId();
  const contactEmailId = useId();

  const orgs = useAsync(
    () => adminPlatformService.listOrganizations(debouncedSearch, status === 'all' ? null : status),
    [debouncedSearch, status],
  );

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (org: Organization) => {
    setForm(orgToForm(org));
    setFieldErrors({});
    setFormError(null);
    setDialogOpen(true);
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    const input: OrganizationInput = {
      id: form.id,
      name: form.name,
      kind: form.kind,
      region: form.region,
      address: form.address,
      contact_name: form.contact_name,
      contact_phone: form.contact_phone,
      contact_email: form.contact_email,
      status: form.status,
    };
    const errors = validateOrganization(input);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;

    setSaving(true);
    setFormError(null);
    try {
      await adminPlatformService.saveOrganization(cleanOrganization(input));
      setDialogOpen(false);
      setNotice({
        tone: 'success',
        text: form.id ? 'Taşkilot ma’lumotlari yangilandi.' : 'Yangi taşkilot yaratildi.',
      });
      orgs.reload();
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
      await adminPlatformService.saveOrganization(
        cleanOrganization({
          id: archiveTarget.id,
          name: archiveTarget.name,
          kind: archiveTarget.kind,
          region: archiveTarget.region,
          address: archiveTarget.address,
          contact_name: archiveTarget.contact_name,
          contact_phone: archiveTarget.contact_phone,
          contact_email: archiveTarget.contact_email,
          status: nextStatus,
        }),
      );
      setNotice({
        tone: 'success',
        text: nextStatus === 'archived'
          ? `«${archiveTarget.name}» arxivga ötkazildi.`
          : `«${archiveTarget.name}» qayta faollaştirildi.`,
      });
      setArchiveTarget(null);
      orgs.reload();
    } catch (err) {
      setNotice({ tone: 'error', text: adminErrorMessage(err) });
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  const rows = orgs.data ?? [];

  return (
    <div className="space-y-5">
      <PageTitle
        title="Taşkilotlar (B2B)"
        description="Maktablar, öquv markazlari, OTM va korporativ hamkorlarni boşqariş."
        actions={access.canManageOrgs ? (
          <button type="button" className="admin-btn admin-btn-primary" onClick={openCreate}>
            <Plus aria-hidden="true" className="size-4" /> Yangi taşkilot
          </button>
        ) : undefined}
      />

      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      {!access.canManageOrgs && (
        <Notice tone="info">
          Sizda taşkilotlarni faqat köriş huquqi bor. Yaratiş yoki taxrirlaş uçun Admin ruxsati kerak.
        </Notice>
      )}

      <Panel
        title="Taşkilotlar röyxati"
        subtitle={orgs.loading ? 'Yuklanmoqda…' : `${formatNumber(rows.length)} ta taşkilot`}
        action={(
          <Segmented<StatusFilter>
            label="Taşkilot holati filtri"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'active', label: RECORD_STATUS_LABELS.active },
              { value: 'archived', label: RECORD_STATUS_LABELS.archived },
              { value: 'all', label: 'Barçasi' },
            ]}
          />
        )}
      >
        <div className="mb-4 max-w-md">
          <label htmlFor={searchId} className="sr-only">Taşkilot nomi yoki hududi böyiça qidiriş</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom yoki hudud böyiça qidiriş…"
              className="admin-input pl-9"
            />
          </div>
        </div>

        {orgs.loading ? (
          <SkeletonRows rows={5} />
        ) : orgs.error ? (
          <StateBlock
            kind="error"
            title="Taşkilotlarni yuklab bölmadi"
            description={adminErrorMessage(orgs.error)}
            onRetry={orgs.reload}
          />
        ) : rows.length === 0 ? (
          <StateBlock
            kind="empty"
            title="Taşkilot topilmadi"
            description={search.trim()
              ? 'Qidiruv sörövini özgartirib köring yoki holat filtrini tekşiring.'
              : 'Hozirça bu holatda taşkilot yöq.'}
          />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table-responsive">
              <thead>
                <tr>
                  <th>Taşkilot</th>
                  <th>Hudud</th>
                  <th>Aloqa</th>
                  <th className="num">Guruhlar</th>
                  <th className="num">Öquvçilar</th>
                  <th className="num">Ustozlar</th>
                  <th>Holat</th>
                  <th className="num">Amallar</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((org) => (
                  <tr key={org.id}>
                    <td data-primary="">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                          <Building2 aria-hidden="true" className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{org.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slatefine">
                            <Pill tone="brand">{ORG_KIND_LABELS[org.kind]}</Pill>
                            {org.address && <span className="truncate">{org.address}</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td data-label="Hudud" className="text-slatefine">{org.region || '—'}</td>
                    <td data-label="Aloqa">
                      {org.contact_name || org.contact_phone || org.contact_email ? (
                        <div className="space-y-0.5 text-xs">
                          {org.contact_name && <p className="font-semibold text-ink">{org.contact_name}</p>}
                          {org.contact_phone && <p className="text-slatefine tabular-nums">{org.contact_phone}</p>}
                          {org.contact_email && <p className="text-slatefine">{org.contact_email}</p>}
                        </div>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </td>
                    <td data-label="Guruhlar" className="num font-semibold text-ink">{formatNumber(org.groups)}</td>
                    <td data-label="Öquvçilar" className="num font-semibold text-ink">{formatNumber(org.students)}</td>
                    <td data-label="Ustozlar" className="num font-semibold text-ink">{formatNumber(org.teachers)}</td>
                    <td data-label="Holat">
                      <Pill tone={org.status === 'active' ? 'green' : 'slate'} dot>
                        {RECORD_STATUS_LABELS[org.status]}
                      </Pill>
                    </td>
                    <td data-label="Amallar">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          className="admin-btn admin-btn-outline admin-btn-sm"
                          onClick={() => navigate('groups', { org: org.id })}
                        >
                          <FolderKanban aria-hidden="true" className="size-3.5" /> Guruhlarni köriş
                        </button>
                        {access.canManageOrgs && (
                          <>
                            <button
                              type="button"
                              className="admin-icon-btn"
                              aria-label={`${org.name} — taxrirlaş`}
                              title="Taxrirlaş"
                              onClick={() => openEdit(org)}
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              className="admin-icon-btn"
                              aria-label={org.status === 'active' ? `${org.name} — arxivlaş` : `${org.name} — tiklaş`}
                              title={org.status === 'active' ? 'Arxivlaş' : 'Qayta faollaştiriş'}
                              onClick={() => setArchiveTarget(org)}
                            >
                              {org.status === 'active' ? <Archive className="size-4" /> : <RotateCcw className="size-4" />}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        open={dialogOpen}
        onClose={saving ? () => undefined : () => setDialogOpen(false)}
        title={form.id ? 'Taşkilotni taxrirlaş' : 'Yangi taşkilot qöşiş'}
        footer={(
          <>
            <button type="button" className="admin-btn admin-btn-outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Bekor qiliş
            </button>
            <button type="submit" form="org-form" className="admin-btn admin-btn-primary" disabled={saving}>
              {saving ? 'Saqlanmoqda…' : 'Saqlaş'}
            </button>
          </>
        )}
      >
        <form id="org-form" onSubmit={submitForm} className="space-y-4">
          {formError && <Notice tone="error">{formError}</Notice>}
          <Field label="Taşkilot nomi" htmlFor={nameId} error={fieldErrors.name}>
            <input
              id={nameId}
              className="admin-input"
              aria-invalid={Boolean(fieldErrors.name)}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Masalan: 15-sonli ixtisoslaştirilgan maktab"
              maxLength={120}
              required
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Taşkilot turi" htmlFor={kindId}>
              <select
                id={kindId}
                className="admin-select"
                value={form.kind}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as OrganizationKind }))}
              >
                {ORG_KINDS.map((k) => (
                  <option key={k} value={k}>{ORG_KIND_LABELS[k]}</option>
                ))}
              </select>
            </Field>
            <Field label="Hudud" htmlFor={regionId}>
              <input
                id={regionId}
                className="admin-input"
                value={form.region}
                onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                placeholder="Masalan: Toşkent şahri"
              />
            </Field>
          </div>
          <Field label="Manzil" htmlFor={addressId}>
            <input
              id={addressId}
              className="admin-input"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="Tuman, köça, uy raqami"
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Mas’ul şaxs" htmlFor={contactNameId}>
              <input
                id={contactNameId}
                className="admin-input"
                value={form.contact_name}
                onChange={(e) => setForm((f) => ({ ...f, contact_name: e.target.value }))}
                placeholder="Ism familiya"
              />
            </Field>
            <Field label="Telefon raqami" htmlFor={contactPhoneId}>
              <input
                id={contactPhoneId}
                className="admin-input"
                value={form.contact_phone}
                onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))}
                placeholder="+998 90 123 45 67"
              />
            </Field>
          </div>
          <Field label="Email" htmlFor={contactEmailId} error={fieldErrors.contact_email}>
            <input
              id={contactEmailId}
              type="email"
              className="admin-input"
              aria-invalid={Boolean(fieldErrors.contact_email)}
              value={form.contact_email}
              onChange={(e) => setForm((f) => ({ ...f, contact_email: e.target.value }))}
              placeholder="info@maktab.uz"
            />
          </Field>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.status === 'active' ? 'Taşkilotni arxivlaş' : 'Taşkilotni tiklaş'}
        description={archiveTarget?.status === 'active'
          ? `«${archiveTarget.name}» arxivga ötkaziladi. Mavjud guruhlar saqlanib qoladi, lekin yangi guruhlarga bu taşkilotni biriktirib bölmaydi.`
          : `«${archiveTarget?.name ?? ''}» yana faol taşkilotlar röyxatiga qaytariladi.`}
        confirmLabel={archiveTarget?.status === 'active' ? 'Arxivlaş' : 'Tiklaş'}
        danger={archiveTarget?.status === 'active'}
        busy={archiving}
        onConfirm={confirmArchiveToggle}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}
