import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { Icon } from './icons/Icon';

export interface AvatarProps {
  name: string;
  /** Guests have no name worth abbreviating: they get the person glyph. */
  guest?: boolean;
  size?: number;
  /**
   * Hidden from assistive technology (the default: a name is usually written next to it). When the
   * avatar is the only content of a control, pass `false` so the initials are part of the control's name.
   */
  decorative?: boolean;
  className?: string;
}

export function Avatar({ name, guest, size = 44, decorative = true, className }: AvatarProps) {
  const text = guest ? '' : initials(name);
  return (
    <span
      className={cn(
        'glass inline-flex shrink-0 items-center justify-center rounded-full font-display font-medium text-ink',
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden={decorative ? true : undefined}
    >
      {text || <Icon name="user" size={Math.round(size * 0.45)} />}
    </span>
  );
}
