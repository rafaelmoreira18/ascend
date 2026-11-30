import type { Day, Locale } from '@ascend/domain';

export interface DemoSeedInput {
  userId: string;
  locale: Locale;
  timezone: string;
  /** The instant "now" is; tests pin it. */
  now?: Date;
}

export type DayMood = 'great' | 'normal' | 'off';

/** One day of the invented history. Steps read it so that they tell the same story about each day. */
export interface DemoDay {
  day: Day;
  /** 0 on the first day of the history, growing by one per day. */
  index: number;
  /** 0 at the start of the history, 1 today: how far the person has come. */
  progress: number;
  /** `great` days get everything done, `off` days almost nothing; most days are `normal`. */
  mood: DayMood;
  isToday: boolean;
}

export interface DemoSeedContext {
  userId: string;
  locale: Locale;
  timezone: string;
  today: Day;
  /** Every day of the history, oldest first; the last one is today. */
  days: readonly DemoDay[];
  /** Deterministic pseudo-random number in [0, 1): the same demo for everyone, shifted to end today. */
  random(): number;
  /** Life area ids by key (`health`, `career`, ...), created with the account. */
  areas: ReadonlyMap<string, string>;
  /**
   * Ids a step leaves for the ones after it, by name: `goal:run10k`, `habit:readPages`,
   * `habit:morning`. A later slice reads these to attach its own rows.
   */
  refs: Map<string, string>;
}

/**
 * One unit of demo data. Steps run in ascending `order`; leave gaps so a new step can go in between.
 * A step writes rows in bulk, with plain SQL, inside the transaction that creates the guest.
 */
export interface DemoSeedStep {
  readonly name: string;
  readonly order: number;
  run(context: DemoSeedContext): Promise<void>;
}

/** How many days of history a demo account has, today included. */
export const DEMO_HISTORY_DAYS = 90;
