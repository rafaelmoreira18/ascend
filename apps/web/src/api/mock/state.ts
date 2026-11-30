import type {
  EpisodeProgress,
  Goal,
  Habit,
  ImageFile,
  LifeArea,
  Me,
  MorningSession,
  Task,
  VisionItem,
  WheelAssessment,
} from '@ascend/contracts';
import type { LogStatus } from '@ascend/domain';

/**
 * Everything the in-memory API remembers. It is written to localStorage after every mutation, so it
 * holds rows only: whatever can be derived (streaks, XP, rates) is computed on read, and whatever is
 * heavy (pictures, audio) is generated again at runtime instead of being stored.
 */

/** A habit row: the API's `Habit` without what is computed from its logs (`toHabit` in ledger.ts adds it back). */
export type MockHabit = Omit<Habit, 'streak' | 'recentDays'>;

export interface MockLog {
  status: LogStatus;
  value: number;
}

/** A goal row. `startedOn` and `achievedOn` are the user's days of the two instants, which is what XP and pace use. */
export type MockGoal = Omit<Goal, 'taskTotal' | 'taskDone' | 'progress' | 'habitCount' | 'habitRate'> & {
  startedOn: string;
  achievedOn: string | null;
};

export type MockAssessment = Pick<WheelAssessment, 'id' | 'day' | 'note' | 'scores'>;

export type MockMorning = Omit<MorningSession, 'xpAwarded'>;

/** An upload. `art` names the generated picture of a seeded image; an uploaded one keeps its bytes in memory only. */
export type MockFile = Omit<ImageFile, 'url'> & { ready: boolean; art: string | null };

export type MockVisionItem = Omit<VisionItem, 'image'> & { fileId: string };

export interface MockLearn {
  /** Show ids, latest follow first. */
  follows: string[];
  /** Episode ids in playing order. */
  queue: string[];
  progress: Record<string, EpisodeProgress>;
  /** Seconds listened per day. */
  daySeconds: Record<string, number>;
}

/** Bumped whenever the shape below changes: a stored state of another version is seeded again on load. */
export const STATE_VERSION = 2;

export interface MockState {
  version: number;
  me: Omit<Me, 'progress' | 'onboarded'> | null;
  habits: MockHabit[];
  /** `logs[habitId][day]` */
  logs: Record<string, Record<string, MockLog>>;
  areas: LifeArea[];
  assessments: MockAssessment[];
  goals: MockGoal[];
  tasks: Task[];
  /** `morning[day]` */
  morning: Record<string, MockMorning>;
  files: Record<string, MockFile>;
  vision: MockVisionItem[];
  learn: MockLearn;
  /** XP that no longer has a row behind it (a done task that was deleted keeps what it earned). */
  otherXp: number;
  pendingLink: { token: string; email: string } | null;
  idempotency: Record<string, { status: number; body?: unknown }>;
}

export const emptyState = (): MockState => ({
  version: STATE_VERSION,
  me: null,
  habits: [],
  logs: {},
  areas: [],
  assessments: [],
  goals: [],
  tasks: [],
  morning: {},
  files: {},
  vision: [],
  learn: { follows: [], queue: [], progress: {}, daySeconds: {} },
  otherXp: 0,
  pendingLink: null,
  idempotency: {},
});

export function uid(): string {
  return crypto.randomUUID();
}

/** Small deterministic generator: the demo looks the same on every visit, like a seeded database. */
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
