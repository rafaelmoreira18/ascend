import type { InsightsGoal, InsightsHeatmap, InsightsOverview } from '@ascend/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { GoalsPaceCard } from './GoalsPaceCard';
import { HabitsCard } from './HabitsCard';
import { YearCard } from './YearCard';

const habit = (
  id: string,
  name: string,
  done: number,
  scheduled: number,
  unit: 'days' | 'weeks' = 'days',
) => ({
  id,
  name,
  icon: 'star',
  kind: unit === 'weeks' ? ('weekly' as const) : ('build' as const),
  lifeAreaId: null,
  unit,
  scheduled,
  done,
  rate: scheduled > 0 ? done / scheduled : null,
});

const overview = {
  days: 30,
  completion: { rate: 0.75, scheduled: 40, done: 30, previousRate: null, change: null },
  habits: [
    habit('a', 'Read', 19, 20),
    habit('b', 'Gym', 3, 5, 'weeks'),
    habit('c', 'Water', 8, 20),
    habit('d', 'New', 0, 0),
  ],
  bestHabitId: 'a',
  weakestHabitId: 'c',
  weekdays: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    scheduled: weekday === 0 ? 0 : 5,
    done: weekday === 1 ? 5 : 3,
    rate: weekday === 0 ? null : weekday === 1 ? 1 : 0.6,
  })),
  bestWeekday: 1,
} as unknown as InsightsOverview;

describe('HabitsCard', () => {
  it('lists the habits with their rate, names the best and the weakest, and opens one', async () => {
    const onOpen = vi.fn();
    render(<HabitsCard overview={overview} onOpen={onOpen} />);
    const rows = screen.getAllByRole('button');
    expect(rows).toHaveLength(4);
    expect(within(rows[0]!).getByText('Best')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('95%')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('3 of 5 weeks')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Needs attention')).toBeInTheDocument();
    expect(within(rows[3]!).getByText('Nothing scheduled in this period')).toBeInTheDocument();
    await userEvent.setup().click(rows[2]!);
    expect(onOpen).toHaveBeenCalledWith('c');
  });

  it('describes the weekday chart in words, days off included', () => {
    render(<HabitsCard overview={overview} onOpen={() => {}} />);
    expect(screen.getByText('Strongest on Monday')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Completion by weekday: Monday 100%, Tuesday 60%, Wednesday 60%, Thursday 60%, Friday 60%, Saturday 60%, Sunday off.',
      }),
    ).toBeInTheDocument();
  });
});

describe('YearCard', () => {
  const heatmap: InsightsHeatmap = {
    year: null,
    from: '2026-11-27',
    to: '2026-11-30',
    firstDay: '2026-11-27',
    totals: { activeDays: 3, perfectDays: 1, xp: 190 },
    days: [
      { day: '2026-11-27', scheduled: 0, done: 0, rate: null, xp: 0, perfect: false },
      { day: '2026-11-28', scheduled: 4, done: 2, rate: 0.5, xp: 40, perfect: false },
      { day: '2026-11-29', scheduled: 4, done: 4, rate: 1, xp: 130, perfect: true },
      { day: '2026-11-30', scheduled: 1, done: 1, rate: 1, xp: 20, perfect: false },
    ],
  };

  it('opens on the last day and follows the arrow keys through the grid', async () => {
    const user = userEvent.setup();
    render(<YearCard heatmap={heatmap} year={null} onYearChange={() => {}} />);
    const grid = screen.getByRole('group', { name: '3 active days, 1 of them perfect, 190 XP' });
    expect(screen.getByText('Monday, November 30')).toBeInTheDocument();
    expect(screen.getByText('1 of 1 habits · 100%')).toBeInTheDocument();

    grid.focus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByText('Sunday, November 29')).toBeInTheDocument();
    expect(screen.getByText('4 of 4 habits · 100%')).toBeInTheDocument();
    expect(screen.getByText('130 XP')).toBeInTheDocument();
    // In the legend and on the day.
    expect(screen.getAllByText('Perfect day')).toHaveLength(2);

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByText('Friday, November 27')).toBeInTheDocument();
    expect(screen.getByText('Nothing scheduled')).toBeInTheDocument();
  });

  it('offers no year switch when the last twelve months hold the whole history', () => {
    render(<YearCard heatmap={heatmap} year={null} onYearChange={() => {}} />);
    expect(screen.queryByRole('group', { name: 'Year shown' })).not.toBeInTheDocument();
  });

  it('offers the earlier years when there is history before the grid', async () => {
    const onYearChange = vi.fn();
    render(
      <YearCard heatmap={{ ...heatmap, firstDay: '2024-03-01' }} year={null} onYearChange={onYearChange} />,
    );
    const years = within(screen.getByRole('group', { name: 'Year shown' })).getAllByRole('button');
    expect(years.map((button) => button.textContent)).toEqual(['12 months', '2026', '2025', '2024']);
    await userEvent.setup().click(years[2]!);
    expect(onYearChange).toHaveBeenCalledWith(2025);
  });
});

describe('GoalsPaceCard', () => {
  const goal = (patch: Partial<InsightsGoal>): InsightsGoal => ({
    id: 'g',
    title: 'Run a 10K',
    lifeAreaId: null,
    startedOn: '2026-09-02',
    targetDate: '2027-01-09',
    tasksTotal: 7,
    tasksDone: 4,
    tasksDoneRecently: 1,
    progress: 0.5714,
    elapsed: 0.6899,
    daysLeft: 40,
    pace: 'behind',
    projectedOn: '2027-02-05',
    habitsLinked: 2,
    habitRate: 0.625,
    ...patch,
  });
  const show = (goals: InsightsGoal[]) =>
    render(
      <MemoryRouter>
        <GoalsPaceCard goals={goals} />
      </MemoryRouter>,
    );

  it('says the pace in words and reads the track aloud', () => {
    show([goal({})]);
    expect(screen.getByText('Behind')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '57% done with 69% of the time gone' })).toBeInTheDocument();
    expect(
      screen.getByText('4 of 7 tasks · 40 days left · at this pace, Feb 5 · linked habits 63%'),
    ).toBeInTheDocument();
  });

  it('handles a goal without a date and one past it', () => {
    show([
      goal({
        id: 'a',
        title: 'Someday',
        targetDate: null,
        elapsed: null,
        daysLeft: null,
        pace: 'open',
        projectedOn: null,
        habitRate: null,
      }),
      goal({ id: 'b', title: 'Late', daysLeft: -1, pace: 'overdue', projectedOn: null, habitRate: null }),
    ]);
    expect(screen.getByText('No deadline')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '57% done' })).toBeInTheDocument();
    expect(screen.getByText('4 of 7 tasks · 1 day late')).toBeInTheDocument();
  });

  it('explains itself when there are no goals', () => {
    show([]);
    expect(screen.getByText('No active goals')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set a goal' })).toBeInTheDocument();
  });
});
