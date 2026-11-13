// Every write to the store, for bin/job.mjs and for the code that calls the store directly (the apply
// scripts, the acts): take the lock, read, change, validate, write temp-then-rename, touch the stamp.
// Synchronous, so the apply code's read-change-write stays one call.

import { existsSync, rmSync } from 'fs';
import { join } from 'path';
import { localDay, paths } from '../root.mjs';
import { writeAtomic } from './atomic.mjs';
import { LockTimeoutError, withLockSync } from './lock.mjs';
import { StoreError, readJob, readRun, writeJob } from './job.mjs';
import { touch } from './stamp.mjs';
import { STATES, isDate } from './validate.mjs';

export const missing = (n) => new StoreError('not-found', `no job #${n} in data/jobs/`, 2);

// Runs fn under the store lock, then touches the stamp unless fn says it wrote nothing ({wrote: false}).
// Re-entrant within this process: a write inside a write (an act that adds a person and updates the
// run) runs under the lock already held instead of waiting on itself.
const held = new Set();
export function withStore(root, fn, { dryRun = false } = {}) {
  if (dryRun) return fn();
  const lockPath = paths(root).lock;
  if (held.has(lockPath)) return fn();
  try {
    return withLockSync(lockPath, () => {
      held.add(lockPath);
      try {
        const out = fn();
        if (out?.wrote !== false) touch(root);
        return out;
      } finally {
        held.delete(lockPath);
      }
    });
  } catch (e) {
    if (e instanceof LockTimeoutError) throw new StoreError('lock-timeout', 'the store is busy: another write held the lock too long', 4);
    throw e;
  }
}

// A change to an existing job.json, inside withStore: read it (refusing a hand-edited one), change a
// copy, write it back. A change that returns null writes nothing.
export function changeJob(root, n, change, { dryRun = false } = {}) {
  const job = readJob(root, n, { verify: true });
  if (!job) throw missing(n);
  const next = change(structuredClone(job));
  if (!next) return { job, changed: false, wrote: false };
  const { job: written } = writeJob(root, next, { dryRun });
  return { job: written, changed: true, wrote: !dryRun };
}

// The job's run.json, read, changed and written back under the lock: the one writer of run.json.
// change(run) edits the object in place; what it returns is handed on.
export function updateRun(root, n, change, { fresh = () => ({ key: String(n), num: Number(n), events: [] }) } = {}) {
  return withStore(root, () => {
    if (!existsSync(join(paths(root).job(n), 'job.json'))) throw missing(n);
    const run = readRun(root, n) || fresh();
    const value = change(run);
    writeRunFile(root, n, run);
    return { value };
  }).value;
}

// Writes a whole run.json (under the lock already held by the caller).
export function writeRunFile(root, n, run) {
  writeAtomic(join(paths(root).job(n), 'run.json'), JSON.stringify(run, null, 2) + '\n');
}

// grant.json: his Send for this job. Written and removed under the lock.
export function writeGrantFile(root, n, grant) {
  withStore(root, () => {
    if (!existsSync(join(paths(root).job(n), 'job.json'))) throw missing(n);
    writeAtomic(join(paths(root).job(n), 'grant.json'), JSON.stringify(grant, null, 2) + '\n');
  });
}

export function removeGrantFile(root, n) {
  const file = join(paths(root).job(n), 'grant.json');
  if (!existsSync(file)) return false;
  withStore(root, () => rmSync(file, { force: true }));
  return true;
}

const appendNote = (notes, text) => (notes ? `${notes}; ${text}` : text);

// A status change, inside withStore: history grows by one, applied gets its date. The same status
// again writes nothing.
export function changeStatus(root, n, to, { now = new Date(), by = 'job status', date = null, note = null, dryRun = false } = {}) {
  if (!STATES.includes(to)) throw new StoreError('invalid', `not written: status must be one of ${STATES.join(', ')}`);
  if (date && !isDate(date)) throw new StoreError('invalid', 'not written: --date must be YYYY-MM-DD');
  return changeJob(root, n, (job) => {
    if (job.status === to) return null;
    job.history.push({ at: now.toISOString(), from: job.status, to, by, ...(note ? { note } : {}) });
    if (to === 'applied') job.applied = { date: date || localDay(now), source: by };
    if (note) job.notes = appendNote(job.notes, note);
    job.status = to;
    return job;
  }, { dryRun });
}

// The same, taking the lock: for the apply code (form.mjs outcome, the sent-by-hand act).
export const setStatus = (root, n, to, opts = {}) => withStore(root, () => changeStatus(root, n, to, opts));
