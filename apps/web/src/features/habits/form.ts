import {
  DEFAULT_HABIT_TARGET,
  DEFAULT_HABIT_XP,
  MAX_HABIT_TARGET,
  isMeasured,
  normalizeTarget,
  normalizeWeekdays,
} from '@ascend/domain';
import type { Habit, HabitInput, HabitKind, HabitTemplate } from '@/api/types';

export const NAME_MAX = 80;
export const DETAIL_MAX = 200;
export const UNIT_MAX = 20;

/** What the form edits. Everything is always present, whatever the kind; `toInput` keeps what applies. */
export interface HabitDraft {
  kind: HabitKind;
  name: string;
  detail: string;
  icon: string;
  target: number;
  unit: string;
  weekdays: number[];
}

const KIND_ICON: Record<HabitKind, string> = {
  build: 'check',
  quit: 'shield',
  count: 'droplet',
  timed: 'timer',
  weekly: 'calendar',
};

export function emptyDraft(kind: HabitKind): HabitDraft {
  return {
    kind,
    name: '',
    detail: '',
    icon: KIND_ICON[kind],
    target: DEFAULT_HABIT_TARGET[kind],
    unit: '',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
  };
}

export function draftFromHabit(habit: Habit): HabitDraft {
  return {
    kind: habit.kind,
    name: habit.name,
    detail: habit.detail,
    icon: habit.icon,
    target: habit.target,
    unit: habit.unit ?? '',
    weekdays: habit.weekdays,
  };
}

/** A template is a starting point: its translated texts become ordinary, editable fields. */
export function draftFromTemplate(
  template: HabitTemplate,
  text: { name: string; detail: string; unit: string },
): HabitDraft {
  return {
    ...emptyDraft(template.kind),
    name: text.name,
    detail: text.detail,
    icon: template.icon,
    target: template.target,
    unit: text.unit,
  };
}

export type DraftError = 'nameRequired' | 'targetInvalid' | 'weekdaysRequired';

export function validateDraft(
  draft: HabitDraft,
): Partial<Record<'name' | 'target' | 'weekdays', DraftError>> {
  const errors: Partial<Record<'name' | 'target' | 'weekdays', DraftError>> = {};
  if (!draft.name.trim()) errors.name = 'nameRequired';
  if (normalizeTarget(draft.kind, draft.target) === null) errors.target = 'targetInvalid';
  if (draft.kind !== 'weekly' && normalizeWeekdays(draft.weekdays) === null)
    errors.weekdays = 'weekdaysRequired';
  return errors;
}

/** The request body: only the fields that mean something for the kind. */
export function toInput(draft: HabitDraft): HabitInput {
  const input: HabitInput = {
    kind: draft.kind,
    name: draft.name.trim().slice(0, NAME_MAX),
    icon: draft.icon,
    detail: draft.detail.trim().slice(0, DETAIL_MAX),
    xp: DEFAULT_HABIT_XP[draft.kind],
  };
  if (draft.kind !== 'build' && draft.kind !== 'quit') input.target = draft.target;
  if (draft.kind === 'count' && draft.unit.trim()) input.unit = draft.unit.trim().slice(0, UNIT_MAX);
  // A weekly habit is free to happen on any day; the week is what is judged.
  input.weekdays =
    draft.kind === 'weekly' ? [0, 1, 2, 3, 4, 5, 6] : [...draft.weekdays].sort((a, b) => a - b);
  return input;
}

export function targetBounds(kind: HabitKind): { min: number; max: number; step: number } {
  // Minutes move in fives; nobody schedules a 7-minute habit, and it keeps the stepper short.
  return kind === 'timed'
    ? { min: 5, max: MAX_HABIT_TARGET[kind], step: 5 }
    : { min: 1, max: MAX_HABIT_TARGET[kind], step: 1 };
}

export { isMeasured };
