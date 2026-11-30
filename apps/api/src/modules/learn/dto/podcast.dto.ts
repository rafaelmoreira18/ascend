import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { TOPIC_KEYS } from '../topics';

@ApiSchema({ name: 'PodcastTopic' })
export class PodcastTopicDto {
  @ApiProperty({ enum: TOPIC_KEYS, description: 'Stable key; the web translates by it' })
  key: string;

  @ApiProperty({ description: 'English name', example: 'Self-improvement' })
  name: string;
}

@ApiSchema({ name: 'PodcastShow' })
export class PodcastShowDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'Id of the show in the Apple Podcasts directory', example: 1430315931 })
  itunesId: number;

  @ApiProperty()
  title: string;

  @ApiProperty({ description: 'Empty when the directory names nobody' })
  author: string;

  @ApiProperty({ type: String, nullable: true, description: 'Square cover, served by the directory' })
  artworkUrl: string | null;

  @ApiProperty({ type: [String], enum: TOPIC_KEYS, description: 'Curated topics the show belongs to' })
  topics: string[];

  @ApiProperty({ description: 'Plain text; empty until the feed of the show has been read once' })
  description: string;

  @ApiProperty({ description: 'The signed-in user follows the show' })
  followed: boolean;
}

@ApiSchema({ name: 'EpisodeProgress' })
export class EpisodeProgressDto {
  @ApiProperty({ example: 734 })
  positionSeconds: number;

  @ApiProperty({ description: 'Duration the player measured; 0 while unknown', example: 2710 })
  durationSeconds: number;

  @ApiProperty({ description: 'Listened to the end, or close enough to it' })
  completed: boolean;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

@ApiSchema({ name: 'PodcastEpisode' })
export class PodcastEpisodeDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  showId: string;

  @ApiProperty()
  showTitle: string;

  @ApiProperty({ type: String, nullable: true })
  showArtworkUrl: string | null;

  @ApiProperty()
  title: string;

  @ApiProperty({ description: 'Show notes as plain text, at most 2000 characters' })
  description: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt: string | null;

  @ApiProperty({ type: Number, nullable: true, description: 'As the feed states it; null when it does not' })
  durationSeconds: number | null;

  @ApiProperty({ description: "The publisher's own URL: the audio is never proxied or stored" })
  audioUrl: string;

  @ApiProperty({ type: String, nullable: true, description: 'Cover of the episode when it has its own' })
  artworkUrl: string | null;

  @ApiProperty({ type: EpisodeProgressDto, nullable: true, description: 'Null when never played' })
  progress: EpisodeProgressDto | null;

  @ApiProperty({ description: 'The episode is in the queue of the signed-in user' })
  queued: boolean;
}

@ApiSchema({ name: 'PodcastShowPage' })
export class PodcastShowPageDto {
  @ApiProperty({ type: PodcastShowDto })
  show: PodcastShowDto;

  @ApiProperty({ type: [PodcastEpisodeDto], description: 'Newest first' })
  episodes: PodcastEpisodeDto[];

  @ApiProperty({ type: String, nullable: true, description: 'Pass it back as `cursor` for the next page' })
  nextCursor: string | null;

  @ApiProperty({
    description: 'The feed could not be read just now: these are the episodes of the last successful read',
  })
  stale: boolean;
}
