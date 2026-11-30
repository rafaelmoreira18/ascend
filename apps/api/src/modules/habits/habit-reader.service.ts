import { Injectable } from '@nestjs/common';
import type { Day, DayStatus, LogStatus } from '@ascend/domain';
import type { StreakHabit } from '@ascend/domain';
import { addDays, computeStreak, isScheduledOn, isoWeekStart, recentDays, weekCount } from '@ascend/domain';
import { XpService } from '../xp/xp.service';
import type { HabitDayStateDto, HabitDto, HabitStreakDto } from './dto/habit.dto';
import type { HabitRow } from './habits.sql';
import { HabitsSql } from './habits.sql';

/** A habit together with its whole log history, which is what streaks and day states are read from. */
export interface HabitView {
  row: HabitRow;
  statuses: Map<Day, LogStatus>;
  values: Map<Day, number>;
}

/** XP in the ledger for habits on one day, and in that day's ISO week (what weekly habits earn by). */
export interface HabitXp {
  onDay: Map<string, number>;
  inWeek: Map<string, number>;
}

/** Read side of the habits module: turns rows into the shapes of the API. Used by Today as well. */
@Injectable()
export class HabitReader {
  constructor(
    private readonly sql: HabitsSql,
    private readonly xp: XpService,
  ) {}

  async load(options: { includeArchived?: boolean } = {}): Promise<HabitView[]> {
    return this.withLogs(await this.sql.list(options.includeArchived ?? false));
  }

  async loadOne(row: HabitRow): Promise<HabitView> {
    const [view] = await this.withLogs([row]);
    return view!;
  }

  private async withLogs(rows: HabitRow[]): Promise<HabitView[]> {
    const views = new Map<string, HabitView>(
      rows.map((row) => [row.id, { row, statuses: new Map(), values: new Map() }]),
    );
    for (const log of await this.sql.logs(rows.map((row) => row.id))) {
      const view = views.get(log.habit_id);
      view?.statuses.set(log.day, log.status);
      view?.values.set(log.day, log.value);
    }
    return [...views.values()];
  }

  async xpFor(day: Day): Promise<HabitXp> {
    const weekStart = isoWeekStart(day);
    const onDay = await this.xp.awardedOn('habit', day);
    const inWeek = await this.xp.awardedBetween('habit', weekStart, addDays(weekStart, 6));
    return { onDay, inWeek };
  }

  streak(view: HabitView, today: Day): HabitStreakDto {
    return computeStreak(this.rules(view), view.statuses, today);
  }

  private rules({ row }: HabitView): StreakHabit {
    return { kind: row.kind, target: row.target, weekdays: row.weekdays, startedOn: row.started_on };
  }

  toHabit(view: HabitView, today: Day): HabitDto {
    const { row } = view;
    return {
      id: row.id,
      name: row.name,
      detail: row.detail,
      icon: row.icon,
      kind: row.kind,
      target: row.target,
      unit: row.unit,
      weekdays: row.weekdays,
      lifeAreaId: row.life_area_id,
      goalId: row.goal_id,
      xp: row.xp,
      systemKey: row.system_key,
      startedOn: row.started_on,
      archivedAt: row.archived_at?.toISOString() ?? null,
      position: row.position,
      streak: this.streak(view, today),
      // Read from the logs `withLogs` already loaded for every habit at once: no query per habit.
      recentDays: recentDays(this.rules(view), view.statuses, today),
    };
  }

  dayState(view: HabitView, day: Day, xp: HabitXp): HabitDayStateDto {
    const { row } = view;
    const weekly = row.kind === 'weekly';
    const status: DayStatus = view.statuses.get(day) ?? 'pending';
    return {
      habitId: row.id,
      day,
      scheduled: isScheduledOn({ weekdays: row.weekdays, startedOn: row.started_on }, day),
      status,
      value: view.values.get(day) ?? 0,
      target: row.target,
      ...(weekly ? { weekCount: weekCount(view.statuses, day) } : {}),
      xpAwarded: (weekly ? xp.inWeek : xp.onDay).get(row.id) ?? 0,
    };
  }
}
