import type { ReactNode } from 'react';

/**
 * Transport glyphs of the player. They live here, not in the shared sprite, because nothing else in the
 * app uses them; they follow the same 24 px grid and round stroke.
 */
function Glyph({ size = 24, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

export function PlayGlyph({ size }: { size?: number }) {
  return (
    <Glyph size={size}>
      <path
        d="M8 5.2v13.6a.7.7 0 0 0 1.070.6l10.600-6.800a.7.7 0 0 0 0-1.200L9.070 4.600A.7.7 0 0 0 8 5.200z"
        fill="currentColor"
      />
    </Glyph>
  );
}

export function PauseGlyph({ size }: { size?: number }) {
  return (
    <Glyph size={size}>
      <rect x="6.500" y="5" width="3.500" height="14" rx="1.200" fill="currentColor" />
      <rect x="14" y="5" width="3.500" height="14" rx="1.200" fill="currentColor" />
    </Glyph>
  );
}

/** A turning arrow with the number of seconds it jumps. */
function SkipGlyph({ size, seconds, forward }: { size?: number; seconds: number; forward: boolean }) {
  return (
    <Glyph size={size}>
      <g transform={forward ? 'matrix(-1 0 0 1 24 0)' : undefined}>
        <path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500L4.500 8.500" />
        <path d="M4.500 4v4.500H9" />
      </g>
      <text
        x="12"
        y="15.200"
        textAnchor="middle"
        fontSize="7.500"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
        className="num"
      >
        {seconds}
      </text>
    </Glyph>
  );
}

export const Back15Glyph = ({ size }: { size?: number }) => (
  <SkipGlyph size={size} seconds={15} forward={false} />
);
export const Forward30Glyph = ({ size }: { size?: number }) => <SkipGlyph size={size} seconds={30} forward />;

/** Three bars that grow and shrink: this row is the one playing. */
export function PlayingBars({ active }: { active: boolean }) {
  return (
    <span className="flex h-4 items-end gap-[3px]" aria-hidden="true">
      {[0, 1, 2].map((bar) => (
        <span
          key={bar}
          className="w-[3px] origin-bottom rounded-full bg-accent"
          style={{
            height: '100%',
            transform: active ? undefined : `scaleY(${[0.45, 0.8, 0.6][bar]})`,
            animation: active ? `learn-bars 900ms ease-in-out ${bar * 160}ms infinite alternate` : undefined,
          }}
        />
      ))}
    </span>
  );
}
