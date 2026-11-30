import type { GoalPace, InsightsGoal } from '@ascend/contracts';
import { addDays, daysBetween, daysLeft, goalProgress } from '@ascend/domain';
import { habitDays, ratio, round4, tally } from './habit-days';
import { activeHabits, lastDays } from './ledger';
import type { MockState } from './state';

/** `GET /insights/goals`: each active goal's progress against the time it has used up. */

const GOAL_WINDOW_DAYS = 30;
/** Progress this far ahead of (or behind) the share of time elapsed stops being "on track". */
const PACE_TOLERANCE = 0.1;

function paceOf(total: number, done: number, target: string | null, lead: number, today: string): GoalPace {
  if (total === 0) return 'unplanned';
  if (done === total) return 'complete';
  if (target === null) return 'open';
  if (target < today) return 'overdue';
  if (lead >= PACE_TOLERANCE) return 'ahead';
  return lead <= -PACE_TOLERANCE ? 'behind' : 'on_track';
}

export function goalsPace(state: MockState, today: string): InsightsGoal[] {
  const windowFrom = lastDays(today, GOAL_WINDOW_DAYS);
  const rows = habitDays(state, windowFrom, today, today);
  return state.goals
    .filter((goal) => goal.status === 'active')
    .sort((a, b) => a.position - b.position)
    .map((goal) => {
      const tasks = state.tasks.filter((task) => task.goalId === goal.id);
      const done = tasks.filter((task) => task.doneOn).length;
      const progress = goalProgress(done, tasks.length);
      const span = goal.targetDate ? daysBetween(goal.startedOn, goal.targetDate) : null;
      const gone = daysBetween(goal.startedOn, today);
      const elapsed = span === null ? null : span <= 0 ? 1 : Math.min(1, Math.max(0, gone / span));
      const linked = tally(rows.filter((row) => row.habit.goalId === goal.id));
      return {
        id: goal.id,
        title: goal.title,
        lifeAreaId: goal.lifeAreaId,
        startedOn: goal.startedOn,
        targetDate: goal.targetDate,
        tasksTotal: tasks.length,
        tasksDone: done,
        tasksDoneRecently: tasks.filter((task) => task.doneOn && task.doneOn >= windowFrom).length,
        progress: round4(progress),
        elapsed: elapsed === null ? null : round4(elapsed),
        daysLeft: daysLeft(goal.targetDate, today),
        pace: paceOf(tasks.length, done, goal.targetDate, progress - (elapsed ?? 0), today),
        // When the last task gets done if tasks keep being completed at the average rate so far.
        projectedOn:
          done > 0 && done < tasks.length && gone > 0
            ? addDays(goal.startedOn, Math.ceil((gone * tasks.length) / done))
            : null,
        habitsLinked: activeHabits(state).filter((habit) => habit.goalId === goal.id).length,
        habitRate: ratio(linked.done, linked.scheduled),
      };
    });
}
