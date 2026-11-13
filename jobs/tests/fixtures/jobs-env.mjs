// A small job-search root for the Jobs tests: fourteen jobs written through the store (job.json,
// report.md, a resume), profile and CV files. Offline, fictional.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { paths } from '../../lib/root.mjs';
import { writeAtomic } from '../../lib/store/atomic.mjs';
import { takeNumber } from '../../lib/store/counter.mjs';
import { writeJob } from '../../lib/store/job.mjs';
import { urlKey } from '../../lib/store/memory.mjs';
import { changeStatus, withStore } from '../../lib/store/write.mjs';
import { beginAgent, recordPage, finishAgent, stopAgent } from '../../lib/apply/record.mjs';
import { writeRun } from '../../lib/apply/kept.mjs';

export function report(num, company, { decision = 'Apply', score = 4.0 } = {}) {
  const head = [`# Evaluation: ${company}`, '', '**Date:** 2026-10-01', `**Score:** ${score}/5`, '**Legitimacy:** High Confidence',
    `**URL:** https://boards.greenhouse.io/${company.toLowerCase()}/jobs/${num}`, '**Posted:** 2026-10-02 (3d old)', '**Location:** Denver, CO', '**Work mode:** hybrid'];
  const yaml = ['company: "' + company + '"', `score: ${score}`, 'competition: "Medium"', `final_decision: "${decision}"`, 'hard_stops: []',
    'soft_gaps:', '  - "no dbt"', 'top_strengths:', '  - "SQL"', '  - "Python"', 'advertised_comp: "$95,000 - $120,000"', 'next_action: "Apply today"'];
  return [...head, '', '---', '', '## Machine Summary', '', '```yaml', ...yaml, '```', ''].join('\n');
}

// [num, company, role, score, status, applied date, apply url]
export const ROWS = [
  [1, 'Alpha', 'Data Analyst', 4.5, 'evaluated'],
  [2, 'Beta', 'Engineer', 4.1, 'evaluated', null, 'https://beta.wd1.myworkdayjobs.com/en-US/Careers/job/Denver/Engineer_R1'],
  [3, 'Gamma', 'Dropped One', 4.8, 'evaluated'],
  [4, 'Delta', 'Closed One', 4.9, 'evaluated'],
  [5, 'Eps', 'Allow One', 4.2, 'evaluated'],
  [6, 'Zeta', 'Robot One', 4.2, 'evaluated'],
  [7, 'Eta', 'Ready One', 4.4, 'evaluated'],
  [8, 'Theta', 'Check One', 4.3, 'evaluated'],
  [9, 'Iota', 'Working One', 4.0, 'evaluated'],
  [10, 'Kappa', 'Applied One', 4.0, 'applied', '2026-10-10'],
  [11, 'Lambda', 'Applied Two', 4.0, 'applied', '2026-10-01'],
  [12, 'Mu', 'Applied Three', 4.0, 'applied', '2026-10-01'],
  [13, 'Alpha', 'Data Analyst', 4.0, 'applied', '2026-09-01'],
  [14, 'Nu', 'Low One', 2.5, 'evaluated'],
];

// Writes one job the way `job add` does (number from the counter, report.md, job.json), synchronously.
export function addJob(root, { company, role, score = 4.0, url, applyUrl = null, decision = 'apply', found = '2026-10-01', reportText }) {
  return withStore(root, () => {
    const num = takeNumber(root);
    writeAtomic(join(paths(root).job(num), 'report.md'), reportText ?? report(num, company, { score, decision: decision[0].toUpperCase() + decision.slice(1) }));
    const at = `${found}T12:00:00.000Z`;
    writeJob(root, {
      num, old: null, company, role, via: null, url, key: urlKey(url), applyUrl, found, posted: '2026-10-02',
      score, decision, location: 'Denver, CO', workMode: 'hybrid', status: 'evaluated', applied: null,
      history: [{ at, from: null, to: 'evaluated', by: 'job add' }], closed: null, notes: '',
      files: { report: true, posting: false, resume: false, letter: false },
    });
    return num;
  });
}

// Legacy application-automation fixtures must opt in explicitly: a missing policy is packets-only.
export function legacyApplicationsPolicy(root) {
  mkdirSync(join(root, 'config'), { recursive: true });
  writeFileSync(join(root, 'config', 'workflow-policy.json'), '{"mode":"applications"}\n');
  return root;
}

export function makeRoot() {
  const root = mkdtempSync(join(process.env.JOB_SEARCH_ROOT ? join(process.env.JOB_SEARCH_ROOT, '..') : tmpdir(), 'jobs-'));
  legacyApplicationsPolicy(root);
  for (const [n, co, role, score, status, date, applyUrl] of ROWS) {
    const num = addJob(root, {
      company: co, role, score, applyUrl: applyUrl ?? null, decision: n === 14 ? 'skip' : 'apply',
      url: `https://boards.greenhouse.io/${co.toLowerCase()}/jobs/${n}`,
    });
    if (num !== n) throw new Error(`fixture: #${n} came out as #${num}`);
    if (status === 'applied') withStore(root, () => changeStatus(root, n, 'applied', { now: new Date(`${date}T15:00:00Z`), date, by: 'fixture' }));
  }
  writeFileSync(join(paths(root).job(7), 'resume.pdf'), 'x');
  return root;
}

export const Q = {
  first: { label: 'First name', kind: 'text', required: true, value: 'Ada', source: 'profile' },
  salary: { label: 'Salary expectations', kind: 'text', required: true, value: '95,000 CAD', source: 'learned' },
  why: { label: 'Why us', kind: 'textarea', required: true, value: 'Because the work matters.', source: 'drafted' },
  guess: { label: 'Years of dbt', kind: 'text', required: true, value: '2', source: 'drafted', unsure: true },
};

// A job the v8 agent prepared: its recorded questions, finished into the sheet.
export function prepared(root, num, questions, { stop, at = new Date('2026-10-26T10:00:00Z') } = {}) {
  const run = { key: String(num), num, events: [], resume: num === 7 ? 'data/jobs/7/resume.pdf' : undefined };
  beginAgent(run, at);
  recordPage(run, 'https://boards.greenhouse.io/x/jobs/1', questions);
  if (stop) stopAgent(run, stop[0], stop[1], 'https://beta.wd1.myworkdayjobs.com/x');
  else finishAgent(run, 'https://boards.greenhouse.io/x/jobs/1');
  run.morrow = { v8: true };
  writeRun(run, root);
  return run;
}
