import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebounced } from './useDebounced';

describe('useDebounced', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('follows the value only after it has been still for the delay', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounced(value, 350), {
      initialProps: { value: '' },
    });
    rerender({ value: 's' });
    rerender({ value: 'st' });
    act(() => vi.advanceTimersByTime(300));
    rerender({ value: 'sto' });
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBe('');
    act(() => vi.advanceTimersByTime(50));
    expect(result.current).toBe('sto');
  });

  it('clears at once, and does not bring the old value back when typing starts again', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounced(value, 350), {
      initialProps: { value: 'stoic' },
    });
    expect(result.current).toBe('stoic');
    rerender({ value: '' });
    expect(result.current).toBe('');
    act(() => vi.advanceTimersByTime(1));
    rerender({ value: 'm' });
    expect(result.current).toBe('');
    act(() => vi.advanceTimersByTime(350));
    expect(result.current).toBe('m');
  });
});
