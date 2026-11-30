import type { PodcastEpisode } from '@ascend/contracts';
import { useCallback } from 'react';
import { haptic } from '@/lib/haptics';
import { useQueue, useSetQueue } from './api';
import { usePlayer } from './player/store';
import { dequeue, enqueue, inQueue } from './queue';

/** What a row of an episode can do: play or pause it, and put it in or take it out of the queue. */
export function useEpisodeActions() {
  const queue = useQueue();
  const setQueue = useSetQueue();
  const currentId = usePlayer((state) => state.track?.episodeId ?? null);
  const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');
  const list = queue.data;

  const togglePlay = useCallback((episode: PodcastEpisode) => {
    haptic('soft');
    const player = usePlayer.getState();
    if (player.track?.episodeId === episode.id) player.toggle();
    else player.play(episode);
  }, []);

  const toggleQueue = useCallback(
    (episode: PodcastEpisode) => {
      // Until the queue has loaded there is nothing safe to replace it with.
      if (!list) return;
      haptic('soft');
      setQueue.mutate(inQueue(list, episode.id) ? dequeue(list, episode.id) : enqueue(list, episode));
    },
    [list, setQueue],
  );

  return {
    /** The episode loaded in the player, and whether it is making sound (or about to). */
    isCurrent: (episode: PodcastEpisode) => episode.id === currentId,
    isPlaying: (episode: PodcastEpisode) => episode.id === currentId && playing,
    isQueued: (episode: PodcastEpisode) => (list ? inQueue(list, episode.id) : episode.queued),
    togglePlay,
    toggleQueue,
    queueReady: Boolean(list),
  };
}

export type EpisodeActions = ReturnType<typeof useEpisodeActions>;
