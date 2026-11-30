import type { Locale } from '@ascend/domain';
import { EN } from './en';
import { PT_BR } from './pt-br';

/** Keys of the demo goals; the structure (dates, tasks done or due) lives in the goals step. */
export type DemoGoalKey = 'run10k' | 'read12' | 'emergencyFund' | 'portfolio';

export interface DemoGoalText {
  title: string;
  result: string;
  purpose: string;
  /** Task titles, in the order the goals step lays them out. */
  tasks: string[];
}

export interface DemoContent {
  goals: Record<DemoGoalKey, DemoGoalText>;
  /** Notes of the three wheel assessments, oldest first. */
  wheelNotes: [string, string, string];
  gratitudes: string[];
  outcomes: string[];
}

const CONTENT: Record<Locale, DemoContent> = { en: EN, 'pt-BR': PT_BR };

export function demoContent(locale: Locale): DemoContent {
  return CONTENT[locale];
}
