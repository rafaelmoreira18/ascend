import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { TodayHabit } from '@/api/types';
import { sampleToday } from '@/features/styleguide/samples';
import { HabitControl } from './HabitControl';

function habitOf(kind: TodayHabit['kind'], today: Partial<TodayHabit['today']> = {}): TodayHabit {
  const habit = sampleToday().habits.find((item) => item.kind === kind) as TodayHabit;
  return { ...habit, today: { ...habit.today, ...today } };
}

function setup(habit: TodayHabit) {
  const onLog = vi.fn();
  render(<HabitControl habit={habit} onLog={onLog} />);
  return { onLog, user: userEvent.setup() };
}

describe('HabitControl', () => {
  it('build: one checkbox that marks the day done and, tapped again, clears it', async () => {
    const pending = setup(habitOf('build'));
    const box = screen.getByRole('checkbox', { name: 'Done: Make the bed' });
    expect(box).not.toBeChecked();
    await pending.user.click(box);
    expect(pending.onLog).toHaveBeenCalledWith({ status: 'done' });
  });

  it('build: a done habit is shown checked and clears on tap', async () => {
    const { onLog, user } = setup(habitOf('build', { status: 'done', value: 1 }));
    const box = screen.getByRole('checkbox');
    expect(box).toBeChecked();
    await user.click(box);
    expect(onLog).toHaveBeenCalledWith({ status: 'clear' });
  });

  it('weekly: the same check as build', async () => {
    const { onLog, user } = setup(habitOf('weekly'));
    await user.click(screen.getByRole('checkbox', { name: 'Done: Strength training' }));
    expect(onLog).toHaveBeenCalledWith({ status: 'done' });
  });

  it('quit: offers "held" and "slipped", each named, neither pressed at first', async () => {
    const { onLog, user } = setup(habitOf('quit'));
    const held = screen.getByRole('button', { name: 'I held: No added sugar' });
    const slipped = screen.getByRole('button', { name: 'I slipped: No added sugar' });
    expect(held).toHaveAttribute('aria-pressed', 'false');
    expect(slipped).toHaveAttribute('aria-pressed', 'false');
    await user.click(held);
    expect(onLog).toHaveBeenLastCalledWith({ status: 'done' });
    await user.click(slipped);
    expect(onLog).toHaveBeenLastCalledWith({ status: 'slipped' });
  });

  it('quit: the given answer is pressed and tapping it again clears the day', async () => {
    const { onLog, user } = setup(habitOf('quit', { status: 'slipped' }));
    const slipped = screen.getByRole('button', { name: /I slipped/ });
    expect(slipped).toHaveAttribute('aria-pressed', 'true');
    await user.click(slipped);
    expect(onLog).toHaveBeenCalledWith({ status: 'clear' });
  });

  it('count: the ring adds one, the minus removes one and never goes below zero', async () => {
    const { onLog, user } = setup(habitOf('count', { value: 3, status: 'partial' }));
    await user.click(screen.getByRole('button', { name: 'Add 1 glasses to Drink water 3 of 8 glasses' }));
    expect(onLog).toHaveBeenLastCalledWith({ value: 4 });
    await user.click(screen.getByRole('button', { name: /Remove 1 glasses from Drink water/ }));
    expect(onLog).toHaveBeenLastCalledWith({ value: 2 });
    expect(screen.getByRole('img', { name: '3 of 8 glasses' })).toBeInTheDocument();
  });

  it('count: there is nothing to remove at zero', () => {
    setup(habitOf('count', { value: 0, status: 'pending' }));
    expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
  });

  it('timed: minutes move in steps of five', async () => {
    const { onLog, user } = setup(habitOf('timed', { value: 10, status: 'partial' }));
    await user.click(screen.getByRole('button', { name: 'Add 5 min to Read 10 of 30 min' }));
    expect(onLog).toHaveBeenLastCalledWith({ value: 15 });
    await user.click(screen.getByRole('button', { name: /Remove 5 min from Read/ }));
    expect(onLog).toHaveBeenLastCalledWith({ value: 5 });
  });
});
