import { Injectable } from '@nestjs/common';
import type { Day, DayHabit } from '@ascend/domain';
import { addDays, dayOf, hasScheduledHabits, perfectDayStreak, summarizeDay } from '@ascend/domain';
import type { AuthContext } from '../../common/auth-context';
import { Db } from '../../database/db.service';
import { assertWritableDay } from '../habits/habit-logs.service';
import { HabitReader } from '../habits/habit-reader.service';
import { XpService } from '../xp/xp.service';
import type { TodayDto, TodayTaskDto } from './today.dto';

/** How far back the day streak looks. */
const STREAK_LOOKBACK_DAYS = 730;

interface TaskRow {
  id: string;
  goal_id: string;
  goal_title: string;
  title: string;
  due_on: Day | null;
  done_at: Date | null;
}

/**
 * The read model of the first screen: one request, one transaction, a handful of queries. As a read
 * model it reads the tables of goals and morning sessions directly; it never writes.
 */
@Injectable()
export class TodayService {
  constructor(
    private readonly db: Db,
    private readonly habits: HabitReader,
    private readonly xp: XpService,
  ) {}

  async get(user: AuthContext, requested: Day | undefined): Promise<TodayDto> {
    const today = dayOf(new Date(), user.timezone);
    const day = requested ?? today;
    assertWritableDay(day, today);

    const views = await this.habits.load();
    const habitXp = await this.habits.xpFor(day);
    const perfectDays = await this.xp.daysAwarded('perfect_day', addDays(today, -STREAK_LOOKBACK_DAYS));
    const tasks = await this.tasks(day);
    const morning = await this.morningCompleted(day);
    const progress = await this.xp.progress();

    const schedules: DayHabit[] = views.map(({ row }) => ({
      kind: row.kind,
      weekdays: row.weekdays,
      startedOn: row.started_on,
    }));
    const summary = summarizeDay(
      views.map((view, index) => ({ habit: schedules[index]!, status: view.statuses.get(day) ?? 'pending' })),
      day,
    );

    return {
      day,
      progress,
      habits: views.map((view) => ({
        // Streaks are a property of the habit as of the real today, whatever day is on screen.
        ...this.habits.toHabit(view, today),
        today: this.habits.dayState(view, day, habitXp),
      })),
      tasks,
      morning: { completed: morning },
      summary: {
        ...summary,
        dayStreak: perfectDayStreak(
          perfectDays,
          today,
          (candidate) => hasScheduledHabits(schedules, candidate),
          STREAK_LOOKBACK_DAYS,
        ),
      },
    };
  }

  private async tasks(day: Day): Promise<TodayTaskDto[]> {
    const rows = await this.db.query<TaskRow>(
      `SELECT t.id, t.goal_id, g.title AS goal_title, t.title, t.due_on, t.done_at
       FROM goal_tasks t
       JOIN goals g ON g.id = t.goal_id
       WHERE g.status = 'active'
         AND ((t.done_at IS NULL AND t.due_on <= $1) OR t.done_on = $1)
       ORDER BY (t.done_at IS NOT NULL), t.due_on NULLS LAST, g.position, t.position, t.id`,
      [day],
    );
    return rows.map((row) => ({
      id: row.id,
      goalId: row.goal_id,
      goalTitle: row.goal_title,
      title: row.title,
      dueOn: row.due_on,
      overdue: row.done_at === null && row.due_on !== null && row.due_on < day,
      doneAt: row.done_at?.toISOString() ?? null,
    }));
  }

  private async morningCompleted(day: Day): Promise<boolean> {
    const row = await this.db.one<{ completed: boolean }>(
      'SELECT completed_at IS NOT NULL AS completed FROM morning_sessions WHERE day = $1',
      [day],
    );
    return row?.completed ?? false;
  }
}
