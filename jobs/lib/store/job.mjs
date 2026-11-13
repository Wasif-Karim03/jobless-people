// One job's folder: data/jobs/<n>/job.json (facts, history, hash) and the files the store owns beside
// it. Reads never write. Writes go through bin/job.mjs, under the lock.

import { createHash } from 'crypto';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { paths } from '../root.mjs';
import { writeAtomic } from './atomic.mjs';
import { FIELDS, problems } from './validate.mjs';

// The files the store owns in a job folder. Anything else is reported by `job check`, never deleted.
export const OWNED_FILES = [
  'job.json', 'run.json', 'report.md', 'posting.md', 'resume.pdf', 'resume.tex', 'resume.json',
  'letter.pdf', 'letter.html', 'replies.json', 'grant.json', 'resume.validation.json', 'letter.validation.json',
];

export class StoreError extends Error {
  constructor(code, message, exit = 1) {
    super(message);
    this.code = code;
    this.exit = exit;
  }
}

// Sorted keys at every level, so the hash doesn't depend on the order a writer used.
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

export function hashOf(job) {
  const { hash: _ignored, ...rest } = job;
  return `sha256:${createHash('sha256').update(canonical(rest)).digest('hex')}`;
}

// job.json as written: the fields in their order, two-space JSON, a newline.
export function serialize(job) {
  const ordered = {};
  for (const k of FIELDS) if (k in job) ordered[k] = job[k];
  return JSON.stringify(ordered, null, 2) + '\n';
}

// The job numbers that have a folder with a job.json (a folder without one is a crashed add: invisible).
export function jobNumbers(root, where = 'jobs') {
  const p = paths(root);
  const dir = where === 'archive' ? p.archive : p.jobs;
  let names = [];
  try { names = readdirSync(dir); } catch { return []; }
  return names.filter(n => /^[1-9]\d*$/.test(n) && existsSync(join(dir, n, 'job.json'))).map(Number).sort((a, b) => a - b);
}

// The parsed job, or null. With `verify`, a hand-edited file (hash mismatch) throws.
export function readJob(root, n, { where = 'jobs', verify = false } = {}) {
  const p = paths(root);
  const file = join(where === 'archive' ? p.archived(n) : p.job(n), 'job.json');
  let raw;
  try { raw = readFileSync(file, 'utf8'); } catch { return null; }
  let job;
  try { job = JSON.parse(raw); } catch { throw new StoreError('unreadable', `data/jobs/${n}/job.json is not valid JSON: fix it by hand or remove the folder`); }
  if (verify && job.hash !== hashOf(job)) {
    throw new StoreError('hand-edited', `data/jobs/${n}/job.json was edited by hand (its hash doesn't match): writes to #${n} are refused until it is put back`);
  }
  return job;
}

export const handEdited = (job) => job.hash !== hashOf(job);

// Validates, hashes and writes job.json atomically. Returns the bytes written.
export function writeJob(root, job, { dryRun = false } = {}) {
  const { hash: _old, ...rest } = job;
  const found = problems(rest);
  if (found.length) throw new StoreError('invalid', `not written: ${found.join('; ')}`);
  const out = { ...rest, hash: hashOf(rest) };
  const bytes = serialize(out);
  if (!dryRun) writeAtomic(join(paths(root).job(job.num), 'job.json'), bytes);
  return { job: out, bytes };
}

export function readRun(root, n) {
  try { return JSON.parse(readFileSync(join(paths(root).job(n), 'run.json'), 'utf8')); } catch { return null; }
}

// RFC 7386 merge patch: null removes a key, objects merge, everything else replaces.
export function mergePatch(target, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out = target && typeof target === 'object' && !Array.isArray(target) ? { ...target } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = mergePatch(out[k], v);
  }
  return out;
}
