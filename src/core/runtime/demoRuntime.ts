import { configureLearningRuntime } from '@/domain/personalization/learningRuntime';

declare const __BILIMYOL_VERCEL_ENV__: string | undefined;

export interface WebDemoEnvInput {
  prod?: boolean | string;
  dev?: boolean | string;
  mode?: string;
  appEnv?: string;
  vercelEnv?: string;
}

const NON_PRODUCTION_APP_ENVS = new Set(['development', 'preview', 'test', 'e2e']);
const NON_PRODUCTION_VERCEL_ENVS = new Set(['development', 'preview']);
const NON_PRODUCTION_BUILD_MODES = new Set([
  'development',
  'preview',
  'e2e-offline',
  'e2e-english-starter',
]);

function normalizeEnvToken(raw?: string): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function toBoolFlag(raw?: boolean | string): boolean {
  return raw === true || (typeof raw === 'string' && raw.trim().toLowerCase() === 'true');
}

/**
 * Pure policy check for whether the Web Demo flow is permitted in the active
 * environment. Fails closed in production builds unless an explicit
 * non-production preview/development/E2E environment is active, and explicit
 * production flags always take precedence.
 */
export function resolveWebDemoModeAllowed(env: WebDemoEnvInput): boolean {
  const appEnv = normalizeEnvToken(env.appEnv);
  const vercelEnv = normalizeEnvToken(env.vercelEnv);
  const mode = normalizeEnvToken(env.mode);

  // Explicit production signals always win — fail closed unconditionally.
  if (appEnv === 'production' || vercelEnv === 'production') {
    return false;
  }

  // Explicit Preview / local development / E2E environment tags.
  if (NON_PRODUCTION_APP_ENVS.has(appEnv) || NON_PRODUCTION_VERCEL_ENVS.has(vercelEnv)) {
    return true;
  }

  const isProdBuild = toBoolFlag(env.prod);
  if (isProdBuild) {
    return NON_PRODUCTION_BUILD_MODES.has(mode);
  }

  if (mode === 'production') {
    return false;
  }

  return true;
}

export function isWebDemoModeAllowed(): boolean {
  const metaEnv = import.meta.env as Record<string, string | boolean | undefined>;
  const buildVercelEnv =
    typeof __BILIMYOL_VERCEL_ENV__ === 'string' ? __BILIMYOL_VERCEL_ENV__ : '';
  const runtimeVercelEnv =
    typeof metaEnv.VITE_VERCEL_ENV === 'string' && metaEnv.VITE_VERCEL_ENV.trim()
      ? metaEnv.VITE_VERCEL_ENV
      : buildVercelEnv;

  return resolveWebDemoModeAllowed({
    prod: metaEnv.PROD,
    dev: metaEnv.DEV,
    mode: typeof metaEnv.MODE === 'string' ? metaEnv.MODE : '',
    appEnv: typeof metaEnv.VITE_APP_ENV === 'string' ? metaEnv.VITE_APP_ENV : '',
    vercelEnv: runtimeVercelEnv,
  });
}

/**
 * Process-local demo runtime state.
 *
 * This deliberately does not read or write localStorage, cookies, or auth state.
 * The auth/UI layer can activate it for an explicit demo session only when
 * `isWebDemoModeAllowed()` permits non-production demo mode; production builds
 * strictly fail closed.
 */
let demoRuntimeActive = false;

export const isDemoRuntimeActive = (): boolean => demoRuntimeActive && isWebDemoModeAllowed();

export const setDemoRuntimeActive = (active: boolean): void => {
  if (active && !isWebDemoModeAllowed()) {
    demoRuntimeActive = false;
    return;
  }
  demoRuntimeActive = active;
};

configureLearningRuntime({
  isDemoActive: isDemoRuntimeActive,
});
