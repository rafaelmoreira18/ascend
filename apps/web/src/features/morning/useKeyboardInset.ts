import { useEffect, useState } from 'react';

/**
 * Height of the on-screen keyboard, in pixels: what the visual viewport lost at the bottom. Browsers
 * that shrink the layout itself report 0. A full-screen flow pads its bottom by this much, so the field
 * being typed into and its button stay above the keyboard.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      setInset(covered > 60 ? Math.round(covered) : 0);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  return inset;
}
