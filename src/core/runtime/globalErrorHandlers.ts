const PRELOAD_RECOVERY_STORAGE_KEY = 'bilimyol_vite_preload_recovered';

export interface GlobalErrorHandlerOptions {
  reloadPage?: () => void;
  targetWindow?: Window;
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
 * handlers (`vite:preloadError`). Reloads at most once per pathname in a tab
 * session so deployment skew never causes an infinite reload loop.
 */
export function installGlobalErrorHandlers(options?: GlobalErrorHandlerOptions): () => void {
  if (typeof window === 'undefined' && !options?.targetWindow) {
    return () => {};
  }
  const win = options?.targetWindow ?? window;
  const reload = options?.reloadPage ?? (() => win.location.reload());

  const onPreloadError = (event: Event) => {
    event.preventDefault();
    const routeKey = `${win.location.pathname}${win.location.search}`;
    let alreadyRecovered = false;
    try {
      alreadyRecovered = win.sessionStorage.getItem(PRELOAD_RECOVERY_STORAGE_KEY) === routeKey;
      if (!alreadyRecovered) {
        win.sessionStorage.setItem(PRELOAD_RECOVERY_STORAGE_KEY, routeKey);
      }
    } catch {
      alreadyRecovered = true;
    }
    console.error('[GlobalErrorBoundary] vite:preloadError intercepted', {
      routeKey,
      alreadyRecovered,
    });
    if (!alreadyRecovered) {
      reload();
    }
  };

  const onWindowError = (event: ErrorEvent) => {
    console.error('[GlobalErrorBoundary] Uncaught window error:', event.message);
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    console.error('[GlobalErrorBoundary] Unhandled promise rejection:', event.reason);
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
