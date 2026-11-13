// data/jobs/.changed: touched by every write, so the companion watches one file instead of every folder.

import { readFileSync, statSync } from 'fs';
import { paths } from '../root.mjs';
import { writeAtomic } from './atomic.mjs';

export function touch(root, now = new Date()) {
  writeAtomic(paths(root).changed, `${now.toISOString()}\n`);
}

export function stampTime(root) {
  try { return statSync(paths(root).changed).mtimeMs; } catch { return null; }
}

// The Jobs epoch the phone and the companion compare: a new one means every number-keyed thing resets.
export function readEpoch(root) {
  try { return Number(readFileSync(paths(root).epoch, 'utf8').trim()) || 1; } catch { return 1; }
}

export function bumpEpoch(root) {
  const next = readEpoch(root) + 1;
  writeAtomic(paths(root).epoch, `${next}\n`);
  return next;
}
