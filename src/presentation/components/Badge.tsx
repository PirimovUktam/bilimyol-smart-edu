import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'blue' | 'teal' | 'amber' | 'rose' | 'emerald' | 'slate' | 'purple' | 'indigo';
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'blue',
  size = 'md',
  icon,
  className = '',
}) => {
  const variantStyles = {
    blue: 'bg-[var(--status-blue-bg)] text-[var(--status-blue-fg)] border-[var(--status-blue-border)]',
    indigo: 'bg-[var(--status-blue-bg)] text-[var(--status-blue-fg)] border-[var(--status-blue-border)]',
    teal: 'bg-[var(--status-teal-bg)] text-[var(--status-teal-fg)] border-[var(--status-teal-border)]',
    amber: 'bg-[var(--status-amber-bg)] text-[var(--status-amber-fg)] border-[var(--status-amber-border)]',
    rose: 'bg-[var(--status-rose-bg)] text-[var(--status-rose-fg)] border-[var(--status-rose-border)]',
    emerald: 'bg-[var(--status-emerald-bg)] text-[var(--status-emerald-fg)] border-[var(--status-emerald-border)]',
    purple: 'bg-[var(--status-purple-bg)] text-[var(--status-purple-fg)] border-[var(--status-purple-border)]',
    slate: 'bg-sand text-graphite border-hairline',
  };

  const sizeStyles = {
    sm: 'px-2.5 py-0.5 text-[10px] gap-1 font-bold tracking-wide uppercase',
    md: 'px-3 py-1 text-xs gap-1.5 font-bold tracking-wide',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border select-none transition-colors ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
};
