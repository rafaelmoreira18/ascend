import type {
  Goal,
  GoalDetail,
  GoalResult,
  ImageFile,
  InsightsGoal,
  LifeArea,
  ListeningProgress,
  MorningSession,
  MorningSessionResult,
  PodcastEpisode,
  PodcastShow,
  PodcastShowPage,
  TaskResult,
  UploadSlot,
  VisionItem,
  WheelAssessment,
  WheelAssessmentResult,
} from '@ascend/contracts';
import { XP } from '@ascend/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Habit, Today } from '../types';
import { call, get, send, startDemo, xp } from './mock.test-support';

describe('mock API: writes', () => {
  let today: string;

  beforeEach(() => {
    startDemo();
    today = get<Today>('/today').day;
  });

  it('awards the wheel assessment once per day', () => {
    const areas = get<LifeArea[]>('/life-areas');
    const scores = areas.map((area, index) => ({ lifeAreaId: area.id, score: index % 10 }));
    const before = xp();

    const first = send<WheelAssessmentResult>('PUT', `/wheel-assessments/${today}`, { scores });
    expect(first.xpAwarded).toBe(XP.wheel);
    expect(first.progress.xp).toBe(before + XP.wheel);
    expect(first.lowest[0]).toBe(areas[0]?.id);

    const again = send<WheelAssessmentResult>('PUT', `/wheel-assessments/${today}`, {
      scores: scores.map((score) => ({ ...score, score: 9 })),
      note: 'Better',
    });
    expect(again.id).toBe(first.id);
    expect(again.average).toBe(9);
    expect(again.progress.xp).toBe(before + XP.wheel);
    expect(get<WheelAssessment[]>('/wheel-assessments')).toHaveLength(4);

    const incomplete = call('PUT', `/wheel-assessments/${today}`, { scores: scores.slice(1) });
    expect(incomplete.status).toBe(422);
  });

  it('archives, restores and moves life areas', () => {
    const [first, second] = get<LifeArea[]>('/life-areas');
    send('POST', `/life-areas/${first?.id}/archive`);
    const active = get<LifeArea[]>('/life-areas');
    expect(active).toHaveLength(10);
    expect(active[0]?.id).toBe(second?.id);
    expect(get<LifeArea[]>('/life-areas?includeArchived=true')).toHaveLength(11);

    send('POST', `/life-areas/${first?.id}/restore`);
    send('PATCH', `/life-areas/${first?.id}`, { position: 0, name: 'Body' });
    const created = send<LifeArea>('POST', '/life-areas', { name: 'Travel', color: 'sky' }, 201);
    const all = get<LifeArea[]>('/life-areas');
    expect(all[0]).toMatchObject({ id: first?.id, name: 'Body', position: 0 });
    expect(all.at(-1)).toMatchObject({ id: created.id, key: 'travel', position: 11 });
  });

  it('checks and unchecks a task, moving the XP, the goal and Today', () => {
    const task = get<Today>('/today').tasks.find((item) => !item.overdue);
    const before = xp();
    const goal = get<GoalDetail>(`/goals/${task?.goalId}`);

    const done = send<TaskResult>('POST', `/tasks/${task?.id}/done`, { day: today });
    expect(done.doneOn).toBe(today);
    expect(done.xpAwarded).toBe(XP.task);
    expect(done.progress.xp).toBe(before + XP.task);
    expect(get<GoalDetail>(`/goals/${goal.id}`).taskDone).toBe(goal.taskDone + 1);
    expect(get<Today>('/today').tasks.find((item) => item.id === task?.id)?.doneAt).not.toBeNull();
    // A done task stays done: a replay changes nothing.
    expect(send<TaskResult>('POST', `/tasks/${task?.id}/done`).progress.xp).toBe(before + XP.task);

    const undone = send<TaskResult>('POST', `/tasks/${task?.id}/undone`);
    expect(undone.doneAt).toBeNull();
    expect(undone.progress.xp).toBe(before);
  });

  it('creates, edits, reorders and deletes goals and tasks', () => {
    const area = get<LifeArea[]>('/life-areas')[0];
    const input = { title: 'Learn to swim', result: 'Swim 400 m', purpose: 'Confidence' };
    expect(call('POST', '/goals', { ...input, title: ' ' }).status).toBe(422);
    const goal = send<GoalDetail>('POST', '/goals', { ...input, lifeAreaId: area?.id }, 201);
    expect(goal).toMatchObject({ status: 'active', taskTotal: 0, progress: 0, lifeAreaId: area?.id });

    const first = send<TaskResult>('POST', `/goals/${goal.id}/tasks`, { title: 'Find a pool' }, 201);
    const second = send<TaskResult>(
      'POST',
      `/goals/${goal.id}/tasks`,
      { title: 'Book a class', dueOn: today },
      201,
    );
    send('PATCH', `/tasks/${second.id}`, { position: 0, title: 'Book the class' });
    expect(get<GoalDetail>(`/goals/${goal.id}`).tasks.map((task) => task.title)).toEqual([
      'Book the class',
      'Find a pool',
    ]);
    expect(get<Today>('/today').tasks.some((task) => task.id === second.id)).toBe(true);

    send('DELETE', `/tasks/${first.id}`, undefined, 204);
    const patched = send<GoalDetail>('PATCH', `/goals/${goal.id}`, { title: 'Swim', targetDate: null });
    expect(patched).toMatchObject({ title: 'Swim', taskTotal: 1 });
    expect(get<Goal[]>('/goals')).toHaveLength(5);
  });

  it('achieves a goal for 200 XP, refuses to archive it, and takes the XP back on reopen', () => {
    const goal = get<Goal[]>('/goals')[0];
    const before = xp();

    const achieved = send<GoalResult>('POST', `/goals/${goal?.id}/achieve`);
    expect(achieved).toMatchObject({ status: 'achieved', xpAwarded: XP.goalAchieved });
    expect(achieved.account.xp).toBe(before + XP.goalAchieved);
    expect(send<GoalResult>('POST', `/goals/${goal?.id}/achieve`).account.xp).toBe(before + XP.goalAchieved);
    // Today only lists tasks of active goals.
    expect(get<Today>('/today').tasks.some((task) => task.goalId === goal?.id)).toBe(false);
    expect(get<InsightsGoal[]>('/insights/goals')).toHaveLength(3);

    const refused = call('POST', `/goals/${goal?.id}/archive`);
    expect(refused).toMatchObject({ status: 409, body: { code: 'goal_achieved' } });

    const reopened = send<GoalResult>('POST', `/goals/${goal?.id}/reopen`);
    expect(reopened).toMatchObject({ status: 'active', achievedAt: null, xpAwarded: 0 });
    expect(reopened.account.xp).toBe(before);
  });

  it('saves a morning draft, then finishes the session once: XP, the habit and Today', () => {
    const url = `/morning-sessions/${today}`;
    const before = xp();

    const draft = send<MorningSessionResult>('PUT', url, {
      gratitudes: [' Coffee ', '', 'Sun'],
      durationSeconds: 40,
    });
    expect(draft).toMatchObject({ gratitudes: ['Coffee', 'Sun'], completedAt: null, xpAwarded: 0 });
    expect(draft.progress.xp).toBe(before);
    expect(get<Today>('/today').morning.completed).toBe(false);

    const body = { outcomes: ['Ship it'], durationSeconds: 300, completed: true };
    const finished = send<MorningSessionResult>('PUT', url, body);
    expect(finished).toMatchObject({
      gratitudes: ['Coffee', 'Sun'],
      outcomes: ['Ship it'],
      xpAwarded: XP.morning,
    });
    expect(finished.completedAt).not.toBeNull();
    expect(finished.progress.xp).toBe(before + XP.morning);

    const day = get<Today>('/today');
    expect(day.morning.completed).toBe(true);
    expect(day.habits.find((habit) => habit.systemKey === 'morning')?.today.status).toBe('done');
    expect(get<MorningSession>(url).completedAt).toBe(finished.completedAt);

    // The offline queue may replay it, and a later draft never reopens it.
    const replay = send<MorningSessionResult>('PUT', url, { ...body, durationSeconds: 10 });
    expect(replay).toMatchObject({ durationSeconds: 300, completedAt: finished.completedAt });
    expect(send<MorningSessionResult>('PUT', url, { completed: false }).progress.xp).toBe(
      before + XP.morning,
    );
  });

  it('takes an image through the upload flow onto the board, reorders and deletes', () => {
    // jsdom has no object URLs; the mock frees the one of a deleted upload.
    const revoke = vi.fn();
    Object.assign(URL, { revokeObjectURL: revoke });
    const slot = send<UploadSlot>(
      'POST',
      '/files/upload-slots',
      { contentType: 'image/jpeg', sizeBytes: 2048 },
      201,
    );
    expect(call('POST', `/files/${slot.fileId}/confirm`)).toMatchObject({ status: 409 });

    const path = new URL(slot.upload.url, 'http://localhost').pathname.replace('/api/v1', '');
    const upload = {
      url: 'blob:picture',
      contentType: 'image/jpeg',
      sizeBytes: 2048,
      width: 800,
      height: 600,
    };
    expect(call(slot.upload.method, path, undefined, { upload }).status).toBe(200);
    const image = send<ImageFile>('POST', `/files/${slot.fileId}/confirm`);
    expect(image).toMatchObject({ id: slot.fileId, url: 'blob:picture', width: 800, height: 600 });

    const goal = get<Goal[]>('/goals')[0];
    const item = send<VisionItem>(
      'POST',
      '/vision-items',
      { fileId: image.id, caption: ' Mine ', goalId: goal?.id },
      201,
    );
    expect(item).toMatchObject({ caption: 'Mine', goalId: goal?.id, position: 9 });
    expect(call('POST', '/vision-items', { fileId: image.id }).status).toBe(422);

    const ids = get<VisionItem[]>('/vision-items').map((entry) => entry.id);
    const reordered = send<VisionItem[]>('PUT', '/vision-items/order', { ids: [...ids].reverse() });
    expect(reordered[0]?.id).toBe(item.id);
    expect(call('PUT', '/vision-items/order', { ids: ids.slice(1) }).status).toBe(422);

    expect(send<VisionItem>('PATCH', `/vision-items/${item.id}`, { goalId: null }).goalId).toBeNull();
    send('DELETE', `/vision-items/${item.id}`, undefined, 204);
    expect(revoke).toHaveBeenCalledWith('blob:picture');
    const board = get<VisionItem[]>('/vision-items');
    expect(board).toHaveLength(9);
    expect(board.map((entry) => entry.position)).toEqual(board.map((_, index) => index));
  });

  it('follows, queues and counts listening into the learn habit', () => {
    const [stranger] = get<PodcastShow[]>('/podcasts/search?genre=investing');
    expect(stranger?.followed).toBe(false);
    expect(send<PodcastShow>('PUT', `/podcasts/follows/${stranger?.id}`).followed).toBe(true);
    expect(get<PodcastShow[]>('/podcasts/follows')[0]?.id).toBe(stranger?.id);
    send('DELETE', `/podcasts/follows/${stranger?.id}`, undefined, 204);
    expect(get<PodcastShow[]>('/podcasts/follows')).toHaveLength(4);

    const episode = get<PodcastShowPage>(`/podcasts/shows/${stranger?.id}`).episodes[0];
    const queue = [episode?.id, ...get<PodcastEpisode[]>('/podcasts/queue').map((entry) => entry.id)];
    expect(send<PodcastEpisode[]>('PUT', '/podcasts/queue', { episodeIds: queue })).toHaveLength(4);
    expect(call('PUT', '/podcasts/queue', { episodeIds: ['nope'] }).status).toBe(422);

    const before = xp();
    const duration = episode?.durationSeconds ?? 0;
    const report = (positionSeconds: number, key: string) =>
      call(
        'PUT',
        `/podcasts/progress/${episode?.id}`,
        { positionSeconds, durationSeconds: duration, listenedSeconds: 600, day: today },
        { idempotencyKey: key },
      ).body as ListeningProgress;

    const half = report(600, 'report-1');
    expect(half).toMatchObject({ daySeconds: 600, completed: false });
    expect(half.learnHabit).toMatchObject({ minutes: 10, done: false, justCompleted: false });
    // A retry with the same key is answered from the record, not counted twice.
    expect(report(600, 'report-1').daySeconds).toBe(600);
    expect(get<PodcastEpisode[]>('/podcasts/continue')[0]?.id).toBe(episode?.id);

    const full = report(duration, 'report-2');
    expect(full).toMatchObject({ daySeconds: 1200, completed: true });
    expect(full.learnHabit).toMatchObject({ minutes: 20, done: true, justCompleted: true });
    expect(full.progress.xp).toBe(before + (full.learnHabit?.xpAwarded ?? 0));
    expect(full.learnHabit?.xpAwarded).toBeGreaterThan(0);
    // A finished episode leaves the queue and "continue".
    expect(get<PodcastEpisode[]>('/podcasts/queue').some((entry) => entry.id === episode?.id)).toBe(false);
    expect(get<PodcastEpisode[]>('/podcasts/continue').some((entry) => entry.id === episode?.id)).toBe(false);
    expect(get<Today>('/today').habits.find((habit) => habit.systemKey === 'learn')?.today.status).toBe(
      'done',
    );
  });

  it('links a habit to an area and a goal that exist', () => {
    const goal = get<Goal[]>('/goals')[0];
    const habit = get<Habit[]>('/habits').find((item) => !item.goalId && !item.systemKey);
    expect(send<Habit>('PATCH', `/habits/${habit?.id}`, { goalId: goal?.id }).goalId).toBe(goal?.id);
    expect(get<GoalDetail>(`/goals/${goal?.id}`).habits.some((item) => item.id === habit?.id)).toBe(true);
    expect(call('PATCH', `/habits/${habit?.id}`, { lifeAreaId: 'nowhere' }).status).toBe(422);
  });
});
