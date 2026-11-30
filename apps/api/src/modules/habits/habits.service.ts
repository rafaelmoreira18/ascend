import { Injectable } from '@nestjs/common';
import type { Day, Locale } from '@ascend/domain';
import { DEFAULT_HABIT_XP, dayOf, isMeasured, normalizeTarget, normalizeWeekdays } from '@ascend/domain';
import { QueryFailedError } from 'typeorm';
import { conflict, notFound, validationFailed } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { DayReconciler } from './day-reconciler.service';
import type { HabitInputDto, HabitPatchDto } from './dto/habit-input.dto';
import type { HabitDto, HabitTemplateDto } from './dto/habit.dto';
import { HabitReader } from './habit-reader.service';
import type { HabitChanges, HabitRow, NewHabit } from './habits.sql';
import { HabitsSql } from './habits.sql';
import { SYSTEM_HABITS } from './system-habits';

@Injectable()
export class HabitsService {
  constructor(
    private readonly sql: HabitsSql,
    private readonly reader: HabitReader,
    private readonly reconciler: DayReconciler,
  ) {}

  async list(user: AuthContext, includeArchived: boolean): Promise<HabitDto[]> {
    const today = dayOf(new Date(), user.timezone);
    const views = await this.reader.load({ includeArchived });
    return views.map((view) => this.reader.toHabit(view, today));
  }

  async create(user: AuthContext, input: HabitInputDto): Promise<HabitDto> {
    const today = dayOf(new Date(), user.timezone);
    const habit: NewHabit = {
      id: uuidv7(),
      lifeAreaId: input.lifeAreaId ?? null,
      goalId: input.goalId ?? null,
      name: input.name,
      detail: input.detail ?? '',
      icon: input.icon,
      kind: input.kind,
      target: this.targetFor(input.kind, input.target),
      unit: input.unit || null,
      weekdays: this.weekdaysFor(input.weekdays),
      xp: input.xp ?? DEFAULT_HABIT_XP[input.kind],
      systemKey: null,
      startedOn: today,
      position: await this.sql.nextPosition(),
    };
    await this.guardReferences(() => this.sql.insert([habit]));
    // A new habit is expected today: a day that was perfect is not any more.
    await this.reconciler.reconcileDay(user.userId, today);
    return this.present(habit.id, today);
  }

  async update(user: AuthContext, id: string, patch: HabitPatchDto): Promise<HabitDto> {
    const today = dayOf(new Date(), user.timezone);
    const current = await this.sql.findForUpdate(id);
    if (!current) throw notFound('Habit');
    if (patch.kind && patch.kind !== current.kind) {
      throw conflict(
        'habit_kind_locked',
        'The kind of a habit cannot change: its history would lose meaning',
      );
    }
    if (current.system_key && patch.xp !== undefined && patch.xp !== null && patch.xp !== current.xp) {
      throw conflict('habit_system_locked', 'The XP of a system habit is set by the product');
    }

    const changes: HabitChanges = {
      // `undefined` keeps the value; `null` clears the fields that can be empty.
      lifeAreaId: patch.lifeAreaId === undefined ? current.life_area_id : patch.lifeAreaId,
      goalId: patch.goalId === undefined ? current.goal_id : patch.goalId,
      name: patch.name ?? current.name,
      detail: patch.detail ?? current.detail,
      icon: patch.icon ?? current.icon,
      target:
        patch.target === undefined || patch.target === null
          ? current.target
          : this.targetFor(current.kind, patch.target),
      unit: patch.unit === undefined ? current.unit : patch.unit || null,
      weekdays: patch.weekdays ? this.weekdaysFor(patch.weekdays) : current.weekdays,
      xp: patch.xp ?? current.xp,
    };
    await this.guardReferences(() => this.sql.update(id, changes));

    if (changes.target !== current.target && isMeasured(current.kind)) {
      // The new target counts from today on: past days keep the verdict they had.
      await this.sql.rejudgeLog(id, today, changes.target);
    }
    if (changes.target !== current.target) {
      const row = (await this.sql.find(id)) as HabitRow;
      await this.reconciler.reconcileHabit(await this.reader.loadOne(row), today);
    }
    await this.reconciler.reconcileDay(user.userId, today);
    return this.present(id, today);
  }

  async setArchived(user: AuthContext, id: string, archived: boolean): Promise<HabitDto> {
    const today = dayOf(new Date(), user.timezone);
    const current = await this.sql.findForUpdate(id);
    if (!current) throw notFound('Habit');
    await this.sql.setArchived(id, archived);
    await this.reconciler.reconcileDay(user.userId, today);
    return this.present(id, today);
  }

  async templates(): Promise<HabitTemplateDto[]> {
    const rows = await this.sql.templates();
    return rows.map((row) => ({
      key: row.key,
      kind: row.kind,
      nameKey: row.name_key,
      detailKey: row.detail_key,
      icon: row.icon,
      target: row.target,
      unit: row.unit,
      areaKey: row.area_key,
      xp: row.xp,
    }));
  }

  /**
   * Creates the two habits the product feeds by itself. Called once, by account creation, in the
   * transaction that already acts as the new user.
   */
  async provisionSystemHabits(
    locale: Locale,
    areaIds: ReadonlyMap<string, string>,
    today: Day,
  ): Promise<void> {
    await this.sql.insert(
      SYSTEM_HABITS.map((habit, position) => ({
        id: uuidv7(),
        lifeAreaId: areaIds.get(habit.areaKey) ?? null,
        goalId: null,
        name: habit.text[locale].name,
        detail: habit.text[locale].detail,
        icon: habit.icon,
        kind: habit.kind,
        target: habit.target,
        unit: habit.unit,
        weekdays: [...habit.weekdays],
        xp: habit.xp,
        systemKey: habit.systemKey,
        startedOn: today,
        position,
      })),
    );
  }

  private async present(id: string, today: Day): Promise<HabitDto> {
    const row = (await this.sql.find(id)) as HabitRow;
    return this.reader.toHabit(await this.reader.loadOne(row), today);
  }

  private targetFor(kind: HabitRow['kind'], target: number | undefined): number {
    const normalized = normalizeTarget(kind, target);
    if (normalized === null)
      throw validationFailed({ target: ['outOfRange'] }, `target is out of range for a ${kind} habit`);
    return normalized;
  }

  private weekdaysFor(weekdays: number[] | undefined): number[] {
    const normalized = normalizeWeekdays(weekdays);
    if (normalized === null) throw validationFailed({ weekdays: ['invalid'] });
    return normalized;
  }

  /**
   * A life area or goal that does not exist for this user fails the composite foreign key (the id of
   * another user's row fails the same way). Name the field instead of answering with a bare conflict.
   */
  private async guardReferences(write: () => Promise<void>): Promise<void> {
    try {
      await write();
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driver = error.driverError as { code?: string; constraint?: string };
        if (driver.code === '23503') {
          const field = driver.constraint?.includes('goal') ? 'goalId' : 'lifeAreaId';
          throw validationFailed({ [field]: ['notFound'] }, `${field} does not name one of your records`);
        }
      }
      throw error;
    }
  }
}
