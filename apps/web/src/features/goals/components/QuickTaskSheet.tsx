import { useState } from 'react';
import type { Goal } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Button, Chip, Sheet, toast } from '@/ui';
import { TaskComposer } from './TaskComposer';

export interface QuickTaskSheetProps {
  open: boolean;
  onClose: () => void;
  /** Active goals. */
  goals: Goal[];
  today: string;
  onCreateGoal: () => void;
}

/** "Add a task" from the quick log: pick the goal it serves, write it, done. Due today by default. */
export function QuickTaskSheet({ open, onClose, goals, today, onCreateGoal }: QuickTaskSheetProps) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const goalId = goals.some((goal) => goal.id === picked) ? picked : (goals[0]?.id ?? null);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('goals:quickTask.title')}
      description={t('goals:quickTask.subtitle')}
      closeLabel={t('common:actions.close')}
    >
      {goalId ? (
        <div className="flex flex-col gap-4 pt-1">
          <div role="group" aria-label={t('goals:quickTask.goalLabel')} className="flex flex-wrap gap-2">
            {goals.map((goal) => (
              <Chip key={goal.id} selected={goal.id === goalId} onClick={() => setPicked(goal.id)}>
                {goal.title}
              </Chip>
            ))}
          </div>
          <TaskComposer
            key={goalId}
            goalId={goalId}
            today={today}
            defaultDue="today"
            autoFocus
            onAdded={() => {
              toast(t('goals:quickTask.added'), { tone: 'success' });
              onClose();
            }}
          />
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4 pt-1">
          <p className="text-sm text-dim">{t('goals:quickTask.noGoals')}</p>
          <Button variant="primary" icon="plus" onClick={onCreateGoal}>
            {t('goals:list.newGoal')}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
