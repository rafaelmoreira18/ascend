import type {
  LearnHabitUpdate,
  ListeningProgress,
  PodcastEpisode,
  PodcastShow,
  PodcastShowPage,
} from '@ascend/contracts';
import {
  addDays,
  addListened,
  isDay,
  isEpisodeFinished,
  isWritableDay,
  listenedMinutes,
  resolveLog,
} from '@ascend/domain';
import { coverUrl } from './art';
import { audioUrl } from './audio';
import { invalid, noContent, notFound, ok, problem, text, type Route } from './http';
import { habitXpOn, progressOf } from './ledger';
import { SHOWS, TOPICS, episodeId, type ShowSeed } from './learn-catalog';
import type { MockState } from './state';

/**
 * `/podcasts`: the directory (an invented one, see learn-catalog.ts), follows, the queue and listening
 * progress, which feeds the `learn` habit with the rules of `@ascend/domain` (learn.ts).
 */

/** Small on purpose, so a show of five episodes already has a second page to load. */
const PAGE_SIZE = 3;
const CONTINUE_LIMIT = 10;
const QUEUE_LIMIT = 100;
const MIN_SEARCH = 2;

const localeOf = (state: MockState) => state.me?.locale ?? 'en';

function toShow(state: MockState, show: ShowSeed): PodcastShow {
  const locale = localeOf(state);
  return {
    id: show.id,
    itunesId: show.itunesId,
    title: show.title[locale],
    author: show.author,
    artworkUrl: coverUrl(show.id, show.hues),
    topics: show.topics,
    description: show.description[locale],
    followed: state.learn.follows.includes(show.id),
  };
}

/** The episodes of a show, newest first: the newest came out yesterday, the others one cadence apart. */
function episodesOf(state: MockState, show: ShowSeed, today: string): PodcastEpisode[] {
  const locale = localeOf(state);
  const queued = new Set(state.learn.queue);
  return show.episodes.map((episode, index) => {
    const id = episodeId(show.id, index);
    const durationSeconds = episode.minutes * 60;
    return {
      id,
      showId: show.id,
      showTitle: show.title[locale],
      showArtworkUrl: coverUrl(show.id, show.hues),
      title: episode.title[locale],
      description: show.description[locale],
      publishedAt: `${addDays(today, -1 - index * show.cadence)}T09:00:00.000Z`,
      durationSeconds,
      audioUrl: audioUrl(id, durationSeconds),
      artworkUrl: null,
      progress: state.learn.progress[id] ?? null,
      queued: queued.has(id),
    };
  });
}

const allEpisodes = (state: MockState, today: string): Map<string, PodcastEpisode> =>
  new Map(SHOWS.flatMap((show) => episodesOf(state, show, today)).map((episode) => [episode.id, episode]));

const pick = (episodes: Map<string, PodcastEpisode>, ids: readonly string[]): PodcastEpisode[] =>
  ids.flatMap((id) => episodes.get(id) ?? []);

/**
 * States the listened minutes of the day on the `learn` habit, the way a manual log would. The habit
 * only goes up: minutes logged by hand are never lowered by a shorter listening total.
 */
function feedLearnHabit(state: MockState, day: string, minutes: number): LearnHabitUpdate | null {
  const habit = state.habits.find((item) => item.systemKey === 'learn' && !item.archivedAt);
  if (!habit) return null;
  const logs = (state.logs[habit.id] ??= {});
  const before = logs[day];
  if (minutes <= (before?.value ?? 0)) return null;
  const resolution = resolveLog(habit, { value: minutes });
  if (!resolution.ok || !resolution.log) return null;
  logs[day] = resolution.log;
  const done = resolution.log.status === 'done';
  return {
    habitId: habit.id,
    minutes,
    targetMinutes: habit.target,
    done,
    justCompleted: done && before?.status !== 'done',
    xpAwarded: habitXpOn(state, habit, day),
  };
}

export const learnRoute: Route = ({ state, is, query, input, today }) => {
  const { learn } = state;

  if (is('GET', /^\/podcasts\/genres$/)) return ok(TOPICS);

  if (is('GET', /^\/podcasts\/search$/)) {
    const term = text(query.get('q')).toLowerCase();
    const genre = query.get('genre');
    if (!term && !genre) return invalid({ q: ['required'] });
    if (term && term.length < MIN_SEARCH) return invalid({ q: ['minLength'] });
    if (genre && !TOPICS.some((topic) => topic.key === genre)) return invalid({ genre: ['isIn'] });
    const found = SHOWS.filter(
      (show) =>
        (!genre || show.topics.some((topic) => topic === genre)) &&
        (!term ||
          [show.author, show.title.en, show.title['pt-BR'], show.description[localeOf(state)]].some((value) =>
            value.toLowerCase().includes(term),
          )),
    );
    return ok(found.map((show) => toShow(state, show)));
  }

  if (is('GET', /^\/podcasts\/follows$/)) {
    return ok(
      learn.follows.flatMap((id) => {
        const show = SHOWS.find((item) => item.id === id);
        return show ? [toShow(state, show)] : [];
      }),
    );
  }

  const follow = /^\/podcasts\/follows\/([^/]+)$/;
  const put = is('PUT', follow);
  const remove = is('DELETE', follow);
  if (put || remove) {
    const show = SHOWS.find((item) => item.id === (put ?? remove)?.[1]);
    if (!show) return notFound();
    const others = learn.follows.filter((id) => id !== show.id);
    if (remove) {
      learn.follows = others;
      return noContent();
    }
    // Following again changes nothing, not even the order.
    if (others.length === learn.follows.length) learn.follows = [show.id, ...others];
    return ok(toShow(state, show));
  }

  if (is('GET', /^\/podcasts\/queue$/)) return ok(pick(allEpisodes(state, today), learn.queue));

  if (is('PUT', /^\/podcasts\/queue$/)) {
    const ids = (Array.isArray(input.episodeIds) ? input.episodeIds : []) as string[];
    const episodes = allEpisodes(state, today);
    if (ids.length > QUEUE_LIMIT) return invalid({ episodeIds: ['arrayMaxSize'] });
    if (new Set(ids).size !== ids.length) return invalid({ episodeIds: ['arrayUnique'] });
    if (ids.some((id) => !episodes.has(id))) return invalid({ episodeIds: ['notFound'] });
    learn.queue = ids;
    return ok(pick(allEpisodes(state, today), learn.queue));
  }

  if (is('GET', /^\/podcasts\/continue$/)) {
    const started = Object.entries(learn.progress)
      .filter(([, progress]) => !progress.completed && progress.positionSeconds > 0)
      .sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, CONTINUE_LIMIT)
      .map(([id]) => id);
    return ok(pick(allEpisodes(state, today), started));
  }

  const showMatch = is('GET', /^\/podcasts\/shows\/([^/]+)$/);
  if (showMatch) {
    const show = SHOWS.find((item) => item.id === showMatch[1]);
    if (!show) return notFound();
    // The cursor is simply where the next page starts.
    const cursor = query.get('cursor');
    const start = cursor === null ? 0 : Number(cursor);
    if (!Number.isInteger(start) || start < 0) return invalid({ cursor: ['invalid'] });
    const episodes = episodesOf(state, show, today);
    const end = start + PAGE_SIZE;
    const page: PodcastShowPage = {
      show: toShow(state, show),
      episodes: episodes.slice(start, end),
      nextCursor: end < episodes.length ? String(end) : null,
      stale: false,
    };
    return ok(page);
  }

  const report = is('PUT', /^\/podcasts\/progress\/([^/]+)$/);
  if (report) {
    const id = report[1] ?? '';
    if (!allEpisodes(state, today).has(id)) return notFound();
    const day = input.day;
    if (!isDay(day) || !isWritableDay(day, today)) return problem(422, 'day_out_of_range');
    const positionSeconds = Math.max(0, Math.floor(Number(input.positionSeconds) || 0));
    const durationSeconds = Math.max(0, Math.floor(Number(input.durationSeconds) || 0));

    // The position is a state (the last report wins); the listened seconds are an increment of the day.
    const completed = isEpisodeFinished(positionSeconds, durationSeconds);
    learn.progress[id] = { positionSeconds, durationSeconds, completed, updatedAt: new Date().toISOString() };
    if (completed) learn.queue = learn.queue.filter((queued) => queued !== id);

    const before = learn.daySeconds[day] ?? 0;
    const daySeconds = addListened(before, Number(input.listenedSeconds));
    learn.daySeconds[day] = daySeconds;
    // The habit moves when the day crosses into a new whole minute.
    const learnHabit =
      listenedMinutes(daySeconds) > listenedMinutes(before)
        ? feedLearnHabit(state, day, listenedMinutes(daySeconds))
        : null;

    const body: ListeningProgress = {
      episodeId: id,
      positionSeconds,
      durationSeconds,
      completed,
      day,
      daySeconds,
      learnHabit,
      progress: progressOf(state, today),
    };
    return ok(body);
  }

  return null;
};
