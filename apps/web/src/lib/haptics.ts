/**
 * Haptics. Android and desktop Chrome expose the Vibration API. iOS Safari does not, but toggling a native
 * `switch` checkbox through its label produces the system tick (iOS 18+), so that is the fallback there.
 * Both only work inside a user gesture, which is where every caller is.
 */
type Pattern = 'check' | 'soft' | 'levelUp' | 'warn';

const patterns: Record<Pattern, number | number[]> = {
  check: 10,
  soft: 6,
  warn: [14, 60, 14],
  levelUp: [12, 50, 18, 50, 40],
};

let switchLabel: HTMLLabelElement | null = null;

function iosTick(): void {
  if (typeof document === 'undefined') return;
  if (!switchLabel) {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-100px;top:0;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    switchLabel = label;
  }
  switchLabel.click();
}

export function haptic(pattern: Pattern = 'check'): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(patterns[pattern]);
      return;
    }
    iosTick();
  } catch {
    /* Feedback is a nicety: never let it break the action. */
  }
}
