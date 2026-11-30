import { DEFAULT_LIFE_AREAS, addDays, progressFor } from '@ascend/domain';
import type { Today, TodayHabit } from '@/api/types';
import type { BarListItem } from '@/ui';

export const AREAS = DEFAULT_LIFE_AREAS.map((area) => ({
  key: area.key,
  label: area.name.en,
  color: area.color,
}));
export const WHEEL_NOW = [7, 5, 8, 6, 4, 8, 6, 5, 3, 4, 6];
export const WHEEL_BEFORE = [5, 4, 7, 6, 3, 7, 4, 5, 2, 3, 5];
export const TREND = [20, 35, 30, 45, 40, 65, 55, 70, 60, 85, 75, 95, 80, 110];

/** Effort per life area with its wheel score: the two measures of a `BarList` row. */
const EFFORT_ROWS: ReadonlyArray<[index: number, effort: number, tasks: number]> = [
  [0, 46, 3],
  [2, 31, 0],
  [5, 18, 2],
  [3, 9, 1],
  [8, 2, 0],
];
export const EFFORT: BarListItem[] = EFFORT_ROWS.flatMap(([index, effort, tasks]) => {
  const area = DEFAULT_LIFE_AREAS[index];
  if (!area) return [];
  const score = WHEEL_NOW[index] ?? 0;
  return [
    {
      key: area.key,
      label: area.name.en,
      icon: area.icon,
      color: area.color,
      value: effort,
      valueLabel: String(effort),
      secondary: { value: score, valueLabel: `${score}/10` },
      detail: tasks > 0 ? `${effort - tasks} check-ins · ${tasks} tasks` : `${effort} check-ins`,
    },
  ];
});

export const TOKENS = [
  'bg',
  'bg-raised',
  'glass',
  'glass-border',
  'text',
  'text-dim',
  'text-faint',
  'accent',
  'accent-2',
  'accent-3',
  'xp',
  'danger',
  'success',
];
export const AREA_HUES = [
  'teal',
  'sky',
  'violet',
  'amber',
  'rose',
  'lime',
  'orange',
  'cyan',
  'fuchsia',
  'emerald',
  'indigo',
];

const DAY = '2026-11-30';

export function heatValues(to: string, days: number): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < days; i += 1) {
    const wave = Math.sin(i * 0.37) * 0.5 + 0.5;
    map.set(addDays(to, -i), i % 9 === 4 ? 0 : Math.round(wave * 4) / 4);
  }
  return map;
}

function habit(
  partial: Partial<TodayHabit> & Pick<TodayHabit, 'id' | 'name' | 'kind' | 'icon'>,
  today: Partial<TodayHabit['today']>,
): TodayHabit {
  const target = partial.target ?? 1;
  return {
    detail: '',
    unit: null,
    lifeAreaId: null,
    goalId: null,
    target,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    xp: 10,
    systemKey: null,
    startedOn: '2026-09-01',
    archivedAt: null,
    position: 0,
    streak: { current: 6, best: 21, unit: partial.kind === 'weekly' ? 'weeks' : 'days' },
    recentDays: Array.from({ length: 14 }, (_, index) => ({
      day: addDays(DAY, index - 13),
      status: index === 13 || index % 5 === 2 ? ('pending' as const) : ('done' as const),
      scheduled: true,
    })),
    ...partial,
    today: {
      habitId: partial.id,
      day: DAY,
      scheduled: true,
      status: 'pending',
      value: 0,
      target,
      xpAwarded: 0,
      ...today,
    },
  };
}

/** One habit of each kind, so the style guide can show (and exercise) every control. */
export function sampleToday(): Today {
  const habits: TodayHabit[] = [
    habit({ id: 'h1', name: 'Make the bed', kind: 'build', icon: 'bed' }, {}),
    habit(
      {
        id: 'h2',
        name: 'No added sugar',
        kind: 'quit',
        icon: 'candy-off',
        xp: 20,
        streak: { current: 12, best: 30, unit: 'days' },
      },
      {},
    ),
    habit(
      { id: 'h3', name: 'Drink water', kind: 'count', icon: 'droplet', target: 8, unit: 'glasses' },
      { value: 3, status: 'partial' },
    ),
    habit(
      { id: 'h4', name: 'Read', kind: 'timed', icon: 'book', target: 30, xp: 15 },
      { value: 10, status: 'partial' },
    ),
    habit(
      { id: 'h5', name: 'Strength training', kind: 'weekly', icon: 'dumbbell', target: 3, xp: 15 },
      { weekCount: 1 },
    ),
  ];
  return {
    day: DAY,
    progress: progressFor(2_380),
    habits,
    tasks: [],
    morning: { completed: false },
    summary: { scheduled: 4, done: 0, perfectDay: false, dayStreak: 3 },
  };
}
