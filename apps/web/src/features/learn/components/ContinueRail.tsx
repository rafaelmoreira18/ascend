import type { PodcastEpisode } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { ProgressBar } from '@/ui';
import { durationLabel, formatClock, playedFraction } from '../format';
import type { EpisodeActions } from '../useEpisodeActions';
import { Artwork } from './Artwork';
import { PlayButton } from './PlayButton';

export interface ContinueRailProps {
  episodes: PodcastEpisode[];
  actions: EpisodeActions;
}

/** Episodes left half way, the last one played first. The first card carries the glowing play button. */
export function ContinueRail({ episodes, actions }: ContinueRailProps) {
  const { t } = useTranslation();
  return (
    <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
      {episodes.map((episode, index) => {
        const progress = episode.progress;
        const total = progress?.durationSeconds || episode.durationSeconds || 0;
        const position = progress?.positionSeconds ?? 0;
        const left = durationLabel(Math.max(0, total - position));
        const playing = actions.isPlaying(episode);
        return (
          <li
            key={episode.id}
            className="glass w-[calc(100%-56px)] max-w-[340px] shrink-0 snap-start rounded-card p-4"
          >
            <div className="flex items-center gap-3">
              <Artwork url={episode.artworkUrl ?? episode.showArtworkUrl} size={72} eager={index === 0} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-faint">{episode.showTitle}</p>
                <h3 className="line-clamp-2 font-medium leading-snug text-ink">{episode.title}</h3>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <ProgressBar
                  value={playedFraction(position, total)}
                  label={t('learn:player.scrubberValue', {
                    position: formatClock(position),
                    duration: formatClock(total),
                  })}
                  tone="aurora"
                />
                {total > 0 ? (
                  <p className="mt-2 text-xs text-dim">
                    {t('learn:continue.left', {
                      time: t(`learn:episode.duration.${left.key}`, {
                        hours: left.hours,
                        minutes: left.minutes,
                      }),
                    })}
                  </p>
                ) : null}
              </div>
              <PlayButton
                playing={playing}
                tone={index === 0 ? 'glow' : 'quiet'}
                size="lg"
                label={t(playing ? 'learn:episode.pause' : 'learn:episode.play', { title: episode.title })}
                onClick={() => actions.togglePlay(episode)}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
