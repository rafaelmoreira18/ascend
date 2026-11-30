import { describe, expect, it } from 'vitest';
import { LEVEL_TITLES, levelForXp, levelThreshold, levelTitle, levelTitleKey, progressFor } from './level.js';

describe('levels', () => {
  it('follows the 250 * n * (n - 1) curve', () => {
    expect(levelThreshold(1)).toBe(0);
    expect(levelThreshold(2)).toBe(500);
    expect(levelThreshold(3)).toBe(1500);
    expect(levelThreshold(10)).toBe(22_500);
  });

  it('finds the level of any amount of XP', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(499)).toBe(1);
    expect(levelForXp(500)).toBe(2);
    expect(levelForXp(1499)).toBe(2);
    expect(levelForXp(1500)).toBe(3);
    expect(levelForXp(-10)).toBe(1);
  });

  it('agrees with the threshold at every boundary', () => {
    for (let level = 1; level <= 200; level += 1) {
      expect(levelForXp(levelThreshold(level))).toBe(level);
      expect(levelForXp(levelThreshold(level + 1) - 1)).toBe(level);
    }
  });

  it('names each level', () => {
    const expected: Array<[number, string]> = [
      [1, 'Recruit'],
      [2, 'Apprentice'],
      [3, 'Determined'],
      [4, 'Disciplined'],
      [5, 'Warrior'],
      [6, 'Warrior'],
      [7, 'Unshakable'],
      [9, 'Unshakable'],
      [10, 'Winner'],
      [12, 'Winner'],
      [13, 'Master of Self'],
      [15, 'Master of Self'],
      [16, 'Legendary'],
      [19, 'Legendary'],
      [20, 'Unstoppable'],
      [57, 'Unstoppable'],
    ];
    for (const [level, title] of expected) expect(levelTitle(level)).toBe(title);
    expect(levelTitleKey(14)).toBe('masterOfSelf');
    expect(new Set(LEVEL_TITLES.map((entry) => entry.key)).size).toBe(LEVEL_TITLES.length);
  });

  it('describes the progress inside the level', () => {
    expect(progressFor(0)).toEqual({
      xp: 0,
      level: 1,
      title: 'Recruit',
      levelXp: 0,
      levelSize: 500,
      fraction: 0,
    });
    expect(progressFor(750)).toEqual({
      xp: 750,
      level: 2,
      title: 'Apprentice',
      levelXp: 250,
      levelSize: 1000,
      fraction: 0.25,
    });
    expect(progressFor(-5).xp).toBe(0);
    expect(progressFor(1499.9).level).toBe(2);
  });
});
