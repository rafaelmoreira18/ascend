import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/ui';
import { useCreateTask } from '../api';
import { dueOf, type DueChoice } from '../tasks';
import { DuePicker } from './DuePicker';

export interface TaskComposerProps {
  goalId: string;
  today: string;
  /** Which date a new task starts with (the quick-log sheet proposes today). */
  defaultDue?: DueChoice;
  autoFocus?: boolean;
  onAdded?: () => void;
}

/** One line to add a task: type, optionally say when, press enter. It stays ready for the next one. */
export function TaskComposer({ goalId, today, defaultDue = 'none', autoFocus, onAdded }: TaskComposerProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [choice, setChoice] = useState<DueChoice>(defaultDue);
  const [date, setDate] = useState('');
  const [active, setActive] = useState(Boolean(autoFocus));
  const create = useCreateTask();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || create.isPending) return;
    create.mutate(
      { goalId, input: { title: trimmed, dueOn: dueOf(choice, today, date) } },
      {
        onSuccess: () => {
          setTitle('');
          onAdded?.();
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onFocus={() => setActive(true)}
          maxLength={200}
          enterKeyHint="done"
          aria-label={t('goals:tasks.addLabel')}
          placeholder={t('goals:tasks.addPlaceholder')}
          data-autofocus={autoFocus ? '' : undefined}
          className="glass h-13 min-w-0 flex-1 rounded-control px-4 text-ink outline-none transition-colors duration-180 placeholder:text-faint focus:border-accent/70 focus:bg-glass-hover"
        />
        <IconButton
          type="submit"
          icon="plus"
          variant={title.trim() ? 'primary' : 'glass'}
          label={t('goals:tasks.add')}
          disabled={!title.trim() || create.isPending}
        />
      </div>
      {active || title ? (
        <DuePicker
          choice={choice}
          date={date}
          onChange={(nextChoice, nextDate) => {
            setChoice(nextChoice);
            setDate(nextDate);
          }}
        />
      ) : null}
    </form>
  );
}
