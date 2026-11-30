import { QueryCache, QueryClient } from '@tanstack/react-query';
import { isApiError } from './client';

/** Fired when the API says the session is gone; the root layout sends the visitor back to the landing. */
export const SIGNED_OUT_EVENT = 'ascend:signed-out';

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      // `/me` answering 401 is simply "nobody is signed in"; any other query doing it means the session expired.
      if (isApiError(error) && error.status === 401 && query.queryKey[0] !== 'me') {
        window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
      }
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      // Offline, the service worker answers reads from its cache, so a query must run even then.
      networkMode: 'offlineFirst',
      retry: (failures, error) => failures < 2 && isApiError(error) && error.transient && !error.network,
      refetchOnWindowFocus: true,
    },
    mutations: { networkMode: 'offlineFirst', retry: false },
  },
});
