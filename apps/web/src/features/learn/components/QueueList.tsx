import type { PodcastEpisode } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from '@/ui';
import { useSetQueue } from '../api';
import { usePlayer } from '../player/store';
import { dequeue, moveInQueue } from '../queue';
import { Artwork } from './Artwork';
import { EpisodeMeta } from './EpisodeMeta';

function RowButton({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-10 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-180 hover:bg-glass hover:text-ink active:scale-[0.92] disabled:opacity-25"
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

/**
 * The queue, in playing order. Tapping an episode plays it now; the arrow moves it up one place (which
 * is all reordering needs: moving one down is moving the next one up); the cross removes it.
 * Every change sends the whole list, so what is on screen is exactly what the server keeps.
 */
export function QueueList({ queue }: { queue: PodcastEpisode[] }) {
  const { t } = useTranslation();
  const setQueue = useSetQueue();
  const currentId = usePlayer((state) => state.track?.episodeId ?? null);

  return (
    <ul className="flex flex-col gap-2">
      {queue.map((episode, index) => (
        <li key={episode.id} className="glass flex items-center gap-1 rounded-card py-2 pl-2 pr-1">
          <button
            type="button"
            aria-current={episode.id === currentId ? 'true' : undefined}
            onClick={() => usePlayer.getState().play(episode)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] text-left"
          >
            <Artwork
              url={episode.artworkUrl ?? episode.showArtworkUrl}
              size={48}
              className="rounded-[12px]"
            />
            <span className="min-w-0">
              <span
                className={cn(
                  'line-clamp-2 text-sm font-medium leading-snug',
                  episode.id === currentId ? 'text-accent' : 'text-ink',
                )}
              >
                {episode.title}
              </span>
              <span className="block truncate text-xs text-dim">{episode.showTitle}</span>
              <EpisodeMeta episode={episode} />
            </span>
          </button>
          <RowButton
            icon="arrow-up"
            label={t('learn:queue.moveUp', { title: episode.title })}
            disabled={index === 0}
            onClick={() => setQueue.mutate(moveInQueue(queue, episode.id, -1))}
          />
          <RowButton
            icon="close"
            label={t('learn:queue.remove', { title: episode.title })}
            onClick={() => setQueue.mutate(dequeue(queue, episode.id))}
          />
        </li>
      ))}
    </ul>
  );
}
