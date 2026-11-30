import { Body, Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiMutation, ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { UuidParam } from '../../common/params';
import { CatalogService } from './catalog/catalog.service';
import {
  PodcastSearchQueryDto,
  ProgressInputDto,
  QueueInputDto,
  ShowPageQueryDto,
} from './dto/podcast-input.dto';
import { PodcastEpisodeDto, PodcastShowDto, PodcastShowPageDto, PodcastTopicDto } from './dto/podcast.dto';
import { ListeningProgressDto } from './dto/progress.dto';
import { LibraryService } from './library.service';
import { ProgressService } from './progress.service';
import { TOPICS } from './topics';

@ApiTags('learn')
@ApiSession()
@Controller('podcasts')
export class PodcastsController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly library: LibraryService,
    private readonly progress: ProgressService,
  ) {}

  @Get('genres')
  @ApiOperation({ operationId: 'listPodcastTopics', summary: 'The curated topics of the Learn tab' })
  @ApiOkResponse({ type: [PodcastTopicDto] })
  genres(): PodcastTopicDto[] {
    return TOPICS.map(({ key, name }) => ({ key, name }));
  }

  @Get('search')
  @ApiOperation({
    operationId: 'searchPodcasts',
    summary: 'Find shows by words, by topic, or both',
    description:
      'Reads the Apple Podcasts directory (answers are cached) and stores what it finds in the shared ' +
      'catalog. `503 catalog_unavailable` when the directory does not answer.',
  })
  @ApiProblems(422, 503)
  @ApiOkResponse({ type: [PodcastShowDto] })
  search(@CurrentUser() user: AuthContext, @Query() query: PodcastSearchQueryDto): Promise<PodcastShowDto[]> {
    return this.catalog.search(user, query.q, query.genre);
  }

  @Get('shows/:id')
  @ApiOperation({
    operationId: 'getPodcastShow',
    summary: 'A show and one page of its episodes, newest first',
    description:
      'The first page refreshes the episodes from the feed of the show when they are older than three ' +
      'hours. `502 feed_unavailable` when the feed cannot be read and nothing was ever stored.',
  })
  @ApiProblems(404, 422, 502)
  @ApiOkResponse({ type: PodcastShowPageDto })
  show(@Param('id', UuidParam) id: string, @Query() query: ShowPageQueryDto): Promise<PodcastShowPageDto> {
    return this.catalog.page(id, query.cursor);
  }

  @Get('follows')
  @ApiOperation({ operationId: 'listPodcastFollows', summary: 'The shows the user follows, latest first' })
  @ApiOkResponse({ type: [PodcastShowDto] })
  follows(): Promise<PodcastShowDto[]> {
    return this.library.follows();
  }

  @Put('follows/:showId')
  @ApiOperation({ operationId: 'followPodcast', summary: 'Follow a show' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: PodcastShowDto })
  follow(@Param('showId', UuidParam) showId: string): Promise<PodcastShowDto> {
    return this.library.follow(showId);
  }

  @Delete('follows/:showId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'unfollowPodcast', summary: 'Stop following a show' })
  @ApiMutation()
  @ApiNoContentResponse()
  unfollow(@Param('showId', UuidParam) showId: string): Promise<void> {
    return this.library.unfollow(showId);
  }

  @Get('queue')
  @ApiOperation({ operationId: 'getPodcastQueue', summary: 'The queue, in playing order' })
  @ApiOkResponse({ type: [PodcastEpisodeDto] })
  queue(): Promise<PodcastEpisodeDto[]> {
    return this.library.queue();
  }

  @Put('queue')
  @ApiOperation({
    operationId: 'putPodcastQueue',
    summary: 'Replace the queue with this ordered list of episodes',
  })
  @ApiMutation()
  @ApiOkResponse({ type: [PodcastEpisodeDto] })
  putQueue(@Body() input: QueueInputDto): Promise<PodcastEpisodeDto[]> {
    return this.library.replaceQueue(input.episodeIds);
  }

  @Put('progress/:episodeId')
  @ApiOperation({
    operationId: 'putListeningProgress',
    summary: 'Save where the user is in an episode and how long they just listened',
    description:
      'The listened seconds are added to the day; past the target of the `learn` habit the habit is done ' +
      'and its XP is awarded, once per day.',
  })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: ListeningProgressDto })
  putProgress(
    @CurrentUser() user: AuthContext,
    @Param('episodeId', UuidParam) episodeId: string,
    @Body() input: ProgressInputDto,
  ): Promise<ListeningProgressDto> {
    return this.progress.report(user, episodeId, input);
  }

  @Get('continue')
  @ApiOperation({
    operationId: 'continueListening',
    summary: 'Episodes started and not finished, the latest first',
  })
  @ApiOkResponse({ type: [PodcastEpisodeDto] })
  continueListening(): Promise<PodcastEpisodeDto[]> {
    return this.library.continueListening();
  }
}
