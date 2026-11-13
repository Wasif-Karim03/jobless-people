#!/usr/bin/env node
// The rig's stand-in for job-search's scripts/apply/form.mjs: no browser, no Chrome, no ports.
//
//   fake-form.mjs begin <#> [--here]       opens no tab: the job's run.json is begun as the real begin does it
//   fake-form.mjs record <#> '<json>'      one page's questions, recorded as the real record does it
//   fake-form.mjs submit <#>               "presses" the submit control under his Send, then outcome --sent
//   ask gap brief drop outcome grant finish stop note use   the root's own form.mjs (none of them touches a page)
//   page fill press robot replay           refused: the rig has no page
//
// The root is JOB_SEARCH_ROOT (or MORROW_JOBS, else the folder it runs in). Everything it writes goes through
// that root's own modules (lib/store/write.mjs under the lock, touching data/jobs/.changed), never a file by hand.

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.env.JOB_SEARCH_ROOT || process.env.MORROW_JOBS || process.cwd();
process.env.JOB_SEARCH_ROOT = root; // before the root's modules read it
process.env.APPLY_CDP_PORT ||= '1'; // nothing here may reach a real Chrome
const load = (path) => import(pathToFileURL(join(root, path)).href);

const REAL = ['ask', 'gap', 'brief', 'drop', 'outcome', 'grant', 'finish', 'stop', 'note', 'use'];
const NO_PAGE = ['page', 'fill', 'press', 'robot', 'replay'];
const [sub, ref, ...rest] = process.argv.slice(2);

function real(args) {
  const done = spawnSync(process.execPath, [join(root, 'scripts/apply/form.mjs'), ...args], { stdio: 'inherit', env: process.env });
  process.exit(done.status ?? 1);
}

if (NO_PAGE.includes(sub)) {
  console.log(`fake-form: ${sub} needs a page; the rig has none`);
  process.exit(2);
}
if (REAL.includes(sub)) real(process.argv.slice(2));
if (!['begin', 'record', 'submit'].includes(sub) || !/^#?\d+$/.test(String(ref || ''))) {
  console.log('usage: fake-form.mjs begin|record|submit|' + REAL.join('|') + ' <#> ...');
  process.exit(2);
}

const { resolveJob } = await load('lib/apply/jobs.mjs');
const { readRun } = await load('lib/store/job.mjs');
const { writeRun } = await load('lib/apply/kept.mjs');
const { beginAgent, recordPage } = await load('lib/apply/record.mjs');
const { beginMorrow, startsOver } = await load('scripts/apply/form.mjs');
const { addStep, readGrant } = await load('lib/jobs/store.mjs');

const job = resolveJob(ref.replace(/^#/, ''));
const run = readRun(root, job.num) || { key: String(job.num), num: job.num, company: job.company, role: job.role, url: job.url, ats: job.ats, events: [] };
const piece = process.env.MORROW_PIECE || 'prepare';

if (sub === 'begin') {
  const here = rest.includes('--here');
  const back = here || piece !== 'prepare';
  const kept = back && !!run.tabId; // the "tab" the last run left
  if (!kept) {
    run.formOpened = new Date().toISOString();
    if (startsOver(run, piece, here, process.env.MORROW_RUN || null)) beginAgent(run);
  }
  run.tabId = `rig-tab-${job.num}`;
  run.pageUrl ||= job.url;
  run.formAt = new Date().toISOString();
  beginMorrow(run, job, back, piece, { reopened: !kept && back });
  writeRun(run, root);
  const grant = piece === 'send' ? readGrant(job.num, root) : null;
  console.log([
    `#${job.num} ${job.company}, ${job.role} (${job.ats})`,
    `form: ${job.url}`,
    kept ? "The job's tab is as the last run left it." : 'The form is open at its first page.',
    ...(piece === 'send' ? [grant ? `His Send of ${grant.at} stands` : 'No Send stands: do not press the submit control.'] : []),
  ].join('\n'));
} else if (sub === 'record') {
  let list;
  try { list = JSON.parse(rest[0] ?? ''); if (!Array.isArray(list)) throw new Error('not a list'); } catch (e) { console.log(`record must be a JSON list (${e.message})`); process.exit(2); }
  const { n, page, again } = recordPage(run, run.pageUrl || job.url, list);
  addStep(run.morrow ||= {}, { words: `${again ? 'Updated' : 'Filled in'} page ${page} (${n} question${n === 1 ? '' : 's'})`, command: `form.mjs record ${job.num}`, state: 'now' });
  writeRun(run, root);
  console.log(`#${job.num}: page ${page}, ${n} question(s) recorded`);
} else {
  // The press: only under his Send. What the page said goes through the real outcome, which makes the job Applied.
  if (!readGrant(job.num, root)) {
    console.log(`#${job.num}: no Send stands; do not press the submit control`);
    process.exit(2);
  }
  real(['outcome', String(job.num), '--sent', 'Thank you. Your application has been received.']);
}
