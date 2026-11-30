#!/usr/bin/env node
/**
 * Runs a heavy command (install, build, test run, dev server) under a machine-wide gate, so several
 * terminals or parallel commands in this repository never exhaust memory or corrupt node_modules.
 *
 *   node scripts/heavy.mjs -- npm run test -w @ascend/web            shared: up to HEAVY_SLOTS at once
 *   node scripts/heavy.mjs --exclusive -- npm install -w @ascend/api x   exclusive: runs alone
 *   node scripts/heavy.mjs --exclusive --timeout=20 -- npm run e2e:api
 *   node scripts/heavy.mjs --status
 *
 * - Shared commands take one of HEAVY_SLOTS slots (default 3) and only start while the system has at least
 *   HEAVY_MIN_FREE_PCT (default 20) percent of memory free, so total use stays under about 80%.
 * - Exclusive commands (anything that writes node_modules, and the API e2e, which shares one test database)
 *   wait for every slot to be free and block new ones while they run.
 * - A slot is a directory created with mkdir (atomic). A slot whose process is gone, or older than its own
 *   timeout, is taken over. On timeout the whole process group is killed, including forgotten servers.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lockRoot = path.join(root, '.heavy-lock');
const slots = Math.max(1, Number(process.env.HEAVY_SLOTS ?? 3));
const minFreePct = Number(process.env.HEAVY_MIN_FREE_PCT ?? 20);

const argv = process.argv.slice(2);
const sep = argv.indexOf('--');
const flags = sep === -1 ? argv : argv.slice(0, sep);
const command = sep === -1 ? [] : argv.slice(sep + 1);
const timeoutMin = Number((flags.find((f) => f.startsWith('--timeout=')) ?? '--timeout=15').split('=')[1]);
const exclusive = flags.includes('--exclusive') || /^npm (install|i|ci|uninstall|update)\b/.test(command.join(' '));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const slotDir = (name) => path.join(lockRoot, name);

function readInfo(name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(slotDir(name), 'info.json'), 'utf8'));
  } catch {
    return null;
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Holders still alive; stale slot directories are removed on the way. */
function holders() {
  let names = [];
  try {
    names = fs.readdirSync(lockRoot);
  } catch {
    return [];
  }
  const live = [];
  for (const name of names) {
    const info = readInfo(name);
    let stale;
    if (!info) {
      try {
        stale = Date.now() - fs.statSync(slotDir(name)).mtimeMs > 10_000; // abandoned mid-creation
      } catch {
        stale = false;
      }
    } else {
      stale = !alive(info.pid) || Date.now() - info.startedAt > info.timeoutMin * 60_000 + 30_000;
    }
    if (stale) fs.rmSync(slotDir(name), { recursive: true, force: true });
    else live.push({ name, ...(info ?? {}) });
  }
  return live;
}

/** Free memory as the OS reports it under pressure accounting (macOS); null where unavailable. */
function freePct() {
  try {
    const out = execFileSync('memory_pressure', { encoding: 'utf8', timeout: 5000 });
    const match = out.match(/free percentage:\s*(\d+)%/);
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
}

function claim(name) {
  try {
    fs.mkdirSync(lockRoot, { recursive: true });
    fs.mkdirSync(slotDir(name));
    fs.writeFileSync(
      path.join(slotDir(name), 'info.json'),
      JSON.stringify({ pid: process.pid, startedAt: Date.now(), timeoutMin, exclusive, command: command.join(' ') }),
    );
    return true;
  } catch {
    return false;
  }
}

if (flags.includes('--status')) {
  const live = holders();
  for (const h of live) console.log(`[heavy] ${h.name}: ${h.command} (pid ${h.pid})`);
  console.log(`[heavy] ${live.length} running, ${slots} shared slots, memory free ${freePct() ?? '?'}%`);
  process.exit(0);
}

if (command.length === 0) {
  console.error('usage: node scripts/heavy.mjs [--exclusive] [--timeout=MIN] -- <command>');
  process.exit(2);
}

let held = null;

async function acquire() {
  let waited = 0;
  let memoryWaited = 0;
  for (;;) {
    const live = holders();
    const exclusiveHeld = live.some((h) => h.name === 'exclusive');
    if (exclusive) {
      // Claim first so no new shared command starts, then wait for the running ones to finish.
      if (!exclusiveHeld && claim('exclusive')) {
        held = 'exclusive';
        while (holders().some((h) => h.name !== 'exclusive')) await sleep(1500);
        return;
      }
    } else if (!exclusiveHeld && live.length < slots) {
      const free = freePct();
      // Memory below the floor: wait, but not forever (a stuck reading must not deadlock the work).
      if (free === null || free >= minFreePct || live.length === 0 || memoryWaited > 5 * 60_000) {
        for (let i = 1; i <= slots; i += 1) {
          if (claim(`slot-${i}`)) {
            // An exclusive command may have arrived between the check and the claim: step back.
            if (holders().some((h) => h.name === 'exclusive')) {
              fs.rmSync(slotDir(`slot-${i}`), { recursive: true, force: true });
              break;
            }
            held = `slot-${i}`;
            return;
          }
        }
      } else {
        memoryWaited += 1500;
      }
    }
    if (waited % 30_000 === 0) {
      console.error(`[heavy] waiting (${live.length} running${exclusiveHeld ? ', exclusive command in progress' : ''})`);
    }
    await sleep(1500);
    waited += 1500;
  }
}

function release() {
  if (held && readInfo(held)?.pid === process.pid) fs.rmSync(slotDir(held), { recursive: true, force: true });
}

await acquire();
console.error(`[heavy] ${held}: ${command.join(' ')}`);

const child = spawn(command[0], command.slice(1), { cwd: process.cwd(), stdio: 'inherit', detached: true });

const killGroup = (signal) => {
  try {
    process.kill(-child.pid, signal);
  } catch {
    /* already gone */
  }
};

const timer = setTimeout(() => {
  console.error(`[heavy] timeout after ${timeoutMin} min, killing the process group`);
  killGroup('SIGKILL');
}, timeoutMin * 60_000);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    killGroup(signal);
    release();
    process.exit(130);
  });
}

child.on('exit', (code, signal) => {
  clearTimeout(timer);
  // A finished command may leave children (a dev server, a watcher): the group goes with it.
  killGroup('SIGTERM');
  release();
  process.exit(code ?? (signal ? 1 : 0));
});
