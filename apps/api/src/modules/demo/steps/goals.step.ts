import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { XP, addDays } from '@ascend/domain';
import { uuidv7 } from '../../../common/ids';
import { Db } from '../../../database/db.service';
import type { DemoXpEvent } from '../bulk';
import { insertXpEvents } from '../bulk';
import type { DemoGoalKey } from '../content/demo-content';
import { demoContent } from '../content/demo-content';
import type { DemoSeedContext, DemoSeedStep } from '../demo-seed.types';
import { DemoSeeder } from '../demo-seeder.service';

/** Days relative to today: negative is the past. A task with `done` was completed on that day. */
interface TaskPlan {
  due: number | null;
  done: number | null;
}

interface GoalPlan {
  key: DemoGoalKey;
  areaKey: string;
  targetIn: number;
  tasks: TaskPlan[];
}

/**
 * Four goals in four areas, each at a different point of its journey. Across them there are tasks done
 * along the history, three due today and one overdue, so Today has something to show and to tick.
 * The titles come from the content files, in the same order.
 */
const GOALS: readonly GoalPlan[] = [
  {
    key: 'run10k',
    areaKey: 'health',
    targetIn: 40,
    tasks: [
      { due: -72, done: -70 },
      { due: -50, done: -48 },
      { due: -30, done: -30 },
      { due: -10, done: -9 },
      { due: -3, done: null },
      { due: 0, done: null },
      { due: 40, done: null },
    ],
  },
  {
    key: 'read12',
    areaKey: 'intellectual',
    targetIn: 31,
    tasks: [
      { due: -86, done: -85 },
      { due: -42, done: -40 },
      { due: -12, done: -12 },
      { due: 0, done: null },
      { due: 6, done: null },
      { due: 25, done: null },
    ],
  },
  {
    key: 'emergencyFund',
    areaKey: 'financial',
    targetIn: 150,
    tasks: [
      { due: -62, done: -60 },
      { due: -45, done: -45 },
      { due: -21, done: -20 },
      { due: 0, done: null },
      { due: 9, done: null },
    ],
  },
  {
    key: 'portfolio',
    areaKey: 'career',
    targetIn: 30,
    tasks: [
      { due: -56, done: -55 },
      { due: -20, done: -18 },
      { due: 4, done: null },
      { due: 10, done: null },
      { due: 20, done: null },
    ],
  },
];

@Injectable()
export class GoalsDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'goals';
  readonly order = 100;

  constructor(
    private readonly seeder: DemoSeeder,
    private readonly db: Db,
  ) {}

  onModuleInit(): void {
    this.seeder.register(this);
  }

  async run(context: DemoSeedContext): Promise<void> {
    const content = demoContent(context.locale);
    const firstDay = context.days[0]!.day;
    const day = (offset: number | null) => (offset === null ? null : addDays(context.today, offset));

    const goals = GOALS.map((plan, position) => {
      const text = content.goals[plan.key];
      return {
        id: uuidv7(),
        lifeAreaId: context.areas.get(plan.areaKey) ?? null,
        title: text.title,
        result: text.result,
        purpose: text.purpose,
        targetDate: day(plan.targetIn),
        position,
        createdOn: firstDay,
        plan,
        text,
      };
    });
    const tasks = goals.flatMap((goal) =>
      goal.plan.tasks.map((task, position) => ({
        id: uuidv7(),
        goalId: goal.id,
        title: goal.text.tasks[position] ?? '',
        dueOn: day(task.due),
        doneOn: day(task.done),
        position,
        createdOn: firstDay,
      })),
    );

    // Timestamps are placed inside the user's day: nine in the morning for creation, the evening for done.
    await this.db.execute(
      `INSERT INTO goals (id, user_id, life_area_id, title, result, purpose, target_date, position, created_at)
       SELECT x.id, app.current_user_id(), x."lifeAreaId", x.title, x.result, x.purpose, x."targetDate", x.position,
              (x."createdOn" + time '09:00') AT TIME ZONE $2
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "lifeAreaId" uuid, title text, result text, purpose text, "targetDate" date, position int,
         "createdOn" date)`,
      [JSON.stringify(goals.map(({ plan: _plan, text: _text, ...row }) => row)), context.timezone],
    );
    await this.db.execute(
      `INSERT INTO goal_tasks (id, user_id, goal_id, title, due_on, done_on, done_at, position, created_at)
       SELECT x.id, app.current_user_id(), x."goalId", x.title, x."dueOn", x."doneOn",
              (x."doneOn" + time '18:30') AT TIME ZONE $2, x.position,
              (x."createdOn" + time '09:05') AT TIME ZONE $2
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "goalId" uuid, title text, "dueOn" date, "doneOn" date, position int, "createdOn" date)`,
      [JSON.stringify(tasks), context.timezone],
    );

    const events: DemoXpEvent[] = tasks
      .filter((task) => task.doneOn !== null)
      .map((task) => ({
        id: uuidv7(),
        day: task.doneOn!,
        sourceType: 'task',
        sourceId: task.id,
        amount: XP.task,
      }));
    await insertXpEvents(this.db, events);

    for (const goal of goals) context.refs.set(`goal:${goal.plan.key}`, goal.id);
  }
}
