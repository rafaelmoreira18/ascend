import { useEffect, useState } from 'react';
import type { VisionItem } from '@ascend/contracts';

/** How long each image stays, and how long two images overlap while one fades into the other. */
export const HOLD_SECONDS = 9;
export const FADE_SECONDS = 2.4;

/**
 * Which image of the board is showing. It advances by itself while `playing`, and the next image is
 * requested ahead of its turn so that the cross-fade never waits for the network.
 */
export function useSlideshow(items: readonly VisionItem[], playing: boolean): VisionItem | null {
  const [index, setIndex] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = window.setInterval(() => setIndex((value) => value + 1), HOLD_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [playing, count]);

  // Every image is fetched once when the session opens: after that the slideshow works offline.
  useEffect(() => {
    for (const item of items) {
      const image = new Image();
      image.decoding = 'async';
      image.src = item.image.url;
    }
  }, [items]);

  return count > 0 ? (items[index % count] ?? null) : null;
}
