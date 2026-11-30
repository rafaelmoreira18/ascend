import type { PodcastShow } from '@ascend/contracts';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { isApiError } from '@/api/client';
import { cn } from '@/lib/cn';
import { Button, Chip, EmptyState, Icon, Skeleton } from '@/ui';
import { learnError, learnKeys, useFollow, useShow } from './api';
import { Artwork } from './components/Artwork';
import { EpisodeRow } from './components/EpisodeRow';
import { useEpisodeActions } from './useEpisodeActions';

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/learn"
      className="-ml-1 inline-flex h-11 items-center gap-1 self-start pr-3 text-sm font-medium text-dim hover:text-ink"
    >
      <Icon name="chevron-left" size={18} />
      {t('learn:back')}
    </Link>
  );
}

/** A show the lists already know (followed, or found by a search), for when its page cannot be loaded. */
function knownShow(client: QueryClient, id: string): PodcastShow | undefined {
  const lists = [
    client.getQueryData<PodcastShow[]>(learnKeys.follows),
    ...client.getQueriesData<PodcastShow[]>({ queryKey: learnKeys.searches }).map(([, list]) => list),
  ];
  for (const list of lists) {
    const show = list?.find((item) => item.id === id);
    if (show) return show;
  }
  return undefined;
}

function ShowHeader({ show }: { show: PodcastShow }) {
  const { t } = useTranslation();
  const follow = useFollow();
  const [expanded, setExpanded] = useState(false);
  const long = show.description.length > 180;

  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Artwork url={show.artworkUrl} size={112} eager className="rounded-[22px] border border-line" />
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-3 font-display text-lg font-medium leading-tight tracking-tight text-ink">
            {show.title}
          </h2>
          {show.author ? (
            <p className="mt-1 line-clamp-2 text-sm text-dim">
              {t('learn:show.by', { author: show.author })}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="glass"
          icon={show.followed ? 'check' : 'plus'}
          aria-pressed={show.followed}
          onClick={() => follow.mutate({ show, follow: !show.followed })}
          className={cn('rounded-full', show.followed && 'border-accent/50 bg-accent/15 text-ink')}
        >
          {t(show.followed ? 'learn:show.following' : 'learn:show.follow')}
        </Button>
        {show.topics.map((topic) => (
          <Chip key={topic}>{t(`learn:topics.${topic}`, { defaultValue: topic })}</Chip>
        ))}
      </div>

      {show.description ? (
        <div>
          <p className={cn('whitespace-pre-line text-sm text-dim', long && !expanded && 'line-clamp-3')}>
            {show.description}
          </p>
          {long ? (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
              className="mt-1 h-9 text-sm font-medium text-accent"
            >
              {t(expanded ? 'learn:show.showLess' : 'learn:show.showMore')}
            </button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

/** A show: what it is, follow it, and its episodes, a page at a time as the list is scrolled. */
export function ShowScreen() {
  const { showId = '' } = useParams();
  const { t } = useTranslation();
  const client = useQueryClient();
  const show = useShow(showId);
  const actions = useEpisodeActions();
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = show;

  // The next page is fetched as the end of the list comes into view; the button below is the same
  // action for keyboards and for browsers without an observer.
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (show.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <BackLink />
        <div className="flex items-center gap-4">
          <Skeleton className="size-28 rounded-[22px]" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-6 w-4/5" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-[148px] rounded-card" />
        ))}
      </div>
    );
  }

  if (!show.data) {
    const missing = isApiError(show.error) && show.error.status === 404;
    const feedDown = isApiError(show.error) && show.error.code === 'feed_unavailable';
    const known = feedDown ? knownShow(client, showId) : undefined;
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        {known ? <ShowHeader show={known} /> : null}
        <EmptyState
          icon={missing ? 'search' : 'offline'}
          title={
            missing
              ? t('learn:show.missingTitle')
              : feedDown
                ? t('learn:show.feedTitle')
                : t('common:routeError.title')
          }
          action={
            missing ? undefined : (
              <Button loading={show.isFetching} onClick={() => void show.refetch()}>
                {t('common:actions.retry')}
              </Button>
            )
          }
        >
          {missing ? t('learn:show.missingBody') : learnError(t, show.error)}
        </EmptyState>
      </div>
    );
  }

  const first = show.data.pages[0];
  const episodes = show.data.pages.flatMap((page) => page.episodes);
  if (!first) return null;

  return (
    <div className="flex flex-col gap-5">
      <BackLink />
      <ShowHeader show={first.show} />

      {first.stale ? (
        <p role="status" className="glass flex items-start gap-2.5 rounded-card p-3 text-sm text-dim">
          <Icon name="info" size={18} className="mt-0.5 text-xp" />
          {t('learn:show.stale')}
        </p>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="eyebrow">{t('learn:show.episodes')}</h2>
        {episodes.length === 0 ? (
          <p className="glass rounded-card p-4 text-sm text-dim">{t('learn:show.noEpisodes')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {episodes.map((episode, index) => (
              <EpisodeRow key={episode.id} episode={episode} actions={actions} featured={index === 0} />
            ))}
          </ul>
        )}
        {show.isFetchNextPageError ? (
          <p role="alert" className="text-center text-sm text-danger">
            {learnError(t, show.error)}
          </p>
        ) : null}
        {hasNextPage ? (
          <Button variant="ghost" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
            {t('learn:show.more')}
          </Button>
        ) : null}
        <div ref={sentinel} aria-hidden="true" />
      </section>
    </div>
  );
}
