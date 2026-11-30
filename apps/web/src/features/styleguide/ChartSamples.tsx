/* The style guide is a developer tool: its labels are plain English on purpose (see ./index.ts). */
import { addDays } from '@ascend/domain';
import { useState } from 'react';
import { formatDay } from '@/lib/format';
import { AreaChart, BarList, Card, DayHeatmap, Heatmap, Radar, Sparkline } from '@/ui';
import { AREAS, EFFORT, TREND, WHEEL_BEFORE, WHEEL_NOW, heatValues } from './samples';
import { Section } from './Section';

const TO = '2026-11-30';
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const month = (key: string) => formatDay(`${key}-01`, 'en', { month: 'short' });

/** Every chart of `src/ui/charts`, each with sample data and the text alternative it requires. */
export function ChartSamples() {
  const [picked, setPicked] = useState<string | null>(addDays(TO, -3));
  const values = heatValues(TO, 334);
  const perfect = new Set([...values].filter(([, value]) => value === 1).map(([day]) => day));

  return (
    <>
      <Section title="Radar" note="The Life Wheel. Ghost series compare with an earlier assessment.">
        <Card className="flex justify-center" padded={false}>
          <Radar
            axes={AREAS}
            size={340}
            summary="Life Wheel: sample assessment against the previous one"
            series={[
              { key: 'before', label: 'Three months ago', values: WHEEL_BEFORE, variant: 'ghost' },
              { key: 'now', label: 'Today', values: WHEEL_NOW },
            ]}
          />
        </Card>
      </Section>

      <Section title="Heatmap" note="One column per ISO week; it opens on the most recent weeks.">
        <Card>
          <Heatmap
            from="2026-01-01"
            to={TO}
            values={values}
            summary="Sample year: activity per day"
            formatMonth={month}
            formatDay={(value, intensity) => `${value}: ${Math.round(intensity * 100)}%`}
            legend={{ less: 'Less', more: 'More' }}
          />
        </Card>
      </Section>

      <Section
        title="Day heatmap"
        note="The heatmap with days that can be picked (tap, or the arrow keys); a dot marks a perfect day."
      >
        <Card>
          <DayHeatmap
            from="2026-01-01"
            to={TO}
            values={values}
            marked={perfect}
            selected={picked}
            onSelect={setPicked}
            summary="Sample year: activity per day, with the perfect days marked"
            formatMonth={month}
            weekdays={WEEKDAYS}
            legend={{ less: 'Less', more: 'More', marked: 'Perfect day' }}
          />
          <p className="num mt-3 text-sm text-dim">
            {picked
              ? `${formatDay(picked, 'en', { dateStyle: 'medium' })}: ${Math.round((values.get(picked) ?? 0) * 100)}%`
              : 'No day picked'}
          </p>
        </Card>
      </Section>

      <Section
        title="Area chart"
        note="A series over time from zero. Drag, tap or use the arrow keys to read a point."
      >
        <Card>
          <AreaChart
            points={TREND.map((value, index) => {
              const day = addDays(TO, index - TREND.length + 1);
              return { key: day, value, label: formatDay(day, 'en', { month: 'short', day: 'numeric' }) };
            })}
            formatValue={(value) => `${Math.round(value)} XP`}
            columns={{ label: 'Day', value: 'XP' }}
            summary="XP per day over the last 14 days: 860 in total, rising from 20 to 110"
          />
        </Card>
        <Card>
          <AreaChart
            tone="accent"
            height={120}
            points={[60, 62, 58, 70, 74, 71, 80].map((value, index) => ({
              key: `d${index}`,
              value,
              label: formatDay(addDays(TO, index - 6), 'en', { weekday: 'short' }),
            }))}
            formatValue={(value) => `${Math.round(value)}%`}
            columns={{ label: 'Day', value: 'Completion' }}
            summary="Completion rate over 7 days, from 60% to 80%"
          />
        </Card>
      </Section>

      <Section
        title="Bar list"
        note="Labelled bars; a second, hollow bar puts another measure of the same row on its own scale."
      >
        <Card>
          <BarList
            items={EFFORT}
            secondaryMax={10}
            legend={{ primary: 'Check-ins and tasks', secondary: 'Wheel score' }}
            summary="Effort per life area next to its wheel score, most effort first"
          />
        </Card>
        <Card>
          <BarList
            items={EFFORT.slice(0, 3).map(({ secondary: _secondary, detail: _detail, ...item }) => item)}
            summary="Effort per life area, top three"
          />
        </Card>
      </Section>

      <Section title="Sparkline">
        <Card className="flex items-center justify-between gap-4">
          <div>
            <p className="eyebrow">XP, last 14 days</p>
            <p className="num text-xl font-medium">860</p>
          </div>
          <Sparkline
            values={TREND}
            width={160}
            height={48}
            tone="xp"
            label="XP per day over the last 14 days, rising from 20 to 110"
          />
        </Card>
        <Card className="flex items-center justify-between gap-4">
          <p className="text-sm text-dim">Completion rate</p>
          <Sparkline
            values={[60, 62, 58, 70, 74, 71, 80]}
            label="Completion rate over 7 days, from 60% to 80%"
          />
        </Card>
      </Section>
    </>
  );
}
