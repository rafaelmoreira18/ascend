import { addDays } from '@ascend/domain';
import { planDays } from './demo-plan';
import { between, sample, seededRandom } from './random';

describe('demo plan', () => {
  const today = '2026-11-30';
  const plan = planDays(today, seededRandom(7));

  it('covers 90 days ending today, oldest first', () => {
    expect(plan).toHaveLength(90);
    expect(plan[0]).toMatchObject({ day: addDays(today, -89), index: 0, progress: 0, isToday: false });
    expect(plan[89]).toMatchObject({ day: today, index: 89, progress: 1, isToday: true, mood: 'normal' });
  });

  it('closes with a run of great days right before today', () => {
    expect(plan.slice(85, 89).map((day) => day.mood)).toEqual(['great', 'great', 'great', 'great']);
  });

  it('tells a story of improvement: fewer bad days and more great ones in the second half', () => {
    const moods = (days: typeof plan, mood: string) => days.filter((day) => day.mood === mood).length;
    let earlyOff = 0;
    let lateOff = 0;
    let earlyGreat = 0;
    let lateGreat = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const days = planDays(today, seededRandom(seed));
      earlyOff += moods(days.slice(0, 45), 'off');
      lateOff += moods(days.slice(45), 'off');
      earlyGreat += moods(days.slice(0, 45), 'great');
      lateGreat += moods(days.slice(45), 'great');
    }
    expect(lateOff).toBeLessThan(earlyOff * 0.7);
    expect(lateGreat).toBeGreaterThan(earlyGreat * 1.5);
  });

  it('is the same for the same seed, whatever the day', () => {
    const again = planDays('2027-03-15', seededRandom(7));
    expect(again.map((day) => day.mood)).toEqual(plan.map((day) => day.mood));
  });
});

describe('seeded random helpers', () => {
  it('repeat for a seed and stay inside their bounds', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    for (let i = 0; i < 1000; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    const random = seededRandom(1);
    for (let i = 0; i < 1000; i += 1) {
      const value = between(random, 3, 8);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(8);
    }
  });

  it('sample distinct items in their original order', () => {
    const random = seededRandom(3);
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    for (let i = 0; i < 100; i += 1) {
      const picked = sample(random, items, 3);
      expect(picked).toHaveLength(3);
      expect(new Set(picked).size).toBe(3);
      expect([...picked].sort()).toEqual(picked);
    }
    expect(sample(random, items, 10)).toEqual(items);
  });
});
