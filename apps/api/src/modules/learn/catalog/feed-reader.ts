import { Injectable } from '@nestjs/common';
import { OutboundError, OutboundHttp } from '../outbound/outbound-http';
import type { ParsedFeed } from './rss';
import { FeedParseError, parseFeed } from './rss';

/** Episodes kept per show: the newest ones, which is where feeds start. */
export const MAX_FEED_EPISODES = 150;

const LIMITS = {
  timeoutMs: 10_000,
  // Enough for 150 episodes with long show notes; a feed that is larger is cut, not refused.
  maxBytes: 6_000_000,
  accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5',
  stopAfter: { marker: '</item>', count: MAX_FEED_EPISODES },
};

/** The feed could not be read: unreachable, refused by the address guard, too slow, or not a feed. */
export class FeedUnavailableError extends Error {
  constructor(readonly reason: string) {
    super(`Feed unavailable: ${reason}`);
  }
}

/**
 * Downloads and parses the feed of a show. Two readers of the same feed at the same moment share one
 * download. Nothing here touches the database, so a failure leaves the request's transaction usable.
 */
@Injectable()
export class FeedReader {
  private readonly inFlight = new Map<string, Promise<ParsedFeed>>();

  constructor(private readonly http: OutboundHttp) {}

  read(feedUrl: string): Promise<ParsedFeed> {
    const running = this.inFlight.get(feedUrl);
    if (running) return running;
    const reading = this.download(feedUrl).finally(() => this.inFlight.delete(feedUrl));
    this.inFlight.set(feedUrl, reading);
    return reading;
  }

  private async download(feedUrl: string): Promise<ParsedFeed> {
    try {
      const response = await this.http.get(feedUrl, LIMITS);
      return parseFeed(response.body, MAX_FEED_EPISODES);
    } catch (error) {
      if (error instanceof OutboundError) throw new FeedUnavailableError(error.reason);
      if (error instanceof FeedParseError) throw new FeedUnavailableError('not_a_feed');
      throw error;
    }
  }
}
