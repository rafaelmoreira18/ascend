import fs from 'node:fs';
import path from 'node:path';
import { encodeJpeg } from '../jpeg-encoder';
import type { DemoArtwork, Rgb, Scene } from './demo-scenes';
import { SCENES } from './demo-scenes';

export { DEMO_ART_KEYS, type DemoArtKey, type DemoArtwork } from './demo-scenes';

/**
 * The images of the demo vision board, drawn in code: gradient skies, a sun or a moon, layered ridges,
 * water, stars and aurora ribbons, composed per life area. There is no photograph in the repository and
 * nothing here has a licence to honour: every pixel comes from the functions below, and the same seed
 * always gives the same picture. `render-art.ts` runs them and writes the JPEGs in `art/`.
 */

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);
const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Smooth one-dimensional noise in [0, 1], summed over four octaves. */
function relief(seed: number): (x: number) => number {
  const random = mulberry32(seed);
  const lattice = Float32Array.from({ length: 512 }, () => random());
  const noise = (x: number): number => {
    const cell = Math.floor(x);
    const t = x - cell;
    const a = lattice[cell & 511]!;
    const b = lattice[(cell + 1) & 511]!;
    return a + (b - a) * t * t * (3 - 2 * t);
  };
  return (x) =>
    (noise(x) + noise(x * 2.03 + 17) * 0.5 + noise(x * 4.1 + 31) * 0.25 + noise(x * 8.2 + 47) * 0.125) /
    1.875;
}

class Canvas {
  readonly pixels: Float32Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.pixels = new Float32Array(width * height * 3);
  }

  /** Blends `color` over the pixel with the given opacity. */
  paint(x: number, y: number, color: Rgb, alpha: number): void {
    const at = (y * this.width + x) * 3;
    for (let c = 0; c < 3; c += 1) this.pixels[at + c]! += (color[c]! - this.pixels[at + c]!) * alpha;
  }

  /** Adds light: the pixel moves toward white in proportion to `color`. */
  light(x: number, y: number, color: Rgb, amount: number): void {
    const at = (y * this.width + x) * 3;
    for (let c = 0; c < 3; c += 1) {
      this.pixels[at + c]! += (255 - this.pixels[at + c]!) * (color[c]! / 255) * amount;
    }
  }

  toRgb(): Uint8Array {
    const out = new Uint8Array(this.pixels.length);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const at = (y * this.width + x) * 3;
        // A soft vignette pulls the eye to the middle, where the caption is not.
        const dx = x / this.width - 0.5;
        const dy = y / this.height - 0.5;
        const shade = 1 - 0.55 * (dx * dx + dy * dy);
        for (let c = 0; c < 3; c += 1) {
          const value = Math.round(this.pixels[at + c]! * shade);
          out[at + c] = value < 0 ? 0 : value > 255 ? 255 : value;
        }
      }
    }
    return out;
  }
}

function skyColor(stops: readonly Rgb[], t: number): Rgb {
  const scaled = clamp01(t) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - index;
  const a = stops[index]!;
  const b = stops[index + 1]!;
  return [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local, a[2] + (b[2] - a[2]) * local];
}

function paintSky(canvas: Canvas, scene: Scene): void {
  const { width, height } = canvas;
  const { glow } = scene;
  // The sky reaches its last colour at the nearest ridge line, not at the bottom edge.
  const horizon = (scene.water?.level ?? scene.ridges.to) * height;
  for (let y = 0; y < height; y += 1) {
    const base = skyColor(scene.sky, y / horizon);
    for (let x = 0; x < width; x += 1) {
      canvas.paint(x, y, base, 1);
      const dx = x / width - glow.x;
      const dy = (y - glow.y * height) / width;
      const distance2 = dx * dx + dy * dy;
      const radius2 = glow.radius * glow.radius;
      const halo = Math.exp(-distance2 / radius2) * 0.7 + Math.exp(-distance2 / (radius2 * 0.08)) * 0.5;
      canvas.light(x, y, glow.color, clamp01(halo * glow.strength));
      for (const ribbon of scene.ribbons ?? []) {
        const phase = (x / width) * Math.PI * 2 * ribbon.waves + scene.seed;
        const centre =
          ribbon.y + ribbon.sway * Math.sin(phase) + ribbon.sway * 0.4 * Math.sin(phase * 2.3 + 1.7);
        const offset = y / height - centre;
        // A curtain: a crisp lower edge and light that fades upwards.
        const falloff = offset > 0 ? offset / (ribbon.reach * 0.12) : offset / ribbon.reach;
        const folds = 0.78 + 0.22 * Math.sin(phase * 5.1 + Math.sin(phase * 1.3) * 3);
        canvas.light(x, y, ribbon.color, Math.exp(-falloff * falloff) * ribbon.strength * folds);
      }
      if (glow.disc) {
        const edge = 1.2 / width;
        const inside = 1 - smoothstep(glow.disc - edge, glow.disc + edge, Math.sqrt(distance2));
        if (inside > 0) canvas.paint(x, y, [255, 252, 240], inside * 0.92);
      }
    }
  }
}

function paintStars(canvas: Canvas, scene: Scene, random: () => number): void {
  const count = scene.stars ?? 0;
  for (let index = 0; index < count; index += 1) {
    const x = Math.floor(random() * (canvas.width - 2)) + 1;
    // More stars toward the top, where the sky is darkest.
    const y = Math.floor(random() ** 1.6 * canvas.height * 0.6) + 1;
    const brightness = 0.25 + random() ** 3 * 0.75;
    canvas.light(x, y, [255, 255, 255], brightness);
    if (brightness > 0.6) {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        canvas.light(x + dx, y + dy, [255, 255, 255], brightness * 0.28);
      }
    }
  }
}

function paintRidges(canvas: Canvas, scene: Scene): void {
  const { width, height } = canvas;
  const { ridges, glow } = scene;
  for (let index = 0; index < ridges.count; index += 1) {
    const depth = ridges.count === 1 ? 1 : index / (ridges.count - 1);
    const shape = relief(scene.seed * 131 + index * 977);
    const base = ridges.from + (ridges.to - ridges.from) * depth;
    // Far ridges are flatter and paler, as the air between makes them.
    const tall = ridges.relief * (0.55 + 0.45 * (1 - depth));
    const color = skyColor([ridges.far, ridges.near], depth ** 0.8);
    const dark: Rgb = [color[0] * 0.55, color[1] * 0.55, color[2] * 0.6];
    for (let x = 0; x < width; x += 1) {
      const sample = shape((x / width) * ridges.detail * (0.7 + depth * 0.6) + index * 9.7);
      const profile = ridges.sharp ? 1 - Math.abs(2 * sample - 1) ** 1.25 : sample;
      const top = (base - tall * profile) * height;
      const facing = Math.exp(-((x / width - glow.x) ** 2) / 0.06) * glow.strength;
      for (let y = Math.max(0, Math.floor(top - 1)); y < height; y += 1) {
        const cover = smoothstep(top - 1, top + 1, y);
        if (cover <= 0) continue;
        const below = (y - top) / height;
        const shade = clamp01(below / 0.3);
        canvas.paint(
          x,
          y,
          [
            color[0] + (dark[0] - color[0]) * shade,
            color[1] + (dark[1] - color[1]) * shade,
            color[2] + (dark[2] - color[2]) * shade,
          ],
          cover,
        );
        // The edge that faces the light catches it.
        const rim = Math.exp(-below / 0.012) * facing * (1 - depth * 0.6) * 0.5;
        if (rim > 0.004) canvas.light(x, y, glow.color, rim * cover);
      }
    }
  }
}

function paintWater(canvas: Canvas, scene: Scene): void {
  if (!scene.water) return;
  const { width, height, pixels } = canvas;
  const { glow } = scene;
  const level = Math.floor(scene.water.level * height);
  for (let y = level; y < height; y += 1) {
    const depth = (y - level) / (height - level);
    const mirrored = Math.max(0, level - 1 - Math.round((y - level) * 0.9));
    const ripple = Math.sin(y * 0.55 + scene.seed) * (1 + depth * 7);
    for (let x = 0; x < width; x += 1) {
      const source = Math.min(width - 1, Math.max(0, Math.round(x + ripple)));
      const from = (mirrored * width + source) * 3;
      const at = (y * width + x) * 3;
      for (let c = 0; c < 3; c += 1) pixels[at + c] = pixels[from + c]! * (0.82 - depth * 0.25);
      canvas.paint(x, y, scene.water.tint, 0.18 + depth * 0.42);
      // The path of light on the water: broken into streaks, widening toward the viewer.
      const spread = 0.0025 + depth * 0.02;
      const path = Math.exp(-((x / width - glow.x) ** 2) / spread);
      const streak = 0.5 + 0.5 * Math.sin(y * 1.3 + Math.sin(x * 0.045 + y * 0.21) * 2.4);
      canvas.light(x, y, glow.color, path * streak * glow.strength * (0.55 - depth * 0.3));
    }
  }
}

function render(scene: Scene): DemoArtwork {
  const canvas = new Canvas(scene.width, scene.height);
  const random = mulberry32(scene.seed);
  paintSky(canvas, scene);
  paintStars(canvas, scene, random);
  paintRidges(canvas, scene);
  paintWater(canvas, scene);
  return {
    key: scene.key,
    width: scene.width,
    height: scene.height,
    contentType: 'image/jpeg',
    body: encodeJpeg(scene.width, scene.height, canvas.toRgb()),
  };
}

/** Draws every picture. Slow on purpose-built small servers, which is why the results are committed. */
export function renderDemoArt(): DemoArtwork[] {
  return SCENES.map(render);
}

const ART_FOLDER = path.join(__dirname, 'art');
let loaded: DemoArtwork[] | null = null;

/**
 * The pictures as the API uses them: the files `render-art.ts` wrote to `art/`, read once per process.
 * Drawing them takes over a second of CPU, too much for the request that creates a demo account on a
 * quarter of a vCPU, so the drawing happens at development time and its output is versioned.
 */
export function demoArtworks(): DemoArtwork[] {
  loaded ??= SCENES.map((scene) => ({
    key: scene.key,
    width: scene.width,
    height: scene.height,
    contentType: 'image/jpeg' as const,
    body: fs.readFileSync(path.join(ART_FOLDER, `${scene.key}.jpg`)),
  }));
  return loaded;
}
