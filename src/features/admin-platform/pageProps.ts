import type { AdminSection } from './navigation';
import type { AdminPermission, AdminSessionContext } from './types';

export interface AdminPageProps {
  ctx: AdminSessionContext;
  can: (permission: AdminPermission) => boolean;
  /** Navigate inside the admin platform; params become URL query params. */
  navigate: (section: AdminSection, params?: Record<string, string>) => void;
  /** Current URL query params (e.g. `q`, `user`, `group`). */
  params: URLSearchParams;
}
