import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowDownRight, ArrowUpRight, Inbox, LoaderCircle, Minus, RefreshCw, X } from 'lucide-react';
import { cn } from '../cn';
import { initials } from '../format';
import { Sparkline } from './charts';

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

export function Panel({ title, subtitle, action, children, className, bodyClassName }: {
  title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode;
  className?: string; bodyClassName?: string;
}) {
  return (
    <section className={cn('admin-panel min-w-0 rounded-2xl border border-hairline bg-paper shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.08)]', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-bold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-slatefine">{subtitle}</p>}
          </div>
          {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={cn('px-5 pb-5 pt-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageTitle({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slatefine">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI
// ---------------------------------------------------------------------------

export function TrendBadge({ change, invert = false, suffix = '%' }: { change: number | null; invert?: boolean; suffix?: string }) {
  if (change === null) {
    return <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-slatefine" title="Taqqoslaş uçun oldingi davr ma’lumoti yöq">yangi</span>;
  }
  const up = change > 0;
  const flat = change === 0;
  const good = flat ? null : invert ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-bold',
      good === null ? 'text-slatefine' : good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>
      <Icon aria-hidden="true" className="size-3.5" />
      {up ? '+' : ''}{change}{suffix}
    </span>
  );
}

export function KpiCard({ label, value, icon, change, changeLabel, spark, tone = 'brand', hint }: {
  label: string; value: ReactNode; icon: ReactNode; change?: number | null; changeLabel?: string;
  spark?: number[]; tone?: 'brand' | 'emerald' | 'sky' | 'amber' | 'rose' | 'violet'; hint?: string;
}) {
  const tones: Record<string, string> = {
    brand: 'bg-brand/10 text-brand', emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    sky: 'bg-sky-500/10 text-sky-600 dark:text-sky-400', amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400', violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  };
  const sparkColor: Record<string, string> = {
    brand: 'var(--color-brand)', emerald: '#10b981', sky: '#0ea5e9', amber: '#f59e0b', rose: '#f43f5e', violet: '#8b5cf6',
  };
  return (
    <article className="admin-kpi group flex min-w-0 flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0" title={hint}>
      <div className="flex items-center gap-2.5">
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', tones[tone])}>{icon}</span>
        <p className="min-w-0 text-xs font-semibold leading-tight text-slatefine">{label}</p>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-2xl font-extrabold tracking-tight text-ink tabular-nums">{value}</p>
          {change !== undefined && (
            <p className="mt-1 flex flex-wrap items-center gap-1">
              <TrendBadge change={change} />
              {changeLabel && <span className="text-[11px] text-faint">{changeLabel}</span>}
            </p>
          )}
        </div>
        {spark && spark.length > 1 && <Sparkline values={spark} color={sparkColor[tone]} className="h-9 w-20 shrink-0" />}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------

export function StateBlock({ kind, title, description, onRetry, compact }: {
  kind: 'loading' | 'empty' | 'error'; title: string; description?: string; onRetry?: () => void; compact?: boolean;
}) {
  const Icon = kind === 'loading' ? LoaderCircle : kind === 'error' ? AlertCircle : Inbox;
  return (
    <div role={kind === 'error' ? 'alert' : 'status'}
      className={cn('flex flex-col items-center justify-center text-center', compact ? 'py-6' : 'py-12')}>
      <span className={cn('mb-3 grid size-11 place-items-center rounded-2xl',
        kind === 'error' ? 'bg-rose-500/10 text-rose-600' : 'bg-brand/10 text-brand')}>
        <Icon aria-hidden="true" className={cn('size-5', kind === 'loading' && 'animate-spin motion-reduce:animate-none')} />
      </span>
      <p className="text-sm font-bold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-slatefine">{description}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="admin-btn admin-btn-outline mt-4">
          <RefreshCw aria-hidden="true" className="size-4" /> Qayta yuklaş
        </button>
      )}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-xl bg-sand motion-reduce:animate-none" />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small atoms
// ---------------------------------------------------------------------------

export function UserAvatar({ name, url, size = 'md' }: { name: string; url?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const dims = size === 'sm' ? 'size-7 text-[10px]' : size === 'lg' ? 'size-14 text-base' : 'size-9 text-xs';
  if (url) {
    return <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" className={cn(dims, 'shrink-0 rounded-full object-cover ring-1 ring-hairline')} />;
  }
  return (
    <span aria-hidden="true" className={cn(dims, 'grid shrink-0 place-items-center rounded-full bg-brand/12 font-bold text-brand ring-1 ring-brand/15')}>
      {initials(name)}
    </span>
  );
}

const pillTones = {
  green: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  red: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  brand: 'bg-brand/10 text-brand',
  slate: 'bg-sand text-slatefine',
  sky: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
} as const;

export function Pill({ tone = 'slate', children, dot }: { tone?: keyof typeof pillTones; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold', pillTones[tone])}>
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-hairline bg-canvas p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn('min-h-8 rounded-[10px] px-3 text-xs font-bold transition-colors',
            value === o.value ? 'bg-paper text-brand shadow-sm ring-1 ring-hairline' : 'text-slatefine hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ total, limit, offset, onChange }: { total: number; limit: number; offset: number; onChange: (offset: number) => void }) {
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.max(1, Math.ceil(total / limit));
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(total, offset + limit);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-slatefine">
      <span className="tabular-nums">{from}–{to} / {total}</span>
      <div className="flex items-center gap-1.5">
        <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" disabled={page <= 1} onClick={() => onChange(Math.max(0, offset - limit))}>Oldingi</button>
        <span className="px-1 font-semibold tabular-nums text-ink">{page} / {pages}</span>
        <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" disabled={page >= pages} onClick={() => onChange(offset + limit)}>Keyingi</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
}

export function Drawer({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEscape(open, onClose);
  useEffect(() => { if (open) panel.current?.focus(); }, [open]);
  if (!open) return null;
  const content = (
    <div className="fixed inset-0 z-[70] flex justify-end">
      <button type="button" aria-label="Yopiş" className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
        className={cn('admin-drawer relative flex h-full w-full flex-col border-l border-hairline bg-paper shadow-2xl outline-none',
          wide ? 'max-w-3xl' : 'max-w-xl')}>
        <header className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-4">
          <h2 id={id} className="min-w-0 truncate text-base font-bold text-ink">{title}</h2>
          <button type="button" onClick={onClose} className="admin-icon-btn" aria-label="Yopiş"><X className="size-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-hairline px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function Dialog({ open, onClose, title, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg';
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEscape(open, onClose);
  useEffect(() => { if (open) panel.current?.focus(); }, [open]);
  if (!open) return null;
  const content = (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button type="button" aria-label="Yopiş" className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
        className={cn('relative flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-hairline bg-paper shadow-2xl outline-none sm:rounded-2xl',
          size === 'sm' ? 'sm:max-w-md' : size === 'lg' ? 'sm:max-w-3xl' : 'sm:max-w-xl')}>
        <header className="flex items-center justify-between gap-3 px-5 pt-4">
          <h2 id={id} className="text-base font-bold text-ink">{title}</h2>
          <button type="button" onClick={onClose} className="admin-icon-btn" aria-label="Yopiş"><X className="size-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-hairline px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

/** Confirmation for dangerous actions. `confirmText` forces typing a word. */
export function ConfirmDialog({ open, title, description, confirmLabel, danger, busy, confirmText, onConfirm, onClose, children }: {
  open: boolean; title: string; description?: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean;
  confirmText?: string; onConfirm: () => void; onClose: () => void; children?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const typedId = useId();
  return (
    <Dialog open={open} onClose={busy ? () => undefined : onClose} title={title} size="sm"
      footer={<>
        <button type="button" className="admin-btn admin-btn-outline" onClick={onClose} disabled={busy}>Bekor qiliş</button>
        <button type="button" className={cn('admin-btn', danger ? 'admin-btn-danger' : 'admin-btn-primary')} disabled={busy}
          onClick={() => {
            if (confirmText && input.current?.value.trim() !== confirmText) { input.current?.focus(); return; }
            onConfirm();
          }}>
          {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />} {confirmLabel}
        </button>
      </>}>
      {description && <div className="text-sm text-slatefine">{description}</div>}
      {children}
      {confirmText && (
        <label htmlFor={typedId} className="mt-4 block text-xs font-semibold text-slatefine">
          Tasdiqlaş uçun <span className="font-mono font-bold text-ink">{confirmText}</span> deb yozing
          <input id={typedId} ref={input} className="admin-input mt-1.5" autoComplete="off" />
        </label>
      )}
    </Dialog>
  );
}

export function Notice({ tone, children, onClose }: { tone: 'success' | 'error' | 'info'; children: ReactNode; onClose?: () => void }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm',
        tone === 'success' && 'border-emerald-500/30 bg-emerald-500/8 text-emerald-800 dark:text-emerald-200',
        tone === 'error' && 'border-rose-500/30 bg-rose-500/8 text-rose-800 dark:text-rose-200',
        tone === 'info' && 'border-brand/25 bg-brand/6 text-ink')}>
      <span className="min-w-0 flex-1">{children}</span>
      {onClose && <button type="button" onClick={onClose} aria-label="Yopiş" className="opacity-70 hover:opacity-100"><X className="size-4" /></button>}
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor }: {
  label: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor: string;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-xs font-bold text-ink">{label}</label>
      <div className="mt-1.5">{children}</div>
      {error ? <p className="mt-1 text-xs font-semibold text-rose-600">{error}</p>
        : hint ? <p className="mt-1 text-xs text-slatefine">{hint}</p> : null}
    </div>
  );
}
