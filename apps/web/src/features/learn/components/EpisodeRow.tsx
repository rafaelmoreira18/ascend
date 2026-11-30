import type { PodcastEpisode } from '@ascend/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Icon, ProgressBar } from '@/ui';
import { formatClock, playedFraction } from '../format';
import { PlayingBars } from '../player/icons';
import type { EpisodeActions } from '../useEpisodeActions';
import { EpisodeMeta } from './EpisodeMeta';
import { PlayButton } from './PlayButton';

export interface EpisodeRowProps {
  episode: PodcastEpisode;
  actions: EpisodeActions;
  /** The first episode of a show: its play button is the luminous element of the screen. */
  featured?: boolean;
}

/** An episode in the list of a show: when, how long, what it is about, play and queue. */
export function EpisodeRow({ episode, actions, featured = false }: EpisodeRowProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const current = actions.isCurrent(episode);
  const playing = actions.isPlaying(episode);
  const queued = actions.isQueued(episode);
  const progress = episode.progress;
  const started = progress && !progress.completed && progress.positionSeconds > 0;

  return (
    <li className="glass rounded-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {current ? <PlayingBars active={playing} /> : null}
            <EpisodeMeta episode={episode} />
          </div>
          <h3
            className={cn(
              'mt-1 line-clamp-2 font-medium leading-snug',
              progress?.completed ? 'text-dim' : 'text-ink',
            )}
          >
            {episode.title}
          </h3>
        </div>
        <PlayButton
          playing={playing}
          tone={featured ? 'glow' : 'quiet'}
          size={featured ? 'lg' : 'md'}
          label={t(playing ? 'learn:episode.pause' : 'learn:episode.play', { title: episode.title })}
          onClick={() => actions.togglePlay(episode)}
        />
      </div>

      {episode.description ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="mt-2 w-full text-left"
        >
          <span className={cn('whitespace-pre-line text-sm text-dim', expanded ? 'block' : 'line-clamp-2')}>
            {episode.description}
          </span>
        </button>
      ) : null}

      <div className="mt-3 flex items-center gap-3">
        {started ? (
          <ProgressBar
            value={playedFraction(progress.positionSeconds, progress.durationSeconds)}
            label={t('learn:player.scrubberValue', {
              position: formatClock(progress.positionSeconds),
              duration: formatClock(progress.durationSeconds),
            })}
            tone="aurora"
            className="flex-1"
          />
        ) : (
          <span className="flex-1" />
        )}
        <button
          type="button"
          aria-pressed={queued}
          disabled={!actions.queueReady}
          onClick={() => actions.toggleQueue(episode)}
          className={cn(
            'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium',
            'transition-colors duration-180 active:scale-[0.97] disabled:opacity-40',
            queued
              ? 'border-accent/50 bg-accent/15 text-ink'
              : 'border-line bg-glass text-dim hover:text-ink',
          )}
        >
          <Icon name={queued ? 'check' : 'plus'} size={14} strokeWidth={2} />
          {/* The name starts with the words on the button and adds what it acts on. */}
          {t('learn:queue.title')}
          <span className="sr-only">
            {t(queued ? 'learn:queue.toggleRemove' : 'learn:queue.toggleAdd', { title: episode.title })}
          </span>
        </button>
      </div>
    </li>
  );
}
