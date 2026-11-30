import type { InsightsWheel } from '@ascend/contracts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/format';
import { BarList, type BarListItem } from '@/ui';
import { effortOf, percent, readEffort } from '../model';
import { Quiet, Section } from './Section';

/**
 * Where the effort went next to how each area scores on the wheel: two bars per area, so an area that is
 * fed but unhappy, or unhappy and ignored, stands out. The sentence under the title says the finding.
 */
export function EffortCard({ wheel, className }: { wheel: InsightsWheel; className?: string }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const reading = useMemo(() => readEffort(wheel), [wheel]);

  const items = useMemo<BarListItem[]>(
    () =>
      // Stable sort: most effort first, the wheel's own order among equals.
      [...wheel.areas]
        .sort((a, b) => effortOf(b) - effortOf(a))
        .map((area) => ({
          key: area.id,
          label: area.name,
          icon: area.icon,
          color: area.color,
          value: effortOf(area),
          valueLabel: formatNumber(effortOf(area), locale),
          secondary: {
            value: area.latestScore ?? 0,
            valueLabel:
              area.latestScore === null
                ? t('insights:effort.unrated')
                : t('insights:effort.score', { score: area.latestScore }),
          },
          detail:
            effortOf(area) > 0
              ? [
                  t('insights:effort.checkIns', { count: area.effort.habitCompletions }),
                  area.effort.tasksDone > 0
                    ? t('insights:effort.tasks', { count: area.effort.tasksDone })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : undefined,
        })),
    [wheel.areas, t, locale],
  );

  const finding = [
    reading.focus
      ? t('insights:effort.focus', { name: reading.focus.name, percent: percent(reading.focus.effort.share) })
      : null,
    reading.neglected
      ? t('insights:effort.neglected', { name: reading.neglected.name, score: reading.neglected.latestScore })
      : reading.focus && wheel.assessments.length > 0
        ? t('insights:effort.balanced')
        : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Section title={t('insights:effort.title')} className={className}>
      {reading.total === 0 ? (
        <Quiet>{t('insights:effort.empty')}</Quiet>
      ) : (
        <>
          <p className="mb-4 text-sm text-ink">{finding}</p>
          <BarList
            items={items}
            secondaryMax={10}
            legend={{ primary: t('insights:effort.primary'), secondary: t('insights:effort.secondary') }}
            summary={`${t('insights:effort.summary', { days: wheel.days })} ${finding}`}
          />
        </>
      )}
    </Section>
  );
}
