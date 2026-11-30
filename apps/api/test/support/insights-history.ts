import type { Day } from '@ascend/domain';
import { addDays, weekdayOf } from '@ascend/domain';
import type { Signed, TestApp } from './app';
import { TIMEZONE, signUp, today } from './app';
import { habitClient } from './habits';
import { seedAs } from './insights';

export interface KnownHistory {
  user: Signed;
  day: Day;
  /** n days before today. */
  d: (n: number) => Day;
  ids: {
    walk: string;
    water: string;
    sugar: string;
    goal: string;
    health: string;
    career: string;
    leisure: string;
  };
}

/**
 * A small history whose every number can be worked out by hand. `d(n)` is n days before today.
 *
 *            d9 d8 d7 | d6 d5 d4 d3 d2 d1 today      (the bar is where the 7-day period starts)
 *   Walk      ✓  ✓  ✓ |  ✓  ·  ·  ✓  ✓  ✓  open      build, every day, health
 *   Water              |  8  5 10  8 off  9  4        count, target 8, off on the weekday of d2, linked to a career goal
 *   No sugar           |           ✓  ✗  ✓  ✓         quit
 *   perfect   *  *  * |  *        *     *
 *
 * XP: 10 per Walk or Water day done, 20 per No sugar day held, 25 per perfect day, 15 per task (d20, d4),
 * 30 per wheel assessment (d40, d2). Goals: one on track, one without tasks, one overdue, one behind, one achieved.
 */
export async function seedKnownHistory(test: TestApp): Promise<KnownHistory> {
  const user = await signUp(test);
  const day = today();
  const d = (n: number): Day => addDays(day, -n);
  const ids = { walk: '', water: '', sugar: '', goal: '', health: '', career: '', leisure: '' };
  // The two system habits would otherwise be part of every count.
  await habitClient(() => user.agent).archiveAll();

  await seedAs(user.me.id, async (seed) => {
    const areas = await seed.areaIds();
    Object.assign(ids, { health: areas.health, career: areas.career, leisure: areas.leisure });

    // Created at 23:30 in São Paulo, which is already the next day in UTC.
    ids.goal = await seed.goal({
      title: 'Change jobs',
      lifeAreaId: ids.career,
      targetDate: addDays(day, 20),
      createdAt: { day: d(20), time: '23:30', timezone: TIMEZONE },
    });
    await seed.task(ids.goal, 'Update the CV', d(20));
    await seed.task(ids.goal, 'Apply to five companies', d(4));
    await seed.task(ids.goal, 'Practice interviews');
    await seed.task(ids.goal, 'Negotiate');

    await seed.goal({ title: 'Someday', createdAt: { day: d(5), time: '10:00', timezone: TIMEZONE } });
    const late = await seed.goal({
      title: 'Overdue',
      targetDate: d(1),
      createdAt: { day: d(10), time: '10:00', timezone: TIMEZONE },
    });
    await seed.task(late, 'One', d(8));
    await seed.task(late, 'Two');
    await seed.task(late, 'Three');
    const slow = await seed.goal({
      title: 'Slow',
      targetDate: addDays(day, 10),
      createdAt: { day: d(30), time: '10:00', timezone: TIMEZONE },
    });
    await seed.task(slow, 'One', d(8));
    for (const title of ['Two', 'Three', 'Four']) await seed.task(slow, title);
    const achieved = await seed.goal({
      title: 'Done long ago',
      achieved: true,
      createdAt: { day: d(60), time: '10:00', timezone: TIMEZONE },
    });
    await seed.task(achieved, 'One', d(50));

    ids.walk = await seed.habit({ name: 'Walk', kind: 'build', startedOn: d(9), lifeAreaId: ids.health });
    for (const n of [9, 8, 7, 6, 3, 2, 1]) await seed.log(ids.walk, d(n), 'done');

    const everyDayBut = [0, 1, 2, 3, 4, 5, 6].filter((weekday) => weekday !== weekdayOf(d(2)));
    ids.water = await seed.habit({
      name: 'Water',
      kind: 'count',
      target: 8,
      weekdays: everyDayBut,
      startedOn: d(6),
      goalId: ids.goal,
    });
    await seed.log(ids.water, d(6), 'done', 8);
    await seed.log(ids.water, d(5), 'partial', 5);
    await seed.log(ids.water, d(4), 'done', 10);
    await seed.log(ids.water, d(3), 'done', 8);
    await seed.log(ids.water, d(1), 'done', 9);
    await seed.log(ids.water, day, 'partial', 4);

    ids.sugar = await seed.habit({ name: 'No sugar', kind: 'quit', startedOn: d(3) });
    await seed.log(ids.sugar, d(3), 'done');
    await seed.log(ids.sugar, d(2), 'slipped', 0);
    await seed.log(ids.sugar, d(1), 'done');
    await seed.log(ids.sugar, day, 'done');

    for (const n of [9, 8, 7, 6, 3, 1]) await seed.perfectDay(d(n));
    for (const n of [9, 8, 7, 6, 3, 2, 1]) await seed.xp(d(n), 'habit', 10, ids.walk);
    for (const n of [6, 4, 3, 1]) await seed.xp(d(n), 'habit', 10, ids.water);
    for (const n of [3, 1, 0]) await seed.xp(d(n), 'habit', 20, ids.sugar);
    await seed.xp(d(20), 'task', 15);
    await seed.xp(d(4), 'task', 15);

    const first = await seed.assessment(d(40), { [ids.health]: 3, [ids.career]: 6 });
    const second = await seed.assessment(d(2), { [ids.health]: 6, [ids.career]: 5, [ids.leisure]: 7 });
    await seed.xp(d(40), 'wheel', 30, first);
    await seed.xp(d(2), 'wheel', 30, second);
  });
  return { user, day, d, ids };
}
