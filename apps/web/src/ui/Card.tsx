import type { ElementType, HTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '@/lib/cn';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  /** Cards that respond to a tap get the hover and press treatment. */
  interactive?: boolean;
  padded?: boolean;
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}

/** Quiet glass surface: 20 px radius, 1 px border, no shadow. */
export function Card({
  as: Tag = 'div',
  interactive,
  padded = true,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      className={cn(
        'glass rounded-card',
        padded && 'p-4',
        interactive &&
          'cursor-pointer text-left transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
