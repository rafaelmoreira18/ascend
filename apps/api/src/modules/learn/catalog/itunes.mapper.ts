import { topicsOfGenres } from '../topics';
import { webUrl } from './rss';
import { oneLine } from './text';

/** A show as the Apple Podcasts directory describes it, reduced to what the catalog keeps. */
export interface DirectoryShow {
  itunesId: number;
  title: string;
  author: string;
  feedUrl: string;
  artworkUrl: string | null;
  /** Keys of the curated topics the show belongs to. */
  topics: string[];
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;

function toShow(result: unknown): DirectoryShow | null {
  if (!isObject(result)) return null;
  if (result.kind !== undefined && result.kind !== 'podcast') return null;
  const itunesId = Number(result.collectionId ?? result.trackId);
  // Shows without a public feed (exclusives of a platform) cannot be played here.
  const feedUrl = typeof result.feedUrl === 'string' ? webUrl(result.feedUrl) : null;
  const title = oneLine(String(result.collectionName ?? result.trackName ?? ''), 300);
  if (!Number.isSafeInteger(itunesId) || itunesId <= 0 || !feedUrl || !title) return null;
  const artwork = [result.artworkUrl600, result.artworkUrl100, result.artworkUrl60].find(
    (value): value is string => typeof value === 'string',
  );
  const genreIds = Array.isArray(result.genreIds) ? result.genreIds.map(Number).filter(Number.isFinite) : [];
  return {
    itunesId,
    title,
    author: oneLine(typeof result.artistName === 'string' ? result.artistName : '', 300),
    feedUrl,
    artworkUrl: artwork ? webUrl(artwork) : null,
    topics: topicsOfGenres(genreIds),
  };
}

/** The shows of a `search` or `lookup` answer, in the order the directory ranked them, without repeats. */
export function showsFromResults(body: unknown): DirectoryShow[] {
  const results = isObject(body) && Array.isArray(body.results) ? body.results : [];
  const shows = new Map<number, DirectoryShow>();
  for (const result of results) {
    const show = toShow(result);
    if (show && !shows.has(show.itunesId)) shows.set(show.itunesId, show);
  }
  return [...shows.values()];
}

/** The ids of a top-podcasts chart, best first. A chart of one entry comes as an object, not a list. */
export function idsFromChart(body: unknown): number[] {
  const feed = isObject(body) && isObject(body.feed) ? body.feed : null;
  const entry = feed?.entry;
  const entries = Array.isArray(entry) ? entry : entry ? [entry] : [];
  const ids: number[] = [];
  for (const item of entries) {
    const id =
      isObject(item) && isObject(item.id) && isObject(item.id.attributes)
        ? item.id.attributes['im:id']
        : null;
    const value = Number(id);
    if (Number.isSafeInteger(value) && value > 0 && !ids.includes(value)) ids.push(value);
  }
  return ids;
}
