import React from 'react';
import { clsx, type ClassValue } from 'clsx';

const TEXT_SIZE_RE = /^text-(?:xs|sm|base|lg|xl|\d+xl|\[[\d.]|\(length:)/;
const FONT_WEIGHT_RE = /^font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\d{3})$/;
const FONT_FAMILY_RE = /^font-(?:sans|serif|mono|display)$/;
const BORDER_WIDTH_RE = /^border(?:-[0248]|-\[\d|-[trblxy](?:-[0248])?)?$/;
const BG_GRADIENT_IMAGE_RE = /^bg-(?:gradient-|linear-|radial-|conic-)/;

function classifyButtonToken(token: string): string | null {
  if (/^min-h-/.test(token)) return 'min-h';
  if (/^px-/.test(token)) return 'px';
  if (/^py-/.test(token)) return 'py';
  if (/^gap-/.test(token)) return 'gap';
  if (/^rounded(?:-|$)/.test(token)) return 'rounded';
  if (/^shadow(?:-|$)/.test(token)) return 'shadow';
  if (/^hover:shadow(?:-|$)/.test(token)) return 'hover:shadow';
  if (/^hover:bg-/.test(token)) return 'hover:bg';
  if (/^hover:text-/.test(token)) return 'hover:text';
  if (/^hover:border-/.test(token)) return 'hover:border';
  if (token === 'flex' || token === 'inline-flex') return 'display';
  if (TEXT_SIZE_RE.test(token)) return 'text-size';
  if (/^text-(?!left$|center$|right$|justify$|start$|end$|wrap$|nowrap$|balance$|pretty$|clip$|ellipsis$)/.test(token)) {
    return 'text-color';
  }
  if (FONT_WEIGHT_RE.test(token)) return 'font-weight';
  if (FONT_FAMILY_RE.test(token)) return 'font-family';
  if (BG_GRADIENT_IMAGE_RE.test(token)) return 'bg-image';
  if (/^from-/.test(token)) return 'gradient-from';
  if (/^via-/.test(token)) return 'gradient-via';
  if (/^to-/.test(token)) return 'gradient-to';
  if (/^bg-(?!gradient-|linear-|radial-|conic-|clip-|origin-|size-|position-|repeat|no-repeat|cover|contain|fixed|local|scroll)/.test(token)) {
    return 'bg-color';
  }
  if (BORDER_WIDTH_RE.test(token)) return 'border-width';
  if (/^border-(?!solid$|dashed$|dotted$|double$|hidden$|none$|collapse$|separate$|spacing-)/.test(token)) {
    return 'border-color';
  }
  return null;
}

function mergeButtonClasses(...inputs: ClassValue[]): string {
  const tokens = clsx(inputs).split(/\s+/).filter(Boolean);
  const lastIndexByGroup = new Map<string, number>();
  let lastSolidBgIndex = -1;
  let lastBgImageIndex = -1;
  tokens.forEach((token, idx) => {
    const group = classifyButtonToken(token);
    if (group) lastIndexByGroup.set(group, idx);
    if (group === 'bg-color') lastSolidBgIndex = idx;
    if (group === 'bg-image') lastBgImageIndex = idx;
  });

  const result: string[] = [];
  tokens.forEach((token, idx) => {
    const group = classifyButtonToken(token);
    if (group && lastIndexByGroup.get(group) !== idx) return;
    if (
      lastSolidBgIndex > idx &&
      (group === 'bg-image' || group === 'gradient-from' || group === 'gradient-via' || group === 'gradient-to')
    ) {
      return;
    }
    if (
      lastBgImageIndex > idx &&
      (group === 'gradient-from' || group === 'gradient-via' || group === 'gradient-to')
    ) {
      return;
    }
    result.push(token);
  });
  return result.join(' ');
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'gradient' | 'cyan' | 'coral';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-bold tracking-tight rounded-[var(--radius-control)] transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100 cursor-pointer';

  const sizeStyles = {
    sm: 'min-h-9 px-3.5 py-1.5 text-xs gap-1.5 pointer-coarse:min-h-11',
    md: 'min-h-11 px-5 py-2.5 text-sm gap-2',
    lg: 'min-h-12 px-6 py-3 text-base gap-2.5',
  };

  const variantStyles = {
    primary:
      'commonBtn bg-[var(--cta-primary)] bg-gradient-to-r from-[#4338CA] via-[#4F46E5] to-[#6D28D9] text-white border border-transparent shadow-[0_10px_24px_-4px_rgba(79,70,229,0.38)] hover:shadow-[0_14px_30px_-4px_rgba(79,70,229,0.52)] hover:-translate-y-0.5',
    secondary:
      'bg-sand hover:bg-muted text-ink shadow-sm border border-hairline',
    gradient:
      'commonBtn bg-[#4338CA] bg-gradient-to-r from-[#4338CA] via-[#5B21B6] to-[#0E7490] hover:brightness-105 text-white shadow-[0_10px_24px_-4px_rgba(79,70,229,0.45)] border-0 hover:-translate-y-0.5',
    cyan:
      'bg-[#0E7490] bg-gradient-to-r from-[#0E7490] to-[#0F766E] hover:brightness-105 text-white shadow-[0_8px_18px_-4px_rgba(14,116,144,0.36)] border-0 hover:-translate-y-0.5',
    coral:
      'bg-[#BE123C] bg-gradient-to-r from-[#BE123C] to-[#9F1239] hover:brightness-105 text-white shadow-[0_8px_18px_-4px_rgba(190,18,60,0.38)] border-0 hover:-translate-y-0.5',
    outline:
      'bg-paper hover:bg-sand text-ink border border-hairline hover:border-brand shadow-2xs',
    ghost:
      'bg-transparent hover:bg-sand text-graphite hover:text-ink',
    danger:
      'bg-[#BE123C] bg-gradient-to-r from-[#BE123C] to-[#9F1239] hover:brightness-105 text-white shadow-[0_8px_18px_-4px_rgba(190,18,60,0.38)]',
    success:
      'bg-[#047857] bg-gradient-to-r from-[#047857] to-[#065F46] hover:brightness-105 text-white shadow-[0_8px_18px_-4px_rgba(4,120,87,0.38)] hover:-translate-y-0.5',
  };

  return (
    <button
      type="button"
      className={mergeButtonClasses(baseStyles, sizeStyles[size], variantStyles[variant], className)}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <svg aria-hidden="true" className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      ) : (
        leftIcon
      )}
      {children}
      {!isLoading && rightIcon}
    </button>
  );
};
