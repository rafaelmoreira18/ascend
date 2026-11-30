import { toEntries, type Entries } from './session';

/**
 * What the user has typed in today's session, kept on the device while they type. The API keeps the
 * session too (every pause sends it through the offline queue), but that copy can be a request behind:
 * a reload in the middle of a sentence, or a visit that never reaches the network, must still come back
 * to the words that were on screen.
 *
 * One draft per browser, tagged with the account and the day it belongs to: another account, or the
 * next morning, starts clean. Sign-out removes every `ascend.draft.*` key (src/api/session.ts).
 */
export const DRAFT_STORAGE_KEY = 'ascend.draft.morning';

export interface MorningDraft {
  gratitudes: Entries;
  /** Null until the visualization step was opened: the outcomes are then still to be prefilled. */
  outcomes: Entries | null;
}

interface Stored extends MorningDraft {
  userId: string;
  day: string;
}

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function deviceStorage(): DraftStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Some private modes throw on access; the server's copy is then the only one.
    return null;
  }
}

const isList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

export function loadDraft(
  userId: string,
  day: string,
  storage: DraftStorage | null = deviceStorage(),
): MorningDraft | null {
  try {
    const raw = storage?.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Partial<Stored> | null;
    if (!stored || stored.userId !== userId || stored.day !== day || !isList(stored.gratitudes)) return null;
    return {
      gratitudes: toEntries(stored.gratitudes),
      outcomes: isList(stored.outcomes) ? toEntries(stored.outcomes) : null,
    };
  } catch {
    return null;
  }
}

export function saveDraft(
  userId: string,
  day: string,
  draft: MorningDraft,
  storage: DraftStorage | null = deviceStorage(),
): void {
  try {
    const stored: Stored = { userId, day, ...draft };
    storage?.setItem(DRAFT_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    /* Storage full or blocked: the queue still carries the text to the server. */
  }
}

export function clearDraft(storage: DraftStorage | null = deviceStorage()): void {
  try {
    storage?.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    /* Nothing to clear. */
  }
}
