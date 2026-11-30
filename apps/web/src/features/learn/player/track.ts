import type { PodcastEpisode } from '@ascend/contracts';
import { resumePosition } from '@ascend/domain';

/** What the player needs to know about what it is playing. Small enough to keep in storage. */
export interface Track {
  episodeId: string;
  showId: string;
  title: string;
  showTitle: string;
  artworkUrl: string | null;
  audioUrl: string;
  /** As the feed states it; 0 when it does not. The audio element corrects it once it knows. */
  durationSeconds: number;
}

export function toTrack(episode: PodcastEpisode): Track {
  return {
    episodeId: episode.id,
    showId: episode.showId,
    title: episode.title,
    showTitle: episode.showTitle,
    artworkUrl: episode.artworkUrl ?? episode.showArtworkUrl,
    audioUrl: episode.audioUrl,
    durationSeconds: episode.progress?.durationSeconds || episode.durationSeconds || 0,
  };
}

/** Where an episode starts when it is opened: where the user stopped, unless there is nothing to resume. */
export function startPosition(episode: PodcastEpisode): number {
  const progress = episode.progress;
  if (!progress) return 0;
  return resumePosition(progress.positionSeconds, progress.durationSeconds, progress.completed);
}

export const RATES = [0.8, 1, 1.25, 1.5, 1.75, 2] as const;

/** The next speed in the cycle; an unknown value goes back to normal. */
export function nextRate(rate: number): number {
  const index = RATES.indexOf(rate as (typeof RATES)[number]);
  return index === -1 ? 1 : (RATES[(index + 1) % RATES.length] as number);
}

/** Minutes until the player pauses by itself; `end` waits for the episode to finish; 0 is off. */
export const SLEEP_CHOICES = [0, 15, 30, 45, 60, 'end'] as const;
export type SleepChoice = (typeof SLEEP_CHOICES)[number];
