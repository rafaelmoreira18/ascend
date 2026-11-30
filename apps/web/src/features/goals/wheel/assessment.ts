import type { LifeArea, WheelAssessment, WheelAssessmentInput } from '@ascend/contracts';
import { daysBetween, lowestAreas, wheelAverage } from '@ascend/domain';
import type { RadarAxis, RadarSeries } from '@/ui';

/** Where the dial starts for an area nobody has rated yet: the middle, so both directions are one drag away. */
export const NEUTRAL_SCORE = 5;

/** After this many days the wheel asks to be assessed again ("about monthly"). */
export const REASSESS_AFTER_DAYS = 30;

export type Scores = Record<string, number>;

export function scoresOf(assessment: WheelAssessment | null | undefined): Scores {
  return Object.fromEntries(assessment?.scores.map((item) => [item.lifeAreaId, item.score]) ?? []);
}

/** The dial of each area starts where the person left it last time. */
export function startingScores(areas: readonly LifeArea[], previous?: WheelAssessment | null): Scores {
  const last = scoresOf(previous);
  return Object.fromEntries(areas.map((area) => [area.id, last[area.id] ?? NEUTRAL_SCORE]));
}

export function toInput(areas: readonly LifeArea[], scores: Scores, note: string): WheelAssessmentInput {
  return {
    scores: areas.map((area) => ({ lifeAreaId: area.id, score: scores[area.id] ?? NEUTRAL_SCORE })),
    note: note.trim() || null,
  };
}

export type ScoreBand = 'empty' | 'low' | 'fair' | 'good' | 'great';

/** The word that goes with a score, so the number is not the only thing the person reads. */
export function scoreBand(score: number): ScoreBand {
  if (score <= 2) return 'empty';
  if (score <= 4) return 'low';
  if (score <= 6) return 'fair';
  if (score <= 8) return 'good';
  return 'great';
}

/** Change of an area since the previous assessment, or `null` when it was not rated then. */
export function deltaOf(areaId: string, scores: Scores, previous: Scores): number | null {
  const before = previous[areaId];
  const now = scores[areaId];
  return before === undefined || now === undefined ? null : now - before;
}

export function averageOf(areas: readonly LifeArea[], scores: Scores): number | null {
  return wheelAverage(
    areas.flatMap((area) =>
      scores[area.id] === undefined ? [] : [{ lifeAreaId: area.id, score: scores[area.id] as number }],
    ),
  );
}

/** The areas to suggest a goal for, from scores that are not saved yet. */
export function lowestOf(areas: readonly LifeArea[], scores: Scores): string[] {
  return lowestAreas(
    areas.map((area) => ({ lifeAreaId: area.id, score: scores[area.id] ?? NEUTRAL_SCORE })),
    areas.map((area) => area.id),
  );
}

export function isStale(lastDay: string | undefined, today: string): boolean {
  return lastDay === undefined || daysBetween(lastDay, today) >= REASSESS_AFTER_DAYS;
}

/** Axes and series of the radar: the current scores luminous, the previous ones as a ghost behind. */
export function radarData(
  areas: readonly LifeArea[],
  current: Scores,
  previous: Scores | null,
  labels: { current: string; previous: string },
): { axes: RadarAxis[]; series: RadarSeries[] } {
  const axes = areas.map((area) => ({ key: area.id, label: area.name, color: area.color }));
  const values = (scores: Scores) => areas.map((area) => scores[area.id] ?? 0);
  const series: RadarSeries[] = [];
  if (previous && areas.some((area) => previous[area.id] !== undefined)) {
    series.push({ key: 'previous', label: labels.previous, values: values(previous), variant: 'ghost' });
  }
  series.push({ key: 'current', label: labels.current, values: values(current), variant: 'main' });
  return { axes, series };
}
