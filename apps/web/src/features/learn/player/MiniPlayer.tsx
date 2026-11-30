import { useTranslation } from 'react-i18next';
import { Icon } from '@/ui';
import { Artwork } from '../components/Artwork';
import { PlayButton } from '../components/PlayButton';
import { playedFraction } from '../format';
import { usePlayer } from './store';

/**
 * The player while the user is doing something else: docked above the tab bar, one line of what is
 * playing, play/pause, and a hairline of progress. Tapping it opens the full player.
 */
export function MiniPlayer() {
  const { t } = useTranslation();
  const track = usePlayer((state) => state.track);
  const status = usePlayer((state) => state.status);
  const error = usePlayer((state) => state.error);
  const fraction = usePlayer((state) => playedFraction(state.position, state.duration));
  if (!track) return null;

  const playing = status === 'playing';
  const line = error
    ? t(`learn:player.errorsShort.${error}`)
    : status === 'loading'
      ? t('learn:player.loading')
      : track.showTitle;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+8px)] z-30 rail:bottom-6 rail:left-[var(--rail-w)]">
      <div className="mx-auto w-full max-w-[480px] px-2">
        <div className="glass-dense pointer-events-auto relative flex h-[60px] animate-rise items-center gap-1 overflow-hidden rounded-[18px] pl-2 pr-1.5 shadow-[0_12px_32px_-12px_var(--shadow)]">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => usePlayer.getState().setSheetOpen(true)}
            className="flex h-full min-w-0 flex-1 items-center gap-3 text-left"
          >
            <Artwork url={track.artworkUrl} size={44} eager className="rounded-[12px]" />
            <span className="min-w-0">
              {/* The visible text stays part of the name, as speech-input users say what they see. */}
              <span className="sr-only">{t('learn:player.open')}: </span>
              <span className="block truncate text-sm font-medium text-ink">{track.title}</span>
              <span
                className={error ? 'block truncate text-xs text-danger' : 'block truncate text-xs text-dim'}
              >
                {line}
              </span>
            </span>
          </button>
          <PlayButton
            playing={playing}
            loading={status === 'loading'}
            label={t(playing ? 'learn:player.pause' : 'learn:player.play')}
            onClick={() => usePlayer.getState().toggle()}
            className="border-transparent bg-transparent"
          />
          <button
            type="button"
            aria-label={t('learn:player.close')}
            title={t('learn:player.close')}
            onClick={() => usePlayer.getState().close()}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-faint transition-colors duration-180 hover:bg-glass hover:text-ink"
          >
            <Icon name="close" size={18} />
          </button>
          <div className="absolute inset-x-0 bottom-0 h-0.5 bg-glass-hover" aria-hidden="true">
            <div className="bg-aurora h-full origin-left" style={{ transform: `scaleX(${fraction})` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
