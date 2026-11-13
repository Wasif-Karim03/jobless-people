// `job check`: what is wrong in the store, in plain lines. Read-only.

import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { paths } from '../root.mjs';
import { readCounter } from './counter.mjs';
import { OWNED_FILES, handEdited, jobNumbers, readJob } from './job.mjs';
import { readMemory } from './memory.mjs';
import { readPeople } from './people.mjs';
import { problems } from './validate.mjs';
import { stampTime } from './stamp.mjs';

const mtime = (path) => { try { return statSync(path).mtimeMs; } catch { return 0; } };
const list = (dir) => { try { return readdirSync(dir); } catch { return []; } };

export function checkStore(root) {
  const p = paths(root);
  const out = [];
  const numbers = jobNumbers(root);
  const archived = jobNumbers(root, 'archive');
  let newest = Math.max(mtime(p.people), mtime(p.memory));

  for (const name of list(p.jobs)) {
    if (name.startsWith('.')) continue;
    const dir = p.job(name);
    if (!statSync(dir).isDirectory()) { out.push(`data/jobs/${name}: not a job folder`); continue; }
    if (!/^[1-9]\d*$/.test(name)) { out.push(`data/jobs/${name}: not a job number`); continue; }
    const files = list(dir);
    if (!files.includes('job.json')) { out.push(`data/jobs/${name}: no job.json (an add that didn't finish)`); continue; }
    for (const f of files) {
      if (!OWNED_FILES.includes(f)) out.push(`data/jobs/${name}/${f}: not a file the store owns`);
      newest = Math.max(newest, mtime(join(dir, f)));
    }
    let job;
    try { job = readJob(root, Number(name)); } catch (e) { out.push(e.message); continue; }
    if (handEdited(job)) out.push(`data/jobs/${name}/job.json: edited by hand (hash doesn't match)`);
    const bad = problems((({ hash: _h, ...rest }) => rest)(job));
    if (bad.length) out.push(`data/jobs/${name}/job.json: ${bad.join('; ')}`);
    if (job.num !== Number(name)) out.push(`data/jobs/${name}/job.json: says #${job.num}`);
  }

  const top = Math.max(0, ...numbers, ...archived);
  const counter = readCounter(root);
  if (counter != null && counter <= top) out.push(`data/jobs/.counter: ${counter}, but #${top} exists`);

  // A job that left (the leave pass deletes a discarded or stale one) keeps its memory line, and its
  // people keep their link to it: only a number with no folder and no memory line is dangling.
  const all = new Set([...numbers, ...archived, ...readMemory(root).map(l => l.num).filter(Number.isInteger)]);
  for (const person of readPeople(root)) {
    const missing = person.jobs.filter(n => !all.has(n));
    if (missing.length) out.push(`data/people.tsv: ${person.name} points at ${missing.map(n => `#${n}`).join(', ')}, which no folder or memory line holds`);
  }

  const stamp = stampTime(root);
  if (newest && (stamp === null || stamp + 1 < newest)) out.push('data/jobs/.changed: older than the newest write (something wrote around the command)');
  return out;
}
