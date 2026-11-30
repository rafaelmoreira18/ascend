import { Injectable } from '@nestjs/common';
import type { Day, HabitKind } from '@ascend/domain';
import { Db } from '../../database/db.service';
import type { Period } from './period';
import type { AreaEffortRow } from './sql/area-effort.sql';
import { AREA_EFFORT_SQL } from './sql/area-effort.sql';
import type { DailySeriesRow } from './sql/daily-series.sql';
import { DAILY_SERIES_SQL } from './sql/daily-series.sql';
import type { DayStreakRow } from './sql/day-streak.sql';
import { DAY_STREAK_SQL } from './sql/day-streak.sql';
import type { FirstDayRow } from './sql/first-day.sql';
import { FIRST_DAY_SQL } from './sql/first-day.sql';
import type { GoalPaceRow } from './sql/goal-pace.sql';
import { GOAL_PACE_SQL, PACE_TOLERANCE } from './sql/goal-pace.sql';
import type { HabitHistoryRow } from './sql/habit-history.sql';
import { HABIT_HISTORY_SQL } from './sql/habit-history.sql';
import type { HabitRankingRow } from './sql/habit-ranking.sql';
import { HABIT_RANKING_SQL } from './sql/habit-ranking.sql';
import type { HabitStreakRow } from './sql/habit-streak.sql';
import { HABIT_STREAK_SQL } from './sql/habit-streak.sql';
import type { HabitValuesRow } from './sql/habit-values.sql';
import { HABIT_VALUES_SQL } from './sql/habit-values.sql';
import type { HabitWeekdayRow } from './sql/habit-weekdays.sql';
import { HABIT_WEEKDAYS_SQL } from './sql/habit-weekdays.sql';
import type { PeriodSummaryRow } from './sql/period-summary.sql';
import { PERIOD_SUMMARY_SQL } from './sql/period-summary.sql';
import type { WeekdayProfileRow } from './sql/weekday-profile.sql';
import { WEEKDAY_PROFILE_SQL } from './sql/weekday-profile.sql';
import type { WheelHistoryRow } from './sql/wheel-history.sql';
import { WHEEL_HISTORY_SQL } from './sql/wheel-history.sql';

/** Who is asking and when: every query judges days as of the user's today, in the user's time zone. */
export interface Clock {
  today: Day;
  timezone: string;
}

export interface InsightHabitRow {
  id: string;
  name: string;
  icon: string;
  kind: HabitKind;
  target: number;
  unit: string | null;
  weekdays: number[];
  life_area_id: string | null;
  started_on: Day;
  archived_at: Date | null;
}

/**
 * Runs the read-only queries of the module; the statements live one per file in `sql/`. Nothing here
 * writes, and row level security scopes every statement to the user of the request.
 */
@Injectable()
export class InsightsSql {
  constructor(private readonly db: Db) {}

  async periodSummary(period: Period, clock: Clock): Promise<PeriodSummaryRow> {
    const row = await this.db.one<PeriodSummaryRow>(PERIOD_SUMMARY_SQL, [
      period.previousFrom,
      period.to,
      clock.today,
      clock.timezone,
      period.from,
    ]);
    return row!;
  }

  dailySeries(from: Day, to: Day, clock: Clock): Promise<DailySeriesRow[]> {
    return this.db.query(DAILY_SERIES_SQL, [from, to, clock.today, clock.timezone]);
  }

  async dayStreak(since: Day, today: Day): Promise<DayStreakRow> {
    return (await this.db.one<DayStreakRow>(DAY_STREAK_SQL, [since, today]))!;
  }

  habitRanking(from: Day, to: Day, clock: Clock): Promise<HabitRankingRow[]> {
    return this.db.query(HABIT_RANKING_SQL, [from, to, clock.today, clock.timezone]);
  }

  weekdayProfile(from: Day, to: Day, clock: Clock): Promise<WeekdayProfileRow[]> {
    return this.db.query(WEEKDAY_PROFILE_SQL, [from, to, clock.today, clock.timezone]);
  }

  async firstDay(): Promise<Day | null> {
    return (await this.db.one<FirstDayRow>(FIRST_DAY_SQL))?.first_day ?? null;
  }

  wheelHistory(): Promise<WheelHistoryRow[]> {
    return this.db.query(WHEEL_HISTORY_SQL);
  }

  areaEffort(from: Day, to: Day): Promise<AreaEffortRow[]> {
    return this.db.query(AREA_EFFORT_SQL, [from, to]);
  }

  goalPace(from: Day, to: Day, clock: Clock): Promise<GoalPaceRow[]> {
    return this.db.query(GOAL_PACE_SQL, [from, to, clock.today, clock.timezone, PACE_TOLERANCE]);
  }

  habit(id: string): Promise<InsightHabitRow | undefined> {
    return this.db.one(
      `SELECT id, name, icon, kind, target, unit, weekdays, life_area_id, started_on, archived_at
       FROM habits WHERE id = $1`,
      [id],
    );
  }

  habitHistory(id: string, from: Day, to: Day, clock: Clock): Promise<HabitHistoryRow[]> {
    return this.db.query(HABIT_HISTORY_SQL, [id, from, to, clock.today, clock.timezone]);
  }

  habitWeekdays(id: string, from: Day, to: Day, clock: Clock): Promise<HabitWeekdayRow[]> {
    return this.db.query(HABIT_WEEKDAYS_SQL, [id, from, to, clock.today, clock.timezone]);
  }

  async habitValues(id: string, from: Day, to: Day): Promise<HabitValuesRow> {
    return (await this.db.one<HabitValuesRow>(HABIT_VALUES_SQL, [id, from, to]))!;
  }

  async habitStreak(id: string, today: Day): Promise<HabitStreakRow> {
    return (await this.db.one<HabitStreakRow>(HABIT_STREAK_SQL, [id, today]))!;
  }
}
