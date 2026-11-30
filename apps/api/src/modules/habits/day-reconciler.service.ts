import { Injectable } from '@nestjs/common';
import type { Day, DaySummary } from '@ascend/domain';
import { XP, addDays, isoWeekStart, summarizeDay, weeklyAwardDay } from '@ascend/domain';
import { XpService } from '../xp/xp.service';
import type { HabitView } from './habit-reader.service';
import { HabitsSql } from './habits.sql';

/**
 * Keeps the XP ledger in step with the habit logs. The ledger is never edited by hand: after anything
 * that changes a log, a target or the set of active habits, these methods make it match the rules again.
 */
@Injectable()
export class DayReconciler {
  constructor(
    private readonly sql: HabitsSql,
    private readonly xp: XpService,
  ) {}

  /**
   * The XP of one habit around `day`.
   * - build, quit, count, timed: the habit's XP on each day it is done.
   * - weekly: once per ISO week, on the day of the check that reached the target. That day is derived
   *   from the logs, so there is at most one award in the week and undoing a check can move or remove it.
   */
  async reconcileHabit(view: HabitView, day: Day): Promise<void> {
    const { row } = view;
    if (row.kind !== 'weekly') {
      const done = view.statuses.get(day) === 'done';
      await this.xp.reconcile({ sourceType: 'habit', sourceId: row.id, day }, done ? row.xp : 0);
      return;
    }
    const weekStart = isoWeekStart(day);
    const awardDay = weeklyAwardDay(view.statuses, day, row.target);
    const existing = await this.xp.awardsBetween('habit', row.id, weekStart, addDays(weekStart, 6));
    for (const award of existing) {
      if (award.day !== awardDay)
        await this.xp.revoke({ sourceType: 'habit', sourceId: row.id, day: award.day });
    }
    if (awardDay) await this.xp.award({ sourceType: 'habit', sourceId: row.id, day: awardDay }, row.xp);
  }

  /**
   * The perfect-day bonus: its ledger row exists exactly while every scheduled habit of the day is done.
   */
  async reconcileDay(userId: string, day: Day): Promise<DaySummary> {
    const entries = await this.sql.dayEntries(day);
    const summary = summarizeDay(
      entries.map((entry) => ({
        habit: { kind: entry.kind, weekdays: entry.weekdays, startedOn: entry.started_on },
        status: entry.status ?? 'pending',
      })),
      day,
    );
    // The bonus belongs to the day as a whole, so its source is the user.
    await this.xp.reconcile(
      { sourceType: 'perfect_day', sourceId: userId, day },
      summary.perfectDay ? XP.perfectDay : 0,
    );
    return summary;
  }
}
