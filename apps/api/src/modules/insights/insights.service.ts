import { Injectable } from '@nestjs/common';
import { addDays, dayOf, isMeasured, streakUnit } from '@ascend/domain';
import type { AuthContext } from '../../common/auth-context';
import { notFound } from '../../common/app-error';
import { XpService } from '../xp/xp.service';
import type { InsightsGoalDto } from './dto/goals.dto';
import type { InsightsHabitDto } from './dto/habit-insights.dto';
import type { InsightsHeatmapDto } from './dto/heatmap.dto';
import type { InsightsHabitRateDto, InsightsOverviewDto } from './dto/overview.dto';
import type { InsightsWheelDto } from './dto/wheel.dto';
import type { Clock } from './insights.sql';
import { InsightsSql } from './insights.sql';
import type { InsightPeriod } from './period';
import { DEFAULT_INSIGHT_PERIOD, STREAK_LOOKBACK_DAYS, heatmapRange, periodEnding } from './period';
import type { HabitRankingRow } from './sql/habit-ranking.sql';

/** Days the goals view measures linked habits and recent tasks over, as the scope defines it. */
const GOAL_WINDOW_DAYS = 30;

const ratio = (done: number, scheduled: number): number | null =>
  scheduled > 0 ? Math.round((done / scheduled) * 10_000) / 10_000 : null;

function toHabitRate(row: HabitRankingRow): InsightsHabitRateDto {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    kind: row.kind,
    lifeAreaId: row.life_area_id,
    unit: streakUnit(row.kind),
    scheduled: row.scheduled,
    done: row.done,
    rate: row.rate,
  };
}

/**
 * The Insights read model. Every number is computed by PostgreSQL (see `sql/`); this class decides the
 * period, runs the queries inside the request's transaction and shapes the rows into the API's answer.
 * It reads the tables of habits, goals, the wheel and the ledger, and writes nothing.
 */
@Injectable()
export class InsightsService {
  constructor(
    private readonly sql: InsightsSql,
    private readonly xp: XpService,
  ) {}

  /** "Today" is a property of the person, not of the server: it comes from the user's time zone. */
  private clock(user: AuthContext): Clock {
    return { today: dayOf(new Date(), user.timezone), timezone: user.timezone };
  }

  async overview(
    user: AuthContext,
    days: InsightPeriod = DEFAULT_INSIGHT_PERIOD,
  ): Promise<InsightsOverviewDto> {
    const clock = this.clock(user);
    const period = periodEnding(clock.today, days);

    const summary = await this.sql.periodSummary(period, clock);
    const series = await this.sql.dailySeries(period.from, period.to, clock);
    const streak = await this.sql.dayStreak(addDays(clock.today, -STREAK_LOOKBACK_DAYS), clock.today);
    const ranking = await this.sql.habitRanking(period.from, period.to, clock);
    const weekdays = await this.sql.weekdayProfile(period.from, period.to, clock);
    const progress = await this.xp.progress();

    const rate = ratio(summary.done, summary.scheduled);
    const previousRate = ratio(summary.previous_done, summary.previous_scheduled);
    const ranked = ranking.filter((row) => row.rank !== null);

    return {
      days,
      from: period.from,
      to: period.to,
      completion: {
        rate,
        scheduled: summary.scheduled,
        done: summary.done,
        previousRate,
        change:
          rate === null || previousRate === null ? null : Math.round((rate - previousRate) * 10_000) / 10_000,
      },
      streak,
      perfectDays: { count: summary.perfect_days, previous: summary.previous_perfect_days },
      xp: { total: summary.xp, previous: summary.previous_xp, dailyAverage: Math.round(summary.xp / days) },
      progress,
      series,
      habits: ranking.map(toHabitRate),
      bestHabitId: ranked[0]?.id ?? null,
      weakestHabitId: ranked.length > 1 ? ranked[ranked.length - 1]!.id : null,
      weekdays: weekdays.map(({ weekday, scheduled, done, rate: weekdayRate }) => ({
        weekday,
        scheduled,
        done,
        rate: weekdayRate,
      })),
      bestWeekday: weekdays.find((row) => row.rank === 1 && row.rate !== null)?.weekday ?? null,
    };
  }

  async heatmap(user: AuthContext, year: number | undefined): Promise<InsightsHeatmapDto> {
    const clock = this.clock(user);
    const { from, to } = heatmapRange(year, clock.today);
    const days = await this.sql.dailySeries(from, to, clock);
    const firstDay = await this.sql.firstDay();
    return {
      year: year ?? null,
      from,
      to,
      days,
      totals: {
        activeDays: days.filter((day) => day.done > 0).length,
        perfectDays: days.filter((day) => day.perfect).length,
        xp: days.reduce((sum, day) => sum + day.xp, 0),
      },
      firstDay,
    };
  }

  async wheel(user: AuthContext, days: InsightPeriod = DEFAULT_INSIGHT_PERIOD): Promise<InsightsWheelDto> {
    const clock = this.clock(user);
    const period = periodEnding(clock.today, days);
    const effort = await this.sql.areaEffort(period.from, period.to);
    const history = await this.sql.wheelHistory();

    // Rows arrive ordered by date, then by area position: grouping keeps both orders.
    const assessments: InsightsWheelDto['assessments'] = [];
    const first = new Map<string, number>();
    const latest = new Map<string, number>();
    for (const row of history) {
      let assessment = assessments[assessments.length - 1];
      if (assessment?.id !== row.assessment_id) {
        assessment = { id: row.assessment_id, assessedOn: row.assessed_on, average: row.average, scores: [] };
        assessments.push(assessment);
      }
      assessment.scores.push({
        areaId: row.life_area_id,
        score: row.score,
        changeSinceFirst: row.change_since_first,
        changeSincePrevious: row.change_since_previous,
      });
      if (!first.has(row.life_area_id)) first.set(row.life_area_id, row.score);
      latest.set(row.life_area_id, row.score);
    }

    return {
      days,
      from: period.from,
      to: period.to,
      areas: effort.map((area) => {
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
            habitCompletions: area.habit_completions,
            tasksDone: area.tasks_done,
            share: area.share,
          },
        };
      }),
      assessments,
    };
  }

  async goals(user: AuthContext): Promise<InsightsGoalDto[]> {
    const clock = this.clock(user);
    const rows = await this.sql.goalPace(addDays(clock.today, -(GOAL_WINDOW_DAYS - 1)), clock.today, clock);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      lifeAreaId: row.life_area_id,
      startedOn: row.started_on,
      targetDate: row.target_date,
      tasksTotal: row.tasks_total,
      tasksDone: row.tasks_done,
      tasksDoneRecently: row.tasks_done_recently,
      progress: row.progress,
      elapsed: row.elapsed,
      daysLeft: row.days_left,
      pace: row.pace,
      projectedOn: row.projected_on,
      habitsLinked: row.habits_linked,
      habitRate: row.habit_rate,
    }));
  }

  async habit(
    user: AuthContext,
    id: string,
    days: InsightPeriod = DEFAULT_INSIGHT_PERIOD,
  ): Promise<InsightsHabitDto> {
    const habit = await this.sql.habit(id);
    if (!habit) throw notFound('Habit');
    const clock = this.clock(user);
    const period = periodEnding(clock.today, days);

    const streak = await this.sql.habitStreak(id, clock.today);
    const history = await this.sql.habitHistory(id, period.from, period.to, clock);
    const weekdays = await this.sql.habitWeekdays(id, period.from, period.to, clock);
    // The same query, and so the same numbers, as the habit's line in the overview.
    const ranking = await this.sql.habitRanking(period.from, period.to, clock);
    const rated = ranking.find((row) => row.id === id);
    const values = isMeasured(habit.kind) ? await this.sql.habitValues(id, period.from, period.to) : null;

    return {
      habit: {
        id: habit.id,
        name: habit.name,
        icon: habit.icon,
        kind: habit.kind,
        target: habit.target,
        unit: habit.unit,
        weekdays: habit.weekdays,
        lifeAreaId: habit.life_area_id,
        startedOn: habit.started_on,
        archivedAt: habit.archived_at?.toISOString() ?? null,
      },
      days,
      from: period.from,
      to: period.to,
      streak: { ...streak, unit: streakUnit(habit.kind) },
      completion: {
        unit: streakUnit(habit.kind),
        scheduled: rated?.scheduled ?? 0,
        done: rated?.done ?? 0,
        rate: rated?.rate ?? null,
      },
      history,
      weekdays,
      values: values
        ? { total: values.total, daysLogged: values.days_logged, average: values.average, best: values.best }
        : null,
    };
  }
}
