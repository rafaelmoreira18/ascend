import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icons/Icon';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

export interface SegmentedProps<T extends string> {
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange: (value: T) => void;
  /** Names the group for assistive technology. */
  label: string;
  /** `radio` picks a value (settings, filters); `tabs` switches the panel below it. */
  semantics?: 'radio' | 'tabs';
  /** Lets the row scroll sideways instead of squeezing when the options do not fit. */
  scrollable?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * One row of mutually exclusive options with a thumb that slides to the selection. Arrow keys move the
 * selection, as in a native radio group.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  semantics = 'radio',
  scrollable = false,
  size = 'md',
  className,
}: SegmentedProps<T>) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const node = refs.current.get(value);
      if (node) setThumb({ left: node.offsetLeft, width: node.offsetWidth });
    };
    measure();
    // Fonts and translations change the widths after the first paint.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    const parent = refs.current.get(value)?.parentElement;
    if (observer && parent) observer.observe(parent);
    return () => observer?.disconnect();
  }, [value, options]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = options.findIndex((option) => option.value === value);
    const delta =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (!delta) return;
    event.preventDefault();
    const next = options[(index + delta + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    refs.current.get(next.value)?.focus();
  };

  const tabs = semantics === 'tabs';
  return (
    <div
      role={tabs ? 'tablist' : 'radiogroup'}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        'glass relative flex rounded-control p-1',
        scrollable ? 'no-scrollbar overflow-x-auto' : 'w-full',
        className,
      )}
    >
      {thumb ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-0 rounded-[10px] border border-line bg-glass-hover transition-[transform,width] duration-180 ease-out"
          style={{ width: thumb.width, transform: `translateX(${thumb.left}px)` }}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              if (node) refs.current.set(option.value, node);
              else refs.current.delete(option.value);
            }}
            type="button"
            role={tabs ? 'tab' : 'radio'}
            aria-checked={tabs ? undefined : selected}
            aria-selected={tabs ? selected : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 font-medium',
              'transition-colors duration-180',
              size === 'sm' ? 'min-h-9 text-xs' : 'min-h-11 text-sm',
              scrollable ? 'shrink-0' : 'min-w-0 flex-1',
              selected ? 'text-ink' : 'text-dim hover:text-ink',
            )}
          >
            {option.icon ? <Icon name={option.icon} size={16} /> : null}
            <span className={scrollable ? undefined : 'truncate'}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** `Tabs` is the same control announced as a tab list. */
export function Tabs<T extends string>(props: Omit<SegmentedProps<T>, 'semantics'>) {
  return <Segmented {...props} semantics="tabs" />;
}
