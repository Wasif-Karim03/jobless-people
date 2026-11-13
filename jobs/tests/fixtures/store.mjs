// A fictional store, written through the command (no real people or companies):
//   #1 Acme, evaluated, report and posting
//   #2 Beta, evaluated and prepared: run.json with an open ask, resume and letter
//   #3 Gamma, applied, with its submit
//   #4 Delta, applied in August: archived by the leave pass
//   people.tsv: Ada Example (found for #1 and #3), Bo Sample (with email), Cy Placeholder
//   memory.jsonl: three jobs dropped at scan time

import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { job } from '../../bin/job.mjs';
import { updateRun } from '../../lib/store/write.mjs';

export const NOW = new Date('2026-11-02T15:00:00Z');

export function emptyRoot() {
  return join(mkdtempSync(join(process.env.JOB_SEARCH_ROOT ? join(process.env.JOB_SEARCH_ROOT, '..') : tmpdir(), 'store-')), 'root');
}

// Runs the command in-process against root; throws on a non-zero exit.
export async function cmd(root, argv, { now = NOW, input } = {}) {
  const out = await job(argv, { root, now, input });
  if (out.code !== 0) throw new Error(`job ${argv.join(' ')}: exit ${out.code}: ${out.stderr}`);
  return out;
}

export async function makeStore({ now = NOW } = {}) {
  const root = emptyRoot();
  const files = join(root, '..', 'files');
  mkdirSync(files, { recursive: true });
  const put = (name, text) => { const p = join(files, name); writeFileSync(p, text); return p; };
  const report = (company, role, score, decision = 'Apply') => put(`report-${company}.md`,
    `# Evaluation: ${company}\n\n## Machine Summary\n\n\`\`\`yaml\ncompany: "${company}"\nrole: "${role}"\nscore: ${score}\nfinal_decision: "${decision}"\n\`\`\`\n`);
  const at = (day) => new Date(`${day}T15:00:00Z`);

  await cmd(root, ['add', '--url', 'https://acme.example/jobs/1', '--company', 'Acme', '--role', 'Data Analyst', '--score', '3.8', '--decision', 'apply', '--report', report('Acme', 'Data Analyst', 3.8), '--found', '2026-10-30'], { now: at('2026-10-30') });
  await cmd(root, ['file', '1', 'posting', put('posting.md', '# Acme: Data Analyst\n\nBuild dashboards.\n')], { now });

  await cmd(root, ['add', '--url', 'https://boards.example/beta/jobs/2', '--company', 'Beta', '--role', 'Analyst', '--score', '4.1', '--report', report('Beta', 'Analyst', 4.1), '--found', '2026-10-31'], { now: at('2026-10-31') });
  await cmd(root, ['run', '2', JSON.stringify({ pageUrl: 'https://beta.example/apply/2', morrow: { ask: { id: 'q1', words: 'Which start date?' } } })], { now });
  await cmd(root, ['file', '2', 'resume', put('resume.pdf', '%PDF-fake-resume')], { now });
  await cmd(root, ['file', '2', 'letter', put('letter.pdf', '%PDF-fake-letter')], { now });

  await cmd(root, ['add', '--url', 'https://gamma.example/careers/3', '--company', 'Gamma', '--role', 'Data Engineer', '--score', '3.6', '--report', report('Gamma', 'Data Engineer', 3.6), '--found', '2026-10-20'], { now: at('2026-10-20') });
  // submitted is form.mjs's to write (job run refuses it): through the store, as form.mjs does.
  updateRun(root, 3, (run) => { run.submitted = { at: '2026-10-22T14:00:00Z', state: 'submitted' }; });
  await cmd(root, ['status', '3', 'applied', '--date', '2026-10-22', '--by', 'form.mjs outcome'], { now: at('2026-10-22') });

  await cmd(root, ['add', '--url', 'https://delta.example/jobs/4', '--company', 'Delta', '--role', 'Analyst', '--score', '3.5', '--report', report('Delta', 'Analyst', 3.5), '--found', '2026-08-01'], { now: at('2026-08-01') });
  await cmd(root, ['status', '4', 'applied', '--date', '2026-08-10'], { now: at('2026-08-10') });
  await cmd(root, ['leave', '--work', put('work.json', '{}')], { now });

  await cmd(root, ['person', 'add', '1', '--name', 'Ada Example', '--company', 'Acme', '--title', 'Data Lead', '--kind', 'employee', '--linkedin', 'https://www.linkedin.com/in/ada-example', '--owu', 'yes', '--degree', '2nd'], { now });
  await cmd(root, ['person', 'add', '3', '--name', 'Ada Example', '--company', 'Acme', '--linkedin', 'https://linkedin.com/in/ada-example/'], { now });
  await cmd(root, ['person', 'add', '3', '--name', 'Bo Sample', '--company', 'Gamma', '--title', 'Recruiter', '--kind', 'recruiter', '--email', 'bo@gamma.example'], { now });
  await cmd(root, ['person', 'add', '2', '--name', 'Cy Placeholder', '--company', 'Beta', '--kind', 'hiring-manager'], { now });

  await cmd(root, ['forget', '--url', 'https://eps.example/jobs/5', '--company', 'Eps', '--role', 'Analyst', '--why', 'scored-low', '--report', put('rejection-eps.md', readFileSync(report('Eps', 'Analyst', 2, 'Skip'), 'utf8').replace('final_decision: \"Skip\"', 'final_decision: \"Skip\"\nunresolved_requirements: []'))], { now });
  await cmd(root, ['forget', '--url', 'https://zeta.example/jobs/6', '--company', 'Zeta', '--role', 'Engineer', '--why', 'stale'], { now });
  await cmd(root, ['forget', '--url', 'https://eta.example/jobs/7', '--company', 'Eta', '--role', 'Analyst', '--why', 'closed'], { now });
  return root;
}
