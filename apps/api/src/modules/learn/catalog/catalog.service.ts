import { Injectable, Logger } from '@nestjs/common';
import { AppError, notFound, validationFailed } from '../../../common/app-error';
import type { AuthContext } from '../../../common/auth-context';
import { uuidv7 } from '../../../common/ids';
import { decodeCursor, encodeCursor } from '../cursor';
import type { PodcastShowDto, PodcastShowPageDto } from '../dto/podcast.dto';
import { toEpisode, toShow } from '../present';
import { findTopic } from '../topics';
import type { ShowRow } from './catalog.sql';
import { CatalogSql } from './catalog.sql';
import { FeedReader, FeedUnavailableError } from './feed-reader';
import type { Storefront } from './itunes.directory';
import { ItunesDirectory } from './itunes.directory';
import type { DirectoryShow } from './itunes.mapper';
import type { ParsedFeed } from './rss';
import { TtlCache } from './ttl-cache';

/** A feed read less than this long ago is served from the catalog without asking the publisher again. */
export const EPISODES_FRESH_MS = 3 * 60 * 60_000;
export const EPISODES_PAGE = 20;
const MIN_QUERY = 2;
const SEARCH_TTL_MS = 60 * 60_000;
const CHART_TTL_MS = 6 * 60 * 60_000;

/**
 * The shared catalog: finds shows in the directory, keeps them in `podcast_shows`, and keeps the
 * episodes of a show in `podcast_episodes`, read from its feed when what is stored is not fresh.
 */
@Injectable()
export class CatalogService {
  private readonly logger = new Logger('Catalog');
  private readonly answers = new TtlCache<DirectoryShow[]>(500);

  constructor(
    private readonly sql: CatalogSql,
    private readonly directory: ItunesDirectory,
    private readonly feeds: FeedReader,
  ) {}

  /**
   * `q` searches the directory, `topic` alone lists the chart of the topic, both together search and
   * keep the shows of the topic. Every show found is stored, so it has an id of ours to follow and open.
   */
  async search(
    user: AuthContext,
    q: string | undefined,
    topicKey: string | undefined,
  ): Promise<PodcastShowDto[]> {
    const term = q?.trim() ?? '';
    const topic = topicKey ? findTopic(topicKey) : undefined;
    if (term.length < MIN_QUERY && !topic) {
      throw validationFailed(
        { q: [term ? 'minLength' : 'required'] },
        `Send q with at least ${MIN_QUERY} characters, or a genre`,
      );
    }
    const storefront: Storefront = user.locale === 'pt-BR' ? 'br' : 'us';
    const searching = term.length >= MIN_QUERY;
    const key = searching
      ? `search|${storefront}|${term.toLowerCase()}`
      : `chart|${storefront}|${topic?.chart}`;

    let found = this.answers.get(key);
    if (!found) {
      try {
        found = searching
          ? await this.directory.search(term, storefront)
          : await this.directory.top((topic as NonNullable<typeof topic>).chart, storefront);
      } catch (error) {
        this.logger.warn(`Directory unavailable: ${(error as Error).message}`);
        throw new AppError(503, 'catalog_unavailable', 'The podcast directory did not answer');
      }
      this.answers.set(key, found, searching ? SEARCH_TTL_MS : CHART_TTL_MS);
    }
    const shows = searching && topic ? found.filter((show) => show.topics.includes(topic.key)) : found;

    await this.sql.upsertShows(shows.map((show) => ({ ...show, id: uuidv7() })));
    const rows = await this.sql.showsByItunesIds(shows.map((show) => show.itunesId));
    return rows.map(toShow);
  }

  async show(id: string): Promise<ShowRow> {
    const show = await this.sql.findShow(id);
    if (!show) throw notFound('Show');
    return show;
  }

  /**
   * One page of a show. Opening the first page is what refreshes the episodes when they are not fresh;
   * if the feed cannot be read, what the catalog already has is served and the page says it is stale.
   * Only a show nobody ever read, with a dead feed, has nothing to answer with.
   */
  async page(id: string, cursorText: string | undefined): Promise<PodcastShowPageDto> {
    const cursor = cursorText ? decodeCursor(cursorText) : null;
    let show = await this.show(id);
    let stale = false;

    if (!cursor) {
      const known = await this.sql.countEpisodes(id);
      if (known === 0 || !isFresh(show)) {
        let feed: ParsedFeed | null = null;
        try {
          feed = await this.feeds.read(show.feed_url);
        } catch (error) {
          if (!(error instanceof FeedUnavailableError)) throw error;
          this.logger.warn(`Feed of "${show.title}" unavailable: ${error.reason}`);
          if (known === 0) {
            throw new AppError(502, 'feed_unavailable', 'The feed of this show could not be read');
          }
          stale = true;
        }
        if (feed) {
          await this.store(id, feed);
          show = await this.show(id);
        }
      }
    }

    const rows = await this.sql.episodesPage(id, cursor, EPISODES_PAGE + 1);
    const episodes = rows.slice(0, EPISODES_PAGE);
    const last = episodes.at(-1);
    return {
      show: toShow(show),
      episodes: episodes.map(toEpisode),
      nextCursor: rows.length > EPISODES_PAGE && last ? encodeCursor(last.published_at, last.id) : null,
      stale,
    };
  }

  /** Writes what a feed says into the catalog. Episodes that left the feed stay: people have progress on them. */
  async store(showId: string, feed: ParsedFeed): Promise<void> {
    await this.sql.upsertEpisodes(
      showId,
      feed.episodes.map((episode) => ({ ...episode, id: uuidv7() })),
    );
    await this.sql.markFetched(showId, feed.description);
  }
}

function isFresh(show: ShowRow): boolean {
  return (
    show.episodes_fetched_at !== null && Date.now() - show.episodes_fetched_at.getTime() < EPISODES_FRESH_MS
  );
}
