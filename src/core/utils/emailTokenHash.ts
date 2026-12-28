import type { Session, User } from '@supabase/supabase-js';
import { authError } from '@/core/utils/authErrors';
import {
  parseEmailTokenHashParams,
  stripAuthParamsFromUrl,
  type SupportedEmailTokenHashType,
} from '@/core/utils/oauthRedirect';

export type VerifyTokenHashFn = (params: {
  token_hash: string;
  type: SupportedEmailTokenHashType;
}) => Promise<{
  data: { user: User | null; session: Session | null };
  error: unknown;
}>;

export type EmailTokenHashOutcome =
  | { handled: false }
  | {
      handled: true;
      ok: true;
      type: SupportedEmailTokenHashType;
      session: Session | null;
      user: User | null;
      isRecovery: boolean;
    }
  | {
      handled: true;
      ok: false;
      type: SupportedEmailTokenHashType;
      error: Error;
    };

const pendingTokenHashVerifications = new Map<
  string,
  Promise<{ data: { user: User | null; session: Session | null }; error: unknown }>
>();

/**
 * Handles cross-device PKCE email links carrying `token_hash` and a supported `type`
 * (`email`, `signup`, `recovery`, `invite`, `magiclink`, `email_change`).
 * Deduplicates concurrent React StrictMode invocations so one-time tokens are verified once,
 * and strips sensitive params via `window.history.replaceState` after settlement.
 */
export async function processEmailTokenHashCallback(options: {
  search: string;
  hash?: string;
  verifyOtp: VerifyTokenHashFn;
  onStart?: (type: SupportedEmailTokenHashType) => void;
  onFinish?: () => void;
  stripUrl?: (keys: readonly string[]) => void;
}): Promise<EmailTokenHashOutcome> {
  const parsed = parseEmailTokenHashParams(options.search, options.hash ?? '');
  if (!parsed) return { handled: false };

  const dedupeKey = `${parsed.type}:${parsed.tokenHash}`;
  options.onStart?.(parsed.type);

  let verifyPromise = pendingTokenHashVerifications.get(dedupeKey);
  if (!verifyPromise) {
    try {
      verifyPromise = Promise.resolve(
        options.verifyOtp({
          token_hash: parsed.tokenHash,
          type: parsed.type,
        }),
      ).catch((err: unknown) => ({
        data: { user: null, session: null },
        error: err,
      }));
    } catch (err: unknown) {
      verifyPromise = Promise.resolve({
        data: { user: null, session: null },
        error: err,
      });
    }
    pendingTokenHashVerifications.set(dedupeKey, verifyPromise);
  }

  try {
    const result = await verifyPromise;
    pendingTokenHashVerifications.delete(dedupeKey);
    (options.stripUrl ?? stripAuthParamsFromUrl)(['token_hash', 'type']);

    if (result.error) {
      return {
        handled: true,
        ok: false,
        type: parsed.type,
        error: authError(result.error, 'errors.emailLinkInvalid'),
      };
    }

    const session = result.data?.session ?? null;
    const user = session?.user ?? result.data?.user ?? null;

    if (!session?.user && parsed.type !== 'email_change') {
      return {
        handled: true,
        ok: false,
        type: parsed.type,
        error: authError(null, 'errors.emailLinkInvalid'),
      };
    }

    return {
      handled: true,
      ok: true,
      type: parsed.type,
      session,
      user,
      isRecovery: parsed.type === 'recovery',
    };
  } finally {
    options.onFinish?.();
  }
}
