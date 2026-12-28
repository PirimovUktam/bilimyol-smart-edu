import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { useTranslation } from '@/core/locales/useTranslation';
import { normalizeOtpCode, OTP_DIGIT_COUNT } from '@/core/utils/uzPhone';

interface OtpCodeInputProps {
  idPrefix?: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  describedBy?: string;
}

export function OtpCodeInput({
  idPrefix = 'otp-digit',
  value,
  onChange,
  disabled = false,
  hasError = false,
  describedBy,
}: OtpCodeInputProps) {
  const { t } = useTranslation();
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const clean = normalizeOtpCode(value);
  const digits = Array.from({ length: OTP_DIGIT_COUNT }, (_, idx) => clean[idx] ?? '');

  const focusSlot = (index: number) => {
    const clamped = Math.max(0, Math.min(OTP_DIGIT_COUNT - 1, index));
    refs.current[clamped]?.focus();
    refs.current[clamped]?.select();
  };

  const commitDigits = (nextSlots: string[], nextFocusIndex: number) => {
    onChange(nextSlots.join(''));
    focusSlot(nextFocusIndex);
  };

  const handleChange = (index: number, raw: string) => {
    const pastedDigits = raw.replace(/\D/g, '');
    if (!pastedDigits) {
      const next = [...digits];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    if (pastedDigits.length > 1) {
      const distributed = pastedDigits.slice(0, OTP_DIGIT_COUNT);
      onChange(distributed);
      focusSlot(Math.min(distributed.length, OTP_DIGIT_COUNT - 1));
      return;
    }

    const next = [...digits];
    next[index] = pastedDigits;
    commitDigits(next, Math.min(index + 1, OTP_DIGIT_COUNT - 1));
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
        onChange(next.join(''));
      } else if (index > 0) {
        next[index - 1] = '';
        commitDigits(next, index - 1);
      }
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusSlot(index - 1);
      return;
    }
    if (event.key === 'ArrowRight' && index < OTP_DIGIT_COUNT - 1) {
      event.preventDefault();
      focusSlot(index + 1);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      focusSlot(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      focusSlot(OTP_DIGIT_COUNT - 1);
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = normalizeOtpCode(event.clipboardData.getData('text'));
    if (!pasted) return;
    event.preventDefault();
    onChange(pasted);
    focusSlot(Math.min(pasted.length, OTP_DIGIT_COUNT - 1));
  };

  return (
    <div
      className="grid grid-cols-6 gap-2 sm:gap-2.5"
      role="group"
      aria-label={t('auth.otpCodeLabel')}
      aria-describedby={describedBy}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => { refs.current[index] = el; }}
          id={`${idPrefix}-${index + 1}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          autoFocus={index === 0}
          maxLength={OTP_DIGIT_COUNT}
          disabled={disabled}
          value={digit}
          aria-label={t('dynamic.otpDigitAria', { index: index + 1 })}
          aria-invalid={hasError || undefined}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.currentTarget.select()}
          className={`min-h-12 w-full min-w-0 rounded-[var(--radius-control)] border bg-paper text-center font-mono text-xl font-extrabold text-ink transition-[border-color,box-shadow,background-color] duration-150 focus:outline-none focus:ring-3 sm:min-h-13 ${
            hasError
              ? 'border-coral focus:border-coral focus:ring-coral/20'
              : digit
                ? 'border-brand bg-sand/45 focus:border-brand focus:ring-brand/20'
                : 'border-[var(--control-border)] focus:border-brand focus:ring-brand/20'
          } ${disabled ? 'opacity-60' : ''}`}
        />
      ))}
    </div>
  );
}
