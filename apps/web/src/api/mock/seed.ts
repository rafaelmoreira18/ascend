import {
  DEFAULT_HABIT_XP,
  HABIT_TEMPLATES,
  HABIT_TEMPLATE_TEXT,
  LEARN_GOAL_MINUTES,
  addDays,
  isScheduledOn,
  weekdayOf,
  type HabitKind,
  type Locale,
} from '@ascend/domain';
import type { DemoGoalKey } from './seed-content';
import { seedLearn, seedLife, seedMornings, seedVision } from './seed-life';
import { emptyState, mulberry32, uid, type MockHabit, type MockLog, type MockState } from './state';

const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

/** What the guest starts with: template key, how reliably it gets done, when, and the goal it feeds. */
const PLAN: ReadonlyArray<{
  template?: string;
  system?: 'morning' | 'learn';
  rate: number;
  weekdays?: number[];
  goal?: DemoGoalKey;
}> = [
  { system: 'morning', rate: 0.78 },
  { template: 'drinkWater', rate: 0.86 },
  { template: 'moveBody', rate: 0.74, goal: 'run10k' },
  { template: 'readPages', rate: 0.7, goal: 'read12' },
  { template: 'meditate', rate: 0.8 },
  { template: 'noSugar', rate: 0.93 },
  { template: 'planTheDay', rate: 0.88, weekdays: WEEKDAYS, goal: 'portfolio' },
  { template: 'strengthTraining', rate: 0.5, goal: 'run10k' },
  { system: 'learn', rate: 0.6 },
];

/** The life area of the two habits the product feeds by itself, as the API creates them. */
const SYSTEM_AREA = { morning: 'emotional', learn: 'intellectual' } as const;

const SYSTEM_TEXT: Record<'morning' | 'learn', Record<Locale, { name: string; detail: string }>> = {
  morning: {
    en: { name: 'Morning session', detail: 'Breathe, give thanks and choose the three outcomes of the day.' },
    'pt-BR': { name: 'Sessão da manhã', detail: 'Respirar, agradecer e escolher os três resultados do dia.' },
  },
  learn: {
    en: { name: 'Learn something', detail: 'Fifteen minutes of a podcast that teaches you something.' },
    'pt-BR': { name: 'Aprender algo', detail: 'Quinze minutos de um podcast que ensine alguma coisa.' },
  },
};

/** A guest account with 90 days of believable history, the shape `POST /auth/demo` seeds on the server. */
export function seedDemo(today: string, timezone: string, locale: Locale): MockState {
  const random = mulberry32(20261130);
  const startedOn = addDays(today, -89);
  const state = emptyState();

  state.me = {
    id: uid(),
    kind: 'guest',
    email: null,
    displayName: locale === 'pt-BR' ? 'Visitante' : 'Guest',
    locale,
    timezone,
    theme: 'system',
    soundEnabled: true,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  };
  // Areas and goals first: the habits point at them.
  const refs = seedLife(state, today, locale, startedOn);

  PLAN.forEach((entry, position) => {
    const template = HABIT_TEMPLATES.find((item) => item.key === entry.template);
    const kind: HabitKind = entry.system === 'learn' ? 'timed' : (template?.kind ?? 'build');
    const text = entry.system
      ? SYSTEM_TEXT[entry.system][locale]
      : HABIT_TEMPLATE_TEXT[locale][entry.template ?? ''];
    const habit: MockHabit = {
      id: uid(),
      name: text?.name ?? '',
      detail: text?.detail ?? '',
      icon:
        entry.system === 'morning'
          ? 'sunrise'
          : entry.system === 'learn'
            ? 'headphones'
            : (template?.icon ?? 'sparkles'),
      kind,
      target: entry.system === 'learn' ? LEARN_GOAL_MINUTES : (template?.target ?? 1),
      unit: entry.system ? null : (HABIT_TEMPLATE_TEXT[locale][entry.template ?? '']?.unit ?? null),
      weekdays: entry.weekdays ?? ALL,
      lifeAreaId:
        refs.areas.get(entry.system ? SYSTEM_AREA[entry.system] : (template?.areaKey ?? '')) ?? null,
      goalId: (entry.goal && refs.goals.get(entry.goal)) ?? null,
      // The morning session pays its own XP: the habit that mirrors it is worth nothing by itself.
      xp: entry.system === 'morning' ? 0 : DEFAULT_HABIT_XP[kind],
      systemKey: entry.system ?? null,
      startedOn,
      archivedAt: null,
      position,
    };
    state.habits.push(habit);

    const logs: Record<string, MockLog> = {};
    for (let back = 89; back >= 1; back -= 1) {
      const day = addDays(today, -back);
      if (!isScheduledOn(habit, day)) continue;
      // People get better with practice, and worse on weekends: the history should show both.
      const practice = (89 - back) / 89;
      const weekend = weekdayOf(day) === 0 || weekdayOf(day) === 6 ? -0.12 : 0;
      const chance = Math.min(0.97, entry.rate - 0.18 + practice * 0.24 + weekend);
      const roll = random();
      if (kind === 'weekly') {
        if (roll < 0.42) logs[day] = { status: 'done', value: 1 };
      } else if (kind === 'quit') {
        if (roll > chance) logs[day] = { status: 'slipped', value: 0 };
        else if (roll < chance * 0.7) logs[day] = { status: 'done', value: 1 };
      } else if (roll < chance) {
        logs[day] = { status: 'done', value: kind === 'build' ? 1 : habit.target };
      } else if (kind !== 'build' && roll < chance + 0.12) {
        logs[day] = { status: 'partial', value: Math.max(1, Math.round(habit.target * 0.5)) };
      }
    }
    // The last week is solid, so the demo opens on live streaks instead of a broken one.
    if (kind !== 'weekly') {
      for (let back = 1; back <= 6 + (position % 4) * 3; back += 1) {
        const day = addDays(today, -back);
        if (isScheduledOn(habit, day))
          logs[day] = { status: 'done', value: kind === 'build' || kind === 'quit' ? 1 : habit.target };
      }
    }
    state.logs[habit.id] = logs;
  });

  // The day so far: some things done, some in progress, most still open.
  const byTemplate = (index: number) => state.habits[index] as MockHabit;
  const set = (index: number, log: MockLog) => {
    const habit = byTemplate(index);
    if (isScheduledOn(habit, today)) (state.logs[habit.id] as Record<string, MockLog>)[today] = log;
  };
  set(1, { status: 'partial', value: 5 });
  set(4, { status: 'done', value: 10 });
  set(5, { status: 'done', value: 1 });
  set(6, { status: 'done', value: 1 });

  seedMornings(state, locale, random);
  seedVision(state, refs, locale, startedOn);
  seedLearn(state, today);
  return state;
}
