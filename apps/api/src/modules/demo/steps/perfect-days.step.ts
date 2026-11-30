import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Day, HabitKind } from '@ascend/domain';
import { XP, summarizeDay } from '@ascend/domain';
import { uuidv7 } from '../../../common/ids';
import { Db } from '../../../database/db.service';
import { insertXpEvents } from '../bulk';
import type { DemoSeedContext, DemoSeedStep } from '../demo-seed.types';
import { DemoSeeder } from '../demo-seeder.service';

/**
 * Awards the perfect-day bonus for the history. It runs after every step that writes habit logs and
 * reads them back from the database, so it stays right when another slice adds logs of its own. The
 * rule applied is the same function the API uses when a habit is logged.
 */
@Injectable()
export class PerfectDaysDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'perfect-days';
  readonly order = 900;

  constructor(
    private readonly seeder: DemoSeeder,
    private readonly db: Db,
  ) {}

  onModuleInit(): void {
    this.seeder.register(this);
  }

  async run(context: DemoSeedContext): Promise<void> {
    const habits = await this.db.query<{ id: string; kind: HabitKind; weekdays: number[]; started_on: Day }>(
      'SELECT id, kind, weekdays, started_on FROM habits WHERE archived_at IS NULL',
    );
    const done = new Set(
      (
        await this.db.query<{ habit_id: string; day: Day }>(
          `SELECT habit_id, day FROM habit_logs WHERE status = 'done'`,
        )
      ).map((log) => `${log.habit_id}|${log.day}`),
    );

    const perfect = context.days.filter(
      ({ day }) =>
        summarizeDay(
          habits.map((habit) => ({
            habit: { kind: habit.kind, weekdays: habit.weekdays, startedOn: habit.started_on },
            status: done.has(`${habit.id}|${day}`) ? ('done' as const) : ('pending' as const),
          })),
          day,
        ).perfectDay,
    );
    await insertXpEvents(
      this.db,
      perfect.map(({ day }) => ({
        id: uuidv7(),
        day,
        sourceType: 'perfect_day' as const,
        sourceId: context.userId,
        amount: XP.perfectDay,
      })),
    );
  }
}
