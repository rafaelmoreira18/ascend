import type { InsightsWheel } from '@ascend/contracts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { cn } from '@/lib/cn';
import { Button, Chip, EmptyState, Icon, Radar, type RadarSeries } from '@/ui';
import { decimal, shortDay } from '../format';
import { areaChanges, wheelLayers } from '../model';
import { Section } from './Section';

/**
 * The Life Wheel over time: the latest assessment as the luminous web, earlier ones overlaid as dashed
 * outlines that the legend switches on and off, and under it how far each area moved since the first.
 */
export function WheelCard({ wheel, className }: { wheel: InsightsWheel; className?: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale = i18n.language;
  const { axes, layers } = useMemo(() => wheelLayers(wheel), [wheel]);
  const changes = useMemo(() => areaChanges(wheel), [wheel]);
  const latest = layers[layers.length - 1];
  const earlier = layers.slice(0, -1);
  // The comparison that matters most is against where it started: only the oldest outline is on at first.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(
    () => new Set(earlier.slice(1).map((layer) => layer.id)),
  );
  const shown = earlier.filter((layer) => !hidden.has(layer.id));

  if (!latest || axes.length < 3) {
    return (
      <Section title={t('insights:wheel.title')} className={className}>
        <EmptyState
          icon="compass"
          title={t('insights:wheel.empty.title')}
          className="py-4"
          action={
            <Button variant="glass" size="sm" iconRight="arrow-right" onClick={() => void navigate('/goals')}>
              {t('insights:wheel.empty.action')}
            </Button>
          }
        >
          {t('insights:wheel.empty.body')}
        </EmptyState>
      </Section>
    );
  }

  const series: RadarSeries[] = [
    ...shown.map((layer) => ({
      key: layer.id,
      label: shortDay(layer.assessedOn, locale),
      values: layer.values,
      variant: 'ghost' as const,
    })),
    { key: latest.id, label: shortDay(latest.assessedOn, locale), values: latest.values, variant: 'main' },
  ];
  const toggle = (id: string) =>
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const first = wheel.assessments[0];

  return (
    <Section
      title={t('insights:wheel.title')}
      className={className}
      aside={
        <p className="num text-xs text-dim">
          {t('insights:wheel.average', { value: decimal(latest.average, locale) })}
        </p>
      }
    >
      <div className="flex justify-center">
        <Radar
          axes={axes.map((area) => ({ key: area.id, label: area.name, color: area.color }))}
          series={series}
          size={312}
          summary={
            shown.length > 0
              ? t('insights:wheel.summary', {
                  date: shortDay(latest.assessedOn, locale),
                  average: decimal(latest.average, locale),
                  count: shown.length,
                })
              : t('insights:wheel.summarySingle', {
                  date: shortDay(latest.assessedOn, locale),
                  average: decimal(latest.average, locale),
                })
          }
        />
      </div>

      <div
        className="mt-2 flex flex-wrap justify-center gap-2"
        role="group"
        aria-label={t('insights:wheel.legend')}
      >
        {earlier.map((layer) => (
          <Chip key={layer.id} selected={!hidden.has(layer.id)} onClick={() => toggle(layer.id)}>
            <svg width="18" height="6" aria-hidden="true">
              <line
                x1="1"
                y1="3"
                x2="17"
                y2="3"
                className="stroke-dim"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
            </svg>
            {shortDay(layer.assessedOn, locale)}
          </Chip>
        ))}
        <Chip tone="accent">
          <span className="h-0.5 w-4 rounded-full bg-aurora" aria-hidden="true" />
          {`${t('insights:wheel.latest')} · ${shortDay(latest.assessedOn, locale)}`}
        </Chip>
      </div>

      {earlier.length === 0 || !first ? (
        <p className="mt-4 text-center text-sm text-dim">{t('insights:wheel.single')}</p>
      ) : (
        <>
          <p className="eyebrow mb-2 mt-5">
            {t('insights:wheel.changes', { date: shortDay(first.assessedOn, locale) })}
          </p>
          <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {changes.map((area) => {
              const change = area.change ?? 0;
              return (
                <li
                  key={area.id}
                  className="flex items-center justify-between gap-2 text-sm"
                  aria-label={t('insights:wheel.change', {
                    name: area.name,
                    from: area.firstScore,
                    to: area.latestScore,
                  })}
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-dim" aria-hidden="true">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: `var(--area-${area.color})` }}
                    />
                    <span className="truncate">{area.name}</span>
                  </span>
                  <span
                    className={cn(
                      'num flex shrink-0 items-center gap-0.5 text-xs font-medium',
                      change > 0 ? 'text-success' : change < 0 ? 'text-danger' : 'text-faint',
                    )}
                    aria-hidden="true"
                  >
                    {change !== 0 ? (
                      <Icon
                        name="arrow-up"
                        size={12}
                        strokeWidth={2.25}
                        className={change < 0 ? 'rotate-180' : undefined}
                      />
                    ) : null}
                    {change === 0 ? '=' : Math.abs(change)}
                    <span className="ml-1 font-normal text-faint">{`${area.firstScore}→${area.latestScore}`}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Section>
  );
}
