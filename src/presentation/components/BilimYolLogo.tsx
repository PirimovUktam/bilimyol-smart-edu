import { useTranslation } from '@/core/locales/useTranslation';
import React from 'react';

interface BilimYolLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  className?: string;
  variant?: 'light' | 'dark' | 'auto';
  textColor?: string;
}

export const BilimYolLogo: React.FC<BilimYolLogoProps> = ({
  size = 'md',
  showSubtitle = true,
  className = '',
  variant = 'auto',
  textColor,
}) => {
  const { t } = useTranslation();
  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-13 h-13',
  };

  const titleSizes = {
    sm: 'text-base sm:text-lg',
    md: 'text-lg sm:text-xl',
    lg: 'text-2xl',
  };

  const isDark = variant === 'dark';

  // Universal text color resolution:
  // 1. Explicit textColor prop if provided
  // 2. White for dark variant
  // 3. Adaptive for auto variant
  // 4. Slate-900 for light variant
  const resolvedTextColor = textColor
    ? textColor
    : variant === 'dark'
    ? 'text-white'
    : variant === 'auto'
    ? 'text-ink'
    : 'text-slate-900';

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      <img
        src="/images/bilimyol-app-icon-512.png"
        alt=""
        className={`${iconSizes[size]} rounded-2xl shrink-0`}
      />

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5 leading-tight">
          <span className={`font-black tracking-tight ${resolvedTextColor} ${titleSizes[size]}`}>
            Bilim<span className={isDark ? 'text-indigo-200' : 'text-brand-dark'}>Yöl</span>
          </span>
          <span
            className={`px-1.5 py-0.5 text-[11px] font-bold tracking-normal normal-case rounded-md shadow-2xs ${
              isDark
                ? 'bg-white/10 text-indigo-100 border border-white/20'
                : 'bg-brand/8 text-brand-dark border border-brand/20'
            }`}
          >
            Smart Edu
          </span>
        </div>
        {showSubtitle && (
          <span className={`text-[11px] font-semibold tracking-tight ${isDark ? 'text-white/60' : 'text-slatefine'}`}>{t('shell.logoDescription')}</span>
        )}
      </div>
    </div>
  );
};
