export const UZ_COUNTRY_CODE = '+998';
export const UZ_LOCAL_DIGIT_COUNT = 9;
export const OTP_DIGIT_COUNT = 6;

const ALLOWED_PHONE_CHARS = /^[\d\s\-()+]+$/;
const PLUS_UZ_PREFIX = /^\s*\+\s*998/;
const ZERO_UZ_PREFIX = /^\s*00\s*998/;

/**
 * Extracts up to 9 local Uzbekistan digits for controlled UI typing and paste.
 * Handles +998, 00998, duplicated +998 prefixes, and 12-digit 998XXXXXXXXX pastes
 * without corrupting valid local numbers starting with 998 (e.g. Uzmobile 99 8xx xx xx).
 */
export function extractUzLocalDigits(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  let remainder = trimmed;
  let strippedCountryCode = false;

  if (PLUS_UZ_PREFIX.test(remainder)) {
    remainder = remainder.replace(PLUS_UZ_PREFIX, '');
    strippedCountryCode = true;
  } else if (ZERO_UZ_PREFIX.test(remainder)) {
    remainder = remainder.replace(ZERO_UZ_PREFIX, '');
    strippedCountryCode = true;
  }

  let digits = remainder.replace(/\D/g, '');

  // Strip a duplicated country code (e.g. pasting "+998901234567" into "+998..." or "998901234567").
  if (digits.startsWith('998') && (digits.length === 12 || (strippedCountryCode && digits.length >= 12))) {
    digits = digits.slice(3);
  }

  return digits.slice(0, UZ_LOCAL_DIGIT_COUNT);
}

/**
 * Formats 0..9 local digits as "XX XXX XX XX" for visual readability.
 */
export function formatUzLocalDigits(localDigits: string): string {
  const clean = localDigits.replace(/\D/g, '').slice(0, UZ_LOCAL_DIGIT_COUNT);
  const parts = [
    clean.slice(0, 2),
    clean.slice(2, 5),
    clean.slice(5, 7),
    clean.slice(7, 9),
  ].filter(Boolean);
  return parts.join(' ');
}

/**
 * Formats a valid or partial Uzbekistan number as "+998 XX XXX XX XX".
 */
export function formatUzPhoneDisplay(input: string): string {
  const local = extractUzLocalDigits(input);
  const formattedLocal = formatUzLocalDigits(local);
  return formattedLocal ? `${UZ_COUNTRY_CODE} ${formattedLocal}` : UZ_COUNTRY_CODE;
}

/**
 * Strictly validates and normalizes an Uzbekistan phone number to canonical E.164 ("+998901234567").
 * Does not guess or restrict mobile operator prefixes beyond exact Uzbekistan length (+998 + 9 digits).
 */
export function normalizeUzPhoneToE164(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || !ALLOWED_PHONE_CHARS.test(trimmed)) return null;

  // Reject misplaced or multiple "+" signs (only one leading "+" is valid).
  const plusIndex = trimmed.indexOf('+');
  if (plusIndex > 0 || (plusIndex === 0 && trimmed.indexOf('+', 1) !== -1)) {
    return null;
  }

  const digits = trimmed.replace(/\D/g, '');

  if (trimmed.startsWith('+')) {
    if (!digits.startsWith('998') || digits.length !== 12) return null;
    return `+${digits}`;
  }

  if (digits.length === UZ_LOCAL_DIGIT_COUNT) {
    return `${UZ_COUNTRY_CODE}${digits}`;
  }

  if (digits.length === 12 && digits.startsWith('998')) {
    return `+${digits}`;
  }

  if (digits.length === 14 && digits.startsWith('00998')) {
    return `+${digits.slice(2)}`;
  }

  return null;
}

export function isValidUzPhone(input: string): boolean {
  return normalizeUzPhoneToE164(input) !== null;
}

/**
 * Masks an Uzbekistan phone number for OTP UI and privacy-safe logs: "+998 90 *** ** 67".
 */
export function maskUzPhone(input: string): string {
  const e164 = normalizeUzPhoneToE164(input);
  if (!e164) return '+998 ** *** ** **';
  const local = e164.slice(4);
  return `${UZ_COUNTRY_CODE} ${local.slice(0, 2)} *** ** ${local.slice(7, 9)}`;
}

/**
 * Canonicalizes a phone string returned by Supabase Auth (which may omit the leading "+").
 */
export function canonicalizeAuthPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const uz = normalizeUzPhoneToE164(phone);
  if (uz) return uz;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? `+${digits}` : null;
}

/**
 * Normalizes a pasted or typed SMS OTP to at most 6 ASCII digits.
 */
export function normalizeOtpCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, OTP_DIGIT_COUNT);
}

/**
 * Applies a single-slot or multi-digit OTP input change while preventing
 * single-digit overwrites in filled slots from wiping the rest of the code
 * and keeping cursor focus aligned with dense OTP slots.
 */
export function applyOtpSlotChange(
  currentCode: string,
  index: number,
  rawInput: string,
): { code: string; nextFocusIndex: number } {
  const clean = normalizeOtpCode(currentCode);
  const clampedIndex = Math.max(0, Math.min(OTP_DIGIT_COUNT - 1, index));
  const digits = Array.from({ length: OTP_DIGIT_COUNT }, (_, idx) => clean[idx] ?? '');
  const inputDigits = rawInput.replace(/\D/g, '');

  if (!inputDigits) {
    const next = [...digits];
    next[clampedIndex] = '';
    return { code: next.join(''), nextFocusIndex: clampedIndex };
  }

  // Replacing a digit inside an already-filled slot (e.g. mobile tap without text selection)
  // yields 2 digits (old + new); update only this slot instead of wiping the whole OTP.
  if (inputDigits.length === 2 && digits[clampedIndex]) {
    const typed = inputDigits[0] === digits[clampedIndex] ? inputDigits[1] : inputDigits[0];
    const next = [...digits];
    next[clampedIndex] = typed;
    return {
      code: next.join(''),
      nextFocusIndex: Math.min(clampedIndex + 1, OTP_DIGIT_COUNT - 1),
    };
  }

  if (inputDigits.length > 1) {
    if (clampedIndex === 0 || inputDigits.length >= OTP_DIGIT_COUNT) {
      const distributed = inputDigits.slice(0, OTP_DIGIT_COUNT);
      return {
        code: distributed,
        nextFocusIndex: Math.min(distributed.length, OTP_DIGIT_COUNT - 1),
      };
    }
    const start = Math.min(clampedIndex, clean.length);
    const merged = (clean.slice(0, start) + inputDigits).slice(0, OTP_DIGIT_COUNT);
    return {
      code: merged,
      nextFocusIndex: Math.min(merged.length, OTP_DIGIT_COUNT - 1),
    };
  }

  const target = Math.min(clampedIndex, clean.length);
  const next = [...digits];
  next[target] = inputDigits;
  return {
    code: next.join(''),
    nextFocusIndex: Math.min(target + 1, OTP_DIGIT_COUNT - 1),
  };
}
