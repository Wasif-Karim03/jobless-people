// The answer brief (modes/morrow.md, Prepare): everything on file about him, in his own words,
// printed once a run by form.mjs begin and brief. The agent answers every question from it by
// meaning; no rule picks an answer for it.

import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { ROOT } from './jobs.mjs';
import { uploadFile } from './upload.mjs';
import { loadStore } from '../jobs/your-answers.mjs';

// The profile blocks a form draws from, as written there, comments and all.
const BLOCKS = ['candidate', 'compensation', 'location', 'application_answers'];
// Never in a brief, whatever the profile holds: his Social Security number and birth date.
export const PRIVATE = /\bssn\b|social[\s_-]*security|date[\s_-]*of[\s_-]*birth|birth[\s_-]*date|\bdob\b/i;

// A comment at the left edge goes with the block right under it.
export function profileBlocks(text, keys = BLOCKS) {
  const out = [];
  let keep = false;
  let above = [];
  for (const line of String(text).split('\n')) {
    if (!line.trim()) { above = []; continue; }
    if (/^#/.test(line)) { above.push(line); continue; }
    const top = line.match(/^([a-z_]+):/);
    if (top || /^\S/.test(line)) keep = !!top && keys.includes(top[1]);
    if (keep) out.push(...above, line);
    above = [];
  }
  return out.filter(l => !PRIVATE.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// His files for this job, as absolute paths (what browser_file_upload takes).
export function filesOf(job, root = ROOT) {
  const files = {};
  const resume = uploadFile(job, 'resume', root);
  const cover = uploadFile(job, 'coverLetter', root);
  if (resume) files.resume = resume;
  if (cover) files.cover = cover;
  return files;
}
const filesBlock = (job, root) => {
  const f = filesOf(job, root);
  return ['', '## Files for this job (upload these)', `- résumé: ${f.resume || 'none on file'}`, `- cover letter: ${f.cover || 'none on file'}`];
};

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');

// The CV as on file, for a question that needs it (form.mjs brief <#> cv).
export const cvOf = ({ root = ROOT } = {}) => ['## The CV (cv.md)', read(join(root, 'cv.md')).trim() || '(none)'].join('\n');

// cv: false (begin) leaves the CV out for one line saying where it is: 11k of the brief's 22k characters, re-read on
// every turn of a run (November 1), when most pages need none of it.
export function briefOf(job, run = {}, { root = ROOT, cv = true } = {}) {
  const store = loadStore(root);
  const answers = store.items.filter(i => !i.rule && i.value !== '').map(i => `- ${i.name}: ${i.value}`);
  const rules = store.items.filter(i => i.rule).map(i => `- ${i.name}`);
  const kept = Object.values(run.answers || {}).filter(a => a.value != null && a.value !== '')
    .map(a => `- ${a.label}: ${a.value}${a.source === 'you' || a.confirmed ? ' (theirs)' : ''}`);
  return [
    '# What is on file about the person',
    ...filesBlock(job, root),
    'Answer every question from this, by meaning: a reworded or follow-up question takes the answer its meaning has here.',
    'Where two disagree, the newer of their words wins: kept for this job, then Your answers, then the profile.',
    '',
    '## Profile (config/profile.yml)',
    profileBlocks(read(join(root, 'config', 'profile.yml'))),
    '',
    '## Your answers (from the phone; a rule binds every application)',
    ...(answers.length ? answers : ['- none']),
    ...(rules.length ? ['Rules:', ...rules] : []),
    '',
    '## Kept for this job (those marked (theirs): use them as they are)',
    ...(kept.length ? kept : ['- none']),
    '',
    ...(job.report ? ['## Drafts for this job', `node scripts/cv/application-answers.mjs --report ${job.report} --read-draft`, ''] : []),
    ...(cv ? [cvOf({ root })] : ['## The CV', `Work history, projects, education and skills, for the questions that need them: node scripts/apply/form.mjs brief ${job.num} cv`]),
  ].join('\n');
}
