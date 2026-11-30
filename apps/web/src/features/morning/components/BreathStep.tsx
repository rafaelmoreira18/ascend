import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '@/lib/haptics';
import { Button } from '@/ui';
import { CYCLES, breathAt, type Breath } from '../session';

const RADIUS = 138;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Paced breathing. The orb swells for four seconds, rests, shrinks, rests; the word and the count in
 * its centre say the same thing for whoever prefers to read, or has motion turned off (the orb then
 * stays still and the count carries the rhythm). A thin ring around it shows how far the two minutes
 * have gone. The phase comes from the clock, not from counting ticks, so it cannot drift.
 */
export function BreathStep({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [breath, setBreath] = useState<Breath>(() => breathAt(0));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const started = performance.now();
    let last = 'inhale:4';
    const timer = window.setInterval(() => {
      const now = breathAt(performance.now() - started);
      if (now.done) {
        window.clearInterval(timer);
        done.current();
        return;
      }
      const key = `${now.phase}:${now.secondsLeft}`;
      if (key === last) return;
      // A light tap on each change of phase: the rhythm can be followed with the eyes closed.
      if (!last.startsWith(now.phase)) haptic('soft');
      last = key;
      setBreath(now);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <>
      <main id="main" className="flex flex-1 flex-col items-center justify-center">
        <div className="relative flex size-72 items-center justify-center">
          <svg
            viewBox="0 0 288 288"
            className="absolute inset-0 size-full -rotate-90"
            role="img"
            aria-label={t('morning:breathe.progress', { percent: Math.round(breath.progress * 100) })}
          >
            <circle cx="144" cy="144" r={RADIUS} fill="none" className="stroke-hairline" strokeWidth="1.5" />
            <circle
              cx="144"
              cy="144"
              r={RADIUS}
              fill="none"
              className="stroke-accent transition-[stroke-dashoffset] duration-1000 ease-linear"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - breath.progress)}
            />
          </svg>
          <div className="absolute inset-3 animate-breathe" aria-hidden="true">
            <span className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent-3)_46%,transparent),color-mix(in_oklab,var(--accent-2)_20%,transparent)_62%,transparent)]" />
            <span className="glow absolute inset-[13%] rounded-full bg-aurora opacity-95" />
          </div>
          <span className="num relative text-2xl font-medium text-on-accent" aria-hidden="true">
            {breath.secondsLeft}
          </span>
        </div>
        <p
          className="mt-10 min-h-9 font-display text-xl font-medium tracking-tight text-ink"
          role="status"
          aria-live="polite"
        >
          {t(`morning:breathe.phases.${breath.phase}`)}
        </p>
        <p className="num mt-2 text-sm text-dim">
          {t('morning:breathe.cycle', { cycle: breath.cycle, total: CYCLES })}
        </p>
        <p className="mt-6 max-w-[30ch] text-center text-sm text-faint">{t('morning:breathe.hint')}</p>
      </main>
      <footer className="pb-[calc(var(--safe-bottom)+24px)]">
        <Button variant="ghost" size="lg" block onClick={onDone}>
          {t('morning:breathe.skip')}
        </Button>
      </footer>
    </>
  );
}
