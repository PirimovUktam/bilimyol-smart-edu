import { AppLogger } from './appLogger';

const PRELOAD_RECOVERY_STORAGE_KEY = 'bilimyol_vite_preload_recovered';
export const PRELOAD_RECOVERY_COOLDOWN_MS = 15_000;

export interface GlobalErrorHandlerOptions {
  reloadPage?: () => void;
  targetWindow?: Window;
  cooldownMs?: number;
}

export function resetToHomeWithoutReload(targetWindow: Window = window): void {
  try {
    targetWindow.history.pushState({}, '', '/');
    targetWindow.dispatchEvent(new PopStateEvent('popstate'));
  } catch {
    targetWindow.location.assign('/');
  }
}

/**
 * Installs window-level crash, unhandled-rejection, and Vite chunk preload-skew
 * handlers (`vite:preloadError`). Reloads at most once per route within a 15s
 * cooldown window so broken chunks never cause an infinite reload loop while
 * subsequent deployments in long-lived study tabs can still recover.
 */
export function installGlobalErrorHandlers(options?: GlobalErrorHandlerOptions): () => void {
  if (typeof window === 'undefined' && !options?.targetWindow) {
    return () => {};
  }
  const win = options?.targetWindow ?? window;
  const reload = options?.reloadPage ?? (() => win.location.reload());
  const cooldownMs = options?.cooldownMs ?? PRELOAD_RECOVERY_COOLDOWN_MS;

  const onPreloadError = (event: Event) => {
    event.preventDefault();
    const routeKey = `${win.location.pathname}${win.location.search}`;
    const now = Date.now();
    let alreadyRecovered = false;
    try {
      const rawStored = win.sessionStorage.getItem(PRELOAD_RECOVERY_STORAGE_KEY);
      if (rawStored) {
        try {
          const parsed: unknown = JSON.parse(rawStored);
          if (
            parsed !== null &&
            typeof parsed === 'object' &&
            (parsed as { routeKey?: unknown }).routeKey === routeKey &&
            typeof (parsed as { timestamp?: unknown }).timestamp === 'number'
          ) {
            const elapsed = now - ((parsed as { timestamp: number }).timestamp);
            alreadyRecovered = elapsed >= 0 && elapsed < cooldownMs;
          }
        } catch {
          alreadyRecovered = rawStored === routeKey;
        }
      }
      if (!alreadyRecovered) {
        win.sessionStorage.setItem(
          PRELOAD_RECOVERY_STORAGE_KEY,
          JSON.stringify({ routeKey, timestamp: now }),
        );
      }
    } catch {
      alreadyRecovered = true;
    }
    AppLogger.error(
      'GlobalErrorBoundary',
      `vite:preloadError intercepted (alreadyRecovered=${String(alreadyRecovered)})`,
      routeKey,
    );
    if (!alreadyRecovered) {
      reload();
    }
  };

  const onWindowError = (event: ErrorEvent) => {
    AppLogger.error('GlobalErrorBoundary', 'Uncaught window error', event.error ?? event.message);
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    AppLogger.error('GlobalErrorBoundary', 'Unhandled promise rejection', event.reason);
  };

  win.addEventListener('vite:preloadError', onPreloadError);
  win.addEventListener('error', onWindowError);
  win.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    win.removeEventListener('vite:preloadError', onPreloadError);
    win.removeEventListener('error', onWindowError);
    win.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}
