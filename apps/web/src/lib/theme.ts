import type { Theme } from '@/api/types';

/**
 * Applies a theme: the root's `data-theme` switches `color-scheme`, and every token follows through
 * `light-dark()`. The browser chrome (address bar, installed title bar) is repainted with the resolved
 * `--bg`, read back from CSS so no color is written here.
 */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  const background = getComputedStyle(root).getPropertyValue('background-color').trim();
  if (!background) return;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.removeAttribute('media');
    meta.content = background;
  }
}

/** Keeps the browser chrome in step when the device flips between light and dark under `system`. */
export function watchSystemTheme(current: () => Theme): () => void {
  const media = window.matchMedia?.('(prefers-color-scheme: light)');
  if (!media) return () => {};
  const onChange = () => {
    if (current() === 'system') applyTheme('system');
  };
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
