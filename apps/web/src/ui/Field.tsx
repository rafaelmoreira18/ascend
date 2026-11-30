import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

const control =
  'w-full rounded-control glass px-4 text-ink placeholder:text-faint outline-none ' +
  'transition-[border-color,background-color] duration-180 focus:border-accent/70 focus:bg-glass-hover ' +
  'aria-[invalid=true]:border-danger/70';

interface Common {
  label: string;
  hint?: ReactNode;
  /** Shown instead of the hint and announced; the border also changes, so colour is not the only signal. */
  error?: ReactNode;
  className?: string;
  /** Rendered inside the control on the right (a unit, a counter). */
  suffix?: ReactNode;
}

export type FieldProps =
  | (Common & { multiline?: false; ref?: Ref<HTMLInputElement> } & Omit<
        InputHTMLAttributes<HTMLInputElement>,
        'className'
      >)
  | (Common & { multiline: true; ref?: Ref<HTMLTextAreaElement> } & Omit<
        TextareaHTMLAttributes<HTMLTextAreaElement>,
        'className'
      >);

export function Field(props: FieldProps) {
  const id = useId();
  const { label, hint, error, className, suffix, multiline, ...rest } = props;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const shared = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy } as const;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-dim">
        {label}
      </label>
      <div className="relative">
        {multiline ? (
          <textarea
            {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)}
            {...shared}
            rows={(rest as TextareaHTMLAttributes<HTMLTextAreaElement>).rows ?? 3}
            className={cn(control, 'resize-none py-3')}
          />
        ) : (
          <input
            {...(rest as InputHTMLAttributes<HTMLInputElement>)}
            {...shared}
            className={cn(control, 'h-13', suffix ? 'pr-16' : undefined)}
          />
        )}
        {suffix ? (
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-faint">
            {suffix}
          </span>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
