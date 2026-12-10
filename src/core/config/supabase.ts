import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { EXPECTED_SUPABASE_SCHEMA_VERSION } from './schemaContract';
import { configureLearningRuntime } from '@/domain/personalization/learningRuntime';

export type { Database } from './database.types';

declare const __BILIMYOL_VERCEL_ENV__: string | undefined;
declare const __BILIMYOL_APP_ENV__: string | undefined;
declare const __BILIMYOL_LOOPBACK_BUILD_ALLOWED__: boolean;
declare const __BILIMYOL_APP_VERSION__: string | undefined;
declare const __BILIMYOL_GIT_SHA__: string | undefined;
declare const __BILIMYOL_BUILD_TIME__: string | undefined;

export const DEFAULT_HTTP_TIMEOUT_MS = 15_000;
export const AI_FUNCTION_TIMEOUT_MS = 25_000;

export const isProduction = import.meta.env.PROD;
export const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
export const rawSupabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Only trust well-formed Supabase URLs. A malformed or non-Supabase URL must
// never silently connect the app to an unexpected project.
export function isValidSupabaseUrl(url: string): boolean {
  return /^https:\/\/[a-z0-9][a-z0-9-]*\.supabase\.co\/?$/i.test(url.trim());
}

// Reject privileged service_role or sb_secret_* keys from ever initializing the
// client-side Supabase bundle.
export function isServiceRoleKey(rawKey: string): boolean {
  const trimmed = rawKey.trim();
  if (!trimmed) return false;
  if (/\bsb_secret_/i.test(trimmed)) return true;
  if (/service_role/i.test(trimmed)) return true;

  const tokenCandidate = trimmed.replace(/^Bearer\s+/i, '').trim();
  const parts = tokenCandidate.split('.');
  if (parts.length !== 3) return false;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json =
      typeof atob === 'function'
        ? new TextDecoder().decode(Uint8Array.from(atob(padded), (ch) => ch.charCodeAt(0)))
        : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(json) as { role?: unknown } | null;
    return typeof payload?.role === 'string' && payload.role.trim().toLowerCase() === 'service_role';
  } catch {
    return false;
  }
}

const PRODUCTION_ENV_TOKENS = new Set(['production', 'prod']);

function isProductionEnvToken(raw: unknown): boolean {
  return typeof raw === 'string' && PRODUCTION_ENV_TOKENS.has(raw.trim().toLowerCase());
}

function isLoopbackSupabaseUrl(url: string): boolean {
  const match = /^http:\/\/(?:127\.0\.0\.1|localhost):(\d+)\/?$/.exec(url.trim());
  if (!match) return false;
  const port = Number(match[1]);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isLoopbackModeAllowed(): boolean {
  const metaEnv = import.meta.env as Record<string, string | boolean | undefined>;
  const buildVercelEnv = typeof __BILIMYOL_VERCEL_ENV__ === 'string' ? __BILIMYOL_VERCEL_ENV__ : '';
  const buildAppEnv = typeof __BILIMYOL_APP_ENV__ === 'string' ? __BILIMYOL_APP_ENV__ : '';
  if (
    isProductionEnvToken(buildVercelEnv) ||
    isProductionEnvToken(buildAppEnv) ||
    isProductionEnvToken(metaEnv.VITE_VERCEL_ENV) ||
    isProductionEnvToken(metaEnv.VITE_APP_ENV)
  ) {
    return false;
  }
  return metaEnv.DEV === true || metaEnv.DEV === 'true' || metaEnv.MODE === 'e2e-supabase';
}

// Keep loopback matching behind a compile-time boolean so Rolldown
// dead-code-eliminates loopback URL parsing from both client and unminified SSR
// production bundles, and fail closed unconditionally when any production env
// token ('production' | 'prod') is set across VERCEL_ENV / VITE_VERCEL_ENV /
// APP_ENV / VITE_APP_ENV.
const allowLoopbackSupabase = __BILIMYOL_LOOPBACK_BUILD_ALLOWED__
  ? isLoopbackModeAllowed() && isLoopbackSupabaseUrl(rawSupabaseUrl)
  : false;

const initialConfigured = Boolean(
  rawSupabaseKey.trim() &&
    !isServiceRoleKey(rawSupabaseKey) &&
    (isValidSupabaseUrl(rawSupabaseUrl) || allowLoopbackSupabase),
);

export const isSupabaseConfigured: boolean = initialConfigured;

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  if (typeof Request !== 'undefined' && input instanceof Request) return input.url;
  return String((input as { url?: unknown })?.url ?? '');
}

export function resolveSupabaseRequestTimeoutMs(
  input: RequestInfo | URL,
  defaultTimeoutMs = DEFAULT_HTTP_TIMEOUT_MS,
  aiFunctionTimeoutMs = AI_FUNCTION_TIMEOUT_MS,
): number {
  const url = resolveRequestUrl(input);
  if (/\/functions\/v1\/(?:yolchi-tutor\b|[^/?#]+)/i.test(url)) {
    return aiFunctionTimeoutMs;
  }
  return defaultTimeoutMs;
}

export function createTimeoutFetch(options?: {
  defaultTimeoutMs?: number;
  aiFunctionTimeoutMs?: number;
  baseFetch?: typeof fetch;
}): typeof fetch {
  const defaultTimeoutMs = options?.defaultTimeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS;
  const aiFunctionTimeoutMs = options?.aiFunctionTimeoutMs ?? AI_FUNCTION_TIMEOUT_MS;

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const transport = options?.baseFetch ?? globalThis.fetch;
    const timeoutMs = resolveSupabaseRequestTimeoutMs(input, defaultTimeoutMs, aiFunctionTimeoutMs);
    const timeoutController = new AbortController();
    const callerSignal =
      init?.signal ??
      (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);

    const buildTimeoutError = () =>
      new Error(
        `Serverdan javob kutish vaqti tugadi (${Math.round(timeoutMs / 1000)}s timeout). Internet aloqasini tekshirib, qayta urinib ko‘ring.`,
      );

    let timedOut = false;
    let cleanedUp = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let rejectBodyAbort: ((reason: unknown) => void) | null = null;
    const bodyAbortPromise = new Promise<never>((_resolve, reject) => {
      rejectBodyAbort = reject;
    });
    // Prevent unhandled rejection when response succeeds normally before timeout
    bodyAbortPromise.catch(() => {});

    function cleanup(): void {
      if (cleanedUp) return;
      cleanedUp = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    }

    function onCallerAbort(): void {
      cleanup();
      const reason = callerSignal?.reason ?? new DOMException('Aborted', 'AbortError');
      timeoutController.abort(reason);
      rejectBodyAbort?.(reason);
    }

    timer = setTimeout(() => {
      timedOut = true;
      cleanup();
      const timeoutReason = new DOMException(buildTimeoutError().message, 'TimeoutError');
      timeoutController.abort(timeoutReason);
      rejectBodyAbort?.(buildTimeoutError());
    }, timeoutMs);
    (timer as unknown as { unref?: () => void })?.unref?.();

    if (callerSignal) {
      if (callerSignal.aborted) {
        onCallerAbort();
      } else {
        callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      }
    }

    try {
      const response = await transport(input, {
        ...init,
        signal: timeoutController.signal,
      });
      if (!response.body) {
        cleanup();
        return response;
      }
      const bodyMethods = new Set(['text', 'json', 'arrayBuffer', 'blob', 'formData', 'bytes']);
      let activeBranches = 1;

      const wrapResponse = (resp: Response): Response => {
        let branchSettled = false;
        const settleBranch = () => {
          if (branchSettled) return;
          branchSettled = true;
          activeBranches -= 1;
          if (activeBranches <= 0) {
            cleanup();
          }
        };

        return new Proxy(resp, {
          get(target, prop) {
            const value = Reflect.get(target, prop, target);
            if (typeof prop === 'string' && bodyMethods.has(prop) && typeof value === 'function') {
              return (...args: unknown[]) =>
                Promise.race([
                  (value as (...a: unknown[]) => Promise<unknown>).apply(target, args),
                  bodyAbortPromise,
                ]).finally(settleBranch);
            }
            if (prop === 'clone' && typeof value === 'function') {
              return (...args: unknown[]) => {
                const cloned = (value as (...a: unknown[]) => Response).apply(target, args);
                if (!cloned?.body) {
                  return cloned;
                }
                activeBranches += 1;
                return wrapResponse(cloned);
              };
            }
            if (prop === 'body' && value && typeof value === 'object') {
              return new Proxy(value as ReadableStream<Uint8Array>, {
                get(streamTarget, streamProp) {
                  const streamVal = Reflect.get(streamTarget, streamProp, streamTarget);
                  if (streamProp === 'cancel' && typeof streamVal === 'function') {
                    return (...cancelArgs: unknown[]) =>
                      Promise.resolve(
                        (streamVal as (...a: unknown[]) => Promise<void>).apply(streamTarget, cancelArgs),
                      ).finally(settleBranch);
                  }
                  return typeof streamVal === 'function' ? streamVal.bind(streamTarget) : streamVal;
                },
              });
            }
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
      };

      return wrapResponse(response);
    } catch (err) {
      cleanup();
      if (timedOut && !(err instanceof Error && err.message.includes('timeout'))) {
        throw buildTimeoutError();
      }
      throw err;
    }
  };
}

// Fail closed: when env is missing or malformed, do NOT silently fall back to a
// hardcoded production project — that would attach the app to real production
// data with a placeholder key. Use a clearly-invalid local URL so the client is
// inert and `isSupabaseConfigured` is false.
const FALLBACK_URL = 'https://invalid-not-configured.supabase.co';
const FALLBACK_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.mock-anon-key';

const supabaseUrl = isSupabaseConfigured ? rawSupabaseUrl.trim() : FALLBACK_URL;
const supabaseAnonKey = isSupabaseConfigured ? rawSupabaseKey.trim() : FALLBACK_KEY;

export const supabaseProjectRef = supabaseUrl.replace(/^https?:\/\//, '').split('.')[0];

const resolvedAppVersion =
  typeof __BILIMYOL_APP_VERSION__ === 'string' && __BILIMYOL_APP_VERSION__.trim() !== ''
    ? __BILIMYOL_APP_VERSION__.trim()
    : '1.0.0';

const resolvedGitSha =
  typeof __BILIMYOL_GIT_SHA__ === 'string' && /^[0-9a-f]{7,40}$/i.test(__BILIMYOL_GIT_SHA__.trim())
    ? __BILIMYOL_GIT_SHA__.trim()
    : '0000000';

const resolvedBuildTime =
  typeof __BILIMYOL_BUILD_TIME__ === 'string' && !Number.isNaN(Date.parse(__BILIMYOL_BUILD_TIME__))
    ? __BILIMYOL_BUILD_TIME__
    : new Date().toISOString();

export const buildFingerprint = {
  version: resolvedAppVersion,
  gitSha: resolvedGitSha,
  expectedSchemaVersion: EXPECTED_SUPABASE_SCHEMA_VERSION,
  isProduction,
  isConfigured: isSupabaseConfigured,
  projectRef: supabaseProjectRef,
  buildTime: resolvedBuildTime,
};

if (typeof window !== 'undefined') {
  (window as unknown as { __BILIMYOL_CONFIG__: typeof buildFingerprint }).__BILIMYOL_CONFIG__ = buildFingerprint;
  if (import.meta.env.DEV) {
    console.debug('[CONFIG] Supabase status:', {
      isProduction,
      isSupabaseConfigured,
      projectRef: supabaseProjectRef,
    });
  }
}

export let supabase: SupabaseClient<Database> = null as unknown as SupabaseClient<Database>;
let supabaseInitPromise: Promise<SupabaseClient<Database>> | null = null;

export async function ensureSupabaseClient(): Promise<SupabaseClient<Database>> {
  if (supabase) return supabase;
  if (!supabaseInitPromise) {
    supabaseInitPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
        global: {
          fetch: createTimeoutFetch(),
        },
      });
      return supabase;
    });
  }
  return supabaseInitPromise;
}

export async function getSupabaseClient(): Promise<SupabaseClient<Database>> {
  return supabase ?? ensureSupabaseClient();
}

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  await ensureSupabaseClient();
}

configureLearningRuntime({
  isRemoteConfigured: () => isSupabaseConfigured,
});
