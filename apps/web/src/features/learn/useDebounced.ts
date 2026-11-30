import { useEffect, useState } from 'react';

/** The value, once it has stopped changing for `delay` ms. Clearing it (an empty value) is immediate. */
export function useDebounced(value: string, delay: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), value === '' ? 0 : delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return value === '' ? '' : settled;
}
