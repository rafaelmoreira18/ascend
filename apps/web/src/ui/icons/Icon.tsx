import { memo } from 'react';
import { cn } from '@/lib/cn';
import { ICONS, isIconName, type IconName } from './paths';

const FALLBACK: IconName = 'sparkles';

/**
 * The single sprite. Mounted once at the root; every `<Icon>` is a `<use>` pointing at one of its symbols,
 * so an icon costs a few bytes of DOM wherever it appears.
 */
export const IconSprite = memo(function IconSprite() {
  const symbols = Object.entries(ICONS)
    .map(([name, body]) => `<symbol id="i-${name}" viewBox="0 0 24 24">${body}</symbol>`)
    .join('');
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: 'absolute' }}
      dangerouslySetInnerHTML={{ __html: symbols }}
    />
  );
});

export interface IconProps {
  /** A sprite name. Unknown names (an icon stored by a newer client) fall back to `sparkles`. */
  name: IconName | (string & {});
  size?: number;
  className?: string;
  strokeWidth?: number;
  /** Icons are decorative by default; pass a title only when the icon is the sole content of something read aloud. */
  title?: string;
}

export function Icon({ name, size = 20, className, strokeWidth = 1.75, title }: IconProps) {
  const id = isIconName(name) ? name : FALLBACK;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <use href={`#i-${id}`} />
    </svg>
  );
}

export type { IconName };
