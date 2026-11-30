import type { Goal, LifeArea, WheelAssessment } from '@ascend/contracts';

export interface GoalSection {
  /** `null` gathers the goals that belong to no area. */
  area: LifeArea | null;
  /** Score of the area in the latest assessment, when it has one. */
  score: number | null;
  goals: Goal[];
}

/**
 * Goals grouped by life area, in the order of the wheel (archived areas after the active ones, goals
 * without an area last). Areas without goals are left out: the wheel already shows them.
 */
export function groupGoals(
  goals: readonly Goal[],
  areas: readonly LifeArea[],
  latest?: WheelAssessment | null,
): GoalSection[] {
  const scores = new Map(latest?.scores.map((item) => [item.lifeAreaId, item.score]));
  const known = new Set(areas.map((area) => area.id));
  const sections: GoalSection[] = areas.map((area) => ({
    area,
    score: scores.get(area.id) ?? null,
    goals: goals.filter((goal) => goal.lifeAreaId === area.id),
  }));
  const loose = goals.filter((goal) => !goal.lifeAreaId || !known.has(goal.lifeAreaId));
  if (loose.length > 0) sections.push({ area: null, score: null, goals: loose });
  return sections.filter((section) => section.goals.length > 0);
}

export type GoalFilter = 'active' | 'achieved' | 'archived';

export function countByStatus(goals: readonly Goal[]): Record<GoalFilter, number> {
  const counts: Record<GoalFilter, number> = { active: 0, achieved: 0, archived: 0 };
  for (const goal of goals) counts[goal.status] += 1;
  return counts;
}

/** The token of an area hue, for inline styles: components never write a colour themselves. */
export function areaColor(color: string | null | undefined): string {
  return color ? `var(--area-${color})` : 'var(--accent)';
}
