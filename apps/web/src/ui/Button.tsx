import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icons/Icon';

type Variant = 'primary' | 'glass' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  // The aurora is reserved for the primary action of a screen.
  primary: 'bg-aurora text-on-accent font-semibold glow hover:brightness-110',
  glass: 'glass text-ink font-medium hover:bg-glass-hover',
  ghost: 'text-dim font-medium hover:text-ink hover:bg-glass',
  danger: 'border border-danger/40 bg-danger/10 text-danger font-medium hover:bg-danger/20',
};

const sizes: Record<Size, string> = {
  sm: 'min-h-11 px-4 text-sm gap-2',
  md: 'min-h-12 px-5 text-base gap-2',
  lg: 'min-h-14 px-6 text-base gap-2.5',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  block?: boolean;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

export function Button({
  variant = 'glass',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  block = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'relative inline-flex select-none items-center justify-center rounded-control',
        'transition-[transform,filter,background-color,color,opacity] duration-180 ease-out active:scale-[0.97]',
        'disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : icon ? <Icon name={icon} size={size === 'sm' ? 18 : 20} /> : null}
      <span className="truncate">{children}</span>
      {iconRight && !loading ? <Icon name={iconRight} size={size === 'sm' ? 18 : 20} /> : null}
    </button>
  );
}

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('animate-spin', className)}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Read by assistive technology; an icon-only control always needs one. */
  label: string;
  variant?: 'glass' | 'ghost' | 'primary';
  size?: 'md' | 'lg';
  ref?: Ref<HTMLButtonElement>;
}

export function IconButton({
  icon,
  label,
  variant = 'glass',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full',
        'transition-[transform,background-color,color,opacity,filter] duration-180 ease-out active:scale-[0.92]',
        'disabled:pointer-events-none disabled:opacity-40',
        size === 'lg' ? 'size-14' : 'size-11',
        variant === 'glass' && 'glass text-ink hover:bg-glass-hover',
        variant === 'ghost' && 'text-dim hover:bg-glass hover:text-ink',
        variant === 'primary' && 'bg-aurora text-on-accent glow hover:brightness-110',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={size === 'lg' ? 24 : 20} />
    </button>
  );
}
