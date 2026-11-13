// When a job leaves on its own (decision A6): applied jobs 45 days after the applied date, unless Duet's
// board has them open, move whole to data/archive/<n>/; evaluated jobs 20 days after they were found,
// and discarded jobs at the next pass, are deleted. Each leaves a memory line. A job in work, with a
// send grant, or with a submit pending is never touched.

import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { localDay, paths } from '../root.mjs';
import { isOpen, readBoard } from './archive-board.mjs';
import { renameWithRetry } from './atomic.mjs';
import { jobNumbers, readJob, readRun } from './job.mjs';
import { appendMemory, memoryLine } from './memory.mjs';

export const APPLIED_DAYS = 45;
export const FOUND_DAYS = 20;

const daysBefore = (now, days) => localDay(now.getTime() - days * 86400000);

// What the pass would do, job by job. Read-only.
export function leavePlan(root, { now, work = new Set(), board = readBoard(paths(root).duet) } = {}) {
  const appliedCutoff = daysBefore(now, APPLIED_DAYS);
  const foundCutoff = daysBefore(now, FOUND_DAYS);
  const plan = [];
  for (const n of jobNumbers(root)) {
    const job = readJob(root, n);
    if (!job) continue;
    const kept = (why) => plan.push({ num: n, action: 'kept', why });
    if (work.has(n)) { kept('in work'); continue; }
    if (existsSync(join(paths(root).job(n), 'grant.json'))) { kept('send grant'); continue; }
    if (readRun(root, n)?.pendingSubmit) { kept('submit pending'); continue; }
    if (job.status === 'discarded') plan.push({ num: n, action: 'deleted', outcome: 'discarded' });
    else if (job.status === 'evaluated' && job.found < foundCutoff) plan.push({ num: n, action: 'deleted', outcome: 'stale' });
    else if (job.status === 'applied' && job.applied.date < appliedCutoff) {
      const stage = board.get(n);
      if (stage && isOpen(stage)) kept(`open on Duet's board: ${stage}`);
      else plan.push({ num: n, action: 'archived', outcome: 'applied' });
    }
  }
  return plan;
}

// Carries the plan out. Call under the lock.
export function leave(root, { now, work, board, dryRun = false } = {}) {
  const plan = leavePlan(root, { now, work, board });
  if (dryRun) return plan;
  const p = paths(root);
  for (const step of plan) {
    if (step.action === 'kept') continue;
    const job = readJob(root, step.num);
    appendMemory(root, memoryLine(job, step.outcome, localDay(now)));
    if (step.action === 'archived') {
      mkdirSync(p.archive, { recursive: true });
      renameWithRetry(p.job(step.num), p.archived(step.num));
    } else {
      rmSync(p.job(step.num), { recursive: true, force: true });
    }
  }
  return plan;
}
