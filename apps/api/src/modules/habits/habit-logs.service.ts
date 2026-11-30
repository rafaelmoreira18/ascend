import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { dayOf, isWritableDay, resolveLog } from '@ascend/domain';
import { AppError, conflict, notFound, validationFailed } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { XpService } from '../xp/xp.service';
import { DayReconciler } from './day-reconciler.service';
import type { HabitLogInputDto } from './dto/habit-log.dto';
import type { HabitDayDto } from './dto/habit.dto';
import { HabitReader } from './habit-reader.service';
import { HabitsSql } from './habits.sql';

export function assertWritableDay(day: Day, today: Day): void {
  if (!isWritableDay(day, today)) {
    throw new AppError(
      422,
      'day_out_of_range',
      `day must be between seven days ago and tomorrow (today is ${today})`,
    );
  }
}

@Injectable()
export class HabitLogsService {
  constructor(
    private readonly sql: HabitsSql,
    private readonly reader: HabitReader,
    private readonly reconciler: DayReconciler,
    private readonly xp: XpService,
  ) {}

  /**
   * Sets what happened with a habit on a day and brings everything that depends on it up to date in the
   * same transaction: the habit's XP, the perfect-day bonus, the streak. Writing the same state twice
   * changes nothing, which is what lets the offline queue replay safely.
   */
  async put(user: AuthContext, habitId: string, day: Day, input: HabitLogInputDto): Promise<HabitDayDto> {
    const today = dayOf(new Date(), user.timezone);
    assertWritableDay(day, today);

    const habit = await this.sql.findForUpdate(habitId);
    if (!habit) throw notFound('Habit');
    if (habit.archived_at) throw conflict('habit_archived', 'Restore the habit before logging it');

    const resolution = resolveLog(habit, {
      status: input.status ?? undefined,
      value: input.value ?? undefined,
    });
    if (!resolution.ok) {
      throw validationFailed(
        { [resolution.field]: [resolution.reason] },
        `${resolution.field} is not valid for a ${habit.kind} habit (${resolution.reason})`,
      );
    }

    if (resolution.log)
      await this.sql.upsertLog(uuidv7(), habit.id, day, resolution.log.status, resolution.log.value);
    else await this.sql.deleteLog(habit.id, day);
    if (day < habit.started_on) {
      await this.sql.moveStart(habit.id, day);
      habit.started_on = day;
    }

    const view = await this.reader.loadOne(habit);
    await this.reconciler.reconcileHabit(view, day);
    const summary = await this.reconciler.reconcileDay(user.userId, day);

    return {
      ...this.reader.dayState(view, day, await this.reader.xpFor(day)),
      streak: this.reader.streak(view, today),
      progress: await this.xp.progress(),
      perfectDay: summary.perfectDay,
    };
  }
}
