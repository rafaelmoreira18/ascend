/** Life Wheel rules: what an assessment must contain and what it suggests. */

export const WHEEL_MIN_SCORE = 0;
export const WHEEL_MAX_SCORE = 10;

/** A wheel needs at least three spokes to be a shape. */
export const MIN_ACTIVE_AREAS = 3;
/** Past this the wheel stops being readable on a phone. */
export const MAX_ACTIVE_AREAS = 14;

/** How many areas an assessment points at with "set a goal here". */
export const WHEEL_SUGGESTIONS = 2;

export interface AreaScore {
  lifeAreaId: string;
  score: number;
}

export function isWheelScore(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= WHEEL_MIN_SCORE &&
    value <= WHEEL_MAX_SCORE
  );
}

/**
 * The areas an assessment suggests working on: the lowest scores, lowest first. Ties go to the area that
 * comes first in the wheel (`order`), so the suggestion is stable between reads.
 */
export function lowestAreas(
  scores: readonly AreaScore[],
  order: readonly string[],
  count: number = WHEEL_SUGGESTIONS,
): string[] {
  const rank = new Map(order.map((id, index) => [id, index]));
  const at = (id: string) => rank.get(id) ?? Number.MAX_SAFE_INTEGER;
  return scores
    .filter((item) => rank.has(item.lifeAreaId))
    .sort((a, b) => a.score - b.score || at(a.lifeAreaId) - at(b.lifeAreaId))
    .slice(0, count)
    .map((item) => item.lifeAreaId);
}

/** Mean score with one decimal, or `null` for an empty assessment. */
export function wheelAverage(scores: readonly AreaScore[]): number | null {
  if (scores.length === 0) return null;
  const total = scores.reduce((sum, item) => sum + item.score, 0);
  return Math.round((total / scores.length) * 10) / 10;
}

export type AssessmentProblem = 'incomplete' | 'unknownArea' | 'duplicateArea' | 'scoreOutOfRange';

/**
 * An assessment scores every active area exactly once, each from 0 to 10. Returns the first rule broken,
 * or `null` when the scores can be stored.
 */
export function checkAssessment(
  scores: readonly AreaScore[],
  activeAreaIds: readonly string[],
): AssessmentProblem | null {
  const active = new Set(activeAreaIds);
  const seen = new Set<string>();
  for (const item of scores) {
    if (!isWheelScore(item.score)) return 'scoreOutOfRange';
    if (!active.has(item.lifeAreaId)) return 'unknownArea';
    if (seen.has(item.lifeAreaId)) return 'duplicateArea';
    seen.add(item.lifeAreaId);
  }
  return seen.size === active.size ? null : 'incomplete';
}

/**
 * The stable key of a new area: a slug of its name, numbered when the user already has one like it
 * (`travel`, `travel-2`). Names without a latin letter or digit fall back to `area`.
 */
export function areaKeyFor(name: string, taken: ReadonlySet<string>): string {
  const slug =
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'area';
  if (!taken.has(slug)) return slug;
  for (let n = 2; ; n += 1) {
    const candidate = `${slug}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
