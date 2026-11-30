import type { EpisodeRow, ShowRow } from './catalog/catalog.sql';
import type { PodcastEpisodeDto, PodcastShowDto } from './dto/podcast.dto';

export function toShow(row: ShowRow): PodcastShowDto {
  return {
    id: row.id,
    itunesId: Number(row.itunes_id),
    title: row.title,
    author: row.author,
    artworkUrl: row.artwork_url,
    topics: row.genres,
    description: row.description,
    followed: row.followed,
  };
}

export function toEpisode(row: EpisodeRow): PodcastEpisodeDto {
  return {
    id: row.id,
    showId: row.show_id,
    showTitle: row.show_title,
    showArtworkUrl: row.show_artwork_url,
    title: row.title,
    description: row.description,
    publishedAt: row.published_at?.toISOString() ?? null,
    durationSeconds: row.duration_seconds,
    audioUrl: row.audio_url,
    artworkUrl: row.artwork_url,
    progress:
      row.position_seconds === null || row.progress_updated_at === null
        ? null
        : {
            positionSeconds: row.position_seconds,
            durationSeconds: row.progress_duration_seconds ?? 0,
            completed: row.completed_at !== null,
            updatedAt: row.progress_updated_at.toISOString(),
          },
    queued: row.queued,
  };
}
