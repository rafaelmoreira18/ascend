import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKENS = path.join('ui', 'tokens.css');

/** A hex color (#rgb, #rgba, #rrggbb, #rrggbbaa) or a color function written with literal channels. */
const LITERAL_COLOR =
  /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*[\d.]/gi;

function sourceFiles(): string[] {
  return fs
    .readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file) && file !== TOKENS);
}

describe('design tokens', () => {
  it('no literal colors outside tokens.css', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const lines = fs.readFileSync(path.join(src, file), 'utf8').split('\n');
      lines.forEach((line, index) => {
        const found = line.match(LITERAL_COLOR);
        if (found) offenders.push(`${file}:${index + 1} ${found.join(', ')}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the detector does catch literal colors', () => {
    for (const sample of [
      'color: #fff;',
      "fill='#5eead4'",
      'rgba(0, 0, 0, 0.5)',
      'hsl(210 40% 50%)',
      'oklch(0.7 0.1 200)',
    ]) {
      expect(sample.match(LITERAL_COLOR), sample).not.toBeNull();
    }
    for (const sample of [
      'href="#i-check"',
      'url(#aurora)',
      'color-mix(in oklab, var(--accent) 30%, transparent)',
      "to: '#main'",
    ]) {
      expect(sample.match(LITERAL_COLOR), sample).toBeNull();
    }
  });

  it('defines every token of the UI guide for both themes', () => {
    const css = fs.readFileSync(path.join(src, TOKENS), 'utf8');
    const required = [
      'bg',
      'bg-raised',
      'glass',
      'glass-border',
      'text',
      'text-dim',
      'text-faint',
      'accent',
      'accent-2',
      'accent-3',
      'xp',
      'danger',
      'success',
    ];
    const areas = [
      'teal',
      'sky',
      'violet',
      'amber',
      'rose',
      'lime',
      'orange',
      'cyan',
      'fuchsia',
      'emerald',
      'indigo',
    ].map((hue) => `area-${hue}`);
    for (const token of [...required, ...areas]) {
      expect(css, token).toMatch(new RegExp(`--${token}:\\s*light-dark\\(`));
    }
  });
});
