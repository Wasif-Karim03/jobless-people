// data/memory.jsonl: one line per job that is not in data/jobs/ or data/archive/ (decision A2): what it
// was and what happened to it. Hunts check it and skip what they find. Lines are never removed.

import { readFileSync } from 'fs';
import { paths } from '../root.mjs';
import { normalizeUrl } from '../hunt/url-key.mjs';
import { writeAtomic } from './atomic.mjs';
import { jobNumbers, readJob } from './job.mjs';

export const OUTCOMES = ['applied', 'discarded', 'scored-low', 'stale', 'closed'];

export const urlKey = (url) => normalizeUrl(url);
// Company and role as one comparable string: letters and digits only, accents folded.
export const roleKey = (company, role) => [company, role]
  .map(s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ''))
  .join('|');

export function readMemory(root) {
  let text;
  try { text = readFileSync(paths(root).memory, 'utf8'); } catch { return []; }
  return text.split('\n').filter(l => l.trim()).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
}

// Call under the lock.
export function appendMemory(root, line, { dryRun = false } = {}) {
  const lines = readMemory(root);
  lines.push(line);
  if (!dryRun) writeAtomic(paths(root).memory, lines.map(l => JSON.stringify(l)).join('\n') + '\n');
  return line;
}

// The memory line a job leaves behind.
export const memoryLine = (job, outcome, date) => ({
  url: job.url, key: job.key, applyKey: job.applyUrl ? urlKey(job.applyUrl) : null,
  company: job.company, role: job.role, outcome, date, num: job.num, old: job.old ?? null,
});

// Where a posting is already known: in jobs/, in archive/, or in memory. Matches the URL (or apply URL)
// key, or company and role together. Read-only.
export function known(root, { url, company, role } = {}) {
  const key = url ? urlKey(url) : '';
  const rk = company && role ? roleKey(company, role) : '';
  const hit = (k1, k2, c, r) => (key && (k1 === key || k2 === key)) || (rk && roleKey(c, r) === rk);
  for (const where of ['jobs', 'archive']) {
    for (const n of jobNumbers(root, where)) {
      const j = readJob(root, n, { where });
      if (j && hit(j.key, j.applyUrl ? urlKey(j.applyUrl) : null, j.company, j.role)) return { where, num: n, status: j.status };
    }
  }
  for (const m of readMemory(root)) {
    if (hit(m.key, m.applyKey, m.company, m.role)) return { where: 'memory', num: m.num ?? null, old: m.old ?? null, outcome: m.outcome, date: m.date };
  }
  return null;
}

// Every posting the store knows, for a scan's dedupe in one read: the jobs, the archive and the memory,
// each as its URL, apply URL, company and role.
export function storeRows(root) {
  const rows = [];
  for (const where of ['jobs', 'archive']) {
    for (const n of jobNumbers(root, where)) {
      const j = readJob(root, n, { where });
      if (j) rows.push({ url: j.url, applyUrl: j.applyUrl || null, company: j.company, role: j.role, where, num: n });
    }
  }
  for (const m of readMemory(root)) rows.push({ url: m.url, applyUrl: null, company: m.company, role: m.role, where: 'memory', num: m.num ?? null });
  return rows;
}
