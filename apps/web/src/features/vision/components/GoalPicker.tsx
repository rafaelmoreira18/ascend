import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { goalsQuery } from '@/features/goals/api';
import { Chip } from '@/ui';

interface Props {
  value: string | null;
  onChange: (goalId: string | null) => void;
}

/** Which goal an image stands for: the user's active goals as chips, or none. Hidden while there are no goals. */
export function GoalPicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  const goals = useQuery(goalsQuery);
  const options = (goals.data ?? []).filter((goal) => goal.status === 'active' || goal.id === value);
  if (options.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={t('vision:fields.goal')}>
      <span className="text-sm font-medium text-dim">{t('vision:fields.goal')}</span>
      <div className="flex flex-wrap gap-2">
        <Chip selected={value === null} onClick={() => onChange(null)}>
          {t('vision:fields.noGoal')}
        </Chip>
        {options.map((goal) => (
          <Chip
            key={goal.id}
            icon="flag"
            selected={value === goal.id}
            onClick={() => onChange(goal.id)}
            className="max-w-full [&]:overflow-hidden"
          >
            <span className="truncate">{goal.title}</span>
          </Chip>
        ))}
      </div>
    </div>
  );
}
