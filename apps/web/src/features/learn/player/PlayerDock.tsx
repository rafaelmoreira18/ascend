import { Suspense, lazy, useEffect, useState } from 'react';
import { useMe } from '@/api/session';
import './dock.css';
import { MiniPlayer } from './MiniPlayer';
import { usePlayer } from './store';

// The full player is only needed once someone opens it.
const PlayerSheet = lazy(() => import('./PlayerSheet'));

/**
 * The slot of the shell for audio: the mini player above the tab bar and the full player sheet. The
 * shell mounts it once, lazily, so none of the player is in the first load of the app. It ties the
 * player to the session: restored when the shell appears, silenced when it goes away.
 */
export default function PlayerDock() {
  const me = useMe();
  const userId = me?.id;
  const timezone = me?.timezone;
  const active = usePlayer((state) => state.track !== null);
  const sheetOpen = usePlayer((state) => state.sheetOpen);
  // Once opened, the sheet stays mounted so it can animate out.
  const [sheetLoaded, setSheetLoaded] = useState(false);
  if (sheetOpen && !sheetLoaded) setSheetLoaded(true);

  useEffect(() => {
    if (!userId || !timezone) return;
    usePlayer.getState().attach(userId, timezone);
    return () => usePlayer.getState().detach();
  }, [userId, timezone]);

  // Tells the layout that something is docked (see dock.css).
  useEffect(() => {
    const root = document.documentElement;
    if (active) root.dataset.player = '';
    else delete root.dataset.player;
    return () => {
      delete root.dataset.player;
    };
  }, [active]);

  if (!active) return null;
  return (
    <>
      <MiniPlayer />
      {sheetLoaded ? (
        <Suspense fallback={null}>
          <PlayerSheet />
        </Suspense>
      ) : null}
    </>
  );
}
