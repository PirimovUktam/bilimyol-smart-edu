import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronDown, LogOut, Menu, Search, UserRound, ArrowLeftRight, X } from 'lucide-react';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { cn } from './cn';
import { UserAvatar } from './components/ui';
import { ROLE_LABELS } from './i18n';
import { visibleGroups, type AdminSection } from './navigation';
import type { AdminSessionContext } from './types';

interface AdminShellProps {
  ctx: AdminSessionContext;
  section: AdminSection;
  title: string;
  subtitle?: string;
  userName: string;
  avatarUrl?: string | null;
  onNavigate: (section: AdminSection, params?: Record<string, string>) => void;
  onOpenProfile: () => void;
  onOpenLearnerApp?: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function AdminShell(props: AdminShellProps) {
  const { ctx, section, title, subtitle, userName, avatarUrl, onNavigate, onOpenProfile, onOpenLearnerApp, onSignOut, children } = props;
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const groups = visibleGroups(ctx);
  const canSearchUsers = ctx.permissions.includes('users.view');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => { setOpen(false); }, [section]);

  const go = (id: AdminSection) => { onNavigate(id); setOpen(false); };
  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    onNavigate(canSearchUsers ? 'users' : 'groups', { q });
  };

  return (
    <div className="admin-root">
      {open && <button type="button" aria-label="Menyuni yopiş" className="fixed inset-0 z-50 bg-slate-950/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className="admin-sidebar" data-open={open} aria-label="Admin navigatsiyasi">
        <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-3.5">
          <button type="button" onClick={() => go(groups[0]?.items[0]?.id ?? 'dashboard')} className="flex min-w-0 flex-col items-start gap-1" aria-label="Admin boş sahifasi">
            <BilimYolLogo variant="auto" size="sm" showSubtitle={false} />
            <span className="ml-11 rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-brand">
              {ctx.role === 'teacher' ? 'Ustoz paneli' : 'Admin panel'}
            </span>
          </button>
          <button type="button" className="admin-icon-btn shrink-0 lg:hidden" aria-label="Menyuni yopiş" onClick={() => setOpen(false)}><X className="size-4" /></button>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" aria-label="Bölimlar">
          {groups.map((group) => {
            const isCollapsed = group.collapsible && collapsed[group.id] && !group.items.some((i) => i.id === section);
            return (
              <div key={group.id} className="mt-3">
                {group.collapsible ? (
                  <button type="button" aria-expanded={!isCollapsed}
                    onClick={() => setCollapsed((c) => ({ ...c, [group.id]: !c[group.id] }))}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-faint hover:text-ink">
                    {group.label}
                    <ChevronDown aria-hidden="true" className={cn('size-3.5 transition-transform', isCollapsed && '-rotate-90')} />
                  </button>
                ) : (
                  <p className="px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-faint">{group.label}</p>
                )}
                {!isCollapsed && (
                  <ul className="mt-0.5 space-y-0.5">
                    {group.items.map(({ id, label, icon: Icon }) => (
                      <li key={id}>
                        <button type="button" className="admin-nav-item" aria-current={section === id ? 'page' : undefined} onClick={() => go(id)}>
                          <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                          <span className="truncate">{ctx.role === 'teacher' && id === 'groups' ? 'Mening guruhlarim' : label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-hairline p-3">
          {onOpenLearnerApp && (
            <button type="button" className="admin-nav-item" onClick={onOpenLearnerApp}>
              <ArrowLeftRight aria-hidden="true" className="size-[18px]" />{' '}
              {ctx.role === 'admin' || ctx.role === 'super_admin'
                ? 'Kurslar va darslar'
                : 'Öquvçi interfeysi'}
            </button>
          )}
          <button type="button" className="admin-nav-item" onClick={onOpenProfile}>
            <UserRound aria-hidden="true" className="size-[18px]" /> Profil
          </button>
          <button type="button" className="admin-nav-item text-rose-600" onClick={onSignOut}>
            <LogOut aria-hidden="true" className="size-[18px]" /> Çiqiş
          </button>
        </div>
      </aside>

      <div className="admin-main min-w-0">
        <header className="sticky top-14 z-30 border-b border-hairline bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/75">
          <div className="flex min-h-16 items-center gap-3 px-4 sm:px-6">
            <button type="button" className="admin-icon-btn lg:hidden" aria-label="Menyuni oçiş" aria-expanded={open} onClick={() => setOpen(true)}>
              <Menu className="size-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-extrabold text-ink sm:text-base">{title}</p>
              {subtitle && <p className="hidden truncate text-xs text-slatefine sm:block">{subtitle}</p>}
            </div>
            <form role="search" onSubmit={submitSearch} className="relative hidden w-full max-w-sm md:block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder={canSearchUsers ? 'Foydalanuvçi, username yoki email…' : 'Guruh qidiriş…'}
                aria-label="Global qidiruv" className="admin-input pl-9 pr-16" />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-hairline bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-faint">Ctrl K</kbd>
            </form>
            <div className="flex items-center gap-2.5 pl-1">
              <UserAvatar name={userName} url={avatarUrl} />
              <div className="hidden min-w-0 leading-tight sm:block">
                <p className="max-w-36 truncate text-sm font-bold text-ink">{userName}</p>
                <p className="text-[11px] font-semibold text-slatefine">{ctx.role ? ROLE_LABELS[ctx.role] : '—'}</p>
              </div>
            </div>
          </div>
          <form role="search" onSubmit={submitSearch} className="relative px-4 pb-3 md:hidden">
            <Search aria-hidden="true" className="pointer-events-none absolute left-7 top-[1.15rem] size-4 -translate-y-1/2 text-faint" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Qidiriş…" aria-label="Global qidiruv" className="admin-input pl-9" />
          </form>
        </header>
        <div id="admin-content" className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">{children}</div>
      </div>
    </div>
  );
}
