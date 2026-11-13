// Answers kept with a job: data/jobs/<num>/run.json under `answers`, by normalized question.
// The brief gives them to the agent (brief.mjs). Pure apart from writeRun and learn.

import { existsSync } from 'fs';
import { join } from 'path';
import { paths, rootOf } from '../root.mjs';
import { readRun } from '../store/job.mjs';
import { withStore, writeRunFile } from '../store/write.mjs';
import { learn, normQuestion } from './answers.mjs';

export function keepAnswer(run, label, value, { source = 'you', every = false, root } = {}) {
  run.answers ||= {};
  const key = normQuestion(label);
  const entry = { label, value, source, confirmed: source === 'you', at: new Date().toISOString() };
  if (source === 'rewritten') {
    // The review rewrites only the candidate's own words, and keeps them as `yours` through any rewrite.
    const old = run.answers[key];
    const yours = old?.source === 'you' ? old.value : old?.source === 'rewritten' ? old.yours : undefined;
    if (yours == null) throw new Error("nothing of the candidate's to rewrite");
    entry.yours = yours;
  }
  run.answers[key] = entry;
  if (every) learn(label, value, 'user', root);
  return run;
}

// The answer kept for a question: under its label, else under a near one. The agent words an ask
// itself and a page cuts a long label short, so one question comes back in other words (#828).
// Near: of the shorter label's five or more words, four in five are in the other; a tie between two
// different answers is no answer.
export function keptFor(answers, label) {
  if (!answers) return undefined;
  const exact = answers[normQuestion(label)];
  if (exact) return exact;
  let best, top = 0, tie = false;
  for (const a of Object.values(answers)) {
    if (/\b(not|never|without)\b/i.test(label) !== /\b(not|never|without)\b/i.test(a.label)) continue;
    const share = nearness(label, a.label);
    if (share < 0.8 || share < top) continue;
    if (share > top) [best, top, tie] = [a, share, false];
    else if (String(a.value) !== String(best.value)) tie = true;
  }
  return tie ? undefined : best;
}

// A near-label answer kept again under this label too, as it was, so the sheet finds it there.
export function adoptKept(run, label) {
  const kept = keptFor(run.answers, label);
  const key = normQuestion(label);
  if (kept && !run.answers[key]) run.answers[key] = { ...kept, label };
  return kept;
}

// Two labels for one question: the same words, one inside the other as whole words ("on" is not inside "Confirm
// your email": drop took that row for a box named "on", October 31), or near as above. A label under three
// words is inside nothing: Workday's end date "To" took every question with "to" in it (November 1).
export function sameQuestion(a, b) {
  const [x, y] = [normQuestion(a), normQuestion(b)];
  const inside = (big, small) => small.split(' ').length >= 3 && ` ${big} `.includes(` ${small} `);
  return !!x && !!y && (x === y || inside(x, y) || inside(y, x) || nearness(a, b) >= 0.8);
}

// The share of the shorter label's words in the other; 0 under five words.
function nearness(a, b) {
  const [one, two] = [wordsOf(a), wordsOf(b)];
  const [few, many] = one.size <= two.size ? [one, two] : [two, one];
  return few.size < 5 ? 0 : [...few].filter(w => many.has(w)).length / few.size;
}

const COMMON = new Set(['the', 'and', 'for', 'are', 'you', 'your', 'have', 'has', 'had', 'any', 'with', 'this', 'that', 'from', 'was', 'were', 'will', 'been', 'while', 'such', 'our', 'can', 'who', 'what', 'which', 'its', 'not', 'did', 'does']);
const wordsOf = (label) => new Set((normQuestion(label).match(/[a-z0-9]+/g) || []).filter(w => w.length > 2 && !COMMON.has(w)));

// The review's judgement on a candidate's own answer: it could hurt. Rides on the kept entry,
// its `at` untouched; any later keep builds a fresh entry and so clears it.
export function flagAnswer(run, label, { what, why, suggestion } = {}) {
  const kept = run.answers?.[normQuestion(label)];
  if (kept?.source !== 'you') throw new Error("only the candidate's own answers are flagged");
  if (![what, why, suggestion].every(v => typeof v === 'string' && v.trim())) throw new Error('a flag needs what, why and a suggestion');
  kept.flag = { what, why, suggestion, at: new Date().toISOString() };
  return run;
}

export function overridesFrom(run) {
  return Object.fromEntries(Object.entries(run.answers || {}).map(([k, a]) => [k, a.value]));
}

// Write a job's run.json through the store (the lock, temp-then-rename). A keep that landed since the
// run was loaded is not lost: per question the newer entry (by `at`) wins, and the run in memory takes it too.
export function writeRun(run, root = rootOf()) {
  withStore(root, () => {
    const disk = readRun(root, run.num)?.answers || {};
    for (const [k, a] of Object.entries(disk)) {
      if (!run.answers?.[k] || String(a.at) > String(run.answers[k].at)) (run.answers ||= {})[k] = a;
    }
    if (!existsSync(join(paths(root).job(run.num), 'job.json'))) throw new Error(`no job #${run.num} in data/jobs/`);
    writeRunFile(root, run.num, run);
  });
}
