import type { ListeningProgress, PodcastEpisode, PodcastShowPage } from '@ascend/contracts';
import { levelTitleKey } from '@ascend/domain';
import type { InfiniteData } from '@tanstack/react-query';
import { writeProgress } from '@/api/progress';
import { keys } from '@/api/queries';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useUi } from '@/stores/ui';
import { toast } from '@/ui';
import { learnKeys } from '../api';

type ShowPages = InfiniteData<PodcastShowPage, string | null>;

/**
 * What a saved progress report changes outside the player: the episode's progress wherever a list
 * shows it, the account's XP, and, when listening completed the Learn habit, the day itself.
 */
export function applySavedProgress(result: ListeningProgress): void {
  const progress = {
    positionSeconds: result.positionSeconds,
    durationSeconds: result.durationSeconds,
    completed: result.completed,
    updatedAt: new Date().toISOString(),
  };
  const patch = (episode: PodcastEpisode): PodcastEpisode =>
    episode.id === result.episodeId
      ? { ...episode, progress, queued: result.completed ? false : episode.queued }
      : episode;

  queryClient.setQueriesData<ShowPages>({ queryKey: learnKeys.shows }, (data) =>
    data
      ? { ...data, pages: data.pages.map((page) => ({ ...page, episodes: page.episodes.map(patch) })) }
      : data,
  );

  const resume = queryClient.getQueryData<PodcastEpisode[]>(learnKeys.continue);
  if (resume?.some((episode) => episode.id === result.episodeId)) {
    queryClient.setQueryData<PodcastEpisode[]>(
      learnKeys.continue,
      result.completed ? resume.filter((episode) => episode.id !== result.episodeId) : resume.map(patch),
    );
  } else if (!result.completed) {
    // A new episode in progress: the server knows its place in the list.
    void queryClient.invalidateQueries({ queryKey: learnKeys.continue });
  }
  if (result.completed) {
    // A finished episode leaves the queue on the server.
    queryClient.setQueryData<PodcastEpisode[]>(learnKeys.queue, (queue) =>
      queue?.filter((episode) => episode.id !== result.episodeId),
    );
  }

  const before = writeProgress(queryClient, result.progress);
  if (before && result.progress.level > before.level) {
    const { level } = result.progress;
    useUi.getState().celebrate({ level, titleKey: levelTitleKey(level) });
  }

  if (result.learnHabit) {
    // Today and the habit list are read models over the log that just changed.
    void queryClient.invalidateQueries({ queryKey: keys.todayAll });
    void queryClient.invalidateQueries({ queryKey: keys.habitsAll });
    if (result.learnHabit.justCompleted) {
      haptic('check');
      toast(
        i18n.t('learn:toasts.goalReached', {
          minutes: result.learnHabit.targetMinutes,
          xp: result.learnHabit.xpAwarded,
        }),
        { tone: 'xp', duration: 5000 },
      );
    }
  }
}
