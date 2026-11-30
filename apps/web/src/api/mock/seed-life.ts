import { DEFAULT_LIFE_AREAS, addDays, type Locale } from '@ascend/domain';
import type { SceneKey } from './art';
import { LEARN_SEED, SHOWS, episodeId } from './learn-catalog';
import { DEMO_CONTENT, type DemoGoalKey } from './seed-content';
import { uid, type MockState } from './state';

/**
 * Everything of the demo account that is not a habit: the wheel, the goals and their tasks, the
 * mornings, the vision board and the listening. Each function fills its own part of the state; ids of
 * areas and goals are handed back by key so the habits and the board can point at them.
 */

/** Days before today of each assessment: about a month apart, the last one two days ago. */
const ASSESSED_DAYS_AGO = [63, 32, 2] as const;

/**
 * Score of each area in the three assessments. The areas with a goal and habits behind them climb;
 * leisure dips when the effort went elsewhere and social stays flat, which is what the notes talk about.
 */
const SCORES: Readonly<Record<string, readonly [number, number, number]>> = {
  health: [4, 5, 7],
  emotional: [5, 6, 7],
  intellectual: [6, 7, 8],
  career: [6, 6, 7],
  financial: [3, 4, 6],
  family: [7, 7, 8],
  relationship: [6, 6, 7],
  social: [5, 5, 5],
  spiritual: [4, 5, 5],
  contribution: [3, 3, 4],
  leisure: [5, 4, 5],
};

/** Days relative to today (negative is the past) a task is due on and was done on. */
type TaskPlan = readonly [due: number, done: number | null];

/**
 * Four goals in four areas. Across them there are tasks done along the history, three due today and
 * one overdue, so Today has something to show and to tick.
 */
const GOALS: ReadonlyArray<{ key: DemoGoalKey; areaKey: string; targetIn: number; tasks: TaskPlan[] }> = [
  {
    key: 'run10k',
    areaKey: 'health',
    targetIn: 40,
    tasks: [
      [-72, -70],
      [-50, -48],
      [-30, -30],
      [-10, -9],
      [-3, null],
      [0, null],
      [40, null],
    ],
  },
  {
    key: 'read12',
    areaKey: 'intellectual',
    targetIn: 31,
    tasks: [
      [-86, -85],
      [-42, -40],
      [-12, -12],
      [0, null],
      [6, null],
      [25, null],
    ],
  },
  {
    key: 'emergencyFund',
    areaKey: 'financial',
    targetIn: 150,
    tasks: [
      [-62, -60],
      [-45, -45],
      [-21, -20],
      [0, null],
      [9, null],
    ],
  },
  {
    key: 'portfolio',
    areaKey: 'career',
    targetIn: 30,
    tasks: [
      [-56, -55],
      [-20, -18],
      [4, null],
      [10, null],
      [20, null],
    ],
  },
];

export interface LifeRefs {
  /** Life area ids by their stable key (`health`, `career`...). */
  areas: Map<string, string>;
  goals: Map<DemoGoalKey, string>;
}

export function seedLife(state: MockState, today: string, locale: Locale, startedOn: string): LifeRefs {
  const content = DEMO_CONTENT[locale];
  const refs: LifeRefs = { areas: new Map(), goals: new Map() };

  state.areas = DEFAULT_LIFE_AREAS.map((area, position) => {
    const id = uid();
    refs.areas.set(area.key, id);
    return {
      id,
      key: area.key,
      name: area.name[locale],
      color: area.color,
      icon: area.icon,
      position,
      archivedAt: null,
    };
  });

  state.assessments = ASSESSED_DAYS_AGO.map((daysAgo, index) => ({
    id: uid(),
    day: addDays(today, -daysAgo),
    note: content.wheelNotes[index] ?? null,
    scores: state.areas.flatMap((area) => {
      const score = SCORES[area.key]?.[index];
      return score === undefined ? [] : [{ lifeAreaId: area.id, score }];
    }),
  }));

  GOALS.forEach((plan, position) => {
    const text = content.goals[plan.key];
    const id = uid();
    refs.goals.set(plan.key, id);
    state.goals.push({
      id,
      title: text.title,
      result: text.result,
      purpose: text.purpose,
      targetDate: addDays(today, plan.targetIn),
      lifeAreaId: refs.areas.get(plan.areaKey) ?? null,
      status: 'active',
      achievedAt: null,
      achievedOn: null,
      imageFileId: null,
      position,
      createdAt: `${startedOn}T12:00:00.000Z`,
      startedOn,
    });
    plan.tasks.forEach(([due, done], taskPosition) => {
      const doneOn = done === null ? null : addDays(today, done);
      state.tasks.push({
        id: uid(),
        goalId: id,
        title: text.tasks[taskPosition] ?? '',
        dueOn: addDays(today, due),
        doneAt: doneOn ? `${doneOn}T18:30:00.000Z` : null,
        doneOn,
        position: taskPosition,
      });
    });
  });
  return refs;
}

/** A finished session on every day the `morning` habit is checked, so the two never disagree. Today waits. */
export function seedMornings(state: MockState, locale: Locale, random: () => number): void {
  const { gratitudes, outcomes } = DEMO_CONTENT[locale];
  const habit = state.habits.find((item) => item.systemKey === 'morning');
  const three = (lines: readonly string[]): string[] => {
    const start = Math.floor(random() * lines.length);
    return [0, 1, 2].flatMap((step) => lines[(start + step * 5) % lines.length] ?? []);
  };
  for (const [day, log] of Object.entries(state.logs[habit?.id ?? ''] ?? {})) {
    if (log.status !== 'done') continue;
    state.morning[day] = {
      day,
      gratitudes: three(gratitudes),
      outcomes: three(outcomes),
      durationSeconds: 240 + Math.floor(random() * 240),
      completedAt: `${day}T10:15:00.000Z`,
    };
  }
}

/** The board in its order: the four goals of the demo among pictures of the life around them. */
const BOARD: ReadonlyArray<{
  art: SceneKey;
  goal?: DemoGoalKey;
  size: readonly [width: number, height: number];
  caption: Record<Locale, string>;
}> = [
  {
    art: 'summit',
    goal: 'run10k',
    size: [900, 1200],
    caption: {
      en: 'Crossing the finish line of my first 10K',
      'pt-BR': 'Cruzar a linha de chegada dos meus primeiros 10 km',
    },
  },
  {
    art: 'shore',
    size: [1200, 900],
    caption: {
      en: 'Sunday lunch with everyone at the table',
      'pt-BR': 'Almoço de domingo com todo mundo à mesa',
    },
  },
  {
    art: 'launch',
    goal: 'portfolio',
    size: [900, 1125],
    caption: {
      en: 'Launch day: the project live, with my name on it',
      'pt-BR': 'Dia do lançamento: o projeto no ar, com o meu nome',
    },
  },
  {
    art: 'harvest',
    goal: 'emergencyFund',
    size: [1000, 1000],
    caption: { en: 'Six months of freedom in the bank', 'pt-BR': 'Seis meses de liberdade guardados' },
  },
  {
    art: 'stillness',
    size: [900, 1350],
    caption: {
      en: 'Ten quiet minutes before the day begins',
      'pt-BR': 'Dez minutos de silêncio antes de o dia começar',
    },
  },
  {
    art: 'night-study',
    goal: 'read12',
    size: [1200, 900],
    caption: {
      en: 'Twelve books, twelve new ways of seeing',
      'pt-BR': 'Doze livros, doze novos jeitos de enxergar',
    },
  },
  {
    art: 'bloom',
    size: [900, 1200],
    caption: { en: 'Being present for the people I love', 'pt-BR': 'Estar presente para quem eu amo' },
  },
  {
    art: 'open-road',
    size: [1200, 800],
    caption: { en: 'A trip with no schedule', 'pt-BR': 'Uma viagem sem roteiro' },
  },
  {
    art: 'gathering',
    size: [1000, 1000],
    caption: { en: 'Friends around, phones away', 'pt-BR': 'Amigos por perto, celulares longe' },
  },
];

export function seedVision(state: MockState, refs: LifeRefs, locale: Locale, startedOn: string): void {
  BOARD.forEach((entry, position) => {
    const fileId = uid();
    const [width, height] = entry.size;
    // The picture is drawn when it is read (art.ts); the type and size are what a real upload would carry.
    state.files[fileId] = {
      id: fileId,
      contentType: 'image/png',
      width,
      height,
      sizeBytes: 36_000,
      ready: true,
      art: entry.art,
    };
    state.vision.push({
      id: uid(),
      fileId,
      caption: entry.caption[locale],
      goalId: (entry.goal && refs.goals.get(entry.goal)) ?? null,
      position,
      createdAt: `${addDays(startedOn, 30 + position)}T19:00:00.000Z`,
    });
  });
}

/** Followed shows, something half heard, something finished, a queue, and the seconds behind the `learn` habit. */
export function seedLearn(state: MockState, today: string): void {
  const seconds = new Map(
    SHOWS.flatMap((show) =>
      show.episodes.map((episode, index): [string, number] => [
        episodeId(show.id, index),
        episode.minutes * 60,
      ]),
    ),
  );
  state.learn.follows = [...LEARN_SEED.follows];
  state.learn.queue = [...LEARN_SEED.queue];
  for (const { episode, share, daysAgo } of LEARN_SEED.progress) {
    const durationSeconds = seconds.get(episode) ?? 0;
    state.learn.progress[episode] = {
      positionSeconds: Math.round(durationSeconds * share),
      durationSeconds,
      completed: share >= 1,
      updatedAt: `${addDays(today, -daysAgo)}T20:00:00.000Z`,
    };
  }
  const habit = state.habits.find((item) => item.systemKey === 'learn');
  for (const [day, log] of Object.entries(state.logs[habit?.id ?? ''] ?? {})) {
    state.learn.daySeconds[day] = log.value * 60;
  }
}
