import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ScoreDial } from './ScoreDial';

function Dial({ start, onChange }: { start: number; onChange: (value: number) => void }) {
  const [value, setValue] = useState(start);
  return (
    <ScoreDial
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      color="var(--area-teal)"
      label="Health, from 0 to 10"
      valueText={`${value}`}
      decreaseLabel="One less"
      increaseLabel="One more"
    >
      {value}
    </ScoreDial>
  );
}

describe('ScoreDial', () => {
  it('is a slider that the arrow keys, Home and End move', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Dial start={5} onChange={onChange} />);
    const dial = screen.getByRole('slider', { name: 'Health, from 0 to 10' });
    expect(dial).toHaveAttribute('aria-valuenow', '5');

    dial.focus();
    await user.keyboard('{ArrowRight}{ArrowUp}');
    expect(dial).toHaveAttribute('aria-valuenow', '7');
    await user.keyboard('{ArrowLeft}');
    expect(dial).toHaveAttribute('aria-valuenow', '6');
    await user.keyboard('{End}');
    expect(dial).toHaveAttribute('aria-valuenow', '10');
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Home}');
    expect(onChange.mock.calls.map(([value]) => value)).toEqual([6, 7, 6, 10, 0]);
  });

  it('steps with the buttons and stops at both ends', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Dial start={9} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'One more' }));
    expect(screen.getByRole('button', { name: 'One more' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'One less' }));
    expect(onChange.mock.calls.map(([value]) => value)).toEqual([10, 9]);
  });
});
