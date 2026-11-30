import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Day, HabitKind, LogStatus } from '@ascend/domain';
import {
  ALL_WEEKDAYS,
  HABIT_TEMPLATES,
  HABIT_TEMPLATE_TEXT,
  isoWeekStart,
  weekdayOf,
  weeklyAwardDay,
} from '@ascend/domain';
import { uuidv7 } from '../../../common/ids';
import { Db } from '../../../database/db.service';
import type { DemoHabitLog, DemoXpEvent } from '../bulk';
import { insertHabitLogs, insertXpEvents } from '../bulk';
import type { DemoGoalKey } from '../content/demo-content';
import type { DemoDay, DemoSeedContext, DemoSeedStep } from '../demo-seed.types';
import { DemoSeeder } from '../demo-seeder.service';
import { between, pick, sample } from '../random';

const WORKDAYS = [1, 2, 3, 4, 5];

interface HabitPlan {
  /** Key of the template the habit is made from, or of the system habit it reschedules. */
  key: string;
  system?: boolean;
  areaKey: string;
  goalKey?: DemoGoalKey;
  weekdays: readonly number[];
  /** Day of the history the habit was created on: people add habits over time, not all at once. */
  startsAt: number;
  /** Chance of doing it on an ordinary day at the beginning; it climbs to about 0.92 by the end. */
  reliability: number;
  /** State left for today, so the first screen opens with the day already under way. */
  today?: { status: LogStatus; value: number };
}

/**
 * Eight habits of the five kinds across five areas, plus the `learn` system habit rescheduled to
 * workdays. In list order, after the morning session.
 */
const PLANS: readonly HabitPlan[] = [
  {
    key: 'drinkWater',
    areaKey: 'health',
    weekdays: ALL_WEEKDAYS,
    startsAt: 0,
    reliability: 0.55,
    today: { status: 'partial', value: 3 },
  },
  {
    key: 'moveBody',
    areaKey: 'health',
    goalKey: 'run10k',
    weekdays: [1, 2, 3, 4, 5, 6],
    startsAt: 0,
    reliability: 0.4,
  },
  {
    key: 'readPages',
    areaKey: 'intellectual',
    goalKey: 'read12',
    weekdays: ALL_WEEKDAYS,
    startsAt: 0,
    reliability: 0.5,
  },
  {
    key: 'meditate',
    areaKey: 'emotional',
    weekdays: ALL_WEEKDAYS,
    startsAt: 21,
    reliability: 0.45,
    today: { status: 'done', value: 10 },
  },
  { key: 'noSugar', areaKey: 'health', weekdays: ALL_WEEKDAYS, startsAt: 0, reliability: 0.6 },
  {
    key: 'deepWork',
    areaKey: 'career',
    goalKey: 'portfolio',
    weekdays: WORKDAYS,
    startsAt: 14,
    reliability: 0.5,
  },
  {
    key: 'trackSpending',
    areaKey: 'financial',
    goalKey: 'emergencyFund',
    weekdays: ALL_WEEKDAYS,
    startsAt: 7,
    reliability: 0.55,
  },
  {
    key: 'strengthTraining',
    areaKey: 'health',
    goalKey: 'run10k',
    weekdays: ALL_WEEKDAYS,
    startsAt: 28,
    reliability: 0.5,
  },
  { key: 'learn', system: true, areaKey: 'intellectual', weekdays: WORKDAYS, startsAt: 35, reliability: 0.5 },
];

/** Days a weekly habit tends to happen on: Monday, Wednesday, Friday, Saturday. */
const TRAINING_WEEKDAYS = [1, 3, 5, 6];
/** A quit habit has no slip this close to today, so its streak is worth looking at. */
const CLEAN_CLOSING_DAYS = 14;
const FINAL_RELIABILITY = 0.92;

interface DemoHabit {
  id: string;
  plan: HabitPlan;
  kind: HabitKind;
  target: number;
  xp: number;
  startedOn: Day;
}

type DayLog = { day: Day; status: LogStatus; value: number };

@Injectable()
export class HabitsDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'habits';
  readonly order = 200;

  constructor(
    private readonly seeder: DemoSeeder,
    private readonly db: Db,
  ) {}

  onModuleInit(): void {
    this.seeder.register(this);
  }

  async run(context: DemoSeedContext): Promise<void> {
    const habits = await this.createHabits(context);

    const logs: DemoHabitLog[] = [];
    const events: DemoXpEvent[] = [];
    for (const habit of habits) {
      const history = habit.kind === 'weekly' ? weeklyHistory(habit, context) : dailyHistory(habit, context);
      for (const log of history) logs.push({ id: uuidv7(), habitId: habit.id, ...log });
      for (const day of awardDays(habit, history)) {
        events.push({ id: uuidv7(), day, sourceType: 'habit', sourceId: habit.id, amount: habit.xp });
      }
    }
    await insertHabitLogs(this.db, logs);
    await insertXpEvents(this.db, events);
  }

  /** Inserts the user's habits and moves the two system habits to their place in the story. */
  private async createHabits(context: DemoSeedContext): Promise<DemoHabit[]> {
    const firstDay = context.days[0]!.day;
    const system = await this.db.query<{
      id: string;
      system_key: string;
      kind: HabitKind;
      target: number;
      xp: number;
    }>('SELECT id, system_key, kind, target, xp FROM habits WHERE system_key IS NOT NULL');
    const morning = system.find((row) => row.system_key === 'morning');
    if (morning) {
      // Position 0: the morning session opens the list. Its logs belong to the morning step.
      await this.db.execute('UPDATE habits SET started_on = $2, position = 0 WHERE id = $1', [
        morning.id,
        firstDay,
      ]);
      context.refs.set('habit:morning', morning.id);
    }

    const text = HABIT_TEMPLATE_TEXT[context.locale];
    const habits: DemoHabit[] = [];
    const rows: Array<Record<string, unknown>> = [];
    for (const [index, plan] of PLANS.entries()) {
      const startedOn = context.days[plan.startsAt]!.day;
      const position = index + 1;
      if (plan.system) {
        const row = system.find((candidate) => candidate.system_key === plan.key);
        if (!row) continue;
        await this.db.execute(
          'UPDATE habits SET started_on = $2, weekdays = $3::smallint[], position = $4 WHERE id = $1',
          [row.id, startedOn, plan.weekdays, position],
        );
        habits.push({ id: row.id, plan, kind: row.kind, target: row.target, xp: row.xp, startedOn });
        context.refs.set(`habit:${plan.key}`, row.id);
        continue;
      }
      const template = HABIT_TEMPLATES.find((candidate) => candidate.key === plan.key);
      const words = text[plan.key];
      if (!template || !words) throw new Error(`Demo habit without a template: ${plan.key}`);
      const habit: DemoHabit = {
        id: uuidv7(),
        plan,
        kind: template.kind,
        target: template.target,
        xp: template.xp,
        startedOn,
      };
      habits.push(habit);
      context.refs.set(`habit:${plan.key}`, habit.id);
      rows.push({
        id: habit.id,
        lifeAreaId: context.areas.get(plan.areaKey) ?? null,
        goalId: plan.goalKey ? (context.refs.get(`goal:${plan.goalKey}`) ?? null) : null,
        name: words.name,
        detail: words.detail,
        icon: template.icon,
        kind: template.kind,
        target: template.target,
        unit: words.unit ?? null,
        weekdays: plan.weekdays,
        xp: template.xp,
        startedOn,
        position,
      });
    }

    await this.db.execute(
      `INSERT INTO habits (id, user_id, life_area_id, goal_id, name, detail, icon, kind, target, unit, weekdays, xp,
                           started_on, position, created_at)
       SELECT x.id, app.current_user_id(), x."lifeAreaId", x."goalId", x.name, x.detail, x.icon, x.kind, x.target,
              x.unit, x.weekdays, x.xp, x."startedOn", x.position, (x."startedOn" + time '08:00') AT TIME ZONE $2
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "lifeAreaId" uuid, "goalId" uuid, name text, detail text, icon text, kind text, target int,
         unit text, weekdays smallint[], xp int, "startedOn" date, position int)`,
      [JSON.stringify(rows), context.timezone],
    );
    return habits;
  }
}

/** Whether the habit gets done on a day: certain on a great day, unlikely on an off day, improving otherwise. */
function succeeds(habit: DemoHabit, day: DemoDay, random: () => number): boolean {
  if (day.mood === 'great') return true;
  if (day.mood === 'off') return random() < 0.12;
  const weekday = weekdayOf(day.day);
  const weekendDrag = weekday === 0 || weekday === 6 ? 0.08 : 0;
  const { reliability } = habit.plan;
  return random() < reliability + (FINAL_RELIABILITY - reliability) * day.progress - weekendDrag;
}

/** The log of a day that did not go well: nothing, a slip (quit) or a value below the target. */
function shortfall(habit: DemoHabit, day: DemoDay, lastIndex: number, random: () => number): DayLog | null {
  const { kind, target } = habit;
  if (kind === 'quit') {
    const maySlip = day.index < lastIndex - CLEAN_CLOSING_DAYS;
    return maySlip && random() < 0.55 - 0.3 * day.progress
      ? { day: day.day, status: 'slipped', value: 0 }
      : null;
  }
  if (kind === 'count') {
    return random() < 0.7 && target > 1
      ? { day: day.day, status: 'partial', value: between(random, 1, target - 1) }
      : null;
  }
  if (kind === 'timed') {
    if (random() >= 0.5) return null;
    const minutes = Math.round((target * between(random, 3, 8)) / 10 / 5) * 5;
    return { day: day.day, status: 'partial', value: Math.max(1, Math.min(target - 1, minutes)) };
  }
  return null;
}

function success(habit: DemoHabit, day: DemoDay, random: () => number): DayLog {
  if (habit.kind === 'count') {
    const extra = between(random, 0, Math.max(1, Math.round(habit.target * 0.25)));
    return { day: day.day, status: 'done', value: habit.target + extra };
  }
  if (habit.kind === 'timed')
    return { day: day.day, status: 'done', value: habit.target + pick(random, [0, 0, 5, 10, 15]) };
  return { day: day.day, status: 'done', value: 1 };
}

function dailyHistory(habit: DemoHabit, context: DemoSeedContext): DayLog[] {
  const { plan } = habit;
  const lastIndex = context.days.length - 1;
  const logs: DayLog[] = [];
  for (const day of context.days) {
    if (day.index < plan.startsAt || !plan.weekdays.includes(weekdayOf(day.day))) continue;
    if (day.isToday) {
      if (plan.today) logs.push({ day: day.day, ...plan.today });
      continue;
    }
    const log = succeeds(habit, day, context.random)
      ? success(habit, day, context.random)
      : shortfall(habit, day, lastIndex, context.random);
    if (log) logs.push(log);
  }
  return logs;
}

/** A weekly habit: each ISO week gets a number of checks, more often the full target as time goes by. */
function weeklyHistory(habit: DemoHabit, context: DemoSeedContext): DayLog[] {
  const weeks = new Map<Day, DemoDay[]>();
  for (const day of context.days) {
    if (day.index < habit.plan.startsAt || day.isToday) continue;
    if (!TRAINING_WEEKDAYS.includes(weekdayOf(day.day))) continue;
    const week = isoWeekStart(day.day);
    weeks.set(week, [...(weeks.get(week) ?? []), day]);
  }
  const logs: DayLog[] = [];
  for (const days of weeks.values()) {
    const { progress } = days[0]!;
    const { reliability } = habit.plan;
    const full = context.random() < reliability + (FINAL_RELIABILITY - reliability) * progress;
    const wanted = full
      ? habit.target + (context.random() < 0.25 ? 1 : 0)
      : between(context.random, 1, habit.target - 1);
    for (const day of sample(context.random, days, Math.min(wanted, days.length))) {
      logs.push({ day: day.day, status: 'done', value: 1 });
    }
  }
  return logs;
}

/** The days the ledger owes the habit's XP for, by the same rules the API applies when a day is logged. */
function awardDays(habit: DemoHabit, history: DayLog[]): Day[] {
  if (habit.xp <= 0) return [];
  const done = history.filter((log) => log.status === 'done');
  if (habit.kind !== 'weekly') return done.map((log) => log.day);
  const statuses = new Map<Day, LogStatus>(done.map((log) => [log.day, log.status]));
  const weeks = new Set(done.map((log) => isoWeekStart(log.day)));
  return [...weeks].flatMap((week) => weeklyAwardDay(statuses, week, habit.target) ?? []);
}
