import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import type { AuthContext } from '../../common/auth-context';
import { HabitLogsService } from '../habits/habit-logs.service';
import { HabitReader } from '../habits/habit-reader.service';
import type { LearnHabitUpdateDto } from './dto/progress.dto';

/**
 * Turns listening time into the `learn` system habit. It goes through the habits module's own service,
 * the same one a manual log uses: the log, the habit's XP (awarded once per day by the ledger's unique
 * key), the perfect-day bonus and the streak are all brought up to date by it, in this transaction.
 */
@Injectable()
export class LearnHabitFeeder {
  constructor(
    private readonly reader: HabitReader,
    private readonly logs: HabitLogsService,
  ) {}

  /**
   * States that `minutes` were listened on `day`. The log only ever goes up: minutes the user logged
   * by hand (a book, a class) are not lowered by a shorter listening total. Null when nothing changed
   * or when the habit is archived, in which case listening simply does not count toward it.
   */
  async feed(user: AuthContext, day: Day, minutes: number): Promise<LearnHabitUpdateDto | null> {
    const habit = (await this.reader.load()).find((view) => view.row.system_key === 'learn');
    if (!habit) return null;
    if (minutes <= (habit.values.get(day) ?? 0)) return null;
    const wasDone = habit.statuses.get(day) === 'done';
    const state = await this.logs.put(user, habit.row.id, day, { value: minutes });
    const done = state.status === 'done';
    return {
      habitId: habit.row.id,
      minutes: state.value,
      targetMinutes: state.target,
      done,
      justCompleted: done && !wasDone,
      xpAwarded: state.xpAwarded,
    };
  }
}
