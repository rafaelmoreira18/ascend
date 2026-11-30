import type { PodcastShow } from '@ascend/contracts';
import { Link } from 'react-router';
import { Artwork } from './Artwork';

/** The shows the user follows, as covers: three to a row on a phone. */
export function FollowsGrid({ shows }: { shows: PodcastShow[] }) {
  return (
    <ul className="grid grid-cols-3 gap-3">
      {shows.map((show) => (
        <li key={show.id} className="min-w-0">
          <Link
            to={`/learn/shows/${show.id}`}
            className="block rounded-[18px] transition-transform duration-180 active:scale-[0.97]"
          >
            <span className="block aspect-square overflow-hidden rounded-[18px] border border-line">
              <Artwork url={show.artworkUrl} size={160} className="!size-full rounded-none" />
            </span>
            <span className="mt-2 line-clamp-2 text-xs font-medium leading-snug text-dim">{show.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
