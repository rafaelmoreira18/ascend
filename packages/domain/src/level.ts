export interface Progress {
  /** Total XP in the ledger. */
  xp: number;
  level: number;
  /** English title of the level; `levelTitleKey` gives the key to translate it. */
  title: string;
  /** XP earned inside the current level. */
  levelXp: number;
  /** XP the current level takes from start to end. */
  levelSize: number;
  /** `levelXp / levelSize`, between 0 and 1. */
  fraction: number;
}

/** Titles in ascending order of the first level that earns them. */
export const LEVEL_TITLES = [
  { key: 'recruit', minLevel: 1, title: 'Recruit' },
  { key: 'apprentice', minLevel: 2, title: 'Apprentice' },
  { key: 'determined', minLevel: 3, title: 'Determined' },
  { key: 'disciplined', minLevel: 4, title: 'Disciplined' },
  { key: 'warrior', minLevel: 5, title: 'Warrior' },
  { key: 'unshakable', minLevel: 7, title: 'Unshakable' },
  { key: 'winner', minLevel: 10, title: 'Winner' },
  { key: 'masterOfSelf', minLevel: 13, title: 'Master of Self' },
  { key: 'legendary', minLevel: 16, title: 'Legendary' },
  { key: 'unstoppable', minLevel: 20, title: 'Unstoppable' },
] as const;

export type LevelTitleKey = (typeof LEVEL_TITLES)[number]['key'];

/** Total XP needed to reach `level`. Level 1 starts at 0, level 2 at 500, level 3 at 1500. */
export function levelThreshold(level: number): number {
  return 250 * level * (level - 1);
}

export function levelForXp(xp: number): number {
  const total = Math.max(0, Math.floor(xp));
  // Inverse of the threshold; the loops only correct floating point at the boundaries.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + total / 62.5)) / 2));
  while (levelThreshold(level + 1) <= total) level += 1;
  while (level > 1 && levelThreshold(level) > total) level -= 1;
  return level;
}

function titleEntry(level: number): (typeof LEVEL_TITLES)[number] {
  let entry: (typeof LEVEL_TITLES)[number] = LEVEL_TITLES[0];
  for (const candidate of LEVEL_TITLES) {
    if (level >= candidate.minLevel) entry = candidate;
  }
  return entry;
}

export function levelTitle(level: number): string {
  return titleEntry(level).title;
}

export function levelTitleKey(level: number): LevelTitleKey {
  return titleEntry(level).key;
}

export function progressFor(xp: number): Progress {
  const total = Math.max(0, Math.floor(xp));
  const level = levelForXp(total);
  const floor = levelThreshold(level);
  const levelSize = levelThreshold(level + 1) - floor;
  const levelXp = total - floor;
  return { xp: total, level, title: levelTitle(level), levelXp, levelSize, fraction: levelXp / levelSize };
}
