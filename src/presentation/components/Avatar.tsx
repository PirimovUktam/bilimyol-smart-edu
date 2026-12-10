interface AvatarProps {
  name: string;
  size?: 'sm' | 'lg';
  className?: string;
}

export function Avatar({ name, size = 'sm', className = '' }: AvatarProps) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase('uz')).join('');
  const sizeClass = size === 'lg' ? 'size-14 rounded-full text-lg' : 'size-9 rounded-xl text-xs';
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center bg-brand/12 font-extrabold text-brand-dark ${sizeClass} ${className}`.trim()}>
      {initials || 'O'}
    </span>
  );
}
