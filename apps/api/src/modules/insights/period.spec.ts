import { heatmapRange, periodEnding } from './period';

describe('insight periods', () => {
  it('ends today and includes it', () => {
    expect(periodEnding('2026-11-30', 7)).toEqual({
      from: '2026-11-24',
      to: '2026-11-30',
      previousFrom: '2026-11-17',
    });
  });

  it('compares against the window of the same length right before', () => {
    const { from, previousFrom } = periodEnding('2026-03-31', 30);
    expect(from).toBe('2026-03-02');
    expect(previousFrom).toBe('2026-01-31');
  });

  it('covers the 365 days ending today when no year is asked for', () => {
    expect(heatmapRange(undefined, '2026-11-30')).toEqual({ from: '2025-12-01', to: '2026-11-30' });
  });

  it('cuts the current year at today and keeps a past year whole', () => {
    expect(heatmapRange(2026, '2026-11-30')).toEqual({ from: '2026-01-01', to: '2026-11-30' });
    expect(heatmapRange(2024, '2026-11-30')).toEqual({ from: '2024-01-01', to: '2024-12-31' });
  });

  it('gives an empty range for a year that has not started', () => {
    const { from, to } = heatmapRange(2027, '2026-11-30');
    expect(to < from).toBe(true);
  });
});
