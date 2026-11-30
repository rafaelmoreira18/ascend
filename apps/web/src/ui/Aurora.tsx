/**
 * The drifting aurora behind the app. `full` is the landing and the celebrations; the shell uses the
 * default, quieter wash so the one glowing element of each screen stays the brightest thing on it.
 */
export function Aurora({ intensity = 'soft' }: { intensity?: 'soft' | 'full' }) {
  return <div className="aurora" data-intensity={intensity} aria-hidden="true" />;
}
