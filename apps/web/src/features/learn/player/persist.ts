import { RATES, type Track } from './track';

const KEY = 'ascend.player';

/** What survives a reload: the episode that was loaded, where it was, and the speed. */
export interface SavedPlayer {
  userId: string;
  track: Track | null;
  position: number;
  rate: number;
}

export function readSaved(userId: string): SavedPlayer | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<SavedPlayer>;
    // One device, two accounts: what one was listening to is not shown to the other.
    if (saved.userId !== userId) return null;
    const track = saved.track && typeof saved.track.audioUrl === 'string' ? saved.track : null;
    return {
      userId,
      track,
      position: Number.isFinite(saved.position) ? Math.max(0, saved.position as number) : 0,
      rate: RATES.includes(saved.rate as (typeof RATES)[number]) ? (saved.rate as number) : 1,
    };
  } catch {
    return null;
  }
}

export function writeSaved(saved: SavedPlayer): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* Private mode or a full disk: the player works, it just starts empty after a reload. */
  }
}
