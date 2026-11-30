import { useEffect } from 'react';
import { XP, levelTitleKey } from '@ascend/domain';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useConnectivity } from '@/offline/connectivity';
import { sound } from '@/sound/engine';
import { AscentMark, Button, Chip, CountUp, ProgressBar } from '@/ui';
import type { MorningOutcome } from '../optimistic';
import { Summary } from './IntroStep';

interface Props {
  outcome: MorningOutcome;
  outcomes: readonly string[];
  onLeave: () => void;
}

/**
 * The closing moment: the bell, the XP counting up, the level line moving, and the three outcomes read
 * back once more before the day starts.
 */
export function ClosingStep({ outcome, outcomes, onLeave }: Props) {
  const { t, i18n } = useTranslation();
  const online = useConnectivity((state) => state.online);
  const { progress, xpDelta } = outcome;

  useEffect(() => {
    sound.play('bell');
    haptic('levelUp');
  }, []);

  return (
    <>
      <main id="main" className="flex flex-1 flex-col justify-center gap-6 py-6">
        <div className="flex flex-col items-center text-center">
          <AscentMark size={84} progress={progress.fraction} animate />
          {xpDelta > 0 ? (
            <p
              className="mt-6 text-2xl text-xp"
              aria-label={t('morning:closing.xpLabel', { value: xpDelta })}
            >
              <CountUp
                value={xpDelta}
                duration={1.4}
                className="num font-medium"
                format={(value) => t('morning:closing.xp', { value })}
              />
            </p>
          ) : (
            <Chip tone="accent" icon="check" className="mt-6">
              {t('morning:closing.counted')}
            </Chip>
          )}
          <h1 className="mt-3 font-display text-xl font-medium tracking-tight text-ink">
            {t('morning:closing.title')}
          </h1>
          {outcome.perfectDayGained ? (
            <Chip tone="xp" icon="sparkles" className="mt-3">
              {t('morning:closing.perfectDay', { value: XP.perfectDay })}
            </Chip>
          ) : null}
        </div>

        <div className="glass rounded-card px-4 py-3.5">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <p className="font-medium text-ink">
              {t('morning:closing.level', {
                level: progress.level,
                title: t(`common:levels.${levelTitleKey(progress.level)}`),
              })}
            </p>
            <p className="num text-sm text-dim">
              {formatNumber(progress.levelXp, i18n.language)} /{' '}
              {formatNumber(progress.levelSize, i18n.language)}
            </p>
          </div>
          <ProgressBar
            value={progress.fraction}
            tone="aurora"
            size="md"
            label={t('morning:closing.levelProgress', {
              value: formatNumber(progress.levelXp, i18n.language),
              total: formatNumber(progress.levelSize, i18n.language),
            })}
          />
        </div>

        {outcomes.length > 0 ? (
          <Summary title={t('morning:closing.outcomes')} lines={outcomes} numbered />
        ) : (
          <p className="px-1 text-center text-sm text-dim">{t('morning:closing.noOutcomes')}</p>
        )}
        {!online ? (
          <p className="px-1 text-center text-xs text-faint">{t('morning:closing.offline')}</p>
        ) : null}
      </main>
      <footer className="pb-[calc(var(--safe-bottom)+24px)]">
        <Button variant="primary" size="lg" block onClick={onLeave}>
          {t('morning:closing.back')}
        </Button>
      </footer>
    </>
  );
}
