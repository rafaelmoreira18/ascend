#!/usr/bin/env node
/**
 * Renders the app icons from the ascent mark: `node scripts/generate-icons.mjs` (or `npm run icons`).
 *
 * The colors are read from src/ui/tokens.css (dark values), so the icons can never drift from the tokens.
 * The PNGs are committed; this only needs to run again when the mark or the palette changes. Rasterizing
 * is done by the Chromium that Playwright already brings as a dev dependency.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokens = fs.readFileSync(path.join(root, 'src/ui/tokens.css'), 'utf8');
const out = path.join(root, 'public/icons');

function dark(token) {
  const match = new RegExp(`--${token}:\\s*light-dark\\([^,]+,\\s*([^)]+)\\)`).exec(tokens);
  if (!match) throw new Error(`Token --${token} not found in tokens.css`);
  return match[1].trim();
}

const color = {
  bg: dark('bg'),
  text: dark('text'),
  accent: dark('accent'),
  accent2: dark('accent-2'),
  accent3: dark('accent-3'),
};

/**
 * `scale` is the share of the canvas the mark occupies: maskable icons keep it inside the 80% safe zone,
 * because launchers crop them to circles and squircles. `radius` rounds the plate of the plain icons.
 */
function svg({ scale, radius }) {
  const size = 64 * scale;
  const offset = (64 - size) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="line" x1="9" y1="53" x2="54" y2="11" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${color.accent}"/>
      <stop offset=".5" stop-color="${color.accent3}"/>
      <stop offset="1" stop-color="${color.accent2}"/>
    </linearGradient>
    <radialGradient id="a" cx="15%" cy="10%" r="70%">
      <stop offset="0" stop-color="${color.accent}" stop-opacity=".30"/>
      <stop offset="1" stop-color="${color.accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="b" cx="90%" cy="95%" r="75%">
      <stop offset="0" stop-color="${color.accent2}" stop-opacity=".42"/>
      <stop offset="1" stop-color="${color.accent2}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="halo">
      <stop offset="0" stop-color="${color.accent}" stop-opacity=".75"/>
      <stop offset=".45" stop-color="${color.accent3}" stop-opacity=".22"/>
      <stop offset="1" stop-color="${color.accent2}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="64" height="64" rx="${radius}" fill="${color.bg}"/>
  <rect width="64" height="64" rx="${radius}" fill="url(#a)"/>
  <rect width="64" height="64" rx="${radius}" fill="url(#b)"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    <path d="M9 53H21V42H32V31H43V20H50" fill="none" stroke="url(#line)" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="54" cy="11" r="12" fill="url(#halo)"/>
    <circle cx="54" cy="11" r="3.600" fill="${color.text}"/>
  </g>
</svg>`;
}

const targets = [
  { file: 'icon-192.png', px: 192, scale: 0.72, radius: 14 },
  { file: 'icon-512.png', px: 512, scale: 0.72, radius: 14 },
  { file: 'maskable-192.png', px: 192, scale: 0.56, radius: 0 },
  { file: 'maskable-512.png', px: 512, scale: 0.56, radius: 0 },
  // iOS rounds the corners itself and does not honour transparency.
  { file: 'apple-touch-icon.png', px: 180, scale: 0.68, radius: 0 },
];

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const target of targets) {
    const page = await browser.newPage({
      viewport: { width: target.px, height: target.px },
      deviceScaleFactor: 1,
    });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:${target.px}px;height:${target.px}px}</style>${svg(target)}`,
    );
    await page.screenshot({ path: path.join(out, target.file), omitBackground: true });
    await page.close();
    console.log(`icons/${target.file}`);
  }
} finally {
  await browser.close();
}
