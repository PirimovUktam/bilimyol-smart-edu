import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import type { AppView } from '@/app/router/AppRouter';
import { RouteErrorBoundary } from '@/presentation/components/RouteErrorBoundary';
import { adminPlatformService } from './adminPlatformService';
import { AdminShell } from './AdminShell';
import { StateBlock } from './components/ui';
import { adminErrorMessage } from './i18n';
import { canOpen, findItem, homeSection, readSection, type AdminSection } from './navigation';
import type { AdminPageProps } from './pageProps';
import type { AdminPermission } from './types';
import { useAsync } from './useAsync';
import './admin.css';

const pages: Record<AdminSection, ComponentType<AdminPageProps>> = {
  dashboard: lazy(() => import('./pages/DashboardPage')),
  users: lazy(() => import('./pages/UsersPage')),
  groups: lazy(() => import('./pages/GroupsPage')),
  teachers: lazy(() => import('./pages/TeachersPage')),
  organizations: lazy(() => import('./pages/OrganizationsPage')),
  courses: lazy(() => import('./pages/ContentPage').then((m) => ({ default: m.CoursesPage }))),
  lessons: lazy(() => import('./pages/ContentPage').then((m) => ({ default: m.LessonsPage }))),
  tests: lazy(() => import('./pages/ContentPage').then((m) => ({ default: m.TestsPage }))),
  content: lazy(() => import('./pages/ContentPage').then((m) => ({ default: m.ContentOverviewPage }))),
  assignments: lazy(() => import('./pages/AssignmentsPage')),
  ai: lazy(() => import('./pages/AiTutorPage')),
  analytics: lazy(() => import('./pages/AnalyticsPage')),
  notifications: lazy(() => import('./pages/NotificationsPage')),
  support: lazy(() => import('./pages/SupportPage')),
  finance: lazy(() => import('./pages/FinancePage')),
  settings: lazy(() => import('./pages/SettingsPage')),
};

const SUBTITLES: Record<AdminSection, string> = {
  dashboard: 'Platformaning umumiy holati: faollik, foydalaniş vaqti va asosiy körsatkiçlar',
  users: 'Öquvçilar, ustozlar va xodimlar: qidiruv, filtr, profil va huquqlar',
  groups: 'Sinf va guruhlar, ularning öquvçilari, ustozlari va faolligi',
  teachers: 'Ustozlar, ularga biriktirilgan guruhlar va maxsus huquqlar',
  organizations: 'Maktablar, öquv markazlari va boşqa B2B hamkorlar',
  courses: 'Fanlar katalogi: yaratiş, taxrirlaş va körinişni boşqariş',
  lessons: 'Darslar: naşr qiliş, arxivlaş va mazmunni taxrirlaş',
  tests: 'Test savollari banki va diagnostika savollari',
  content: 'Könikmalar va kontent tuzilmasi',
  assignments: 'Guruhlarga berilgan topşiriqlar va bajariliş holati',
  ai: 'Yölçi AI ustozidan foydalaniş statistikasi',
  analytics: 'Davr böyiça öşiş, faollik va fanlar kesimidagi çuqur tahlil',
  notifications: 'Foydalanuvçilarga xabar yuboriş va yuborilganlar tarixi',
  support: 'Foydalanuvçi murojaatlari, texnik savollar va javoblar markazi',
  finance: 'Obunalar va tölovlar',
  settings: 'Rollar, ruxsatlar, username siyosati va audit jurnali',
};

export interface AdminPlatformViewProps {
  onNavigateApp?: (view: AppView) => void;
}

export function AdminPlatformView({ onNavigateApp }: AdminPlatformViewProps) {
  const { profile, signOut } = useAuth();
  const context = useAsync(() => adminPlatformService.sessionContext(), [profile?.id]);
  const [section, setSection] = useState<AdminSection | null>(() => readSection());
  const [params, setParams] = useState(() => new URLSearchParams(window.location.search));

  useEffect(() => {
    const restore = () => {
      setSection(readSection());
      setParams(new URLSearchParams(window.location.search));
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  const navigate = useCallback((next: AdminSection, extra?: Record<string, string>, replace = false) => {
    const query = new URLSearchParams({ view: 'admin', section: next, ...(extra ?? {}) });
    const url = `/?${query}`;
    if (url !== window.location.pathname + window.location.search) {
      window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
    }
    setSection(next);
    setParams(query);
    window.scrollTo({ top: 0 });
  }, []);

  const ctx = context.data;
  const can = useCallback((p: AdminPermission) => Boolean(ctx?.permissions.includes(p)), [ctx]);
  const item = section ? findItem(section) : undefined;
  const allowed = Boolean(ctx && item && canOpen(item, ctx));
  const home = useMemo(() => (ctx ? homeSection(ctx) : null), [ctx]);

  useEffect(() => {
    if (ctx && !allowed && home) navigate(home, undefined, true);
  }, [ctx, allowed, home, navigate]);

  const userName = profile ? [profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.username || 'Admin' : 'Admin';

  if (context.loading && !ctx) {
    return <div className="admin-root grid place-items-center p-6"><StateBlock kind="loading" title="Admin panel yuklanmoqda…" /></div>;
  }
  if (context.error || !ctx || !home) {
    const message = context.error ? adminErrorMessage(context.error) : 'Bu hisobda admin paneliga kiriş huquqi yöq.';
    return (
      <div className="admin-root grid place-items-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-hairline bg-paper p-6 text-center shadow-sm">
          <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-rose-500/10 text-rose-600"><ShieldAlert className="size-6" /></span>
          <p className="text-base font-bold text-ink">Kiriş çeklangan</p>
          <p className="mt-1 text-sm text-slatefine">{message}</p>
          <div className="mt-5 flex justify-center gap-2">
            {context.error ? <button type="button" className="admin-btn admin-btn-outline" onClick={context.reload}>Qayta uriniş</button> : null}
            <button type="button" className="admin-btn admin-btn-primary" onClick={() => onNavigateApp?.('dashboard')}>Boş sahifa</button>
          </div>
        </div>
      </div>
    );
  }

  const active = allowed && section ? section : home;
  const Page = pages[active];
  const activeItem = findItem(active);
  const title = ctx.role === 'teacher' && active === 'groups' ? 'Mening guruhlarim' : activeItem?.label ?? 'Admin panel';

  return (
    <AdminShell
      ctx={ctx}
      section={active}
      title={title}
      subtitle={SUBTITLES[active]}
      userName={userName}
      avatarUrl={profile?.avatarUrl}
      onNavigate={navigate}
      onOpenProfile={() => onNavigateApp?.('profile')}
      onOpenLearnerApp={
        ctx.role === 'teacher'
          ? () => onNavigateApp?.('dashboard')
          : ctx.role === 'admin' || ctx.role === 'super_admin'
          ? () => onNavigateApp?.('course-selection')
          : undefined
      }
      onSignOut={() => { void signOut(); }}
    >
      <RouteErrorBoundary key={active}>
        <Suspense fallback={<StateBlock kind="loading" title="Yuklanmoqda…" />}>
          <div className="admin-fade-up">
            <Page ctx={ctx} can={can} navigate={navigate} params={params} />
          </div>
        </Suspense>
      </RouteErrorBoundary>
    </AdminShell>
  );
}

export default AdminPlatformView;
