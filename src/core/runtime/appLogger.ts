/**
 * Minimal structured diagnostic logger for unexpected runtime catch paths
 * (`FIX-P3-05`). Summarizes Error name/message without dumping raw request
 * payloads, sessions, or credentials.
 */
function summarizeError(error: unknown): { name: string; message: string } | undefined {
  if (error === undefined) return undefined;
  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: error.message.slice(0, 240),
    };
  }
  if (typeof error === 'string') {
    return { name: 'Error', message: error.slice(0, 240) };
  }
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    const name =
      'name' in error && typeof error.name === 'string' && error.name ? error.name : 'Error';
    return { name, message: error.message.slice(0, 240) };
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
