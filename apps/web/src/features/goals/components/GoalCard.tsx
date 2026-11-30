import type { Goal, LifeArea } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Chip, Icon, ProgressBar } from '@/ui';
import { areaColor } from '../group';
import { deadlineLabel } from '../tasks';

export interface GoalCardProps {
  goal: Goal;
  area: LifeArea | null;
  today: string;
}

/**
 * A goal in the list: a strip in the hue of its area, the title, the measurable result, how far the
 * tasks are and how many days are left. The whole card opens the goal.
 */
export function GoalCard({ goal, area, today }: GoalCardProps) {
  const { t } = useTranslation();
  const color = areaColor(area?.color);
  const deadline = goal.status === 'active' ? deadlineLabel(goal.targetDate, today) : null;
  const percent = Math.round(goal.progress * 100);

  return (
    <li>
      <Link
        to={`/goals/${goal.id}`}
        className="glass relative block overflow-hidden rounded-card transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]"
      >
        <span
          className="block h-14"
          style={{
            backgroundImage: `linear-gradient(120deg, color-mix(in oklab, ${color} 30%, transparent), color-mix(in oklab, ${color} 4%, transparent) 70%)`,
          }}
          aria-hidden="true"
        />
        <span
          className="glass-dense absolute left-4 top-8 flex size-11 items-center justify-center rounded-control"
          style={{ color }}
          aria-hidden="true"
        >
          <Icon name={area?.icon ?? 'flag'} size={22} />
        </span>
        <span className="absolute right-3 top-3">
          {goal.status === 'achieved' ? (
            <Chip tone="success" icon="check">
              {t('goals:status.achieved')}
            </Chip>
          ) : goal.status === 'archived' ? (
            <Chip icon="archive">{t('goals:status.archived')}</Chip>
          ) : deadline ? (
            <Chip tone={deadline.tone} icon="calendar">
              {t(`goals:card.${deadline.key}`, { count: deadline.count })}
            </Chip>
          ) : null}
        </span>

        <span className="block px-4 pb-4 pt-7">
          <span className="block font-display text-lg font-medium leading-snug tracking-tight text-ink">
            {goal.title}
          </span>
          <span className="mt-1 line-clamp-2 block text-sm text-dim">{goal.result}</span>

          <span className="mt-4 flex items-center gap-3">
            <ProgressBar
              value={goal.progress}
              tone="aurora"
              label={t('goals:card.progress', { done: goal.taskDone, total: goal.taskTotal })}
              className="flex-1"
            />
            <span className="num w-10 text-right text-sm font-medium text-ink">
              {t('goals:card.percent', { value: percent })}
            </span>
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-dim">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="check" size={13} />
              {goal.taskTotal > 0
                ? t('goals:card.tasks', { done: goal.taskDone, total: goal.taskTotal })
                : t('goals:card.noTasks')}
            </span>
            {goal.habitCount > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <Icon name="repeat" size={13} />
                {goal.habitRate === null
                  ? t('goals:card.habits', { count: goal.habitCount })
                  : t('goals:card.habitRate', { value: Math.round(goal.habitRate * 100) })}
              </span>
            ) : null}
          </span>
        </span>
      </Link>
    </li>
  );
}
