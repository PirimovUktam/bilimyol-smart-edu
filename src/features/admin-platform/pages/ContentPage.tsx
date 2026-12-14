import { AdminDashboardView } from '@/features/admin/AdminDashboardView';
import type { AdminPageProps } from '../pageProps';

// The existing, tested CMS keeps owning content CRUD; the platform shell only
// routes to the right tab. Deletes still go through its confirmation flow and
// every write is recorded by the content audit trigger.

export function CoursesPage(_props: AdminPageProps) {
  return <AdminDashboardView key="courses" initialTab="courses" embedded />;
}

export function LessonsPage(_props: AdminPageProps) {
  return <AdminDashboardView key="lessons" initialTab="lessons" embedded />;
}

export function TestsPage(_props: AdminPageProps) {
  return <AdminDashboardView key="questions" initialTab="questions" embedded />;
}

export function ContentOverviewPage(_props: AdminPageProps) {
  return <AdminDashboardView key="skills" initialTab="skills" embedded />;
}
