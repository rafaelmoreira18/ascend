import type TestAgent from 'supertest/lib/agent';
import { API } from './app';

export interface Habit {
  id: string;
  name: string;
  detail: string;
  icon: string;
  kind: string;
  target: number;
  unit: string | null;
  weekdays: number[];
  lifeAreaId: string | null;
  goalId: string | null;
  xp: number;
  systemKey: string | null;
  startedOn: string;
  archivedAt: string | null;
  position: number;
  streak: { current: number; best: number; unit: string };
  recentDays: Array<{ day: string; status: string; scheduled: boolean }>;
}

export interface HabitDay {
  habitId: string;
  day: string;
  scheduled: boolean;
  status: string;
  value: number;
  target: number;
  weekCount?: number;
  streak: { current: number; best: number; unit: string };
  xpAwarded: number;
  progress: { xp: number; level: number };
  perfectDay: boolean;
}

/** The habit routes as functions, bound to whoever is signed in at the moment of the call. */
export function habitClient(agent: () => TestAgent) {
  const create = async (body: Record<string, unknown>) =>
    (
      await agent()
        .post(`${API}/habits`)
        .send({ icon: 'star', ...body })
        .expect(201)
    ).body as Habit;
  const list = async (query = '') => (await agent().get(`${API}/habits${query}`).expect(200)).body as Habit[];
  return {
    create,
    list,
    log: async (habitId: string, day: string, body: Record<string, unknown>) =>
      (await agent().put(`${API}/habits/${habitId}/logs/${day}`).send(body).expect(200)).body as HabitDay,
    xp: async () =>
      ((await agent().get(`${API}/me`).expect(200)).body as { progress: { xp: number } }).progress.xp,
    /** A second habit left pending today, so that finishing the habit under test is not a perfect day. */
    keepDayOpen: () => create({ name: 'Left for later', kind: 'build' }),
    /** Archives everything, the two system habits included, so that a test controls the whole day. */
    archiveAll: async () => {
      for (const habit of await list()) await agent().post(`${API}/habits/${habit.id}/archive`).expect(200);
    },
  };
}
