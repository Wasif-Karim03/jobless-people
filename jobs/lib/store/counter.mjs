// Job numbers: plain, from 1, handed out once from data/jobs/.counter under the lock. Never from folder
// names, so removing the newest folder can't give its number out again.

import { readFileSync } from 'fs';
import { paths } from '../root.mjs';
import { writeAtomic } from './atomic.mjs';
import { jobNumbers } from './job.mjs';

// The raw counter file value, or null when it is absent or unreadable.
export function readCounter(root) {
  try {
    const n = Number(readFileSync(paths(root).counter, 'utf8').trim());
    if (Number.isInteger(n) && n >= 1) return n;
  } catch { /* no counter yet */ }
  return null;
}

// The next number the counter will give: never below one past every folder, so a counter restored
// from an older backup can't hand out (and overwrite) a number that already has a job (a fresh store gives 1).
export function peekCounter(root) {
  const floor = Math.max(0, ...jobNumbers(root), ...jobNumbers(root, 'archive')) + 1;
  return Math.max(readCounter(root) ?? 0, floor);
}

// Call under the lock only.
export function takeNumber(root, { dryRun = false } = {}) {
  const n = peekCounter(root);
  if (!dryRun) writeAtomic(paths(root).counter, `${n + 1}\n`);
  return n;
}
