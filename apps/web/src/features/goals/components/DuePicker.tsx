import { useTranslation } from 'react-i18next';
import { Chip } from '@/ui';
import type { DueChoice } from '../tasks';

export interface DuePickerProps {
  choice: DueChoice;
  date: string;
  onChange: (choice: DueChoice, date: string) => void;
}

/** When a task is due: the two answers people give most, one tap each, or any date. */
export function DuePicker({ choice, date, onChange }: DuePickerProps) {
  const { t } = useTranslation();
  const quick: DueChoice[] = ['none', 'today', 'tomorrow'];
  return (
    <div role="group" aria-label={t('goals:tasks.dueLabel')} className="flex flex-wrap items-center gap-2">
      {quick.map((option) => (
        <Chip key={option} selected={choice === option} onClick={() => onChange(option, date)}>
          {t(`goals:tasks.dueChoice.${option}`)}
        </Chip>
      ))}
      <label
        className={
          choice === 'date'
            ? 'relative inline-flex min-h-9 items-center rounded-full border border-accent/50 bg-accent/15 px-3 text-xs font-medium text-ink'
            : 'relative inline-flex min-h-9 items-center rounded-full border border-line bg-glass px-3 text-xs font-medium text-dim'
        }
      >
        <span className="sr-only">{t('goals:tasks.dueChoice.date')}</span>
        <input
          type="date"
          value={choice === 'date' ? date : ''}
          onChange={(event) => onChange(event.target.value ? 'date' : 'none', event.target.value)}
          className="bg-transparent text-xs outline-none"
        />
      </label>
    </div>
  );
}
