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
    blue: 'bg-brand/15 text-brand-dark border-brand/30',
    indigo: 'bg-brand/15 text-brand-dark border-brand/30',
    teal: 'bg-cyan-500/12 text-cyan-800 border-cyan-500/30 dark:text-cyan-300',
    amber: 'bg-amber-500/15 text-amber-800 border-amber-500/35 dark:text-amber-200',
    rose: 'bg-rose-500/12 text-rose-700 border-rose-500/30 dark:text-rose-300',
    emerald: 'bg-emerald-500/12 text-emerald-800 border-emerald-500/30 dark:text-emerald-300',
    purple: 'bg-violet-500/12 text-violet-800 border-violet-500/30 dark:text-violet-300',
    slate: 'bg-sand text-graphite border-hairline',
  };

  const sizeStyles = {
    sm: 'px-2.5 py-0.5 text-[12px] gap-1 font-bold tracking-wide uppercase',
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
