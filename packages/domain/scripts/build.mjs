#!/usr/bin/env node
/**
 * Builds the package twice: CommonJS for the API (NestJS) and ES modules for the web (Vite).
 * The output goes to a temporary folder and is swapped in at the end, so a consumer that is running while
 * this builds never sees a half-written dist.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
// `build/` is git-ignored, like `dist/`. The folders are per process, so two builds started at the same
// time (two terminals, two parallel commands) do not write into each other's output.
const staging = path.join(root, 'build', `staging-${process.pid}`);
const previous = path.join(root, 'build', `previous-${process.pid}`);
const dist = path.join(root, 'dist');

fs.rmSync(staging, { recursive: true, force: true });
for (const [config, folder] of [
  ['tsconfig.cjs.json', 'cjs'],
  ['tsconfig.esm.json', 'esm'],
]) {
  execFileSync(process.execPath, [tsc, '-p', config, '--outDir', path.join(staging, folder)], {
    cwd: root,
    stdio: 'inherit',
  });
}
// Node reads the nearest package.json to decide the module system of a .js file.
fs.writeFileSync(path.join(staging, 'esm', 'package.json'), '{ "type": "module" }\n');
fs.writeFileSync(path.join(staging, 'cjs', 'package.json'), '{ "type": "commonjs" }\n');

// Swap. A concurrent build may move `dist` between our two renames; trying again settles it.
const RACE_CODES = new Set(['ENOENT', 'ENOTEMPTY', 'EEXIST']);
for (let attempt = 1; ; attempt += 1) {
  try {
    fs.rmSync(previous, { recursive: true, force: true });
    if (fs.existsSync(dist)) fs.renameSync(dist, previous);
    fs.renameSync(staging, dist);
    break;
  } catch (error) {
    if (attempt === 5 || !RACE_CODES.has(error.code)) throw error;
  }
}
fs.rmSync(previous, { recursive: true, force: true });
