import type { ClipboardEvent } from 'react';
import { Check, Phone } from 'lucide-react';
import {
  extractUzLocalDigits,
  formatUzLocalDigits,
  UZ_COUNTRY_CODE,
  UZ_LOCAL_DIGIT_COUNT,
} from '@/core/utils/uzPhone';

interface UzPhoneInputProps {
  id: string;
  value: string;
  onChange: (localDigits: string) => void;
  placeholder: string;
  disabled?: boolean;
  hasError?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
}

export function UzPhoneInput({
  id,
  value,
  onChange,
  placeholder,
  disabled = false,
  hasError = false,
  describedBy,
  autoFocus = false,
}: UzPhoneInputProps) {
  const localDigits = extractUzLocalDigits(value);
  const formatted = formatUzLocalDigits(localDigits);
  const isComplete = localDigits.length === UZ_LOCAL_DIGIT_COUNT;

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (!pasted) return;
    event.preventDefault();
    onChange(extractUzLocalDigits(pasted));
  };

  return (
    <div
      className={`group flex min-h-12 w-full items-center overflow-hidden rounded-[var(--radius-control)] border bg-paper transition-[border-color,box-shadow] duration-200 focus-within:ring-3 ${
        hasError
          ? 'border-coral focus-within:border-coral focus-within:ring-coral/20'
          : 'border-[var(--control-border)] focus-within:border-brand focus-within:ring-brand/20'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <span
        aria-hidden="true"
        className="flex h-full shrink-0 select-none items-center gap-1.5 border-r border-hairline bg-sand/75 px-3 py-2.5 font-mono text-sm font-bold text-ink"
      >
        <Phone className="size-3.5 text-brand-dark" />
        <span>{UZ_COUNTRY_CODE}</span>
      </span>
      <input
        id={id}
        name="phone"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        autoFocus={autoFocus}
        disabled={disabled}
        placeholder={placeholder}
        value={formatted}
        maxLength={24}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        onPaste={handlePaste}
        onChange={(event) => onChange(extractUzLocalDigits(event.target.value))}
        className="min-h-12 w-full min-w-0 bg-transparent px-3.5 py-2.5 font-mono text-base font-semibold tracking-wide text-ink placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-faint focus:outline-none"
      />
      {isComplete && (
        <span
          aria-hidden="true"
          className="mr-3 grid size-6 shrink-0 place-items-center rounded-full bg-mint/15 text-mint"
        >
          <Check className="size-3.5" />
        </span>
      )}
    </div>
  );
}
