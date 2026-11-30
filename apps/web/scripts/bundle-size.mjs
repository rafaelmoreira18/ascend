#!/usr/bin/env node
/**
 * Reports the gzip size of the initial JavaScript of a build against the 200 KB budget
 * (docs/02-architecture.md): the entry script plus everything index.html preloads with it.
 * Lazy route chunks are listed separately. Exits with 1 when the budget is exceeded.
 *
 *   node scripts/bundle-size.mjs [outDir=dist]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const BUDGET_KB = 200;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, process.argv[2] ?? 'dist');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const gzip = (file) => zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

const initial = new Set();
for (const match of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+\.js)"/g))
  initial.add(match[1].replace(/^\//, ''));

// Static imports of the entry are part of the initial load even when index.html does not preload them.
const queue = [...initial];
while (queue.length) {
  const file = queue.pop();
  const source = fs.readFileSync(path.join(dist, file), 'utf8');
  for (const match of source.matchAll(/(?:import|from)\s*"(\.\/[^"]+\.js)"/g)) {
    const dependency = path.posix.join(path.posix.dirname(file), match[1]);
    if (!initial.has(dependency)) {
      initial.add(dependency);
      queue.push(dependency);
    }
  }
}

const assets = fs
  .readdirSync(path.join(dist, 'assets'))
  .filter((file) => file.endsWith('.js'))
  .map((file) => `assets/${file}`);
const rows = assets
  .map((file) => ({ file, gzip: gzip(path.join(dist, file)), initial: initial.has(file) }))
  .sort((a, b) => b.gzip - a.gzip);
const total = rows.filter((row) => row.initial).reduce((sum, row) => sum + row.gzip, 0);
const css = fs
  .readdirSync(path.join(dist, 'assets'))
  .filter((file) => file.endsWith('.css'))
  .reduce((sum, file) => sum + gzip(path.join(dist, 'assets', file)), 0);

console.log('Initial JS (gzip)');
for (const row of rows.filter((item) => item.initial))
  console.log(`  ${kb(row.gzip).padStart(9)}  ${row.file}`);
console.log(
  `  ${kb(total).padStart(9)}  total, budget ${BUDGET_KB} KB (${((total / 1024 / BUDGET_KB) * 100).toFixed(0)}%)`,
);
console.log('Lazy chunks (gzip)');
for (const row of rows.filter((item) => !item.initial))
  console.log(`  ${kb(row.gzip).padStart(9)}  ${row.file}`);
console.log(`CSS (gzip): ${kb(css)}`);

if (total / 1024 > BUDGET_KB) {
  console.error(`Initial JS is over the ${BUDGET_KB} KB budget.`);
  process.exit(1);
}
