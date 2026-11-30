import { artworkAt } from '../format';
import type { Track } from './track';

/**
 * The Media Session API: what the lock screen, the notification shade, a watch or the keyboard's media
 * keys show and control. Everything is optional: a browser without it simply has no such controls.
 */
const session = (): MediaSession | null =>
  typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null;

export interface MediaActions {
  play(): void;
  pause(): void;
  seekBy(seconds: number): void;
  seekTo(seconds: number): void;
  next(): void;
  stop(): void;
}

export const SKIP_BACK_SECONDS = 15;
export const SKIP_FORWARD_SECONDS = 30;

export function bindMediaActions(actions: MediaActions): void {
  const media = session();
  if (!media) return;
  const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
    try {
      media.setActionHandler(action, handler);
    } catch {
      /* The browser does not know this action. */
    }
  };
  bind('play', () => actions.play());
  bind('pause', () => actions.pause());
  bind('stop', () => actions.stop());
  bind('seekbackward', (details) => actions.seekBy(-(details.seekOffset ?? SKIP_BACK_SECONDS)));
  bind('seekforward', (details) => actions.seekBy(details.seekOffset ?? SKIP_FORWARD_SECONDS));
  bind('seekto', (details) => {
    if (typeof details.seekTime === 'number') actions.seekTo(details.seekTime);
  });
  bind('nexttrack', () => actions.next());
}

export function describeTrack(track: Track | null): void {
  const media = session();
  if (!media || typeof MediaMetadata === 'undefined') return;
  if (!track) {
    media.metadata = null;
    media.playbackState = 'none';
    return;
  }
  const sizes = [96, 256, 512];
  media.metadata = new MediaMetadata({
    title: track.title,
    artist: track.showTitle,
    album: track.showTitle,
    artwork: track.artworkUrl
      ? sizes.map((size) => ({
          src: artworkAt(track.artworkUrl, size) as string,
          sizes: `${size}x${size}`,
          type: 'image/jpeg',
        }))
      : [],
  });
}

export function reportPlayback(playing: boolean, position: number, duration: number, rate: number): void {
  const media = session();
  if (!media) return;
  media.playbackState = playing ? 'playing' : 'paused';
  if (!(duration > 0) || !Number.isFinite(duration)) return;
  try {
    media.setPositionState({
      duration,
      playbackRate: rate,
      position: Math.min(Math.max(0, position), duration),
    });
  } catch {
    /* A position the browser considers inconsistent: the lock screen keeps its last value. */
  }
}
