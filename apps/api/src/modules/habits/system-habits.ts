import type { HabitKind, IconName, Locale } from '@ascend/domain';
import { ALL_WEEKDAYS } from '@ascend/domain';
import type { SystemKey } from './dto/habit.dto';

interface SystemHabit {
  systemKey: SystemKey;
  kind: HabitKind;
  icon: IconName;
  areaKey: string;
  target: number;
  unit: string | null;
  weekdays: readonly number[];
  xp: number;
  text: Record<Locale, { name: string; detail: string }>;
}

/**
 * The habits every account starts with and the product feeds: the morning session marks `morning`, the
 * listening time of the day fills `learn`. They can be renamed, rescheduled and archived like any habit.
 *
 * `morning` is worth no XP as a habit because the session itself awards its own XP; giving both would
 * pay twice for the same action.
 */
export const SYSTEM_HABITS: readonly SystemHabit[] = [
  {
    systemKey: 'morning',
    kind: 'build',
    icon: 'sunrise',
    areaKey: 'emotional',
    target: 1,
    unit: null,
    weekdays: ALL_WEEKDAYS,
    xp: 0,
    text: {
      en: {
        name: 'Morning session',
        detail: 'Breathe, give thanks and choose the three outcomes of the day.',
      },
      'pt-BR': {
        name: 'Sessão da manhã',
        detail: 'Respirar, agradecer e escolher os três resultados do dia.',
      },
    },
  },
  {
    systemKey: 'learn',
    kind: 'timed',
    icon: 'headphones',
    areaKey: 'intellectual',
    target: 15,
    unit: 'min',
    weekdays: ALL_WEEKDAYS,
    xp: 15,
    text: {
      en: { name: 'Learn', detail: 'Minutes listening to something that makes you better.' },
      'pt-BR': { name: 'Aprender', detail: 'Minutos ouvindo algo que faz você crescer.' },
    },
  },
];
