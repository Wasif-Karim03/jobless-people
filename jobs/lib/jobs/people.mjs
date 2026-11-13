// The people found for a job, for its sheet on the phone (protocol v8 `people`), from data/people.tsv.
// Rows are written through the store (lib/store/people.mjs, under the lock). Nothing here sends,
// connects, follows or messages anyone; writing to people is Duet's.

import { createHash } from 'crypto';
import { ROOT } from '../apply/jobs.mjs';
import { localDay } from '../root.mjs';
import { readPeople, addPerson, checkOne } from '../store/people.mjs';
import { schoolShort } from '../profile.mjs';
import { withStore } from '../store/write.mjs';
import { readJob, updateJob } from './store.mjs';

const nowIso = () => new Date().toISOString();
const day = (iso) => localDay(iso);

// The kinds and degrees as the agents may write them (modes/morrow.md, Find people), in the words
// people.tsv and the phone use. An alum is someone from his school.
const KINDS = { manager: 'hiring-manager', 'hiring-manager': 'hiring-manager', recruiter: 'recruiter', hr: 'hr', team: 'peer', peer: 'peer', alum: 'employee', employee: 'employee' };
const kindOf = (kind) => KINDS[String(kind || '').trim().toLowerCase()] || 'employee';
const degreeOf = (degree) => ({ 1: '1st', 2: '2nd', 3: '3rd' })[String(degree || '').trim().replace(/(st|nd|rd)$/i, '')] || '';

// people.tsv as the sheet reads it: one entry per person, with the job numbers they were found for.
export function readContacts(root = ROOT) {
  return readPeople(root).filter(r => r.name).map(r => ({
    jobs: r.jobs, company: r.company, name: r.name, title: r.title, kind: kindOf(r.kind),
    owu: /^(yes|y|true|1)$/i.test(r.owu), degree: ['1st', '2nd', '3rd'].includes(r.degree) ? r.degree : null,
    linkedin: /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(r.linkedin) ? r.linkedin : null,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email || '') ? r.email.toLowerCase() : null,
    note: r.note || null, found: r.found || null,
  }));
}

// Add one person found for a job, through the store. A person already listed for it (same LinkedIn,
// address or name) is left, but for a check, which is recorded on that row; one listed for another
// job gets this job added.
export function addContact(num, company, p, { root = ROOT, now = nowIso() } = {}) {
  const name = String(p.name || '').trim();
  if (!name) throw new Error('a person needs a name (never a guessed one)');
  const listed = readContacts(root).find(c => c.jobs.includes(Number(num)) && (sameAs(c, p) || c.name.toLowerCase() === name.toLowerCase()));
  if (listed) {
    if (p.checked === true) withStore(root, () => checkOne(root, { name: listed.name, company: listed.company, linkedin: listed.linkedin || '' }, { as: 'current' }, { today: day(now) }));
    return false;
  }
  const fields = {
    company, name, title: p.title || '', kind: kindOf(p.kind), owu: [p.owu, p.school].some(v => v === true || /^(yes|y|true|1)$/i.test(String(v ?? '').trim())) || /^alum$/i.test(String(p.kind || '').trim()) ? 'yes' : 'no',
    degree: degreeOf(p.degree), linkedin: p.linkedin || '', email: p.email || '', note: p.note || '',
    ...(p.checked === true ? { check: 'current', checked: day(now) } : {}),
  };
  withStore(root, () => addPerson(root, Number(num), fields, { today: day(now) }));
  return true;
}

// Find people's state on the job: 'looking' while an agent searches, 'none' when it found nobody new.
export const setFinding = (num, value, root = ROOT) => updateJob(num, (m) => {
  if (value) m.finding = value;
  else delete m.finding;
}, root);
export const findingOf = (num, root = ROOT) => readJob(num, root).morrow?.finding || null;

// ---- who is who

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const linkedinKey = (u) => { try { const x = new URL(u); return (x.host.replace(/^www\./, '') + x.pathname).replace(/\/+$/, '').toLowerCase(); } catch { return null; } };
const emailKey = (e) => (e ? String(e).trim().toLowerCase() : null);

// Two are one person only when the address or the LinkedIn page matches, never the name alone.
export function sameAs(a, b) {
  const ea = emailKey(a.email), eb = emailKey(b.email);
  if (ea && eb && ea === eb) return true;
  const la = a.linkedin && linkedinKey(a.linkedin), lb = b.linkedin && linkedinKey(b.linkedin);
  return !!(la && lb && la === lb);
}

// The same across sheets and jobs: from the name and the company.
export const personId = (name, company) => `p-${createHash('sha256').update(`${norm(name)}|${norm(company)}`).digest('hex').slice(0, 10)}`;

// ---- the page's people, in the page's order (decisions §11)

const DEGREE = { '1st': 1, '2nd': 2, '3rd': 3 };
const KIND_RANK = { 'hiring-manager': 0, recruiter: 1, hr: 2, peer: 3, employee: 4 };

function groupRank(p) {
  if (p.school) return 1;
  if (p.degree === '1st' || p.degree === '2nd') return 2;
  if (p.kind === 'hiring-manager' || p.kind === 'recruiter') return 3;
  return 4;
}

// A note goes to the phone only when it's written for him: the agents' own record of where they saw
// someone ("source: LinkedIn people search …") and a bare "-" stay in people.tsv.
const shownNote = (note) => (!note || note === '-' || /^source:/i.test(note) ? undefined : note);

const companyKey = (c) => norm(c).replace(/ /g, '');

// This job's people, and those kept by company with no job (people.tsv `jobs` empty) at its company.
export function peopleFor(num, { company = '', root = ROOT } = {}) {
  const list = [];
  const here = companyKey(company);
  for (const c of readContacts(root)) {
    if (!c.jobs.includes(Number(num)) && !(here && !c.jobs.length && companyKey(c.company) === here)) continue;
    list.push({
      id: personId(c.name, c.company || company), name: c.name, title: c.title || undefined, kind: c.kind,
      degree: c.degree || undefined, school: c.owu ? schoolShort(root) : undefined, linkedin: c.linkedin || undefined,
      email: c.email || undefined, note: shownNote(c.note),
    });
  }
  list.sort((a, b) => groupRank(a) - groupRank(b)
    || (DEGREE[a.degree] ?? 4) - (DEGREE[b.degree] ?? 4)
    || (KIND_RANK[a.kind] ?? 5) - (KIND_RANK[b.kind] ?? 5)
    || a.name.localeCompare(b.name));
  return list;
}
