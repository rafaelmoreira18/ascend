import { useEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';
import { prefersReducedMotion } from '@/lib/motion';

export interface CountUpProps {
  value: number;
  format?: (value: number) => string;
  /** Seconds. */
  duration?: number;
  className?: string;
}

/**
 * A number that rolls to its new value. The digits are written straight to the DOM node, so a count-up
 * does not re-render the screen sixty times a second. With reduced motion the value simply changes.
 */
export function CountUp({ value, format = String, duration = 0.7, className }: CountUpProps) {
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const formatRef = useRef(format);
  // React renders the first value only; from then on the effect owns the text of the node.
  const [initial] = useState(() => format(Math.round(value)));

  useEffect(() => {
    formatRef.current = format;
  }, [format]);

  useEffect(() => {
    const element = node.current;
    if (!element) return;
    const from = shown.current;
    if (from === value || prefersReducedMotion()) {
      shown.current = value;
      element.textContent = formatRef.current(value);
      return;
    }
    const controls = animate(from, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        shown.current = latest;
        element.textContent = formatRef.current(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [value, duration]);

  return (
    <span ref={node} className={className}>
      {initial}
    </span>
  );
}
