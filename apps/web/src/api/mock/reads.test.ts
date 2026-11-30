import type {
  Goal,
  GoalDetail,
  InsightsGoal,
  InsightsHabit,
  InsightsHeatmap,
  InsightsOverview,
  InsightsWheel,
  LifeArea,
  MorningSession,
  PodcastEpisode,
  PodcastShow,
  PodcastShowPage,
  PodcastTopic,
  VisionItem,
  WheelAssessment,
} from '@ascend/contracts';
import { RECENT_DAYS, addDays } from '@ascend/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Habit, Me, Today } from '../types';
import { call, get, send, startDemo } from './mock.test-support';

describe('mock API: reads', () => {
  let today: string;

  beforeEach(() => {
    startDemo();
    today = get<Today>('/today').day;
  });

  it('answers the session, the day and the habits, linked to areas and goals that exist', () => {
    const me = get<Me>('/me');
    expect(me.onboarded).toBe(true);

    const areas = new Set(get<LifeArea[]>('/life-areas?includeArchived=true').map((area) => area.id));
    const goals = new Set(get<Goal[]>('/goals').map((goal) => goal.id));
    const habits = get<Habit[]>('/habits');
    expect(habits.length).toBeGreaterThan(5);
    for (const habit of habits) {
      expect(areas.has(habit.lifeAreaId ?? ''), habit.name).toBe(true);
      if (habit.goalId) expect(goals.has(habit.goalId), habit.name).toBe(true);
      expect(habit.recentDays).toHaveLength(RECENT_DAYS);
      expect(habit.recentDays.at(-1)?.day).toBe(today);
    }
    expect(habits.some((habit) => habit.goalId)).toBe(true);

    const day = get<Today>('/today');
    expect(day.morning.completed).toBe(false);
    expect(day.tasks).toHaveLength(4);
    expect(day.tasks.filter((task) => task.overdue)).toHaveLength(1);
    for (const task of day.tasks) expect(goals.has(task.goalId), task.title).toBe(true);
    expect(get<unknown[]>('/habit-templates').length).toBeGreaterThan(0);
  });

  it('answers the wheel and the goals', () => {
    const areas = get<LifeArea[]>('/life-areas?includeArchived=true');
    expect(areas).toHaveLength(11);
    expect(areas.map((area) => area.position)).toEqual(areas.map((_, index) => index));

    const assessments = get<WheelAssessment[]>('/wheel-assessments');
    expect(assessments).toHaveLength(3);
    expect(assessments.map((assessment) => assessment.day)).toEqual(
      [2, 32, 63].map((daysAgo) => addDays(today, -daysAgo)),
    );
    expect(assessments[0]?.scores).toHaveLength(11);
    expect(assessments[0]?.lowest).toHaveLength(2);
    expect(assessments[0]?.average).toBeGreaterThan(0);

    const goals = get<Goal[]>('/goals');
    expect(goals).toHaveLength(4);
    for (const goal of goals) {
      const detail = get<GoalDetail>(`/goals/${goal.id}`);
      expect(detail.tasks).toHaveLength(goal.taskTotal);
      expect(detail.tasks.filter((task) => task.doneAt)).toHaveLength(goal.taskDone);
      expect(detail.habits).toHaveLength(goal.habitCount);
      expect(goal.progress).toBeCloseTo(goal.taskDone / goal.taskTotal);
    }
    expect(call('GET', '/goals/unknown').status).toBe(404);
  });

  it('answers insights that agree with Today and with the level', () => {
    const day = get<Today>('/today');
    for (const days of [7, 30, 90] as const) {
      const overview = get<InsightsOverview>(`/insights/overview?days=${days}`);
      expect(overview.series).toHaveLength(days);
      expect(overview.series.at(-1)?.day).toBe(today);
      expect(overview.weekdays).toHaveLength(7);
      expect(overview.streak.current).toBe(day.summary.dayStreak);
      expect(overview.streak.best).toBeGreaterThanOrEqual(overview.streak.current);
      expect(overview.progress).toEqual(day.progress);
      expect(overview.habits).toHaveLength(day.habits.length);
      expect(overview.completion.rate).toBeGreaterThan(0);
      expect(overview.xp.total).toBe(overview.series.reduce((sum, entry) => sum + entry.xp, 0));
      expect(overview.bestHabitId).not.toBeNull();
    }
    expect(get<InsightsOverview>('/insights/overview').days).toBe(30);
    expect(call('GET', '/insights/overview?days=5').status).toBe(422);

    // The whole history of the demo fits in the last 365 days: the heatmap adds up to the account's XP.
    const heatmap = get<InsightsHeatmap>('/insights/heatmap');
    expect(heatmap.year).toBeNull();
    expect(heatmap.days).toHaveLength(365);
    expect(heatmap.totals.xp).toBe(day.progress.xp);
    expect(heatmap.totals.perfectDays).toBeGreaterThan(0);
    expect(heatmap.firstDay).toBe(addDays(today, -89));
    const year = Number(today.slice(0, 4));
    expect(get<InsightsHeatmap>(`/insights/heatmap?year=${year}`).to).toBe(today);
    expect(get<InsightsHeatmap>(`/insights/heatmap?year=${year + 1}`).days).toEqual([]);

    const wheel = get<InsightsWheel>('/insights/wheel?days=30');
    expect(wheel.areas).toHaveLength(11);
    expect(wheel.assessments).toHaveLength(3);
    expect(wheel.assessments[0]?.scores[0]?.changeSincePrevious).toBeNull();
    expect(wheel.areas.reduce((sum, area) => sum + area.effort.share, 0)).toBeCloseTo(1, 2);
    expect(wheel.areas.find((area) => area.key === 'health')?.change).toBe(3);

    const paces = get<InsightsGoal[]>('/insights/goals');
    expect(paces).toHaveLength(4);
    for (const pace of paces) {
      expect(pace.tasksDone).toBeLessThan(pace.tasksTotal);
      expect(pace.elapsed).toBeGreaterThan(0);
      expect(pace.projectedOn).not.toBeNull();
    }

    for (const habit of day.habits) {
      const insight = get<InsightsHabit>(`/insights/habits/${habit.id}?days=30`);
      expect(insight.history).toHaveLength(30);
      expect(insight.weekdays).toHaveLength(7);
      expect(insight.streak).toEqual(habit.streak);
      expect(insight.values === null).toBe(habit.kind !== 'count' && habit.kind !== 'timed');
      // The detail and the ranking are the same numbers.
      const ranked = get<InsightsOverview>('/insights/overview?days=30').habits.find(
        (entry) => entry.id === habit.id,
      );
      expect(insight.completion).toEqual({
        unit: ranked?.unit,
        scheduled: ranked?.scheduled,
        done: ranked?.done,
        rate: ranked?.rate,
      });
    }
    expect(call('GET', '/insights/habits/unknown').status).toBe(404);
  });

  it('answers the morning session, the board and the podcasts', () => {
    const session = get<MorningSession>(`/morning-sessions/${today}`);
    expect(session).toEqual({
      day: today,
      gratitudes: [],
      outcomes: [],
      durationSeconds: 0,
      completedAt: null,
      xpAwarded: 0,
    });
    const yesterday = get<MorningSession>(`/morning-sessions/${addDays(today, -1)}`);
    expect(yesterday.completedAt).not.toBeNull();
    expect(yesterday.gratitudes).toHaveLength(3);
    expect(call('GET', `/morning-sessions/${addDays(today, -30)}`).status).toBe(422);

    const board = get<VisionItem[]>('/vision-items');
    expect(board).toHaveLength(9);
    expect(board.map((item) => item.position)).toEqual(board.map((_, index) => index));
    expect(board[0]?.image.url).toMatch(/^data:image\/svg\+xml,/);
    const linked = board.find((item) => item.goalId);
    expect(get<VisionItem[]>(`/vision-items?goalId=${linked?.goalId}`)).toHaveLength(1);

    expect(get<PodcastTopic[]>('/podcasts/genres')).toHaveLength(12);
    const follows = get<PodcastShow[]>('/podcasts/follows');
    expect(follows).toHaveLength(4);
    expect(follows.every((show) => show.followed)).toBe(true);
    expect(get<PodcastEpisode[]>('/podcasts/queue')).toHaveLength(3);
    expect(get<PodcastEpisode[]>('/podcasts/queue').every((episode) => episode.queued)).toBe(true);
    const resumed = get<PodcastEpisode[]>('/podcasts/continue');
    expect(resumed).toHaveLength(2);
    expect(resumed[0]?.progress?.completed).toBe(false);
    expect(get<PodcastShow[]>('/podcasts/search?q=evidence')).toHaveLength(1);
    expect(get<PodcastShow[]>('/podcasts/search?genre=science').length).toBeGreaterThan(1);
    expect(call('GET', '/podcasts/search').status).toBe(422);

    const first = get<PodcastShowPage>(`/podcasts/shows/${follows[0]?.id}`);
    expect(first.show.id).toBe(follows[0]?.id);
    expect(first.episodes.length).toBeGreaterThan(0);
    expect(first.episodes[0]?.audioUrl).toContain(first.episodes[0]?.id);
    expect(first.nextCursor).not.toBeNull();
    const second = get<PodcastShowPage>(`/podcasts/shows/${follows[0]?.id}?cursor=${first.nextCursor}`);
    expect(second.nextCursor).toBeNull();
    expect(second.episodes[0]?.id).not.toBe(first.episodes[0]?.id);
  });

  it('seeds the texts in the language of the visitor', () => {
    const english = get<Goal[]>('/goals')[0]?.title;
    startDemo('pt-BR');
    expect(get<Goal[]>('/goals')[0]?.title).not.toBe(english);
    expect(get<LifeArea[]>('/life-areas')[0]?.name).toBe('Saúde');
    expect(get<PodcastShow[]>('/podcasts/follows')[0]?.title).toBe('A Hora Deliberada');
  });

  it('needs a session', () => {
    send('POST', '/auth/logout', undefined, 204);
    for (const url of ['/goals', '/insights/overview', '/vision-items', '/podcasts/queue', '/life-areas'])
      expect(call('GET', url).status, url).toBe(401);
  });

  it('seeds the demo again over a state stored by an older version, keeping the session', async () => {
    const me = get<Me>('/me');
    const stale = {
      me: { ...me, locale: 'pt-BR' },
      habits: [],
      logs: {},
      otherXp: 1480,
      tasks: [{ id: 't' }],
    };
    localStorage.setItem('ascend.mock', JSON.stringify(stale));
    vi.resetModules();
    const fresh = await import('./server');
    const ask = (path: string) =>
      fresh.handle({
        method: 'GET',
        path,
        query: new URLSearchParams(),
        body: undefined,
        idempotencyKey: null,
      });

    expect(ask('/me')).toMatchObject({ status: 200, body: { id: me.id, locale: 'pt-BR', onboarded: true } });
    for (const path of [
      '/today',
      '/goals',
      '/life-areas',
      '/insights/overview',
      '/vision-items',
      '/podcasts/follows',
    ])
      expect(ask(path).status, path).toBe(200);
    expect(ask('/goals').body).toHaveLength(4);
  });
});
