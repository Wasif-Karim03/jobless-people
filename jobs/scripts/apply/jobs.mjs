#!/usr/bin/env node
// Jobs for Morrow (docs/companion-contract.md; relay-protocol.md §5, v9, in the app repo): the list, the
// sheets, Your answers and the changes the companion and the agents make to a job's data, all through
// the store. Zero tokens, no browser. Morrow's companion runs this; modes/morrow.md names the commands
// an agent may use.
//
//   node scripts/apply/jobs.mjs list [--work <file>]       the `jobs` message body: { at, epoch, jobs, rule?, error? }
//   node scripts/apply/jobs.mjs sheet <#,#,...>             the sheets, as a JSON list
//   node scripts/apply/jobs.mjs answers [--id <ask id>]     the `answers` message
//   node scripts/apply/jobs.mjs do <kind> '<json>'          one act's data change; prints { ok, why?, ... }
//        kinds: prepare drop put-back confirm send undo send-back allow deny did retry fix-them answer
//               find-people found-person find-done agent-ask looks-sent fix fixed sent-by-hand answered
//   node scripts/apply/jobs.mjs fix <#> "<label>" "<new answer>"           Fix: change one answer
//   node scripts/apply/jobs.mjs fixed <#>                                  Fix: the notes are dealt with
//   node scripts/apply/jobs.mjs found <#> --name .. [--title ..] [--kind ..] [--degree ..] [--linkedin ..] [--email ..] [--note ..] [--checked]
//   node scripts/apply/jobs.mjs find-done <#> <people there were before>   Find people: done
//   node scripts/apply/jobs.mjs tidy-read | tidy-apply '<json>'            Tidy: Your answers, and the merges
//   node scripts/apply/jobs.mjs due | stamp <closed|tidy|leave>            what is due today / this week
//
// Env: JOB_SEARCH_ROOT (the root). Exits 1 with one line on stderr when it can't read.

import { ROOT, resolveJob } from '../../lib/apply/jobs.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { buildJobs } from '../../lib/jobs/list.mjs';
import { sheetV8 } from '../../lib/jobs/sheet.mjs';
import { answersMessage, applyTidy, loadStore, tidyDue } from '../../lib/jobs/your-answers.mjs';
import { doAct } from '../../lib/jobs/acts.mjs';
import { readJob, morrowDir, readJson, writeJson } from '../../lib/jobs/store.mjs';
import { checkDue } from '../../lib/jobs/closed.mjs';
import { withStore } from '../../lib/store/write.mjs';
import { join } from 'path';

export const SUBS = ['list', 'sheet', 'answers', 'do', 'fix', 'fixed', 'found', 'find-done', 'tidy-read', 'tidy-apply', 'due', 'stamp'];
export const DAILIES = ['closed', 'tidy', 'leave'];
const flagValue = (args, name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const out = (v) => process.stdout.write(JSON.stringify(v) + '\n');
const num = (s) => { const n = Number(String(s ?? '').replace(/^#/, '')); if (!Number.isInteger(n)) throw new Error(`not a job number: ${s}`); return n; };
const dailyFile = (root) => join(morrowDir(root), 'daily.json');

export function listMessage({ root = ROOT, workFile } = {}) {
  let work = {};
  if (workFile) work = readJson(workFile, {}) || {};
  try { return buildJobs({ root, work }); } catch (e) { return { at: new Date().toISOString(), jobs: [], error: String(e.message || e).split('\n')[0] }; }
}

export function sheetsFor(nums, { root = ROOT } = {}) {
  const list = buildJobs({ root }).jobs;
  return nums.map((n) => {
    const job = resolveJob(String(n), { root });
    const listed = list.find(j => j.num === n);
    return sheetV8(readJob(n, root), job, { root, sentAt: listed?.sentAt, company: listed?.company || job.company });
  });
}

// A daily part ran. A tidy also marks Your answers tidied, which is what `due` reads,
// so a tidy that merged nothing isn't due again for a week.
export function stampDaily(name, { root = ROOT, now = new Date().toISOString() } = {}) {
  if (!DAILIES.includes(name)) throw new Error(`stamp ${DAILIES.join('|')}`);
  // Under the store's lock: the closed check, the leave pass and a tidy can end at the same moment.
  withStore(root, () => {
    const d = readJson(dailyFile(root), {});
    d[name] = now;
    writeJson(dailyFile(root), d);
    if (name === 'tidy') applyTidy([], { root, now });
    return { wrote: false };
  });
}

// The leave pass (bin/job.mjs leave) once a day, like the closed check.
export function dueNow({ root = ROOT, now = Date.now() } = {}) {
  const d = readJson(dailyFile(root), {});
  const leave = !d.leave || now - Date.parse(d.leave) >= 20 * 3600 * 1000;
  return { closed: checkDue(root, now), tidy: tidyDue(root, now), leave };
}

function main(argv) {
  const [sub, ...args] = argv;
  switch (sub) {
    case 'list': return out(listMessage({ workFile: flagValue(args, 'work') }));
    case 'sheet': return out(sheetsFor(String(args[0] || '').split(',').filter(Boolean).map(num)));
    case 'answers': return out(answersMessage({ id: flagValue(args, 'id') }));
    // Only `do` carries the companion's key (MORROW_ACT_KEY): the owner acts need it.
    case 'do': return out(doAct(args[0], JSON.parse(args[1] || '{}'), { key: process.env.MORROW_ACT_KEY || '' }));
    case 'fix': return out(doAct('fix', { nums: [num(args[0])], label: args[1], value: args[2] }));
    case 'fixed': return out(doAct('fixed', { nums: [num(args[0])] }));
    case 'found': return out(doAct('found-person', { nums: [num(args[0])], person: { ...Object.fromEntries(['name', 'title', 'kind', 'degree', 'linkedin', 'email', 'note'].map(k => [k, flagValue(args, k)]).filter(([, v]) => v)), ...(args.includes('--checked') ? { checked: true } : {}) } }));
    case 'find-done': return out(doAct('find-done', { nums: [num(args[0])], before: Number(args[1]) || 0 }));
    case 'tidy-read': return out(loadStore().items.map(({ id, name, value, rule, group }) => ({ id, name, value, rule, group })));
    case 'tidy-apply': {
      // The merge itself is Your answers' (it keeps what he undid); a bad list is a no-op.
      return out({ ok: true, merged: applyTidy(JSON.parse(args[0] || '[]')) });
    }
    case 'due': return out(dueNow());
    case 'stamp': {
      stampDaily(args[0]);
      return out({ ok: true });
    }
    default:
      console.error(`usage: jobs.mjs ${SUBS.join('|')}`);
      process.exit(2);
  }
}

if (isMainModule(import.meta.url)) {
  try { await main(process.argv.slice(2)); } catch (e) { console.error(`jobs: ${String(e.message || e).split('\n')[0]}`); process.exit(1); }
}
