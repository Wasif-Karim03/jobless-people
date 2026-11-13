// Morrow's Jobs, the job's apply file: what the store keeps per job beside job.json, in
// data/jobs/<n>/run.json under `morrow`: steps, the ask, notes, the drop, the confirm. Plus the send
// grant (data/jobs/<n>/grant.json). Every write goes through lib/store (the lock, temp-then-rename);
// every function takes the data root.

import { createHmac } from 'crypto';
import { signSendGrant, verifierFile } from '../apply/send-authorization.mjs';
import { mkdirSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { ROOT } from '../apply/jobs.mjs';
import { paths } from '../root.mjs';
import { readRun } from '../store/job.mjs';
import { readEpoch } from '../store/stamp.mjs';
import { writeAtomic } from '../store/atomic.mjs';
import { removeGrantFile, updateRun, writeGrantFile } from '../store/write.mjs';

export const morrowDir = (root = ROOT) => paths(root).morrow;
export const runFile = (num, root = ROOT) => join(paths(root).job(num), 'run.json');
export const grantFile = (num, root = ROOT) => join(paths(root).job(num), 'grant.json');

const nowIso = () => new Date().toISOString();

export function readJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}

// A shared file beside the jobs (answers.json, morrow/closed.json, morrow/daily.json), written whole or not at all.
export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeAtomic(path, JSON.stringify(value, null, 2) + '\n');
}

export function readJob(num, root = ROOT) {
  return readRun(root, num) || { key: String(num), num: Number(num), events: [] };
}

// Read, change, write back, under the store's lock. The change may return a value, which update hands on.
export function updateJob(num, change, root = ROOT) {
  return updateRun(root, num, (run) => {
    run.morrow ||= {};
    return change(run.morrow, run);
  });
}

export const morrowOf = (run) => run?.morrow || {};

// ---- steps: what it did, in plain words (decisions §9 "What it did")

export function addStep(m, { words, command = null, state = 'done', at = nowIso() }) {
  m.steps ||= [];
  for (const s of m.steps) if (s.state === 'now') s.state = 'done';
  m.steps.push({ words: String(words), ...(command ? { command: String(command).slice(0, 300) } : {}), at, state });
}

export function finishSteps(m) {
  for (const s of m.steps || []) if (s.state !== 'done') s.state = 'done';
}

// ---- the ask: what a job waits on him for (allow, robot, stuck, answer)

export const ASK_KINDS = ['allow', 'robot', 'stuck', 'answer'];

// An answer ask's questions, what only he can answer: [{label, kind, options, required}], at most ten.
// Each question comes with what he needs to answer it on the phone: the question it follows or its
// section (`context`), the agent's own answer (`proposed`) and why it asks (`why`).
const clip = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
export function askQuestions(list) {
  return (Array.isArray(list) ? list : []).filter(q => typeof q?.label === 'string' && q.label.trim()).slice(0, 10).map(q => {
    const extra = Object.fromEntries([['context', 600], ['proposed', 2000], ['why', 300]].map(([k, n]) => [k, clip(q[k], n)]).filter(([, v]) => v));
    return {
      label: q.label.trim().slice(0, 300),
      kind: typeof q.kind === 'string' && q.kind ? q.kind : 'text',
      options: (Array.isArray(q.options) ? q.options : []).filter(o => typeof o === 'string' && o.trim()).slice(0, 200).map(o => o.slice(0, 300)),
      required: q.required !== false,
      ...extra,
    };
  });
}

// A sign-in with one of his own accounts may be remembered; a fee, his personal details,
// contacting a person and deleting are asked every time (decisions §10 #16).
const OWN_SIGN_IN = /\b(sign|log)\s?(in|on)\b.*\b(google|linkedin|apple|microsoft)\b|\b(google|linkedin)\b.*\b(sign|log)\s?(in|on)\b/i;
const NEVER_REMEMBER = /\b(fee|pay|payment|ssn|social security|date of birth|birth ?date|background|email (a|the)|contact|message|delete|remove)\b/i;
export const rememberable = (words) => OWN_SIGN_IN.test(words) && !NEVER_REMEMBER.test(words);

export function setAsk(m, num, kind, words, { site = null, at = nowIso(), questions = null } = {}) {
  if (!ASK_KINDS.includes(kind)) throw new Error(`ask kind is one of ${ASK_KINDS.join(', ')}`);
  const id = `ask-${num}-${Date.parse(at) || Date.now()}`;
  m.ask = { id, kind, words: String(words), ...(site ? { site } : {}), ...(questions?.length ? { questions } : {}), remember: kind === 'allow' && rememberable(String(words)), at };
  addStep(m, { words: String(words), state: 'waiting', at });
  return m.ask;
}

export function clearAsk(m) {
  const ask = m.ask;
  delete m.ask;
  for (const s of m.steps || []) if (s.state === 'waiting') s.state = 'done';
  return ask || null;
}

// ---- notes kept with the job, until a fix has dealt with them

export function addNotes(m, notes, { at = nowIso() } = {}) {
  m.notes ||= [];
  for (const n of notes) {
    const text = String(n.text ?? '').trim();
    if (!text) continue;
    m.notes.push({ ...(n.label ? { label: String(n.label) } : {}), text, remember: !!n.remember, at, done: false });
  }
  return m.notes.filter(n => !n.done);
}

export const openNotes = (m) => (m.notes || []).filter(n => !n.done);

// ---- the send grant: Submit clicks only while this file is there

// The grant's mac: HMAC-SHA256 of "send <num> <sheet>" under the companion's key (the UTF-8 bytes of its
// 64-hex string), so the companion can tell a grant its own Send made (docs/companion-contract.md).
export const grantMac = (key, num, sheet) => createHmac('sha256', Buffer.from(String(key), 'utf8')).update(`send ${Number(num)} ${sheet}`).digest('hex');

// answers: the [label, value] pairs he sent (sheetPairs), so a refused submit can say which differ.
// key: the companion's MORROW_ACT_KEY; the grant carries its mac when there is one.
export function writeGrant(num, hash, root = ROOT, answers = null, key = '', artifacts = null) {
  const grant = { num: Number(num), epoch: readEpoch(root), sheet: hash, ...(answers ? { answers } : {}), ...(artifacts ? { artifacts } : {}), ...(key ? { mac: grantMac(key, num, hash) } : {}), at: nowIso() };
  if (key && artifacts) {
    const signed = signSendGrant(grant, key);
    mkdirSync(dirname(verifierFile(root)), { recursive: true });
    writeAtomic(verifierFile(root), signed.publicKey);
    writeGrantFile(root, num, signed.grant);
  } else writeGrantFile(root, num, grant);
}
export const readGrant = (num, root = ROOT) => readJson(grantFile(num, root), null);
export const removeGrant = (num, root = ROOT) => removeGrantFile(root, num);
