import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { XP, dayOf } from '@ascend/domain';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { HabitLogsService, assertWritableDay } from '../habits/habit-logs.service';
import { HabitsService } from '../habits/habits.service';
import { XpService } from '../xp/xp.service';
import type { MorningSessionDto, MorningSessionInputDto, MorningSessionResultDto } from './morning.dto';
import type { MorningSessionRow } from './morning.sql';
import { MorningSql } from './morning.sql';

/**
 * The morning session of a day: gratitudes, outcomes and how long it took. Finishing it is worth XP and
 * counts as the `morning` habit of that day. Both effects go through the services that own them, in the
 * transaction of the request, and both are idempotent: the offline queue may replay a finished session
 * and nothing is paid twice.
 */
@Injectable()
export class MorningService {
  constructor(
    private readonly sql: MorningSql,
    private readonly xp: XpService,
    private readonly habits: HabitsService,
    private readonly habitLogs: HabitLogsService,
  ) {}

  /** The session of the day, or an empty one: "not started" is a state, not an error. */
  async get(user: AuthContext, day: Day): Promise<MorningSessionDto> {
    assertWritableDay(day, dayOf(new Date(), user.timezone));
    const row = await this.sql.find(day);
    if (!row)
      return { day, gratitudes: [], outcomes: [], durationSeconds: 0, completedAt: null, xpAwarded: 0 };
    return this.view(row);
  }

  async put(user: AuthContext, day: Day, input: MorningSessionInputDto): Promise<MorningSessionResultDto> {
    assertWritableDay(day, dayOf(new Date(), user.timezone));
    const row = await this.sql.upsert(uuidv7(), day, {
      gratitudes: input.gratitudes ?? null,
      outcomes: input.outcomes ?? null,
      durationSeconds: input.durationSeconds ?? null,
      complete: input.completed === true,
    });
    if (row.completed_at) {
      await this.xp.award({ sourceType: 'morning', sourceId: row.id, day }, XP.morning);
      await this.markHabit(user, day);
    }
    return { ...(await this.view(row)), progress: await this.xp.progress() };
  }

  /**
   * The `morning` system habit is an ordinary habit: logging it through the habits module keeps its
   * streak and the perfect-day bonus right. A user who archived it simply has no habit to mark.
   */
  private async markHabit(user: AuthContext, day: Day): Promise<void> {
    const habit = (await this.habits.list(user, false)).find((item) => item.systemKey === 'morning');
    if (habit) await this.habitLogs.put(user, habit.id, day, { status: 'done' });
  }

  private async view(row: MorningSessionRow): Promise<MorningSessionDto> {
    const awarded = await this.xp.awardedOn('morning', row.day);
    return {
      day: row.day,
      gratitudes: row.gratitudes,
      outcomes: row.outcomes,
      durationSeconds: row.duration_seconds,
      completedAt: row.completed_at?.toISOString() ?? null,
      xpAwarded: awarded.get(row.id) ?? 0,
    };
  }
}
