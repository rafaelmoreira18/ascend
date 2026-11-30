import type {
  InsightsHabitDay,
  InsightsHeatmap,
  InsightsOverview,
  InsightsWheel,
  InsightsWheelArea,
} from '@ascend/contracts';
import { describe, expect, it } from 'vitest';
import {
  areaChanges,
  calendarRows,
  heatmapLayers,
  isBlank,
  paceTone,
  percent,
  readEffort,
  trendOf,
  valueSeries,
  wheelLayers,
} from './model';

function area(key: string, scores: [number | null, number | null], effort = 0): InsightsWheelArea {
  const [firstScore, latestScore] = scores;
  return {
    id: key,
    key,
    name: key,
    color: 'teal',
    icon: 'star',
    firstScore,
    latestScore,
    change: firstScore === null || latestScore === null ? null : latestScore - firstScore,
    effort: { habitCompletions: effort, tasksDone: 0, share: 0 },
  };
}

function wheel(areas: InsightsWheelArea[], assessments: InsightsWheel['assessments'] = []): InsightsWheel {
  return { days: 30, from: '2026-11-01', to: '2026-11-30', areas, assessments };
}

const score = (areaId: string, value: number) => ({
  areaId,
  score: value,
  changeSinceFirst: 0,
  changeSincePrevious: null,
});

describe('percent and trendOf', () => {
  it('rounds a rate to whole points', () => {
    expect([percent(0.7333), percent(1), percent(null), percent(0.005)]).toEqual([73, 100, 0, 1]);
  });

  it('reads a change of less than half a point as flat', () => {
    expect([trendOf(0.12), trendOf(-0.02), trendOf(0.004), trendOf(-0.004), trendOf(null)]).toEqual([
      'up',
      'down',
      'flat',
      'flat',
      'none',
    ]);
  });
});

describe('isBlank', () => {
  const overview = (scheduled: number, xp: number) =>
    ({ completion: { scheduled }, xp: { total: xp }, progress: { xp } }) as InsightsOverview;
  const heatmap = (activeDays: number) =>
    ({ totals: { activeDays, perfectDays: 0, xp: 0 } }) as InsightsHeatmap;

  it('is true only when nothing was ever settled or earned', () => {
    expect(isBlank(overview(0, 0), heatmap(0))).toBe(true);
    expect(isBlank(overview(0, 0), undefined)).toBe(true);
    expect(isBlank(overview(3, 0), heatmap(0))).toBe(false);
    expect(isBlank(overview(0, 30), heatmap(0))).toBe(false);
    // Quiet in this period, but there is history in the year.
    expect(isBlank(overview(0, 0), heatmap(12))).toBe(false);
  });
});

describe('heatmapLayers', () => {
  it('keeps days with nothing expected out of the intensity layer', () => {
    const { values, perfect, byDay } = heatmapLayers([
      { day: '2026-11-01', scheduled: 0, done: 0, rate: null, xp: 0, perfect: false },
      { day: '2026-11-02', scheduled: 4, done: 0, rate: 0, xp: 0, perfect: false },
      { day: '2026-11-03', scheduled: 4, done: 4, rate: 1, xp: 90, perfect: true },
    ]);
    expect([...values]).toEqual([
      ['2026-11-02', 0],
      ['2026-11-03', 1],
    ]);
    expect([...perfect]).toEqual(['2026-11-03']);
    expect(byDay.get('2026-11-03')?.xp).toBe(90);
  });
});

describe('wheelLayers', () => {
  it('draws only rated areas and puts an unrated score at the centre', () => {
    const data = wheel(
      [area('health', [3, 6]), area('career', [6, 5]), area('leisure', [7, 7]), area('family', [null, null])],
      [
        { id: 'a', assessedOn: '2026-10-01', average: 4.5, scores: [score('health', 3), score('career', 6)] },
        {
          id: 'b',
          assessedOn: '2026-11-28',
          average: 6,
          scores: [score('health', 6), score('career', 5), score('leisure', 7)],
        },
      ],
    );
    const { axes, layers } = wheelLayers(data);
    expect(axes.map((axis) => axis.key)).toEqual(['health', 'career', 'leisure']);
    expect(layers.map((layer) => [layer.id, layer.values, layer.latest])).toEqual([
      ['a', [3, 6, 0], false],
      ['b', [6, 5, 7], true],
    ]);
  });

  it('overlays the four most recent assessments', () => {
    const assessments = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) => ({
      id,
      assessedOn: `2026-0${index + 1}-01`,
      average: 5,
      scores: [score('health', index)],
    }));
    const { layers } = wheelLayers(wheel([area('health', [0, 5])], assessments));
    expect(layers.map((layer) => layer.id)).toEqual(['c', 'd', 'e', 'f']);
    expect(layers.filter((layer) => layer.latest).map((layer) => layer.id)).toEqual(['f']);
  });
});

describe('areaChanges', () => {
  it('orders the rated areas from the biggest gain to the biggest loss', () => {
    const data = wheel([
      area('career', [6, 5]),
      area('family', [null, null]),
      area('health', [3, 6]),
      area('social', [5, 5]),
    ]);
    expect(areaChanges(data).map((entry) => [entry.key, entry.change])).toEqual([
      ['health', 3],
      ['social', 0],
      ['career', -1],
    ]);
  });
});

describe('readEffort', () => {
  it('finds where the effort went and the lowest-scored area that got none', () => {
    const data = wheel([
      area('health', [4, 7], 68),
      area('career', [6, 7], 16),
      area('contribution', [3, 4], 0),
      area('social', [5, 5], 0),
      area('family', [null, null], 0),
    ]);
    const reading = readEffort(data);
    expect(reading.focus?.key).toBe('health');
    expect(reading.neglected?.key).toBe('contribution');
    expect(reading.total).toBe(84);
  });

  it('names nothing when there was no effort at all, or when every area got some', () => {
    expect(readEffort(wheel([area('health', [4, 7], 0)]))).toEqual({
      focus: null,
      neglected: null,
      total: 0,
    });
    expect(readEffort(wheel([area('health', [4, 7], 2), area('career', [6, 7], 2)]))).toMatchObject({
      neglected: null,
      total: 4,
    });
  });
});

describe('paceTone', () => {
  it('colours a pace by whether it needs attention', () => {
    expect(
      ['ahead', 'complete', 'on_track', 'behind', 'overdue', 'open', 'unplanned'].map((pace) =>
        paceTone(pace as never),
      ),
    ).toEqual(['success', 'success', 'accent', 'danger', 'danger', 'neutral', 'neutral']);
  });
});

describe('calendarRows', () => {
  const entry = (day: string, state: InsightsHabitDay['state'] = 'done'): InsightsHabitDay => ({
    day,
    state,
    value: 1,
  });

  it('lines the days up under their weekday, Monday first', () => {
    // 2026-11-25 is a Wednesday; 2026-12-01 a Tuesday.
    const days = [
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ];
    const rows = calendarRows(days.map((day) => entry(day)));
    expect(rows.map((row) => row.map((cell) => cell?.day.slice(8) ?? null))).toEqual([
      [null, null, '25', '26', '27', '28', '29'],
      ['30', '01', null, null, null, null, null],
    ]);
    expect(calendarRows([])).toEqual([]);
  });

  it('leaves the days before the habit started out of the value series', () => {
    const series = valueSeries([
      entry('2026-11-01', 'before'),
      entry('2026-11-02', 'partial'),
      entry('2026-11-03'),
    ]);
    expect(series.map((item) => item.day)).toEqual(['2026-11-02', '2026-11-03']);
  });
});
