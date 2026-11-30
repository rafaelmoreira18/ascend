import type {
  ListeningProgress,
  ListeningProgressInput,
  PodcastEpisode,
  PodcastShow,
  PodcastShowPage,
  PodcastTopic,
} from '@ascend/contracts';
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { API_BASE, ApiError, isApiError, request } from '@/api/client';
import { errorMessage } from '@/lib/errors';
import { toast } from '@/ui';
import { queueIds } from './queue';

export const learnKeys = {
  all: ['podcasts'] as const,
  topics: ['podcasts', 'topics'] as const,
  search: (q: string, topic: string | null) => ['podcasts', 'search', { q, topic }] as const,
  searches: ['podcasts', 'search'] as const,
  show: (id: string) => ['podcasts', 'show', id] as const,
  shows: ['podcasts', 'show'] as const,
  follows: ['podcasts', 'follows'] as const,
  queue: ['podcasts', 'queue'] as const,
  continue: ['podcasts', 'continue'] as const,
};

/** Codes this feature explains in its own words; anything else falls back to the shared messages. */
const LEARN_ERRORS = new Set(['catalog_unavailable', 'feed_unavailable']);

export function learnError(t: TFunction, error: unknown): string {
  if (isApiError(error) && LEARN_ERRORS.has(error.code)) return t(`learn:errors.${error.code}`);
  return errorMessage(t, error);
}

export const topicsQuery = queryOptions({
  queryKey: learnKeys.topics,
  queryFn: ({ signal }) => request<PodcastTopic[]>('/podcasts/genres', { signal }),
  // The list only changes with a release.
  staleTime: 24 * 60 * 60_000,
});

export const MIN_SEARCH = 2;

export function searchQuery(q: string, topic: string | null) {
  const term = q.trim();
  return queryOptions({
    queryKey: learnKeys.search(term.toLowerCase(), topic),
    queryFn: ({ signal }) =>
      request<PodcastShow[]>('/podcasts/search', {
        query: { q: term.length >= MIN_SEARCH ? term : undefined, genre: topic ?? undefined },
        signal,
      }),
    enabled: term.length >= MIN_SEARCH || topic !== null,
    // The directory's answer for a term barely changes; typing back to it should be instant.
    staleTime: 10 * 60_000,
  });
}

export const followsQuery = queryOptions({
  queryKey: learnKeys.follows,
  queryFn: ({ signal }) => request<PodcastShow[]>('/podcasts/follows', { signal }),
});

export const queueQuery = queryOptions({
  queryKey: learnKeys.queue,
  queryFn: ({ signal }) => request<PodcastEpisode[]>('/podcasts/queue', { signal }),
});

export const continueQuery = queryOptions({
  queryKey: learnKeys.continue,
  queryFn: ({ signal }) => request<PodcastEpisode[]>('/podcasts/continue', { signal }),
});

export const showQuery = (id: string) =>
  infiniteQueryOptions({
    queryKey: learnKeys.show(id),
    queryFn: ({ pageParam, signal }) =>
      request<PodcastShowPage>(`/podcasts/shows/${id}`, {
        query: { cursor: pageParam ?? undefined },
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    // Reading a feed can take a few seconds and failing twice in a row helps nobody.
    retry: false,
  });

export const useTopics = () => useQuery(topicsQuery);
export const useSearch = (q: string, topic: string | null) => useQuery(searchQuery(q, topic));
export const useFollows = () => useQuery(followsQuery);
export const useQueue = () => useQuery(queueQuery);
export const useContinue = () => useQuery(continueQuery);
export const useShow = (id: string) => useInfiniteQuery(showQuery(id));

type ShowPages = InfiniteData<PodcastShowPage, string | null>;

/** Applies a change to one show wherever the caches hold it: the follows, search results, its own page. */
function patchShow(client: QueryClient, show: PodcastShow, followed: boolean): void {
  const next = { ...show, followed };
  client.setQueryData<PodcastShow[]>(learnKeys.follows, (list) => {
    if (!list) return list;
    const rest = list.filter((item) => item.id !== show.id);
    return followed ? [next, ...rest] : rest;
  });
  client.setQueriesData<PodcastShow[]>({ queryKey: learnKeys.searches }, (list) =>
    list?.map((item) => (item.id === show.id ? { ...item, followed } : item)),
  );
  client.setQueryData<ShowPages>(learnKeys.show(show.id), (data) =>
    data
      ? { ...data, pages: data.pages.map((page) => ({ ...page, show: { ...page.show, followed } })) }
      : data,
  );
}

/** Follow or unfollow, shown at once and put back if the server says no. */
export function useFollow() {
  const client = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: ({ show, follow }: { show: PodcastShow; follow: boolean }) =>
      request<PodcastShow | void>(`/podcasts/follows/${show.id}`, { method: follow ? 'PUT' : 'DELETE' }),
    onMutate: async ({ show, follow }) => {
      await client.cancelQueries({ queryKey: learnKeys.follows });
      patchShow(client, show, follow);
    },
    onError: (error, { show, follow }) => {
      patchShow(client, show, !follow);
      toast(learnError(t, error), { tone: 'danger' });
    },
    onSettled: () => void client.invalidateQueries({ queryKey: learnKeys.follows }),
  });
}

/** Marks which episodes of the cached lists are queued, so every row agrees with the queue. */
function markQueued(client: QueryClient, queue: readonly PodcastEpisode[]): void {
  const ids = new Set(queueIds(queue));
  const mark = (episode: PodcastEpisode) =>
    episode.queued === ids.has(episode.id) ? episode : { ...episode, queued: ids.has(episode.id) };
  client.setQueriesData<ShowPages>({ queryKey: learnKeys.shows }, (data) =>
    data
      ? { ...data, pages: data.pages.map((page) => ({ ...page, episodes: page.episodes.map(mark) })) }
      : data,
  );
  client.setQueryData<PodcastEpisode[]>(learnKeys.continue, (list) => list?.map(mark));
}

/** Replaces the queue: the new list is on screen at once, the server confirms or the old one returns. */
export function useSetQueue() {
  const client = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (queue: PodcastEpisode[]) =>
      request<PodcastEpisode[]>('/podcasts/queue', { method: 'PUT', body: { episodeIds: queueIds(queue) } }),
    onMutate: async (queue) => {
      await client.cancelQueries({ queryKey: learnKeys.queue });
      const previous = client.getQueryData<PodcastEpisode[]>(learnKeys.queue);
      client.setQueryData(learnKeys.queue, queue);
      markQueued(client, queue);
      return { previous };
    },
    onError: (error, _queue, context) => {
      if (context?.previous) {
        client.setQueryData(learnKeys.queue, context.previous);
        markQueued(client, context.previous);
      }
      toast(learnError(t, error), { tone: 'danger' });
    },
    onSuccess: (queue) => {
      // Two quick changes: only the answer to the last one may replace what is on screen.
      if (client.isMutating({ mutationKey: QUEUE_MUTATION }) <= 1)
        client.setQueryData(learnKeys.queue, queue);
    },
    mutationKey: QUEUE_MUTATION,
  });
}

const QUEUE_MUTATION = ['podcasts', 'queue', 'set'] as const;

/**
 * A progress report. It is sent with `keepalive`, so the last one still leaves when the page is being
 * closed or the app goes to the background (a beacon cannot carry the CSRF header; this can).
 */
export async function sendProgress(
  episodeId: string,
  body: ListeningProgressInput,
  idempotencyKey: string,
): Promise<ListeningProgress> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/podcasts/progress/${episodeId}`, {
      method: 'PUT',
      keepalive: true,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Requested-With': 'ascend',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (response.ok) return (await response.json()) as ListeningProgress;
  let code = response.status >= 500 ? 'internal' : 'unknown';
  try {
    code = ((await response.json()) as { code?: string }).code ?? code;
  } catch {
    /* Not a problem document: the status says enough. */
  }
  throw new ApiError(response.status, code);
}
