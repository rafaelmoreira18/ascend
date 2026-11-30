import { useState } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/ui';
import { artworkAt } from '../format';

export interface ArtworkProps {
  url: string | null;
  /** Rendered size in CSS pixels; the image is requested at twice that for dense screens. */
  size: number;
  className?: string;
  /** Above the fold: load it now instead of when it scrolls into view. */
  eager?: boolean;
}

/**
 * The cover of a show or an episode. It is decoration next to a title that says the same, so it has no
 * text alternative. A cover that is missing or fails to load becomes a quiet glass tile.
 */
export function Artwork({ url, size, className, eager = false }: ArtworkProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = artworkAt(url, Math.min(600, size * 2));
  const box = cn('shrink-0 overflow-hidden rounded-[14px] bg-glass', className);

  if (!src || failed === src) {
    return (
      <div
        className={cn(box, 'flex items-center justify-center border border-line text-faint')}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <Icon name="headphones" size={Math.round(size * 0.4)} strokeWidth={1.5} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      // Covers come from the directory's CDN: nothing about the visitor needs to go with the request.
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={cn(box, 'object-cover')}
      style={{ width: size, height: size }}
    />
  );
}
