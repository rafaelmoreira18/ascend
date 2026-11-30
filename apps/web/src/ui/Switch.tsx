import { cn } from '@/lib/cn';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-8 w-13 shrink-0 items-center rounded-full border transition-colors duration-180',
        'before:absolute before:-inset-2 before:content-[""] disabled:opacity-40',
        checked ? 'border-accent/60 bg-accent/25' : 'border-line bg-glass',
      )}
    >
      <span
        className={cn(
          'ml-1 size-6 rounded-full transition-transform duration-180 ease-out',
          checked ? 'translate-x-5 bg-accent' : 'translate-x-0 bg-faint',
        )}
      />
    </button>
  );
}
