/**
 * The scenes of the demo vision board: what each picture is made of. `demo-art.ts` draws them.
 * The hues follow the life-area palette of the product.
 */

export type Rgb = readonly [number, number, number];

export interface Glow {
  /** Centre, as fractions of the width and of the height. */
  x: number;
  y: number;
  /** Radius of the halo, as a fraction of the width. */
  radius: number;
  color: Rgb;
  strength: number;
  /** A solid disc (sun or moon) inside the halo, as a fraction of the width. */
  disc?: number;
}

export interface Ridges {
  count: number;
  /** Top of the farthest and of the nearest ridge, as fractions of the height. */
  from: number;
  to: number;
  /** How tall the relief is, as a fraction of the height. */
  relief: number;
  /** Features across the width: low for dunes and hills, high for mountains. */
  detail: number;
  /** Peaks instead of rolling hills. */
  sharp?: boolean;
  far: Rgb;
  near: Rgb;
}

export interface Ribbon {
  y: number;
  sway: number;
  waves: number;
  reach: number;
  color: Rgb;
  strength: number;
}

export interface Scene {
  key: DemoArtKey;
  width: number;
  height: number;
  seed: number;
  /** Sky colours from the top of the picture to the bottom, evenly spaced. */
  sky: Rgb[];
  glow: Glow;
  ridges: Ridges;
  stars?: number;
  ribbons?: Ribbon[];
  /** Water from this fraction of the height down, mirroring what is above it. */
  water?: { level: number; tint: Rgb };
}

export const DEMO_ART_KEYS = [
  'summit',
  'night-study',
  'harvest',
  'launch',
  'shore',
  'bloom',
  'stillness',
  'open-road',
  'gathering',
] as const;
export type DemoArtKey = (typeof DEMO_ART_KEYS)[number];

export interface DemoArtwork {
  key: DemoArtKey;
  width: number;
  height: number;
  contentType: 'image/jpeg';
  body: Buffer;
}

const hex = (value: string): Rgb => [
  parseInt(value.slice(1, 3), 16),
  parseInt(value.slice(3, 5), 16),
  parseInt(value.slice(5, 7), 16),
];

export const SCENES: readonly Scene[] = [
  {
    // Health (emerald): first light behind a mountain range.
    key: 'summit',
    width: 720,
    height: 960,
    seed: 11,
    sky: [hex('#06131f'), hex('#0d3b4a'), hex('#1f8a7a'), hex('#f2c98a')],
    glow: { x: 0.62, y: 0.4, radius: 0.34, color: hex('#ffe6b0'), strength: 0.95, disc: 0.05 },
    ridges: {
      count: 5,
      from: 0.52,
      to: 0.9,
      relief: 0.2,
      detail: 5,
      sharp: true,
      far: hex('#3b8f86'),
      near: hex('#04121a'),
    },
  },
  {
    // Intellectual (sky): a clear night, the kind that is good for reading.
    key: 'night-study',
    width: 720,
    height: 960,
    seed: 23,
    sky: [hex('#030614'), hex('#0a1a44'), hex('#1b4f8f'), hex('#5fb4e6')],
    glow: { x: 0.3, y: 0.24, radius: 0.2, color: hex('#dff1ff'), strength: 0.7, disc: 0.045 },
    ridges: {
      count: 4,
      from: 0.66,
      to: 0.92,
      relief: 0.1,
      detail: 3,
      far: hex('#2d6aa8'),
      near: hex('#040a1c'),
    },
    stars: 190,
  },
  {
    // Financial (amber): dunes at the golden hour.
    key: 'harvest',
    width: 960,
    height: 720,
    seed: 37,
    sky: [hex('#2a1238'), hex('#8a3a4a'), hex('#e58a3c'), hex('#ffd98a')],
    glow: { x: 0.5, y: 0.62, radius: 0.3, color: hex('#fff0c2'), strength: 1, disc: 0.06 },
    ridges: {
      count: 5,
      from: 0.58,
      to: 0.9,
      relief: 0.12,
      detail: 2,
      far: hex('#d98a3a'),
      near: hex('#2a0f14'),
    },
  },
  {
    // Career (indigo): aurora over sharp peaks.
    key: 'launch',
    width: 720,
    height: 960,
    seed: 41,
    sky: [hex('#04051a'), hex('#0e1247'), hex('#2a2f8f'), hex('#4b5fd0')],
    glow: { x: 0.5, y: 0.78, radius: 0.4, color: hex('#8fa0ff'), strength: 0.45 },
    ridges: {
      count: 4,
      from: 0.6,
      to: 0.93,
      relief: 0.2,
      detail: 6,
      sharp: true,
      far: hex('#2c3690'),
      near: hex('#03041a'),
    },
    stars: 140,
    ribbons: [
      { y: 0.3, sway: 0.07, waves: 1.3, reach: 0.26, color: hex('#5eead4'), strength: 0.75 },
      { y: 0.42, sway: 0.05, waves: 2.1, reach: 0.2, color: hex('#8b5cf6'), strength: 0.6 },
    ],
  },
  {
    // Family (orange): the sun going down over still water.
    key: 'shore',
    width: 840,
    height: 840,
    seed: 53,
    sky: [hex('#1a1140'), hex('#6b2f6b'), hex('#e8663c'), hex('#ffc26b')],
    glow: { x: 0.5, y: 0.55, radius: 0.26, color: hex('#fff1c9'), strength: 1, disc: 0.07 },
    ridges: {
      count: 2,
      from: 0.53,
      to: 0.58,
      relief: 0.05,
      detail: 2,
      far: hex('#7a2f55'),
      near: hex('#3a1438'),
    },
    water: { level: 0.6, tint: hex('#2a1040') },
  },
  {
    // Relationship (fuchsia): a pink dawn over soft hills.
    key: 'bloom',
    width: 720,
    height: 960,
    seed: 67,
    sky: [hex('#2b0f4a'), hex('#8a2f8f'), hex('#f06aa8'), hex('#ffd3c2')],
    glow: { x: 0.36, y: 0.58, radius: 0.32, color: hex('#fff0e6'), strength: 0.9, disc: 0.05 },
    ridges: {
      count: 5,
      from: 0.56,
      to: 0.92,
      relief: 0.1,
      detail: 2.4,
      far: hex('#d76aa6'),
      near: hex('#240a33'),
    },
  },
  {
    // Spiritual (violet): a moon over a lake.
    key: 'stillness',
    width: 720,
    height: 960,
    seed: 71,
    sky: [hex('#07041c'), hex('#1e0f4f'), hex('#4a2a9a'), hex('#9a7ae6')],
    glow: { x: 0.64, y: 0.3, radius: 0.22, color: hex('#efe6ff'), strength: 0.8, disc: 0.06 },
    ridges: {
      count: 3,
      from: 0.5,
      to: 0.6,
      relief: 0.1,
      detail: 3.2,
      sharp: true,
      far: hex('#5a3aa8'),
      near: hex('#120a36'),
    },
    stars: 120,
    water: { level: 0.62, tint: hex('#0d0730') },
  },
  {
    // Leisure (lime): a bright morning and an open horizon.
    key: 'open-road',
    width: 960,
    height: 720,
    seed: 83,
    sky: [hex('#0b3a5e'), hex('#1f8fb0'), hex('#7fd6c2'), hex('#eef7b8')],
    glow: { x: 0.74, y: 0.34, radius: 0.24, color: hex('#fffbe0'), strength: 0.85, disc: 0.045 },
    ridges: {
      count: 5,
      from: 0.56,
      to: 0.9,
      relief: 0.12,
      detail: 2.6,
      far: hex('#6fc49a'),
      near: hex('#0c2a1a'),
    },
  },
  {
    // Social (cyan): lights over the water after dusk.
    key: 'gathering',
    width: 840,
    height: 840,
    seed: 97,
    sky: [hex('#041421'), hex('#0b3a52'), hex('#1b8aa0'), hex('#8fe0d8')],
    glow: { x: 0.42, y: 0.5, radius: 0.3, color: hex('#e2fff6'), strength: 0.75, disc: 0.04 },
    ridges: {
      count: 3,
      from: 0.5,
      to: 0.57,
      relief: 0.07,
      detail: 4,
      far: hex('#1f7f92'),
      near: hex('#06222e'),
    },
    stars: 60,
    water: { level: 0.6, tint: hex('#04202c') },
  },
];
