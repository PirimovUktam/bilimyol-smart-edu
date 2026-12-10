/**
 * Minimal structured diagnostic logger for unexpected runtime catch paths
 * (`FIX-P3-05`). Redacts bearer tokens, JWTs, API/secret keys, URL userinfo,
 * and sensitive auth key-value pairs before clipping output to 240 chars.
 */
const MAX_LOG_MESSAGE_LEN = 240;

export function redactSensitiveText(input: string): string {
  return input
    .replace(/\bBearer\s+[^\s,;'"&)]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]*)?/g, '[REDACTED_JWT]')
    .replace(/\bsb_secret_[A-Za-z0-9_-]+/gi, '[REDACTED_SECRET]')
    .replace(/\bAIza[0-9A-Za-z_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^\s/@]+@/g, '$1[REDACTED]@')
    .replace(
      /(\b(?:set-cookie|cookie)\b["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^\r\n"'}]+)/gi,
      '$1[REDACTED]',
    )
    .replace(
      /(\b(?:access_token|refresh_token|id_token|token_hash|api_?key|authorization|client_secret|password|auth_code|pkce_code|oob_code)\b["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^\s&,;)}\]]+)/gi,
      '$1[REDACTED]',
    )
    .replace(
      /((?:[?&]\s*code\s*=|["']code["']\s*:\s*))(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^\s&,;)}\]]+)/gi,
      '$1[REDACTED]',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function summarizeError(error: unknown): { name: string; message: string } | undefined {
  if (error === undefined) return undefined;
  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: redactSensitiveText(error.message).slice(0, MAX_LOG_MESSAGE_LEN),
    };
  }
  if (typeof error === 'string') {
    return { name: 'Error', message: redactSensitiveText(error).slice(0, MAX_LOG_MESSAGE_LEN) };
  }
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    const name =
      'name' in error && typeof error.name === 'string' && error.name ? error.name : 'Error';
    return { name, message: redactSensitiveText(error.message).slice(0, MAX_LOG_MESSAGE_LEN) };
  }
  return { name: typeof error, message: 'Non-error rejection' };
}

export const AppLogger = {
  warn(scope: string, message: string, error?: unknown): void {
    const summary = summarizeError(error);
    if (summary) {
      console.warn(`[${scope}] ${message}`, summary);
    } else {
      console.warn(`[${scope}] ${message}`);
    }
  },
  error(scope: string, message: string, error?: unknown): void {
    const summary = summarizeError(error);
    if (summary) {
      console.error(`[${scope}] ${message}`, summary);
    } else {
      console.error(`[${scope}] ${message}`);
    }
  },
};
