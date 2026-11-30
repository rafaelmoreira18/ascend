import type { PodcastEpisode } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/ui';
import { durationLabel, publishedLabel } from '../format';

/** The small line above an episode's title: when it came out and how long it is, or how much is left. */
export function EpisodeMeta({ episode }: { episode: PodcastEpisode }) {
  const { t, i18n } = useTranslation();
  const published = publishedLabel(episode.publishedAt, i18n.language);
  const when =
    published.kind === 'today'
      ? t('learn:episode.today')
      : published.kind === 'yesterday'
        ? t('learn:episode.yesterday')
        : published.text;

  const progress = episode.progress;
  const total = progress?.durationSeconds || episode.durationSeconds || 0;
  const words = (seconds: number) => {
    const label = durationLabel(seconds);
    return t(`learn:episode.duration.${label.key}`, { hours: label.hours, minutes: label.minutes });
  };

  let length: string | null = null;
  if (progress?.completed) length = null;
  else if (progress && progress.positionSeconds > 0 && total > 0) {
    length = t('learn:episode.left', { time: words(Math.max(0, total - progress.positionSeconds)) });
  } else if (total > 0) length = words(total);

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-faint">
      {when ? <span className="first-letter:uppercase">{when}</span> : null}
      {when && length ? <span aria-hidden="true">·</span> : null}
      {length ? <span className={progress ? 'text-accent' : undefined}>{length}</span> : null}
      {progress?.completed ? (
        <>
          {when ? <span aria-hidden="true">·</span> : null}
          <span className="inline-flex items-center gap-1 text-success">
            <Icon name="check" size={12} strokeWidth={2.25} />
            {t('learn:episode.played')}
          </span>
        </>
      ) : null}
    </p>
  );
}
