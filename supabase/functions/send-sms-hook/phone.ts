const UZ_E164_RE = /^\+998[0-9]{9}$/;

/**
 * Normalizes and validates an Uzbekistan E.164 phone number (+998 followed by 9 digits).
 * Accepts "+998901234567" or "998901234567" (as GoTrue may omit the leading "+").
 */
export function normalizeUzE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const candidate = trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
  const compact = candidate.replace(/[\s\-()]/g, '');
  return UZ_E164_RE.test(compact) ? compact : null;
}

/**
 * Masks an Uzbekistan number for privacy-safe logs: "+99890*****67".
 */
export function maskPhoneForLog(phoneE164: string): string {
  const clean = normalizeUzE164(phoneE164);
  if (!clean) return '+998*********';
  return `${clean.slice(0, 6)}*****${clean.slice(11)}`;
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
