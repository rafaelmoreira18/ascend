import type { MorningSession, MorningSessionResult } from '@ascend/contracts';
import { XP, isDay, isWritableDay, resolveLog } from '@ascend/domain';
import { ok, problem, type Route } from './http';
import { progressOf } from './ledger';
import type { MockMorning, MockState } from './state';

/** `/morning-sessions/{day}`: one guided session per day, which pays its XP and marks its habit once. */

const MAX_LINES = 3;
const MAX_LINE_LENGTH = 280;

export const morningCompleted = (state: MockState, day: string): boolean =>
  Boolean(state.morning[day]?.completedAt);

const toSession = (session: MockMorning): MorningSession => ({
  ...session,
  xpAwarded: session.completedAt ? XP.morning : 0,
});

/** Lines are trimmed and blank ones dropped, like the API stores them. */
const lines = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [])
    .map((line) => String(line).trim().slice(0, MAX_LINE_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_LINES);

export const morningRoute: Route = ({ state, method, path, input, today }) => {
  const match = /^\/morning-sessions\/([^/]+)$/.exec(path);
  if (!match || (method !== 'GET' && method !== 'PUT')) return null;
  const day = match[1] ?? '';
  if (!isDay(day) || !isWritableDay(day, today)) return problem(422, 'day_out_of_range');

  // "Not started" is a state, not a 404: the first visit of a day gets an empty session.
  const session: MockMorning = state.morning[day] ?? {
    day,
    gratitudes: [],
    outcomes: [],
    durationSeconds: 0,
    completedAt: null,
  };
  if (method === 'GET') return ok(toSession(session));

  // A partial save: what is not sent keeps its value, and the duration never goes back.
  if (input.gratitudes !== undefined) session.gratitudes = lines(input.gratitudes);
  if (input.outcomes !== undefined) session.outcomes = lines(input.outcomes);
  if (typeof input.durationSeconds === 'number')
    session.durationSeconds = Math.max(session.durationSeconds, Math.floor(input.durationSeconds));

  // A finished session stays finished; finishing marks the `morning` habit through the rule of a tap.
  if (input.completed === true && !session.completedAt) {
    session.completedAt = new Date().toISOString();
    const habit = state.habits.find((item) => item.systemKey === 'morning' && !item.archivedAt);
    const resolution = habit ? resolveLog(habit, { status: 'done' }) : null;
    if (habit && resolution?.ok && resolution.log) (state.logs[habit.id] ??= {})[day] = resolution.log;
  }
  state.morning[day] = session;

  const body: MorningSessionResult = { ...toSession(session), progress: progressOf(state, today) };
  return ok(body);
};
