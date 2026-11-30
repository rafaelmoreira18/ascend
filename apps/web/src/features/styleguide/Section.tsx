import type { ReactNode } from 'react';

/** One titled block of the style guide. */
export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-lg font-medium text-ink">{title}</h2>
        {note ? <p className="text-sm text-dim">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}
