import type { InsightsHabitDay, InsightsHabitDayState } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { weekdayLabels } from '@/lib/format';
import { WEEK_ORDER, calendarRows } from '../model';

/** Shape and tone per state: the shapes differ, so the calendar reads without colour. */
const marks: Record<InsightsHabitDayState, string> = {
  done: 'size-4 rounded-[5px] bg-accent',
  partial: 'size-4 rounded-[5px] border border-accent bg-accent/30',
  missed: 'size-4 rounded-[5px] border border-faint',
  slipped: 'size-3 rotate-45 rounded-[3px] border-[1.5px] border-danger',
  pending: 'size-4 rounded-full border-[1.5px] border-accent',
  off: 'size-1 rounded-full bg-faint/60',
  before: 'size-1',
};

const LEGEND: InsightsHabitDayState[] = ['done', 'partial', 'missed', 'slipped', 'pending', 'off'];

/** The history of one habit as a small calendar: a row per week, Monday first, a mark per day. */
export function HabitCalendar({
  history,
  days,
  weekly = false,
}: {
  history: readonly InsightsHabitDay[];
  days: number;
  /** A weekly habit has no days off: a day without a check is just a day without a check. */
  weekly?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const letters = weekdayLabels(i18n.language);
  const rows = calendarRows(history);
  const count = (state: InsightsHabitDayState) => history.filter((entry) => entry.state === state).length;
  const present = LEGEND.filter((state) => count(state) > 0);

  return (
    <div>
      <div
        role="img"
        aria-label={t('insights:habit.historySummary', {
          done: count('done'),
          missed: count('missed') + count('partial'),
          slipped: count('slipped'),
          days,
        })}
        className="mx-auto grid max-w-[300px] grid-cols-7 gap-y-1.5"
      >
        {WEEK_ORDER.map((weekday) => (
          <span key={weekday} className="pb-1 text-center text-[10px] leading-none text-faint">
            {letters[weekday]}
          </span>
        ))}
        {rows.flatMap((row, rowIndex) =>
          row.map((entry, column) => (
            <span
              key={entry?.day ?? `${rowIndex}-${column}`}
              className="flex h-5 items-center justify-center animate-fade"
              style={{ animationDelay: `${rowIndex * 25}ms` }}
            >
              {entry ? <span className={marks[entry.state]} /> : null}
            </span>
          )),
        )}
      </div>
      <ul className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1.5" aria-hidden="true">
        {present.map((state) => (
          <li key={state} className="flex items-center gap-1.5 text-xs text-dim">
            <span className="flex size-4 items-center justify-center">
              <span
                className={cn(
                  marks[state],
                  state !== 'off' && state !== 'slipped' && 'size-3 rounded-[4px]',
                  state === 'pending' && 'rounded-full',
                )}
              />
            </span>
            {state === 'off' && weekly
              ? t('insights:habit.states.unchecked')
              : t(`insights:habit.states.${state}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}
