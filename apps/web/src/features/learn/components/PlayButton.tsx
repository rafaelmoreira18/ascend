import { cn } from '@/lib/cn';
import { Spinner } from '@/ui';
import { PauseGlyph, PlayGlyph } from '../player/icons';

export interface PlayButtonProps {
  playing: boolean;
  loading?: boolean;
  label: string;
  onClick: () => void;
  /** `glow` is the one luminous control of a screen; `quiet` is every other play button. */
  tone?: 'glow' | 'quiet';
  size?: 'md' | 'lg' | 'xl';
  className?: string;
}

const sizes = { md: 'size-11', lg: 'size-14', xl: 'size-[76px]' };
const glyphs = { md: 20, lg: 26, xl: 34 };

export function PlayButton({
  playing,
  loading = false,
  label,
  onClick,
  tone = 'quiet',
  size = 'md',
  className,
}: PlayButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full',
        'transition-[transform,background-color,filter] duration-180 ease-out active:scale-[0.92]',
        sizes[size],
        tone === 'glow'
          ? 'bg-aurora text-on-accent glow hover:brightness-110'
          : 'glass text-ink hover:bg-glass-hover',
        className,
      )}
    >
      {loading ? (
        <Spinner size={glyphs[size] - 2} />
      ) : playing ? (
        <PauseGlyph size={glyphs[size]} />
      ) : (
        <PlayGlyph size={glyphs[size]} />
      )}
    </button>
  );
}
