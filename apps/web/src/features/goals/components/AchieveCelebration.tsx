import { useEffect } from 'react';
import { XP } from '@ascend/domain';
import * as m from 'motion/react-m';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { haptic } from '@/lib/haptics';
import { timing, useReducedMotion } from '@/lib/motion';
import { sound } from '@/sound/engine';
import { Icon } from '@/ui';

const VISIBLE_MS = 2800;
const SPARKS = 14;
const SPARK_TOKENS = ['--accent', '--accent-3', '--accent-2', '--xp'];

/**
 * The small moment of an achieved goal: a medallion springs in, sparks leave it in the aurora colours,
 * a bell rings. It goes away by itself or on a tap; the level-up moment, when there is one, plays over it.
 */
export function AchieveCelebration({ title, onDone }: { title: string; onDone: () => void }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();

  useEffect(() => {
    haptic('levelUp');
    sound.play('bell');
    const timer = window.setTimeout(onDone, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return createPortal(
    <m.div
      role="status"
      onClick={onDone}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-scrim px-8 text-center backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: timing.tap }}
    >
      <div className="relative flex size-28 items-center justify-center">
        {reduced
          ? null
          : Array.from({ length: SPARKS }, (_, index) => {
              const angle = (index / SPARKS) * Math.PI * 2;
              const distance = 86 + (index % 3) * 22;
              return (
                <m.span
                  key={index}
                  aria-hidden="true"
                  className="absolute size-1.5 rounded-full"
                  style={{ backgroundColor: `var(${SPARK_TOKENS[index % SPARK_TOKENS.length]})` }}
                  initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                  animate={{
                    x: Math.cos(angle) * distance,
                    y: Math.sin(angle) * distance,
                    opacity: [0, 1, 0],
                    scale: [0.4, 1.2, 0.6],
                  }}
                  transition={{ duration: 1.1, delay: 0.12 + (index % 4) * 0.04, ease: timing.ease }}
                />
              );
            })}
        <m.span
          className="glow flex size-24 items-center justify-center rounded-full bg-aurora text-on-accent"
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={timing.spring}
          aria-hidden="true"
        >
          <Icon name="mountain" size={44} strokeWidth={1.75} />
        </m.span>
      </div>
      <m.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.3, ease: timing.ease }}
      >
        <p className="eyebrow mt-7 text-accent">{t('goals:achieve.eyebrow')}</p>
        <p className="mt-2 max-w-[18ch] font-display text-[28px] font-medium leading-tight tracking-tight text-ink">
          {title}
        </p>
        <p className="num mt-3 text-lg font-medium text-xp">
          {t('common:progress.xpGain', { value: XP.goalAchieved })}
        </p>
      </m.div>
    </m.div>,
    document.body,
  );
}
