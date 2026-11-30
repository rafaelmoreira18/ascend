import type {
  InsightsDay,
  InsightsHabit,
  InsightsHabitCompletion,
  InsightsHabitDay,
  InsightsHabitRate,
  InsightsHeatmap,
  InsightsOverview,
  InsightsWeekday,
} from '@ascend/contracts';
import {
  addDays,
  computeStreak,
  eachDay,
  hasScheduledHabits,
  isMeasured,
  isScheduledOn,
  isoWeekStart,
  perfectDayStreak,
  streakUnit,
  weekCount,
  weekdayOf,
} from '@ascend/domain';
import { alive, habitDays, ratio, round4, tally, type HabitDayRow } from './habit-days';
import { invalid, notFound, ok, type Ctx, type Route } from './http';
import { goalsPace } from './insights-goals';
import { insightsWheel } from './insights-wheel';
import { activeHabits, lastDays, logsOf, perfectDays, progressOf, xpByDay } from './ledger';
import type { MockHabit, MockState } from './state';

/**
 * `/insights`: the read model of the Insights tab, computed from the same rows and the same ledger as
 * every other route, so its numbers agree with Today. The definitions follow the README of the API's
 * insights module (what is expected, what is settled, how a week is judged); rules that exist in
 * `@ascend/domain` (schedules, streaks, perfect days) are called, not rewritten.
 */

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];

/** `days` of the query: 30 by default, `null` when it is not one of the periods. */
export function periodOf(query: URLSearchParams): Period | null {
  const raw = query.get('days');
  if (raw === null) return 30;
  return PERIODS.find((period) => String(period) === raw) ?? null;
}

function dailySeries(state: MockState, from: string, to: string, today: string): InsightsDay[] {
  const xp = xpByDay(state, today);
  const perfect = perfectDays(state, today);
  const byDay = new Map<string, HabitDayRow[]>();
  for (const row of habitDays(state, from, to, today))
    byDay.set(row.day, [...(byDay.get(row.day) ?? []), row]);
  return eachDay(from, to).map((day) => {
    const { scheduled, done } = tally(byDay.get(day) ?? []);
    return {
      day,
      scheduled,
      done,
      rate: ratio(done, scheduled),
      xp: xp.get(day) ?? 0,
      perfect: perfect.has(day),
    };
  });
}

function weekdayProfile(rows: ReadonlyArray<{ day: string; done: boolean }>): InsightsWeekday[] {
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    const ofDay = rows.filter((row) => weekdayOf(row.day) === weekday);
    const done = ofDay.filter((row) => row.done).length;
    return { weekday, scheduled: ofDay.length, done, rate: ratio(done, ofDay.length) };
  });
}

/**
 * A habit's completion in a period. Daily kinds count days; a weekly habit counts ISO weeks: a week
 * counts once it has closed inside the period, the current one only once its target is met.
 */
function completionOf(
  state: MockState,
  habit: MockHabit,
  rows: readonly HabitDayRow[],
  from: string,
  today: string,
): InsightsHabitCompletion {
  const unit = streakUnit(habit.kind);
  if (habit.kind !== 'weekly') {
    const { scheduled, done } = tally(rows.filter((row) => row.habit === habit));
    return { unit, scheduled, done, rate: ratio(done, scheduled) };
  }
  const logs = logsOf(state, habit);
  let scheduled = 0;
  let done = 0;
  for (let week = isoWeekStart(from); week <= today; week = addDays(week, 7)) {
    const end = addDays(week, 6);
    // A week belongs to the habit, and to the period, by the day it closes on.
    if (!alive(state, habit, end) || end < from) continue;
    const met = weekCount(logs, week) >= habit.target;
    if (end >= today && !met) continue;
    scheduled += 1;
    if (met) done += 1;
  }
  return { unit, scheduled, done, rate: ratio(done, scheduled) };
}

/** The longest run of perfect days; a day with nothing scheduled neither breaks nor extends it. */
function bestDayStreak(state: MockState, perfect: ReadonlySet<string>, today: string): number {
  const habits = activeHabits(state);
  const first = [...perfect].sort()[0];
  let best = 0;
  let run = 0;
  for (const day of first ? eachDay(first, today) : []) {
    if (perfect.has(day)) run += 1;
    else if (hasScheduledHabits(habits, day) && day !== today) run = 0;
    best = Math.max(best, run);
  }
  return best;
}

function overview(state: MockState, days: Period, today: string): InsightsOverview {
  const from = lastDays(today, days);
  const previousFrom = addDays(from, -days);
  const rows = habitDays(state, previousFrom, today, today);
  const current = rows.filter((row) => row.day >= from);
  const now = tally(current);
  const before = tally(rows.filter((row) => row.day < from));
  const rate = ratio(now.done, now.scheduled);
  const previousRate = ratio(before.done, before.scheduled);

  const perfect = perfectDays(state, today);
  const habits = activeHabits(state);
  const perfectIn = (start: string, end: string) =>
    [...perfect].filter((day) => day >= start && day <= end).length;
  const xp = xpByDay(state, today);
  const xpIn = (start: string, end: string) =>
    [...xp].reduce((sum, [day, amount]) => (day >= start && day <= end ? sum + amount : sum), 0);
  const lastPrevious = addDays(from, -1);

  // Best rate first; ties go to the habit with more to be judged by, then to its place in the list.
  const judged: InsightsHabitRate[] = state.habits
    .map((habit) => ({ habit, completion: completionOf(state, habit, current, from, today) }))
    .filter(({ habit, completion }) => !habit.archivedAt || completion.scheduled > 0)
    .sort(
      (a, b) =>
        Number(b.completion.rate !== null) - Number(a.completion.rate !== null) ||
        (b.completion.rate ?? 0) - (a.completion.rate ?? 0) ||
        b.completion.scheduled - a.completion.scheduled ||
        a.habit.position - b.habit.position,
    )
    .map(({ habit, completion }) => ({
      id: habit.id,
      name: habit.name,
      icon: habit.icon,
      kind: habit.kind,
      lifeAreaId: habit.lifeAreaId,
      ...completion,
    }));
  const ranked = judged.filter((habit) => habit.rate !== null);
  const weekdays = weekdayProfile(current);
  const bestRate = Math.max(-1, ...weekdays.map((weekday) => weekday.rate ?? -1));
  const total = xpIn(from, today);

  return {
    days,
    from,
    to: today,
    completion: {
      rate,
      ...now,
      previousRate,
      change: rate === null || previousRate === null ? null : round4(rate - previousRate),
    },
    streak: {
      // The same call Today makes, so both screens show the same number.
      current: perfectDayStreak(perfect, today, (day) => hasScheduledHabits(habits, day)),
      best: bestDayStreak(state, perfect, today),
    },
    perfectDays: { count: perfectIn(from, today), previous: perfectIn(previousFrom, lastPrevious) },
    xp: { total, previous: xpIn(previousFrom, lastPrevious), dailyAverage: Math.round(total / days) },
    progress: progressOf(state, today),
    series: dailySeries(state, from, today, today),
    habits: judged,
    bestHabitId: ranked[0]?.id ?? null,
    weakestHabitId: ranked.length > 1 ? (ranked[ranked.length - 1]?.id ?? null) : null,
    weekdays,
    bestWeekday:
      bestRate < 0 ? null : (weekdays.find((weekday) => weekday.rate === bestRate)?.weekday ?? null),
  };
}

function heatmap(state: MockState, year: number | null, today: string): InsightsHeatmap {
  const last = `${year}-12-31`;
  const from = year === null ? addDays(today, -364) : `${year}-01-01`;
  const to = year === null || last > today ? today : last;
  // A year that has not started is an empty calendar, not an error.
  const days = from <= to ? dailySeries(state, from, to, today) : [];
  const starts = [...state.habits.map((habit) => habit.startedOn), ...xpByDay(state, today).keys()].sort();
  return {
    year,
    from,
    to,
    days,
    totals: {
      activeDays: days.filter((day) => day.done > 0).length,
      perfectDays: days.filter((day) => day.perfect).length,
      xp: days.reduce((sum, day) => sum + day.xp, 0),
    },
    firstDay: starts[0] ?? null,
  };
}

function habitInsights(state: MockState, habit: MockHabit, days: Period, today: string): InsightsHabit {
  const from = lastDays(today, days);
  const logs = state.logs[habit.id] ?? {};
  const weekly = habit.kind === 'weekly';
  const counted: Array<{ day: string; done: boolean }> = [];

  const history: InsightsHabitDay[] = eachDay(from, today).map((day) => {
    const log = logs[day];
    const live = alive(state, habit, day);
    const scheduled = live && isScheduledOn(habit, day);
    const settled = day < today || log?.status === 'done' || log?.status === 'slipped';
    // A weekly habit is asked "on which weekdays do the checks happen", so every settled day of its life counts.
    if ((weekly ? live : scheduled) && settled) counted.push({ day, done: log?.status === 'done' });
    const mark: InsightsHabitDay['state'] =
      day < habit.startedOn
        ? 'before'
        : log
          ? log.status
          : weekly || !scheduled
            ? 'off'
            : day >= today
              ? 'pending'
              : 'missed';
    return { day, state: mark, value: log?.value ?? 0 };
  });

  const values = history.map((entry) => entry.value).filter((value) => value > 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    habit: {
      id: habit.id,
      name: habit.name,
      icon: habit.icon,
      kind: habit.kind,
      target: habit.target,
      unit: habit.unit,
      weekdays: habit.weekdays,
      lifeAreaId: habit.lifeAreaId,
      startedOn: habit.startedOn,
      archivedAt: habit.archivedAt,
    },
    days,
    from,
    to: today,
    streak: computeStreak(habit, logsOf(state, habit), today),
    // The same function as the habit's line in the overview, so the two can never disagree.
    completion: completionOf(state, habit, habitDays(state, from, today, today), from, today),
    history,
    weekdays: weekdayProfile(counted),
    values: isMeasured(habit.kind)
      ? {
          total,
          daysLogged: values.length,
          average: values.length ? Math.round((total / values.length) * 10) / 10 : 0,
          best: Math.max(0, ...values),
        }
      : null,
  };
}

export const insightsRoute: Route = (ctx: Ctx) => {
  const { state, is, query, today } = ctx;
  if (!ctx.path.startsWith('/insights/') || ctx.method !== 'GET') return null;

  if (is('GET', /^\/insights\/goals$/)) return ok(goalsPace(state, today));

  if (is('GET', /^\/insights\/heatmap$/)) {
    const raw = query.get('year');
    const year = raw === null ? null : Number(raw);
    if (year !== null && (!Number.isInteger(year) || year < 2000 || year > 2100))
      return invalid({ year: ['min'] });
    return ok(heatmap(state, year, today));
  }

  const days = periodOf(query);
  if (days === null) return invalid({ days: ['isIn'] });
  if (is('GET', /^\/insights\/overview$/)) return ok(overview(state, days, today));
  if (is('GET', /^\/insights\/wheel$/)) return ok(insightsWheel(state, days, today));

  const habitMatch = is('GET', /^\/insights\/habits\/([^/]+)$/);
  if (habitMatch) {
    const habit = state.habits.find((item) => item.id === habitMatch[1]);
    return habit ? ok(habitInsights(state, habit, days, today)) : notFound();
  }
  return null;
};
