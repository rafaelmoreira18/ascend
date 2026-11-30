import type { InsightsWheel, InsightsWheelAssessment } from '@ascend/contracts';
import { wheelAverage } from '@ascend/domain';
import { activeAreas } from './life';
import { lastDays } from './ledger';
import type { MockState } from './state';

/**
 * `GET /insights/wheel`: every assessment with the change of each score since the first and since the
 * previous one, and where the effort of the period went (habit check-ins and tasks done per area).
 */
export function insightsWheel(state: MockState, days: 7 | 30 | 90, today: string): InsightsWheel {
  const from = lastDays(today, days);
  const inPeriod = (day: string | null): boolean => day !== null && day >= from && day <= today;
  const areas = activeAreas(state);
  const goalArea = new Map(state.goals.map((goal) => [goal.id, goal.lifeAreaId]));

  const effort = new Map<string, { habitCompletions: number; tasksDone: number }>(
    areas.map((area) => [area.id, { habitCompletions: 0, tasksDone: 0 }]),
  );
  for (const habit of state.habits) {
    // A habit without an area of its own counts for the area of its goal.
    const entry = effort.get(habit.lifeAreaId ?? goalArea.get(habit.goalId ?? '') ?? '');
    if (!entry) continue;
    for (const [day, log] of Object.entries(state.logs[habit.id] ?? {}))
      if (log.status === 'done' && inPeriod(day)) entry.habitCompletions += 1;
  }
  for (const task of state.tasks) {
    const entry = effort.get(goalArea.get(task.goalId) ?? '');
    if (entry && inPeriod(task.doneOn)) entry.tasksDone += 1;
  }
  const all = [...effort.values()].reduce((sum, entry) => sum + entry.habitCompletions + entry.tasksDone, 0);

  const first = new Map<string, number>();
  const latest = new Map<string, number>();
  const assessments: InsightsWheelAssessment[] = [...state.assessments]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((assessment) => {
      const scoreOf = new Map(assessment.scores.map((score) => [score.lifeAreaId, score.score]));
      return {
        id: assessment.id,
        assessedOn: assessment.day,
        average: wheelAverage(assessment.scores) ?? 0,
        scores: areas.flatMap((area) => {
          const score = scoreOf.get(area.id);
          if (score === undefined) return [];
          const previous = latest.get(area.id);
          if (!first.has(area.id)) first.set(area.id, score);
          latest.set(area.id, score);
          return [
            {
              areaId: area.id,
              score,
              changeSinceFirst: score - (first.get(area.id) ?? score),
              changeSincePrevious: previous === undefined ? null : score - previous,
            },
          ];
        }),
      };
    });

  return {
    days,
    from,
    to: today,
    areas: areas.map((area) => {
      const { habitCompletions = 0, tasksDone = 0 } = effort.get(area.id) ?? {};
      const firstScore = first.get(area.id) ?? null;
      const latestScore = latest.get(area.id) ?? null;
      return {
        id: area.id,
        key: area.key,
        name: area.name,
        color: area.color,
        icon: area.icon,
        firstScore,
        latestScore,
        change: firstScore === null || latestScore === null ? null : latestScore - firstScore,
        effort: {
          habitCompletions,
          tasksDone,
          share: all > 0 ? Math.round(((habitCompletions + tasksDone) / all) * 10_000) / 10_000 : 0,
        },
      };
    }),
    assessments,
  };
}
