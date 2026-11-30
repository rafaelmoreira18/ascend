export interface HabitValuesRow {
  total: number;
  days_logged: number;
  average: number;
  best: number;
}

/**
 * What a count or timed habit added up to in a range: the total, the number of days with a value, the
 * average of those days and the best day. Reads `habit_logs` by its (habit_id, day) key.
 *
 * Parameters: $1 habit id, $2 first day, $3 last day.
 */
export const HABIT_VALUES_SQL = `
  SELECT coalesce(sum(value), 0)::int            AS total,
         count(*)::int                           AS days_logged,
         coalesce(round(avg(value), 1), 0)::float8 AS average,
         coalesce(max(value), 0)::int            AS best
  FROM habit_logs
  WHERE habit_id = $1 AND day BETWEEN $2::date AND $3::date AND value > 0`;
