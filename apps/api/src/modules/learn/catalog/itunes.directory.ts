import { Injectable } from '@nestjs/common';
import { OutboundHttp } from '../outbound/outbound-http';
import type { DirectoryShow } from './itunes.mapper';
import { idsFromChart, showsFromResults } from './itunes.mapper';

const HOST = 'https://itunes.apple.com';
const LIMITS = { timeoutMs: 8_000, maxBytes: 2_000_000, accept: 'application/json' };
export const DIRECTORY_PAGE = 30;

/** Storefronts the directory is asked for; the user's language picks one. */
export type Storefront = 'us' | 'br';

/**
 * The Apple Podcasts directory, read through its public, keyless endpoints: `search` by term, the
 * top-podcasts chart of a genre, and `lookup` to turn chart ids into shows with their feed URLs.
 */
@Injectable()
export class ItunesDirectory {
  constructor(private readonly http: OutboundHttp) {}

  async search(term: string, storefront: Storefront): Promise<DirectoryShow[]> {
    const query = new URLSearchParams({
      media: 'podcast',
      entity: 'podcast',
      term,
      country: storefront,
      limit: String(DIRECTORY_PAGE),
    });
    return showsFromResults(await this.json(`${HOST}/search?${query.toString()}`));
  }

  /** The most listened shows of a genre, in chart order. */
  async top(genre: number, storefront: Storefront): Promise<DirectoryShow[]> {
    const chart = await this.json(
      `${HOST}/${storefront}/rss/toppodcasts/limit=${DIRECTORY_PAGE}/genre=${genre}/json`,
    );
    const ids = idsFromChart(chart);
    if (ids.length === 0) return [];
    const query = new URLSearchParams({ id: ids.join(','), entity: 'podcast', country: storefront });
    const shows = showsFromResults(await this.json(`${HOST}/lookup?${query.toString()}`));
    // `lookup` answers in its own order; the chart's order is the one that means something.
    const rank = new Map(ids.map((id, index) => [id, index]));
    return shows.sort((a, b) => (rank.get(a.itunesId) ?? 0) - (rank.get(b.itunesId) ?? 0));
  }

  private async json(url: string): Promise<unknown> {
    const response = await this.http.get(url, LIMITS);
    if (response.truncated) throw new Error('The directory answered with more than it should');
    return JSON.parse(response.body) as unknown;
  }
}
