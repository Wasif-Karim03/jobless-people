// The profile as the apply code reads it, the learned answers (data/apply-answers.tsv), and the option
// chooser that picks a form's choice for an answer. No browser; no I/O except loadProfile, loadLearned
// and learn. The agent answers each question from the profile and the brief by meaning.

import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import * as yaml from 'js-yaml';
import { ROOT } from './jobs.mjs';
import { localDay, paths } from '../root.mjs';

export function loadProfile(root = ROOT) {
  const doc = yaml.load(readFileSync(join(root, 'config', 'profile.yml'), 'utf8')) || {};
  const c = doc.candidate || {};
  const a = doc.application_answers || {};
  const [first, ...rest] = String(c.full_name || '').split(/\s+/);
  const url = (u) => (!u ? '' : /^https?:\/\//.test(u) ? u : `https://${u.replace(/^www\./, 'www.')}`);
  return {
    firstName: first,
    lastName: rest.join(' '),
    fullName: c.full_name,
    preferredName: a.preferred_name || first,
    email: c.email,
    phone: c.phone,
    phoneDigits: String(c.phone || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''),
    linkedin: url(c.linkedin).replace('https://linkedin.com', 'https://www.linkedin.com'),
    github: url(c.github),
    website: url(c.portfolio_url),
    timezone: a.time_zone || (doc.location || {}).timezone,
    mailing: c.mailing_address || {},
    answers: a,
    eeo: a.eeo || {},
  };
}

// ---------------------------------------------------------------------------
// Learned answers: data/apply-answers.tsv — `question<TAB>answer<TAB>source<TAB>date`.
// Matched on the normalized question text, exact.

export const LEARNED_PATH = (root = ROOT) => paths(root).learned;

export function normQuestion(q) {
  return String(q || '').toLowerCase().replace(/[*?:.()"'’]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function loadLearned(root = ROOT) {
  const map = new Map();
  const p = LEARNED_PATH(root);
  if (!existsSync(p)) return map;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [q, ans] = line.split('\t');
    if (q && ans !== undefined) map.set(normQuestion(q), ans);
  }
  return map;
}

export function learn(question, answer, source = 'user', root = ROOT) {
  const p = LEARNED_PATH(root);
  mkdirSync(dirname(p), { recursive: true });
  if (!existsSync(p)) appendFileSync(p, '# question\tanswer\tsource\tdate — written by learn()\n', { mode: 0o600 });
  const clean = (s) => String(s).replace(/[\t\n]+/g, ' ').trim();
  appendFileSync(p, `${clean(question)}\t${clean(answer)}\t${clean(source)}\t${localDay(new Date())}\n`, { mode: 0o600 });
}

// ---------------------------------------------------------------------------
// Option choosing. `want` describes the answer; options are the visible choices.

const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const PLACEHOLDER = /^((please )?(select|choose)( one| an option| an answer)?\.{0,3}|--.*|—|-)$|^$/i;
const DECLINE = /decline|don'?t wish|do not wish|prefer not|choose not|not to (say|disclose|answer|identify)|i don'?t want|rather not|not specified|wish not/;

export function chooseOption(options, want) {
  const opts = (options || []).map((o, i) => ({ i, t: norm(o) })).filter(o => !PLACEHOLDER.test(o.t));
  const first = (pred) => { const o = opts.find(pred); return o ? o.i : -1; };
  if (want.yes) return first(o => /^(yes|y|i am|i do|i have|i can|i will|true|agree|i agree|i acknowledge)\b/.test(o.t));
  if (want.no) {
    const i = first(o => /^(no|n|i am not|i do not|i don'?t|i have not|i haven'?t|i will not|i won'?t|false|none)\b/.test(o.t));
    // "Sponsorship needed" / "Sponsorship not needed": the No answer is the "not needed" one.
    return i >= 0 ? i : first(o => /\bnot (needed|required)\b/.test(o.t));
  }
  if (want.decline) return first(o => DECLINE.test(o.t));
  if (want.regex) {
    let i = first(o => want.regex.test(o.t));
    if (i < 0 && want.alt) for (const alt of want.alt) { i = first(o => alt.test(o.t)); if (i >= 0) break; }
    return i;
  }
  if (want.text != null) {
    const t = norm(want.text);
    // Of the options that begin with the words, that the words begin (at a word's end: "No" does not begin
    // "not a protected veteran") or that hold them, the nearest in length. Words that begin with "not" are held
    // only as the option's own claim ("I am not a protected veteran"): "I identify as a veteran, just not a
    // protected veteran" holds them too (seen on four forms, October 31), and with no such claim the
    // agent picks from the list by meaning.
    const nearest = (pred) => { const hits = opts.filter(pred); return hits.length ? hits.reduce((a, b) => (Math.abs(b.t.length - t.length) < Math.abs(a.t.length - t.length) ? b : a)).i : -1; };
    const holds = /^not\b/.test(t) ? (o) => o.t.includes(`i am ${t}`) || o.t.includes(`i'm ${t}`) : (o) => o.t.includes(t);
    let i = first(o => o.t === t);
    if (i < 0) i = nearest(o => o.t.startsWith(t) || (t.startsWith(o.t) && /^\W/.test(t.slice(o.t.length))));
    if (i < 0) i = nearest(holds);
    if (i < 0 && want.alt) for (const alt of want.alt) { i = first(o => alt.test(o.t)); if (i >= 0) break; }
    return i;
  }
  if (want.salaryFloor) return chooseSalaryBand(options, want.salaryFloor);
  if (want.percentMax != null) return choosePercentBand(options, want.percentMax);
  return -1;
}

// Pick the percentage band containing n; else the highest band at or below it.
export function choosePercentBand(options, n) {
  const bands = (options || []).map((o, i) => {
    const nums = [...String(o).matchAll(/(\d+(?:\.\d+)?)/g)].map(m => Number(m[1]));
    if (!nums.length || !/%|percent/i.test(o)) return null;
    return { i, lo: nums[0], hi: nums[1] ?? (/\+|above|over|more/i.test(o) ? Infinity : nums[0]) };
  }).filter(Boolean);
  const inside = bands.find(b => n >= b.lo && n <= b.hi);
  if (inside) return inside.i;
  const below = bands.filter(b => b.hi <= n).sort((a, b) => b.hi - a.hi)[0];
  return below ? below.i : -1;
}

// Pick the band containing the floor; else the lowest band above it.
export function chooseSalaryBand(options, floor) {
  const parsed = (options || []).map((o, i) => {
    const nums = [...String(o).replace(/,/g, '').matchAll(/\$?\s*(\d+(?:\.\d+)?)\s*(k)?/gi)]
      .map(m => Number(m[1]) * (m[2] || Number(m[1]) < 1000 ? 1000 : 1))
      .filter(n => n >= 10000);
    return { i, lo: nums[0], hi: nums[1] ?? (/\+|above|over|more/i.test(o) ? Infinity : nums[0]) };
  }).filter(b => b.lo != null);
  const inside = parsed.find(b => floor >= b.lo && floor < b.hi);
  if (inside) return inside.i;
  const above = parsed.filter(b => b.lo >= floor).sort((a, b) => a.lo - b.lo)[0];
  return above ? above.i : -1;
}

// ---------------------------------------------------------------------------
// A terms, privacy or acknowledgment box (a lowercased label). The person agrees to every one.
export const CONSENT_LABEL = /i (agree|accept|acknowledge|consent|certify|confirm|understand|have read)|privacy (policy|notice)|terms (of|and|&) (use|service|conditions)|\bconsent\b|acknowledg|attest|accurate (and|&) complete|true and (correct|complete)/;
