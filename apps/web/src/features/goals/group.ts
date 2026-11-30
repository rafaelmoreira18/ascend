import type { Goal, ImageFile, LifeArea, VisionItem, WheelAssessment } from '@ascend/contracts';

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

/**
 * The picture of each goal, by goal id. A goal names its cover (`imageFileId`); file URLs only travel
 * with the vision board, so the cover is looked up there, and a goal without one takes the first board
 * image linked to it. Goals with no picture are absent.
 */
export function goalCovers(goals: readonly Goal[], board: readonly VisionItem[]): Map<string, ImageFile> {
  const byFile = new Map(board.map((item) => [item.image.id, item.image]));
  const covers = new Map<string, ImageFile>();
  const ordered = [...board].sort((a, b) => a.position - b.position);
  for (const goal of goals) {
    const cover =
      (goal.imageFileId ? byFile.get(goal.imageFileId) : undefined) ??
      ordered.find((item) => item.goalId === goal.id)?.image;
    if (cover) covers.set(goal.id, cover);
  }
  return covers;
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
