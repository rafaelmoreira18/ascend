import { useEffect, useRef } from 'react';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { haptic } from '@/lib/haptics';
import { timing, useReducedMotion } from '@/lib/motion';
import { sound } from '@/sound/engine';
import { useUi, type Celebration } from '@/stores/ui';
import { AscentMark, Aurora } from '@/ui';

const VISIBLE_MS = 4600;
const PARTICLES = 110;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  delay: number;
  spin: number;
}

/**
 * Sparks rising from the point of light, in the aurora colors (read from the tokens, so they follow the
 * theme). Drawn on one canvas and gone in under three seconds.
 */
function runParticles(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);

  const style = getComputedStyle(document.documentElement);
  const palette = ['--accent', '--accent-3', '--accent-2', '--xp', '--text'].map((token) =>
    style.getPropertyValue(token).trim(),
  );
  const originX = width / 2;
  const originY = height * 0.4;
  const particles: Particle[] = Array.from({ length: PARTICLES }, (_, index) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
    const speed = 160 + Math.random() * 420;
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 1.5 + Math.random() * 3,
      color: palette[index % palette.length] ?? '',
      delay: Math.random() * 0.25,
      spin: Math.random() * Math.PI,
    };
  });

  const life = 2.6;
  const started = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    const t = (now - started) / 1000;
    context.clearRect(0, 0, width, height);
    for (const particle of particles) {
      const local = t - particle.delay;
      if (local <= 0 || local > life) continue;
      // Drag slows the burst, gravity lets it fall: a firework, not an explosion.
      const drag = 1 - Math.exp(-local * 1.8);
      const x = particle.x + (particle.vx * drag) / 1.8;
      const y = particle.y + (particle.vy * drag) / 1.8 + 150 * local * local;
      const fade = 1 - local / life;
      context.globalAlpha = Math.max(0, fade) * (0.6 + 0.4 * Math.sin(local * 14 + particle.spin));
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(x, y, particle.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
      context.fill();
    }
    if (t < life + 0.3) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

/**
 * The level-up moment: brief, full screen, and the only time the whole product glows. The ascent mark
 * rises and draws itself, sparks fly, the fanfare plays, the new title is named. A tap ends it.
 */
export default function LevelUpCelebration({ celebration }: { celebration: Celebration }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const dismiss = useUi((state) => state.dismissCelebration);

  useEffect(() => {
    sound.play('levelUp');
    haptic('levelUp');
    const timer = window.setTimeout(dismiss, VISIBLE_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [dismiss, celebration.level]);

  useEffect(() => {
    if (reduced || !canvas.current) return;
    return runParticles(canvas.current);
  }, [reduced, celebration.level]);

  return (
    <m.div
      role="alertdialog"
      aria-modal="true"
      aria-label={`${t('common:celebration.level', { level: celebration.level })}. ${t('common:celebration.title', { title: t(`common:levels.${celebration.titleKey}`) })}`}
      className="fixed inset-0 z-[80] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-bg px-6 text-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      onClick={dismiss}
    >
      <Aurora intensity="full" />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />
      <m.div
        initial={reduced ? false : { y: 60, scale: 0.8 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ duration: 1.1, ease: timing.ease }}
      >
        <AscentMark size={148} animate />
      </m.div>
      <m.div
        className="mt-8"
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: reduced ? 0 : 0.55, duration: 0.5, ease: timing.ease }}
      >
        <p className="eyebrow text-accent">{t('common:celebration.eyebrow')}</p>
        <p className="num mt-2 text-2xl font-medium text-aurora">
          {t('common:celebration.level', { level: celebration.level })}
        </p>
        <p className="mt-2 font-display text-lg text-ink">
          {t('common:celebration.title', { title: t(`common:levels.${celebration.titleKey}`) })}
        </p>
      </m.div>
      <p className="absolute bottom-[calc(var(--safe-bottom)+28px)] text-xs text-faint">
        {t('common:celebration.dismiss')}
      </p>
    </m.div>
  );
}
