import { Injectable } from '@nestjs/common';
import { validationFailed } from '../../common/app-error';
import { CatalogService } from './catalog/catalog.service';
import { CatalogSql } from './catalog/catalog.sql';
import type { PodcastEpisodeDto, PodcastShowDto } from './dto/podcast.dto';
import { ListeningSql } from './listening.sql';
import { toEpisode, toShow } from './present';

const CONTINUE_LIMIT = 10;

/** What a user keeps: the shows they follow, the queue, and the episodes they left half way. */
@Injectable()
export class LibraryService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly shows: CatalogSql,
    private readonly listening: ListeningSql,
  ) {}

  async follows(): Promise<PodcastShowDto[]> {
    return (await this.shows.followedShows()).map(toShow);
  }

  /** Following twice is following once. */
  async follow(showId: string): Promise<PodcastShowDto> {
    const show = await this.catalog.show(showId);
    await this.listening.follow(showId);
    return toShow({ ...show, followed: true });
  }

  /** Unfollowing a show that is not followed, or that does not exist, changes nothing and is not an error. */
  async unfollow(showId: string): Promise<void> {
    await this.listening.unfollow(showId);
  }

  async queue(): Promise<PodcastEpisodeDto[]> {
    return (await this.listening.queue()).map(toEpisode);
  }

  /**
   * Replaces the queue. The client sends the whole list (add, remove and reorder are all the same
   * request), so it is idempotent and two devices cannot leave it half merged.
   */
  async replaceQueue(episodeIds: string[]): Promise<PodcastEpisodeDto[]> {
    const ids = episodeIds.map((id) => id.toLowerCase());
    if (new Set(ids).size !== ids.length) throw validationFailed({ episodeIds: ['arrayUnique'] });
    const known = await this.listening.knownEpisodes(ids);
    if (known.size !== ids.length) {
      throw validationFailed({ episodeIds: ['notFound'] }, 'episodeIds names an episode that does not exist');
    }
    await this.listening.replaceQueue(ids);
    return this.queue();
  }

  async continueListening(): Promise<PodcastEpisodeDto[]> {
    return (await this.listening.continueListening(CONTINUE_LIMIT)).map(toEpisode);
  }
}
