import type { PodcastShow } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { Icon } from '@/ui';
import { useFollow } from '../api';
import { Artwork } from './Artwork';

/** A show in a list of results: cover, title, author, its first topic, and follow in one tap. */
export function ShowRow({ show }: { show: PodcastShow }) {
  const { t } = useTranslation();
  const follow = useFollow();
  const topic = show.topics[0];

  return (
    <li className="glass flex items-center gap-3 rounded-card p-3">
      <Link to={`/learn/shows/${show.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Artwork url={show.artworkUrl} size={64} />
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-medium leading-snug text-ink">{show.title}</h3>
          {show.author ? <p className="truncate text-sm text-dim">{show.author}</p> : null}
          {topic ? (
            <p className="mt-0.5 truncate text-xs text-faint">
              {t(`learn:topics.${topic}`, { defaultValue: topic })}
            </p>
          ) : null}
        </div>
      </Link>
      <button
        type="button"
        aria-pressed={show.followed}
        aria-label={`${t(show.followed ? 'learn:show.following' : 'learn:show.follow')}: ${show.title}`}
        onClick={() => follow.mutate({ show, follow: !show.followed })}
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors duration-180 active:scale-[0.92]',
          show.followed
            ? 'border-accent/50 bg-accent/15 text-accent'
            : 'border-line bg-glass text-dim hover:text-ink',
        )}
      >
        <Icon name={show.followed ? 'check' : 'plus'} size={20} strokeWidth={2} />
      </button>
    </li>
  );
}
