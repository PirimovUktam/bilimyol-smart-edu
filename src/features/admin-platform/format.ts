// Formatting helpers for the admin platform. All calendar math uses the
// platform day boundary (Asia/Tashkent), matching the database RPCs.

export const PLATFORM_TZ = 'Asia/Tashkent';

const numberFormat = new Intl.NumberFormat('uz-UZ');

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return numberFormat.format(value).replace(/,/g, ' ');
}

/** `3725` → `1 soat 2 daq`; short form for KPI tiles. */
export function formatDuration(seconds: number | null | undefined, opts: { long?: boolean } = {}): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} son`;
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return `${minutes} daq`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours >= 100 && !opts.long) return `${formatNumber(hours)} soat`;
  return rest ? `${formatNumber(hours)} soat ${rest} daq` : `${formatNumber(hours)} soat`;
}

/** Percentage change; `null` when there is no baseline to compare against. */
export function percentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** YYYY-MM-DD of "today" in the platform timezone (or of `date`). */
export function platformDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PLATFORM_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

/** `2026-12-15` → `15-dek` (or with year). */
export function formatDay(isoDate: string | null | undefined, withYear = false): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '—';
  return withYear ? `${d}-${MONTHS[m - 1]}, ${y}` : `${d}-${MONTHS[m - 1]}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const day = platformDate(date);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: PLATFORM_TZ, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
  return `${formatDay(day, true)} ${time}`;
}

/** Human relative time: `hozirgina`, `5 daqiqa oldin`, `3 kun oldin`. */
export function formatRelative(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return 'Hali faol emas';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const diff = Math.max(0, Math.round((now.getTime() - t) / 1000));
  if (diff < 60) return 'hozirgina';
  const min = Math.floor(diff / 60);
  if (min < 60) return `${min} daqiqa oldin`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} soat oldin`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} kun oldin`;
  return formatDay(platformDate(new Date(t)), true);
}

export function displayName(user: { display_name?: string | null; first_name?: string | null; last_name?: string | null; name?: string | null; username?: string | null }): string {
  const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  return (user.display_name || full || user.name || (user.username ? `@${user.username}` : '') || '—').trim();
}

export function initials(name: string): string {
  const parts = name.replace(/^@/, '').split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '');
  return letters.join('') || '?';
}

/** CSV cell guard against spreadsheet formula injection. */
export function safeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}
