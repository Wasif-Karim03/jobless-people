// data/people.tsv: everyone found for a job, one row per person, with the jobs they were found for
// (none for someone kept by company: they show under any job at that company). A person found again
// (same LinkedIn, or same name at the same company) is merged, not repeated.

import { readFileSync } from 'fs';
import { paths } from '../root.mjs';
import { writeAtomic } from './atomic.mjs';
import { StoreError } from './job.mjs';

// check and checked: what the Mac last saw on a page of theirs, and the day (current: still at the
// company; left; unsure: no page showed it). Duet writes first only to someone current lately.
// owuSeen: the day a check read their Education (owu is then what it showed). An owu mark without it
// is unconfirmed, and Duet never names the school on it.
export const PEOPLE_COLUMNS = ['jobs', 'company', 'name', 'title', 'kind', 'owu', 'degree', 'linkedin', 'email', 'note', 'found', 'check', 'checked', 'owuSeen'];
// What `person set --clear` may empty: never the name or the company.
export const CLEARABLE = ['title', 'kind', 'owu', 'degree', 'linkedin', 'email', 'note'];
const EDITABLE = ['name', 'company', ...CLEARABLE];
export const KINDS = ['employee', 'recruiter', 'hiring-manager', 'hr', 'peer'];
export const CHECKS = ['current', 'left', 'unsure'];
const DEGREES = ['', '1st', '2nd', '3rd'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const clean = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
const nums = (s) => String(s || '').split(',').map(x => Number(x.trim())).filter(n => Number.isInteger(n) && n > 0);
// A LinkedIn page as the key that makes two rows one person; anything else ("-", a blank) is no link.
export const linkKey = (s) => {
  const v = clean(s).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  return /^([a-z]+\.)?linkedin\.com\/\S+/.test(v) ? v : '';
};
export const nameKey = (p) => `${clean(p.name).toLowerCase()}|${clean(p.company).toLowerCase().replace(/[^a-z0-9]+/g, '')}`;

export function readPeople(root) {
  let text;
  try { text = readFileSync(paths(root).people, 'utf8'); } catch { return []; }
  const [head, ...lines] = text.split('\n').filter(l => l.trim());
  const cols = (head || '').split('\t');
  return lines.map(line => {
    const cells = line.split('\t');
    const row = Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? '']));
    return { ...row, jobs: nums(row.jobs) };
  });
}

export function peopleText(rows) {
  const line = (r) => PEOPLE_COLUMNS.map(c => (c === 'jobs' ? (r[c] || []).join(',') : clean(r[c]))).join('\t');
  return [PEOPLE_COLUMNS.join('\t'), ...rows.map(line)].join('\n') + '\n';
}

export function checkPerson(f) {
  const out = [];
  if (!clean(f.name)) out.push('name: required');
  if (!clean(f.company)) out.push('company: required');
  if (f.kind && !KINDS.includes(f.kind)) out.push(`kind: one of ${KINDS.join(', ')}`);
  if (f.degree && !DEGREES.includes(f.degree)) out.push('degree: 1st, 2nd or 3rd');
  if (f.owu && !['yes', 'no'].includes(f.owu)) out.push('owu: yes or no');
  if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) out.push('email: not an address');
  if (f.check && !CHECKS.includes(f.check)) out.push(`check: one of ${CHECKS.join(', ')}`);
  if (f.checked && !DAY.test(f.checked)) out.push('checked: a date, YYYY-MM-DD');
  if (f.owuSeen && !DAY.test(f.owuSeen)) out.push('owuSeen: a date, YYYY-MM-DD');
  return out;
}

// The school as Duet reads it, by its short name (profile.yml candidate.school_short): seen by a check on
// a day, marked but never seen, or nothing. The column keeps its name, owu.
export const schoolOf = (r, short = 'School') =>
  (r.owu !== 'yes' ? '' : DAY.test(r.owuSeen || '') ? `${short} seen ${r.owuSeen}` : `${short}?`);

// The row a person is: the same LinkedIn page; else the same name and company, on a row with no page
// when one is given (the find fills it in). A different page is a different person. -1 when none.
export function rowFor(rows, who) {
  const link = linkKey(who.linkedin);
  const byLink = link ? rows.findIndex(r => linkKey(r.linkedin) === link) : -1;
  if (byLink >= 0) return byLink;
  return rows.findIndex(r => nameKey(r) === nameKey(who) && (!link || !linkKey(r.linkedin)));
}

// Records one check of a person already listed, found by LinkedIn page or else by name and company
// (with a page given, only a row with no page yet: the check fills it in, as rowFor does).
// What the page showed wins: an owu given here may clear the mark. Call under the lock.
export function checkOne(root, who, seen, { today, dryRun = false } = {}) {
  if (!CHECKS.includes(seen.as)) throw new StoreError('invalid', `not written: --as is ${CHECKS.join(', ')}`);
  const rows = readPeople(root);
  const link = linkKey(who.linkedin);
  const pick = (test) => rows.map((r, i) => [r, i]).filter(([r]) => test(r));
  let hits = link ? pick(r => linkKey(r.linkedin) === link) : [];
  if (!hits.length && clean(who.name)) hits = pick(r => nameKey(r) === nameKey(who) && (!link || !linkKey(r.linkedin)));
  if (!hits.length) throw new StoreError('not-found', `${who.name || who.linkedin} at ${who.company || '?'} is not in people.tsv`, 2);
  if (hits.length > 1) throw new StoreError('invalid', `${hits.length} rows match ${who.name}; give --linkedin`);
  const [was, at] = hits[0];
  const given = Object.fromEntries(['title', 'email', 'owu', 'linkedin'].filter(k => clean(seen[k])).map(k => [k, clean(seen[k])]));
  // A page fills a row with none; a page on file stays as written.
  if (given.linkedin && (!linkKey(given.linkedin) || linkKey(was.linkedin))) delete given.linkedin;
  const note = clean(seen.note) && !String(was.note || '').includes(clean(seen.note)) ? [was.note, clean(seen.note)].filter(Boolean).join('; ') : was.note;
  // Only a check that read Education confirms the school; one that couldn't leaves the mark unconfirmed.
  const owuSeen = given.owu ? today : was.owuSeen;
  const person = { ...was, ...given, note, check: seen.as, checked: today, owuSeen };
  const found = checkPerson(person);
  if (found.length) throw new StoreError('invalid', `not written: ${found.join('; ')}`);
  rows[at] = person;
  if (!dryRun) writeAtomic(paths(root).people, peopleText(rows));
  return { rows, person };
}

// Adds or merges one person for job n, or for no job (n null: kept by company). Call under the lock.
// Returns { rows, person, added }.
export function addPerson(root, n, fields, { today, dryRun = false } = {}) {
  const found = checkPerson(fields);
  if (found.length) throw new StoreError('invalid', `not written: ${found.join('; ')}`);
  const rows = readPeople(root);
  const link = linkKey(fields.linkedin);
  const at = rowFor(rows, fields);
  const given = Object.fromEntries(Object.entries(fields).filter(([k, v]) => PEOPLE_COLUMNS.includes(k) && clean(v)).map(([k, v]) => [k, clean(v)]));
  if (!link) delete given.linkedin;
  const job = n == null ? [] : [n];
  let person;
  if (at < 0) {
    person = { jobs: job, found: today, ...given };
    rows.push(person);
  } else {
    const was = rows[at];
    const note = given.note && was.note && !was.note.includes(given.note) ? `${was.note}; ${given.note}` : given.note || was.note;
    // An alum stays an alum: a later find that didn't see the school doesn't clear it.
    const owu = was.owu === 'yes' ? 'yes' : given.owu || was.owu;
    // A find that turns a checked "no" into "yes" makes the school unconfirmed again.
    const owuSeen = given.owuSeen || (owu === was.owu ? was.owuSeen : '');
    person = { ...was, ...given, owu, owuSeen, note, found: was.found || today, jobs: [...new Set([...was.jobs, ...job])].sort((a, b) => a - b) };
    rows[at] = person;
  }
  if (!dryRun) writeAtomic(paths(root).people, peopleText(rows));
  return { rows, person, added: at < 0 };
}

// "Name @ Company" or a LinkedIn page, as one argument: who a set, merge or remove is about.
export function parseWho(text) {
  const s = clean(text);
  if (linkKey(s)) return { linkedin: s };
  const at = s.lastIndexOf(' @ ');
  if (at > 0 && clean(s.slice(0, at)) && clean(s.slice(at + 3))) return { name: clean(s.slice(0, at)), company: clean(s.slice(at + 3)) };
  throw new StoreError('usage', `who is "Name @ Company" or a LinkedIn page, not "${s}"`, 1);
}

// The one row who names, by LinkedIn page, else by name and company. Refuses none or several.
function oneRow(rows, who) {
  const link = linkKey(who.linkedin);
  const hits = rows.map((r, i) => i).filter(i => (link ? linkKey(rows[i].linkedin) === link : nameKey(rows[i]) === nameKey(who)));
  const name = who.linkedin || `${who.name} @ ${who.company}`;
  if (!hits.length) throw new StoreError('not-found', `${name} is not in people.tsv`, 2);
  if (hits.length > 1) throw new StoreError('invalid', `${hits.length} rows are ${name}: name one by its LinkedIn page, or merge them`);
  return hits[0];
}

// Another row that is the same person as row at would be (same page, or same name and company with no
// pages to tell them apart): a set that makes two rows one is a merge.
function twinOf(rows, at) {
  const me = rows[at];
  const link = linkKey(me.linkedin);
  return rows.findIndex((r, i) => i !== at && (link ? linkKey(r.linkedin) === link : nameKey(r) === nameKey(me) && !linkKey(r.linkedin)));
}

const finish = (root, rows, person, dryRun) => {
  const bad = checkPerson(person);
  if (bad.length) throw new StoreError('invalid', `not written: ${bad.join('; ')}`);
  if (!dryRun) writeAtomic(paths(root).people, peopleText(rows));
};

// Changes or empties fields of one listed person. An owu changed or emptied here is unconfirmed: no
// check read it. Call under the lock. Returns { rows, person, changed }.
export function setPerson(root, who, changes, clear = [], { dryRun = false } = {}) {
  const wrong = clear.filter(k => !CLEARABLE.includes(k));
  if (wrong.length) throw new StoreError('usage', `--clear takes ${CLEARABLE.join(', ')}; not ${wrong.join(', ')}`, 1);
  const given = Object.fromEntries(EDITABLE.filter(k => clean(changes[k])).map(k => [k, clean(changes[k])]));
  const both = clear.filter(k => k in given);
  if (both.length) throw new StoreError('usage', `${both.join(', ')}: set or clear, not both`, 1);
  if (!Object.keys(given).length && !clear.length) throw new StoreError('usage', 'nothing to change: give a field or --clear', 1);
  if (given.linkedin && !linkKey(given.linkedin)) throw new StoreError('invalid', 'not written: linkedin: not a LinkedIn page', 1);
  const rows = readPeople(root);
  const at = oneRow(rows, who);
  const was = rows[at];
  const person = { ...was, ...given, ...Object.fromEntries(clear.map(k => [k, ''])) };
  if (person.owu !== was.owu) person.owuSeen = '';
  rows[at] = person;
  const twin = twinOf(rows, at);
  if (twin >= 0) throw new StoreError('invalid', `not written: that makes ${person.name} the same person as the row for ${rows[twin].company}; merge them instead`);
  finish(root, rows, person, dryRun);
  return { rows, person, changed: [...Object.keys(given), ...clear] };
}

// Folds the row for from into the row for keep: jobs joined, keep's fields first and from's filling
// the empty ones, the school as a check last read it, the later check, the first find. Call under the
// lock. Returns { rows, person }.
export function mergePeople(root, keepWho, fromWho, { dryRun = false } = {}) {
  const rows = readPeople(root);
  const k = oneRow(rows, keepWho);
  const f = oneRow(rows, fromWho);
  if (k === f) throw new StoreError('invalid', 'not written: both name the same row');
  const keep = rows[k], from = rows[f];
  const person = { ...keep, jobs: [...new Set([...keep.jobs, ...from.jobs])].sort((a, b) => a - b) };
  for (const c of ['title', 'kind', 'degree', 'email', 'linkedin']) if (!clean(person[c])) person[c] = from[c] || '';
  // A school a check read beats one it didn't; else keep's mark, else from's.
  const seen = [keep, from].filter(r => DAY.test(r.owuSeen || ''));
  const school = seen.length === 1 ? seen[0] : clean(keep.owu) ? keep : from;
  Object.assign(person, { owu: school.owu || '', owuSeen: school.owuSeen || '' });
  const later = [keep, from].filter(r => DAY.test(r.checked || '')).sort((a, b) => b.checked.localeCompare(a.checked))[0];
  Object.assign(person, { check: later?.check || '', checked: later?.checked || '' });
  person.found = [keep.found, from.found].filter(Boolean).sort()[0] || '';
  const lost = linkKey(from.linkedin) && linkKey(keep.linkedin) && linkKey(from.linkedin) !== linkKey(keep.linkedin) ? `also ${from.linkedin}` : '';
  const notes = [keep.note, from.note, lost].map(clean).filter(Boolean);
  person.note = [...new Set(notes)].join('; ');
  rows[k] = person;
  rows.splice(f, 1);
  finish(root, rows, person, dryRun);
  return { rows, person };
}

// Takes one person off the list. Call under the lock. Returns { rows, person }.
export function removePerson(root, who, { dryRun = false } = {}) {
  const rows = readPeople(root);
  const at = oneRow(rows, who);
  const [person] = rows.splice(at, 1);
  if (!dryRun) writeAtomic(paths(root).people, peopleText(rows));
  return { rows, person };
}
