import type { AreaColor } from '@ascend/domain';
import { mulberry32 } from './state';

/**
 * The pictures of the demo, drawn at runtime: no image file is shipped and nothing is stored. Each one
 * is a small SVG in a `data:` URL whose colors are read from the design tokens (`--area-<hue>`, `--bg`)
 * as the browser resolves them for the current theme, so this file names hues and never a color.
 */

type Token = `area-${AreaColor}` | 'bg' | 'bg-raised';

const resolved = new Map<string, string>();

/** The computed color of a token. Outside a browser (unit tests) it falls back to the text color. */
function color(token: Token): string {
  if (typeof document === 'undefined') return 'currentColor';
  const root = document.documentElement;
  // Tokens are `light-dark()` pairs: the cache is per scheme, so a theme switch redraws.
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const key = `${root.dataset.theme ?? ''}|${dark}|${token}`;
  const cached = resolved.get(key);
  if (cached) return cached;
  const probe = document.createElement('span');
  probe.style.color = `var(--${token})`;
  root.append(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  const usable = value && !value.startsWith('var(') ? value : 'currentColor';
  resolved.set(key, usable);
  return usable;
}

const hash = (value: string): number =>
  [...value].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) | 0, 7);

const toUrl = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;

interface Scene {
  /** Hues of the sky, from the top down. */
  sky: [AreaColor, AreaColor];
  /** Hue of the sun or moon; `null` for a sky without one. */
  orb: AreaColor | null;
  /** Hue of the land in front. */
  land: AreaColor;
  /** How rough the ridges are, from 0 (water, plains) to 1 (peaks). */
  relief: number;
}

/** The scenes a seeded board uses, by name. An upload whose bytes are gone borrows one of them. */
const SCENES = {
  summit: { sky: ['indigo', 'orange'], orb: 'amber', land: 'emerald', relief: 1 },
  shore: { sky: ['sky', 'amber'], orb: 'orange', land: 'cyan', relief: 0.15 },
  launch: { sky: ['violet', 'fuchsia'], orb: 'rose', land: 'indigo', relief: 0.7 },
  harvest: { sky: ['amber', 'lime'], orb: 'amber', land: 'lime', relief: 0.3 },
  stillness: { sky: ['teal', 'sky'], orb: null, land: 'teal', relief: 0.2 },
  'night-study': { sky: ['indigo', 'violet'], orb: 'sky', land: 'violet', relief: 0.5 },
  bloom: { sky: ['rose', 'fuchsia'], orb: 'amber', land: 'rose', relief: 0.35 },
  'open-road': { sky: ['cyan', 'emerald'], orb: 'lime', land: 'orange', relief: 0.6 },
  gathering: { sky: ['orange', 'rose'], orb: 'amber', land: 'fuchsia', relief: 0.25 },
} as const satisfies Record<string, Scene>;

export type SceneKey = keyof typeof SCENES;
export const SCENE_KEYS = Object.keys(SCENES) as SceneKey[];

/** A stable scene for anything with an id. */
export const sceneFor = (id: string): SceneKey =>
  SCENE_KEYS[Math.abs(hash(id)) % SCENE_KEYS.length] ?? 'summit';

function ridge(random: () => number, width: number, height: number, base: number, relief: number): string {
  const steps = 8;
  const points = [`0,${height}`];
  for (let step = 0; step <= steps; step += 1) {
    const lift = (0.04 + relief * 0.22) * height * random();
    points.push(`${Math.round((width * step) / steps)},${Math.round(base * height - lift)}`);
  }
  points.push(`${width},${height}`);
  return points.join(' ');
}

/** A landscape of the given size: a two-hue sky, an optional sun and three ridges fading into the page. */
export function sceneUrl(name: string, width: number, height: number): string {
  const key: SceneKey = name in SCENES ? (name as SceneKey) : sceneFor(name);
  const scene: Scene = SCENES[key];
  const random = mulberry32(hash(key));
  const land = color(`area-${scene.land}`);
  const orbX = Math.round(width * (0.25 + random() * 0.5));
  const orbY = Math.round(height * (0.22 + random() * 0.18));
  const orb = scene.orb
    ? `<circle cx="${orbX}" cy="${orbY}" r="${Math.round(width * 0.3)}" fill="url(#glow)"/>` +
      `<circle cx="${orbX}" cy="${orbY}" r="${Math.round(width * 0.075)}" fill="${color(`area-${scene.orb}`)}"/>`
    : '';
  const ridges = [0.62, 0.74, 0.86]
    .map(
      (base, layer) =>
        `<polygon points="${ridge(random, width, height, base, scene.relief)}" fill="${land}" ` +
        `opacity="${0.3 + layer * 0.3}"/>`,
    )
    .join('');
  return toUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="${color(`area-${scene.sky[0]}`)}"/>` +
      `<stop offset="1" stop-color="${color(`area-${scene.sky[1]}`)}"/></linearGradient>` +
      `<radialGradient id="glow"><stop offset="0" stop-color="${color('bg-raised')}" stop-opacity="0.55"/>` +
      `<stop offset="1" stop-color="${color('bg-raised')}" stop-opacity="0"/></radialGradient></defs>` +
      `<rect width="${width}" height="${height}" fill="${color('bg')}"/>` +
      `<rect width="${width}" height="${height}" fill="url(#sky)" opacity="0.82"/>` +
      `${orb}<rect width="${width}" height="${height}" fill="${color('bg')}" opacity="0.12"/>${ridges}</svg>`,
  );
}

const COVER_SIZE = 300;

/** A square cover for a podcast: two hues and the rings of a sound, different for every show. */
export function coverUrl(seed: string, hues: readonly [AreaColor, AreaColor]): string {
  const random = mulberry32(hash(seed));
  const cx = Math.round(COVER_SIZE * (0.3 + random() * 0.4));
  const cy = Math.round(COVER_SIZE * (0.35 + random() * 0.3));
  const rings = [0.14, 0.26, 0.4, 0.56]
    .map(
      (share, index) =>
        `<circle cx="${cx}" cy="${cy}" r="${Math.round(COVER_SIZE * share)}" fill="none" ` +
        `stroke="${color('bg-raised')}" stroke-width="${6 - index}" opacity="${0.7 - index * 0.14}"/>`,
    )
    .join('');
  return toUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${COVER_SIZE}" height="${COVER_SIZE}" ` +
      `viewBox="0 0 ${COVER_SIZE} ${COVER_SIZE}"><defs><linearGradient id="tone" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0" stop-color="${color(`area-${hues[0]}`)}"/>` +
      `<stop offset="1" stop-color="${color(`area-${hues[1]}`)}"/></linearGradient></defs>` +
      `<rect width="${COVER_SIZE}" height="${COVER_SIZE}" fill="url(#tone)"/>${rings}` +
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(COVER_SIZE * 0.05)}" fill="${color('bg-raised')}"/></svg>`,
  );
}
