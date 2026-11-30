import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { XP } from '@ascend/domain';
import { uuidv7 } from '../../../common/ids';
import { Db } from '../../../database/db.service';
import { insertHabitLogs, insertXpEvents } from '../bulk';
import { demoContent } from '../content/demo-content';
import type { DemoDay, DemoSeedContext, DemoSeedStep } from '../demo-seed.types';
import { DemoSeeder } from '../demo-seeder.service';
import { between, sample } from '../random';

/** Chance of a session by the kind of day; over the history it averages close to 60% of the days. */
function attends(day: DemoDay, random: () => number): boolean {
  if (day.isToday) return false;
  if (day.mood === 'great') return true;
  return random() < (day.mood === 'off' ? 0.15 : 0.38 + 0.35 * day.progress);
}

/**
 * Morning sessions with their gratitudes and outcomes. Each one also marks the `morning` system habit
 * and awards the session's XP, exactly as completing a session does. Today is left open on purpose:
 * the visitor is invited to do it.
 */
@Injectable()
export class MorningDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'morning';
  readonly order = 400;

  constructor(
    private readonly seeder: DemoSeeder,
    private readonly db: Db,
  ) {}

  onModuleInit(): void {
    this.seeder.register(this);
  }

  async run(context: DemoSeedContext): Promise<void> {
    const content = demoContent(context.locale);
    const { random } = context;
    const sessions = context.days
      .filter((day) => attends(day, random))
      .map((day) => ({
        id: uuidv7(),
        day: day.day,
        gratitudes: sample(random, content.gratitudes, 3),
        outcomes: sample(random, content.outcomes, 3),
        durationSeconds: between(random, 480, 720),
        // Finished some time between 06:10 and 07:30 in the user's time zone.
        minutesAfterSix: between(random, 10, 90),
      }));

    await this.db.execute(
      `INSERT INTO morning_sessions (id, user_id, day, gratitudes, outcomes, duration_seconds, completed_at, created_at)
       SELECT x.id, app.current_user_id(), x.day, x.gratitudes, x.outcomes, x."durationSeconds", t.at, t.at
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, day date, gratitudes text[], outcomes text[], "durationSeconds" int, "minutesAfterSix" int)
       CROSS JOIN LATERAL (
         SELECT (x.day + time '06:00' + make_interval(mins => x."minutesAfterSix")) AT TIME ZONE $2 AS at
       ) t`,
      [JSON.stringify(sessions), context.timezone],
    );

    const habitId = context.refs.get('habit:morning');
    if (habitId) {
      await insertHabitLogs(
        this.db,
        sessions.map((session) => ({
          id: uuidv7(),
          habitId,
          day: session.day,
          status: 'done' as const,
          value: 1,
        })),
      );
    }
    await insertXpEvents(
      this.db,
      sessions.map((session) => ({
        id: uuidv7(),
        day: session.day,
        sourceType: 'morning' as const,
        sourceId: session.id,
        amount: XP.morning,
      })),
    );
  }
}
