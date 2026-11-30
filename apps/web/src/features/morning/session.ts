import type { TodayTask } from '@/api/types';

/** Box breathing: four seconds in, four held, four out, four held. */
export const PHASES = ['inhale', 'holdIn', 'exhale', 'holdOut'] as const;
export type BreathPhase = (typeof PHASES)[number];
export const PHASE_SECONDS = 4;
/** Eight cycles of sixteen seconds: a little over two minutes. */
export const CYCLES = 8;
export const CYCLE_SECONDS = PHASES.length * PHASE_SECONDS;
export const BREATH_SECONDS = CYCLES * CYCLE_SECONDS;

export interface Breath {
  phase: BreathPhase;
  /** 1-based. */
  cycle: number;
  /** Whole seconds left in the phase, counting 4, 3, 2, 1. */
  secondsLeft: number;
  /** 0 to 1 over the whole exercise. */
  progress: number;
  done: boolean;
}

/** Where the breathing exercise is, `elapsedMs` after it began. A pure function of the clock. */
export function breathAt(elapsedMs: number): Breath {
  const seconds = Math.max(0, elapsedMs) / 1000;
  if (seconds >= BREATH_SECONDS) {
    return { phase: 'holdOut', cycle: CYCLES, secondsLeft: 0, progress: 1, done: true };
  }
  const inCycle = seconds % CYCLE_SECONDS;
  const phaseIndex = Math.floor(inCycle / PHASE_SECONDS);
  return {
    phase: PHASES[phaseIndex] ?? 'inhale',
    cycle: Math.floor(seconds / CYCLE_SECONDS) + 1,
    secondsLeft: PHASE_SECONDS - Math.floor(inCycle - phaseIndex * PHASE_SECONDS),
    progress: seconds / BREATH_SECONDS,
    done: false,
  };
}

export const ENTRIES = 3;
export const MAX_ENTRY_LENGTH = 280;

export type Entries = [string, string, string];
export const emptyEntries = (): Entries => ['', '', ''];

/** Three slots, whatever came in: shorter lists are padded, longer ones cut. */
export function toEntries(values: readonly string[] | undefined): Entries {
  return [values?.[0] ?? '', values?.[1] ?? '', values?.[2] ?? ''];
}

/** What is sent to the API: trimmed, without blanks. */
export function cleanEntries(values: readonly string[]): string[] {
  return values
    .map((value) => value.trim().slice(0, MAX_ENTRY_LENGTH))
    .filter((value) => value !== '')
    .slice(0, ENTRIES);
}

/**
 * The outcomes the visualization opens with. What the user already wrote today wins; otherwise the
 * tasks that are due and still open (overdue first, as Today lists them) are offered as a start.
 */
export function prefillOutcomes(
  saved: readonly string[] | undefined,
  tasks: readonly Pick<TodayTask, 'title' | 'doneAt'>[] | undefined,
): { outcomes: Entries; fromTasks: boolean } {
  if (saved && cleanEntries(saved).length > 0) return { outcomes: toEntries(saved), fromTasks: false };
  const open = (tasks ?? []).filter((task) => task.doneAt === null).map((task) => task.title);
  return { outcomes: toEntries(open), fromTasks: open.length > 0 };
}

export const STEPS = ['breathe', 'gratitude', 'vision', 'closing'] as const;
export type Step = 'intro' | (typeof STEPS)[number];
