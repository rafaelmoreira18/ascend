import type { VisionItem } from '@ascend/contracts';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useReducedMotion } from '@/lib/motion';
import { Aurora } from '@/ui';
import { FADE_SECONDS, HOLD_SECONDS } from '../useSlideshow';

interface Props {
  /** The image to show; null keeps the aurora alone. */
  image: VisionItem | null;
}

/**
 * What is behind the session: the aurora, and over it, during the visualization, the user's own
 * pictures cross-fading with a slow zoom. With reduced motion the pictures only fade. A veil keeps the
 * text readable over any photo.
 */
export function Backdrop({ image }: Props) {
  const reduced = useReducedMotion();
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <Aurora intensity="full" />
      <AnimatePresence>
        {image ? (
          <m.img
            key={image.id}
            src={image.image.url}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full object-cover"
            initial={{ opacity: 0, scale: reduced ? 1 : 1.04 }}
            animate={{ opacity: 1, scale: reduced ? 1 : 1.16 }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: FADE_SECONDS, ease: 'easeInOut' },
              scale: { duration: HOLD_SECONDS + FADE_SECONDS * 2, ease: 'linear' },
            }}
          />
        ) : null}
      </AnimatePresence>
      {image ? (
        <div className="absolute inset-0 bg-linear-to-b from-bg/70 via-bg/5 via-40% to-bg/95 to-80%" />
      ) : null}
    </div>
  );
}
