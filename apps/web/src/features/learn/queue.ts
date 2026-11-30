import type { PodcastEpisode } from '@ascend/contracts';

/** Pure operations on the queue. The server stores the whole list, so every change produces a whole list. */

export const MAX_QUEUE = 100;

export function inQueue(queue: readonly PodcastEpisode[], episodeId: string): boolean {
  return queue.some((episode) => episode.id === episodeId);
}

/** Adds at the end. Adding what is already queued, or past the limit, changes nothing. */
export function enqueue(queue: readonly PodcastEpisode[], episode: PodcastEpisode): PodcastEpisode[] {
  if (inQueue(queue, episode.id) || queue.length >= MAX_QUEUE) return [...queue];
  return [...queue, { ...episode, queued: true }];
}

/** Puts an episode first: "play next". */
export function enqueueNext(queue: readonly PodcastEpisode[], episode: PodcastEpisode): PodcastEpisode[] {
  const rest = queue.filter((item) => item.id !== episode.id);
  return [{ ...episode, queued: true }, ...rest].slice(0, MAX_QUEUE);
}

export function dequeue(queue: readonly PodcastEpisode[], episodeId: string): PodcastEpisode[] {
  return queue.filter((episode) => episode.id !== episodeId);
}

/** Moves an episode by `delta` places (-1 is one up), staying inside the list. */
export function moveInQueue(
  queue: readonly PodcastEpisode[],
  episodeId: string,
  delta: number,
): PodcastEpisode[] {
  const from = queue.findIndex((episode) => episode.id === episodeId);
  if (from === -1) return [...queue];
  const to = Math.min(queue.length - 1, Math.max(0, from + delta));
  const next = [...queue];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved as PodcastEpisode);
  return next;
}

/** What plays after `currentId` ends: the first queued episode that is not the one that just played. */
export function nextUp(queue: readonly PodcastEpisode[], currentId: string | null): PodcastEpisode | null {
  return queue.find((episode) => episode.id !== currentId) ?? null;
}

export function queueIds(queue: readonly PodcastEpisode[]): string[] {
  return queue.map((episode) => episode.id);
}
