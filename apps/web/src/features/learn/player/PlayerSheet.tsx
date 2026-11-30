import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { Button, Icon, Sheet } from '@/ui';
import { useQueue } from '../api';
import { Artwork } from '../components/Artwork';
import { PlayButton } from '../components/PlayButton';
import { QueueList } from '../components/QueueList';
import { formatClock } from '../format';
import { Back15Glyph, Forward30Glyph } from './icons';
import { SKIP_BACK_SECONDS, SKIP_FORWARD_SECONDS } from './media-session';
import { Scrubber } from './Scrubber';
import { usePlayer } from './store';
import { SLEEP_CHOICES, nextRate, type SleepChoice } from './track';

function SkipButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-14 items-center justify-center rounded-full text-ink transition-[transform,background-color] duration-180 hover:bg-glass active:scale-[0.9]"
    >
      {children}
    </button>
  );
}

const pill =
  'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-180 active:scale-[0.97]';

const everySecond = (onTick: () => void) => {
  const timer = window.setInterval(onTick, 1000);
  return () => window.clearInterval(timer);
};
const currentSecond = () => Math.floor(Date.now() / 1000);

/** Seconds left on the sleep timer, read from the clock once a second. */
function useCountdown(endsAt: number | null): number {
  const now = useSyncExternalStore(everySecond, currentSecond);
  return endsAt === null ? 0 : Math.max(0, Math.round(endsAt / 1000) - now);
}

/** The full player: cover, scrubber, the transport, speed, the sleep timer and the queue. */
export default function PlayerSheet() {
  const { t } = useTranslation();
  const track = usePlayer((state) => state.track);
  const status = usePlayer((state) => state.status);
  const error = usePlayer((state) => state.error);
  const position = usePlayer((state) => state.position);
  const duration = usePlayer((state) => state.duration);
  const rate = usePlayer((state) => state.rate);
  const sleep = usePlayer((state) => state.sleep);
  const open = usePlayer((state) => state.sheetOpen);
  const [sleepOpen, setSleepOpen] = useState(false);
  const queue = useQueue();
  const countdown = useCountdown(sleep.endsAt);
  const player = usePlayer.getState();
  const close = () => player.setSheetOpen(false);
  if (!track) return null;

  const playing = status === 'playing';
  const upNext = queue.data ?? [];
  const sleepLabel = (choice: SleepChoice) =>
    choice === 0
      ? t('learn:player.sleepOff')
      : choice === 'end'
        ? t('learn:player.sleepEnd')
        : t('learn:player.sleepMinutes', { minutes: choice });

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('learn:player.nowPlaying')}
      description={track.showTitle}
      closeLabel={t('common:actions.close')}
    >
      <div className="flex flex-col items-center gap-5 pt-1">
        <Artwork
          url={track.artworkUrl}
          size={208}
          eager
          className="rounded-[28px] border border-line shadow-[0_24px_60px_-24px_var(--shadow)]"
        />
        <div className="w-full text-center">
          <h3 className="line-clamp-2 font-display text-lg font-medium leading-snug tracking-tight text-ink">
            {track.title}
          </h3>
          <Link
            to={`/learn/shows/${track.showId}`}
            onClick={close}
            className="mt-1 inline-block max-w-full truncate text-sm font-medium text-accent"
          >
            {track.showTitle}
          </Link>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex w-full flex-col items-center gap-3 rounded-card border border-danger/30 bg-danger/10 p-4 text-center text-sm text-ink"
          >
            {t(`learn:player.errors.${error}`)}
            <Button size="sm" icon="restore" onClick={() => player.toggle()}>
              {t('learn:player.retry')}
            </Button>
          </div>
        ) : null}

        <Scrubber position={position} duration={duration} onSeek={(seconds) => player.seek(seconds)} />

        <div className="flex items-center justify-center gap-6">
          <SkipButton label={t('learn:player.back')} onClick={() => player.skip(-SKIP_BACK_SECONDS)}>
            <Back15Glyph size={32} />
          </SkipButton>
          <PlayButton
            playing={playing}
            loading={status === 'loading'}
            tone="glow"
            size="xl"
            label={t(playing ? 'learn:player.pause' : 'learn:player.play')}
            onClick={() => player.toggle()}
          />
          <SkipButton label={t('learn:player.forward')} onClick={() => player.skip(SKIP_FORWARD_SECONDS)}>
            <Forward30Glyph size={32} />
          </SkipButton>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            aria-label={t('learn:player.speed', { rate })}
            onClick={() => player.setRate(nextRate(rate))}
            className={cn(
              pill,
              'num',
              rate === 1 ? 'border-line bg-glass text-dim' : 'border-accent/50 bg-accent/15 text-ink',
            )}
          >
            {t('learn:player.speedValue', { rate })}
          </button>
          <button
            type="button"
            aria-expanded={sleepOpen}
            onClick={() => setSleepOpen((open) => !open)}
            className={cn(
              pill,
              sleep.choice === 0 ? 'border-line bg-glass text-dim' : 'border-accent/50 bg-accent/15 text-ink',
            )}
          >
            <Icon name="moon" size={16} />
            {sleep.endsAt !== null
              ? t('learn:player.sleepLeft', { time: formatClock(countdown) })
              : sleep.choice === 'end'
                ? t('learn:player.sleepEnd')
                : t('learn:player.sleep')}
          </button>
        </div>

        {sleepOpen ? (
          <div
            role="radiogroup"
            aria-label={t('learn:player.sleep')}
            className="flex flex-wrap justify-center gap-2"
          >
            {SLEEP_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                role="radio"
                aria-checked={sleep.choice === choice}
                onClick={() => {
                  player.setSleep(choice);
                  setSleepOpen(false);
                }}
                className={cn(
                  'h-9 rounded-full border px-3 text-xs font-medium transition-colors duration-180',
                  sleep.choice === choice
                    ? 'border-accent/50 bg-accent/15 text-ink'
                    : 'border-line bg-glass text-dim hover:text-ink',
                )}
              >
                {sleepLabel(choice)}
              </button>
            ))}
          </div>
        ) : null}

        <section className="mt-1 flex w-full flex-col gap-3">
          <h3 className="eyebrow">{t('learn:queue.title')}</h3>
          {upNext.length > 0 ? (
            <QueueList queue={upNext} />
          ) : (
            <p className="glass rounded-card p-4 text-sm text-dim">{t('learn:queue.empty')}</p>
          )}
        </section>
      </div>
    </Sheet>
  );
}
