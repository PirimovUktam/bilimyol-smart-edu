import { configureLearningRuntime } from '@/domain/personalization/learningRuntime';

declare const __BILIMYOL_VERCEL_ENV__: string | undefined;
declare const __BILIMYOL_APP_ENV__: string | undefined;

export interface WebDemoEnvInput {
  prod?: boolean | string;
  dev?: boolean | string;
  mode?: string;
  appEnv?: string;
  buildAppEnv?: string;
  vercelEnv?: string;
  buildVercelEnv?: string;
}

const PRODUCTION_ENV_TOKENS = new Set(['production', 'prod']);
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
 * production flags (from either build-time VERCEL_ENV or VITE_* env vars)
 * always take precedence.
 */
export function resolveWebDemoModeAllowed(env: WebDemoEnvInput): boolean {
  const appEnv = normalizeEnvToken(env.appEnv);
  const buildAppEnv = normalizeEnvToken(env.buildAppEnv);
  const vercelEnv = normalizeEnvToken(env.vercelEnv);
  const buildVercelEnv = normalizeEnvToken(env.buildVercelEnv);
  const mode = normalizeEnvToken(env.mode);

  // Explicit production signals from any source always win — fail closed unconditionally.
  if (
    PRODUCTION_ENV_TOKENS.has(appEnv) ||
    PRODUCTION_ENV_TOKENS.has(buildAppEnv) ||
    PRODUCTION_ENV_TOKENS.has(vercelEnv) ||
    PRODUCTION_ENV_TOKENS.has(buildVercelEnv)
  ) {
    return false;
  }

  // Explicit Preview / local development / E2E environment tags.
  if (
    NON_PRODUCTION_APP_ENVS.has(appEnv) ||
    NON_PRODUCTION_VERCEL_ENVS.has(vercelEnv) ||
    NON_PRODUCTION_VERCEL_ENVS.has(buildVercelEnv)
  ) {
    return true;
  }

  const isProdBuild = toBoolFlag(env.prod);
  if (isProdBuild) {
    return NON_PRODUCTION_BUILD_MODES.has(mode);
  }

  if (PRODUCTION_ENV_TOKENS.has(mode)) {
    return false;
  }

  return true;
}

export function isWebDemoModeAllowed(): boolean {
  const metaEnv = import.meta.env as Record<string, string | boolean | undefined>;
  const buildVercelEnv =
    typeof __BILIMYOL_VERCEL_ENV__ === 'string' ? __BILIMYOL_VERCEL_ENV__ : '';
  const buildAppEnv =
    typeof __BILIMYOL_APP_ENV__ === 'string' ? __BILIMYOL_APP_ENV__ : '';
  const runtimeVercelEnv =
    typeof metaEnv.VITE_VERCEL_ENV === 'string' ? metaEnv.VITE_VERCEL_ENV : '';

  return resolveWebDemoModeAllowed({
    prod: metaEnv.PROD,
    dev: metaEnv.DEV,
    mode: typeof metaEnv.MODE === 'string' ? metaEnv.MODE : '',
    appEnv: typeof metaEnv.VITE_APP_ENV === 'string' ? metaEnv.VITE_APP_ENV : '',
    buildAppEnv,
    vercelEnv: runtimeVercelEnv,
    buildVercelEnv,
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
