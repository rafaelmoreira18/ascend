import {
  DEFAULT_HABIT_XP,
  HABIT_TEMPLATES,
  MAX_HABIT_XP,
  computeStreak,
  dayOf,
  hasScheduledHabits,
  isDay,
  isScheduledOn,
  isWritableDay,
  normalizeTarget,
  normalizeWeekdays,
  perfectDayStreak,
  resolveLog,
  summarizeDay,
  weekCount,
} from '@ascend/domain';
import type { HabitDay, HabitInput, HabitLogInput, Me, Today } from '../types';
import { goalsRoute, todayTasks } from './goals';
import {
  invalid,
  noContent,
  notFound,
  ok,
  problem,
  type Ctx,
  type MockRequest,
  type MockResponse,
  type Route,
} from './http';
import { insightsRoute } from './insights';
import { activeHabits, habitXpOn, logsOf, perfectDays, progressOf, statusOn, toHabit } from './ledger';
import { learnRoute } from './learn';
import { lifeRoute } from './life';
import { morningCompleted, morningRoute } from './morning';
import { seedDemo } from './seed';
import { STATE_VERSION, emptyState, uid, type MockHabit, type MockState } from './state';
import { visionRoute } from './vision';

export type { MockRequest, MockResponse } from './http';

/**
 * An in-memory stand-in for the API, following docs/04-api.md route by route. This file owns the
 * session, `/me`, `/today` and `/habits`; every other feature answers from its own module (`FEATURES`).
 * The rules are not reimplemented: streaks, schedules, logs and levels come from `@ascend/domain`, the
 * same code the real API runs. State lives in localStorage so a reload keeps the session, like the
 * cookie would.
 */
const STORAGE_KEY = 'ascend.mock';
const IDEMPOTENCY_KEPT = 200;

/** The modules of the features, asked in order once the request has a session. */
const FEATURES: readonly Route[] = [
  lifeRoute,
  goalsRoute,
  insightsRoute,
  morningRoute,
  visionRoute,
  learnRoute,
];

function load(): MockState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const stored = JSON.parse(raw) as Partial<MockState>;
      if (stored.version === STATE_VERSION) return { ...emptyState(), ...stored };
      // A state written before the shape changed: the visitor stays signed in, on a freshly seeded demo.
      if (stored.me) {
        const { timezone, locale } = stored.me;
        const seeded = seedDemo(dayOf(new Date(), timezone), timezone, locale);
        return { ...seeded, me: { ...seeded.me, ...stored.me } };
      }
    }
  } catch {
    /* Corrupt or unavailable storage: start signed out. */
  }
  return emptyState();
}

let state = load();

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* The mock keeps working in memory. */
  }
}

type Account = NonNullable<MockState['me']>;

function toMe(today: string): Me {
  return {
    ...(state.me as Account),
    // The first assessment of the wheel is what ends onboarding.
    onboarded: state.assessments.length > 0,
    progress: progressOf(state, today),
  };
}

function habitToday(habit: MockHabit, day: string) {
  const log = state.logs[habit.id]?.[day];
  return {
    habitId: habit.id,
    day,
    scheduled: isScheduledOn(habit, day),
    status: log?.status ?? ('pending' as const),
    value: log?.value ?? 0,
    target: habit.target,
    ...(habit.kind === 'weekly' ? { weekCount: weekCount(logsOf(state, habit), day) } : {}),
    xpAwarded: habit.kind === 'weekly' ? 0 : habitXpOn(state, habit, day),
  };
}

function toToday(day: string): Today {
  const habits = activeHabits(state);
  const summary = summarizeDay(
    habits.map((habit) => ({ habit, status: statusOn(state, habit, day) })),
    day,
  );
  return {
    day,
    progress: progressOf(state, day),
    habits: habits.map((habit) => ({ ...toHabit(state, habit, day), today: habitToday(habit, day) })),
    tasks: todayTasks(state, day),
    morning: { completed: morningCompleted(state, day) },
    summary: {
      ...summary,
      dayStreak: perfectDayStreak(perfectDays(state, day), day, (candidate) =>
        hasScheduledHabits(habits, candidate),
      ),
    },
  };
}

/** A link to an area or a goal must point at one that exists; `null` unlinks. */
function linkProblems(input: Partial<HabitInput>): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  if (input.lifeAreaId != null && !state.areas.some((area) => area.id === input.lifeAreaId))
    fields.lifeAreaId = ['notFound'];
  if (input.goalId != null && !state.goals.some((goal) => goal.id === input.goalId))
    fields.goalId = ['notFound'];
  return fields;
}

function validateHabit(
  input: Partial<HabitInput>,
  kind: HabitInput['kind'],
  partial: boolean,
): Record<string, string[]> | null {
  const fields = linkProblems(input);
  if (!partial || input.name !== undefined) {
    if (!input.name?.trim()) fields.name = ['isNotEmpty'];
  }
  if (input.target !== undefined && normalizeTarget(kind, input.target) === null) fields.target = ['range'];
  if (input.weekdays !== undefined && normalizeWeekdays(input.weekdays) === null)
    fields.weekdays = ['arrayNotEmpty'];
  if (input.xp !== undefined && !(Number.isInteger(input.xp) && input.xp >= 0 && input.xp <= MAX_HABIT_XP))
    fields.xp = ['range'];
  return Object.keys(fields).length ? fields : null;
}

function logHabit(habit: MockHabit, day: string, input: HabitLogInput, today: string): MockResponse {
  if (!isDay(day) || !isWritableDay(day, today)) return problem(422, 'day_out_of_range');
  const resolution = resolveLog(habit, input);
  if (!resolution.ok) return invalid({ [resolution.field]: [resolution.reason] });
  const logs = (state.logs[habit.id] ??= {});
  if (resolution.log) logs[day] = resolution.log;
  else delete logs[day];
  const body: HabitDay = {
    ...habitToday(habit, day),
    streak: computeStreak(habit, logsOf(state, habit), today),
    progress: progressOf(state, today),
    perfectDay: toToday(day).summary.perfectDay,
  };
  return ok(body);
}

/** Answers one request. Pure with respect to the network: the caller adds latency and builds the Response. */
export function handle(request: MockRequest): MockResponse {
  const { method, idempotencyKey } = request;
  if (idempotencyKey && state.idempotency[idempotencyKey]) return state.idempotency[idempotencyKey];
  const response = route(request);
  if (method !== 'GET') {
    if (idempotencyKey && response.status < 500) {
      state.idempotency[idempotencyKey] = response;
      // A replay comes within minutes; the player alone sends a key every few seconds, so old ones go.
      const keys = Object.keys(state.idempotency);
      for (const key of keys.slice(0, Math.max(0, keys.length - IDEMPOTENCY_KEPT)))
        delete state.idempotency[key];
    }
    save();
  }
  return response;
}

function route({ method, path, query, body, upload }: MockRequest): MockResponse {
  const timezone = state.me?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = dayOf(new Date(), timezone);
  const input = (body ?? {}) as Record<string, unknown>;
  const is = (verb: string, pattern: RegExp) => (method === verb ? pattern.exec(path) : null);

  // --- public ----------------------------------------------------------------------------------------
  if (is('POST', /^\/auth\/demo$/)) {
    const locale = input.locale === 'pt-BR' ? 'pt-BR' : 'en';
    const zone = typeof input.timezone === 'string' ? input.timezone : timezone;
    state = seedDemo(dayOf(new Date(), zone), zone, locale);
    return { status: 201, body: toMe(dayOf(new Date(), zone)) };
  }
  if (is('POST', /^\/auth\/magic-link$/)) {
    const token = uid();
    state.pendingLink = { token, email: String(input.email ?? '') };
    // There is no mailbox in the mock: the link an e-mail would carry is printed instead.
    console.info(`[mock] magic link: ${location.origin}/auth/link#token=${token}`);
    return { status: 202, body: {} };
  }
  if (is('POST', /^\/auth\/magic-link\/consume$/)) {
    if (!state.pendingLink || state.pendingLink.token !== input.token) return problem(410, 'link_invalid');
    const { email } = state.pendingLink;
    // A guest keeps everything and becomes a member; without one, a fresh account starts from the demo data.
    if (!state.me) state = seedDemo(today, timezone, 'en');
    state.me = {
      ...(state.me as Account),
      kind: 'member',
      email,
      displayName: email.split('@')[0] ?? email,
      expiresAt: null,
    };
    state.pendingLink = null;
    return { status: 200, body: toMe(today) };
  }

  // --- session ---------------------------------------------------------------------------------------
  if (!state.me) return problem(401, 'unauthenticated');

  if (is('POST', /^\/auth\/logout$/)) {
    state = emptyState();
    return noContent();
  }
  if (is('GET', /^\/me$/)) return { status: 200, body: toMe(today) };
  if (is('PATCH', /^\/me$/)) {
    const account = state.me as unknown as Record<string, unknown>;
    for (const key of ['displayName', 'locale', 'timezone', 'theme', 'soundEnabled'] as const) {
      if (input[key] !== undefined) account[key] = input[key];
    }
    return { status: 200, body: toMe(today) };
  }
  if (is('DELETE', /^\/me$/)) {
    state = emptyState();
    return noContent();
  }

  if (is('GET', /^\/today$/)) {
    const day = query.get('day') ?? today;
    return isDay(day) ? ok(toToday(day)) : invalid({ day: ['isDay'] });
  }

  const ctx: Ctx = { state, method, path, query, input, upload, today, is };
  for (const feature of FEATURES) {
    const response = feature(ctx);
    if (response) return response;
  }

  if (is('GET', /^\/habit-templates$/)) return { status: 200, body: HABIT_TEMPLATES };
  if (is('GET', /^\/habits$/)) {
    const includeArchived = query.get('includeArchived') === 'true';
    const list = state.habits
      .filter((habit) => includeArchived || !habit.archivedAt)
      .sort((a, b) => a.position - b.position);
    return ok(list.map((habit) => toHabit(state, habit, today)));
  }
  if (is('POST', /^\/habits$/)) {
    const habitInput = input as unknown as HabitInput;
    const fields = validateHabit(habitInput, habitInput.kind, false);
    if (fields) return invalid(fields);
    const habit: MockHabit = {
      id: uid(),
      name: habitInput.name.trim(),
      detail: habitInput.detail ?? '',
      icon: habitInput.icon,
      kind: habitInput.kind,
      target: normalizeTarget(habitInput.kind, habitInput.target) ?? 1,
      unit: habitInput.unit ?? null,
      weekdays: normalizeWeekdays(habitInput.weekdays) ?? [0, 1, 2, 3, 4, 5, 6],
      lifeAreaId: habitInput.lifeAreaId ?? null,
      goalId: habitInput.goalId ?? null,
      xp: habitInput.xp ?? DEFAULT_HABIT_XP[habitInput.kind],
      systemKey: null,
      startedOn: today,
      archivedAt: null,
      position: state.habits.reduce((max, item) => Math.max(max, item.position), -1) + 1,
    };
    state.habits.push(habit);
    state.logs[habit.id] = {};
    return ok(toHabit(state, habit, today), 201);
  }

  const match = /^\/habits\/([^/]+)(?:\/(archive|restore|logs)(?:\/([^/]+))?)?$/.exec(path);
  if (match) {
    const habit = state.habits.find((item) => item.id === match[1]);
    if (!habit) return notFound();
    const [, , action, day] = match;
    if (method === 'PATCH' && !action) {
      const changes = input as Partial<HabitInput>;
      const fields = validateHabit(changes, habit.kind, true);
      if (fields) return invalid(fields);
      if (changes.name !== undefined) habit.name = changes.name.trim();
      if (changes.detail !== undefined) habit.detail = changes.detail;
      if (changes.icon !== undefined) habit.icon = changes.icon;
      if (changes.unit !== undefined) habit.unit = changes.unit;
      if (changes.target !== undefined)
        habit.target = normalizeTarget(habit.kind, changes.target) ?? habit.target;
      if (changes.weekdays !== undefined)
        habit.weekdays = normalizeWeekdays(changes.weekdays) ?? habit.weekdays;
      if (changes.lifeAreaId !== undefined) habit.lifeAreaId = changes.lifeAreaId;
      if (changes.goalId !== undefined) habit.goalId = changes.goalId;
      // The morning session pays its own XP, so the habit that mirrors it stays at zero.
      if (changes.xp !== undefined && habit.systemKey !== 'morning') habit.xp = changes.xp;
      return ok(toHabit(state, habit, today));
    }
    if (method === 'POST' && (action === 'archive' || action === 'restore')) {
      habit.archivedAt = action === 'archive' ? new Date().toISOString() : null;
      return ok(toHabit(state, habit, today));
    }
    if (method === 'PUT' && action === 'logs' && day)
      return logHabit(habit, day, input as HabitLogInput, today);
  }

  return notFound();
}
