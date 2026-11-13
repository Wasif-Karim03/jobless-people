// What the computer does to a job's data for each `act` of protocol v8 (scripts only, no model).
// The companion decides when work runs (the line); this decides what is true afterwards.
// Every function returns { ok, why?, ... } with `why` in plain words for the phone.

import { applicationAutomationAllowed, EXTERNAL_APPLICATION_ACTS, PACKETS_ONLY_MESSAGE, PEOPLE_SEARCH_ACTS } from '../shared/workflow-policy.mjs';
import { ROOT, resolveJob } from '../apply/jobs.mjs';
import { sheetOf, sheetPairs } from '../apply/sheet.mjs';
import { artifactsReadable } from '../apply/artifacts.mjs';
import { keepAnswer } from '../apply/kept.mjs';
import { addNotes, clearAsk, setAsk, ASK_KINDS, morrowOf, readJob, removeGrant, updateJob, writeGrant, openNotes, addStep, finishSteps } from './store.mjs';
import { addRule, changeAnswer, remember, newestRule } from './your-answers.mjs';
import { markPutBack } from './closed.mjs';
import { buildJobs } from './list.mjs';
import { peopleFor, setFinding, addContact } from './people.mjs';
import { setStatus } from '../store/write.mjs';

const nowIso = () => new Date().toISOString();
const TEXT_MAX = 4000;
const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (why, extra = {}) => ({ ok: false, why, ...extra });
const int = (n) => Number.isInteger(n) && !Number.isNaN(n);
const nums = (p) => [...new Set((Array.isArray(p?.nums) ? p.nums : []).filter(int))];

// An answer to an ask (allow, deny, did) is for the ask waiting now, by id when the phone gives one;
// anything else is refused, never taken as a yes to nothing.
const STALE = 'That step isn\'t waiting any more.';
const waiting = (num, p, root) => { const ask = readJob(num, root)?.morrow?.ask; return Boolean(ask && (!p.ask || ask.id === p.ask)); };
const takeAsk = (m, id) => (m.ask && (!id || m.ask.id === id) ? clearAsk(m) : null);

const jobOf = (num, root) => { try { return resolveJob(String(num), { root }); } catch { return null; } };
export const hashOf = (num, root = ROOT) => { const job = jobOf(num, root); return job ? sheetOf(readJob(num, root), job).hash : null; };

// Typed answers (Now on a Fixed answer, an option tapped on a list question) are his as they are: kept,
// and no longer a guess. Ticked ones are also remembered.
function keepTyped(num, typed, root, now) {
  for (const t of Array.isArray(typed) ? typed : []) {
    if (typeof t?.label !== 'string' || typeof t?.value !== 'string' || t.value.length > TEXT_MAX) continue;
    updateJob(num, (m, run) => {
      keepAnswer(run, t.label, t.value, { source: 'you' });
      m.cleared = [...new Set([...(m.cleared || []), t.label])];
    }, root);
    if (t.remember) remember({ label: t.label, text: t.value, value: t.value }, { root, now });
  }
}

function badText(list) {
  for (const x of list || []) if (typeof x?.text === 'string' && x.text.length > TEXT_MAX) return true;
  return false;
}

const ACTS = {
  prepare(p, root, now) {
    for (const n of nums(p)) updateJob(n, (m) => { delete m.dropped; m.prepareAt = now; if (p.account) m.accountOk = true; }, root);
    return ok();
  },

  drop(p, root, now) {
    for (const n of nums(p)) {
      updateJob(n, (m) => { m.dropped = { at: now }; clearAsk(m); }, root);
      removeGrant(n, root);
    }
    return ok();
  },

  'put-back'(p, root, now) {
    for (const n of nums(p)) {
      updateJob(n, (m) => { delete m.dropped; clearAsk(m); }, root);
      markPutBack(n, { root, now });
    }
    return ok();
  },

  confirm(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    const before = hashOf(n, root);
    if (!before || p.sheet !== before) return no('The answers changed since you read them. Open the job again.');
    keepTyped(n, p.typed, root, now);
    const hash = hashOf(n, root);
    updateJob(n, (m) => { m.confirmed = { hash, read: before, at: now }; addStep(m, { words: 'You confirmed the answers', at: now }); }, root);
    return ok({ sheet: hash });
  },

  send(p, root, now, key) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    const before = hashOf(n, root);
    // Apply right after Confirm: his phone may not have the sheet his typed answers made yet.
    const confirmed = morrowOf(readJob(n, root)).confirmed;
    const read = confirmed?.hash === before ? confirmed.read : null;
    if (!before || (p.sheet !== before && p.sheet !== read)) return no('The answers changed since you read them. Open the job again.');
    keepTyped(n, p.typed, root, now);
    const sheet = sheetOf(readJob(n, root), jobOf(n, root));
    const hash = sheet.hash;
    if (!artifactsReadable(sheet.artifacts)) return no('An application document is missing, unreadable or outside this job. Open the job again.');
    writeGrant(n, hash, root, sheetPairs(sheet.questions), key, sheet.artifacts);
    updateJob(n, (m) => { m.confirmed = { hash, at: now }; delete m.sentAnswers; addStep(m, { words: 'You sent it', at: now, state: 'now' }); }, root);
    return ok({ sheet: hash });
  },

  undo(p, root) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    const gone = (run) => (run.submitted || run.pendingSubmit ? no('Already sent.', { why: 'sent', at: (run.submitted || run.pendingSubmit).at }) : null);
    const late = gone(readJob(n, root));
    if (late) return late;
    // The grant goes first, then one more look: a submit that wrote its click mark meanwhile checks the grant again.
    const had = removeGrant(n, root);
    const after = gone(readJob(n, root));
    if (after) return after;
    updateJob(n, (m) => { m.steps = (m.steps || []).filter(s => s.state !== 'now'); addStep(m, { words: 'You took the send back' }); }, root);
    return ok({ hadGrant: had });
  },

  'send-back'(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    if (badText(p.notes)) return no('A note can be at most 4,000 characters.');
    const notes = (Array.isArray(p.notes) ? p.notes : []).filter(x => typeof x?.text === 'string');
    keepTyped(n, p.typed, root, now);
    let textOnly = true;
    updateJob(n, (m, run) => {
      // The sheet as he read it, for Was.
      const sheet = sheetOf(run, jobOf(n, root));
      m.wasOf = Object.fromEntries(sheet.questions.map(q => [q.label, q.value]));
      m.changes = [];
      addNotes(m, notes, { at: now });
      delete m.confirmed;
      m.fixing = { at: now };
      textOnly = openNotes(m).every(x => x.label);
      m.fixing.textOnly = textOnly;
      const words = p.rule ? 'You asked it to follow your new rule' : `You sent it back with ${notes.length === 1 ? 'a note' : `${notes.length} notes`}`;
      addStep(m, { words, at: now });
    }, root);
    let rule = null;
    for (const note of notes) if (note.remember && note.text.trim()) rule = remember({ label: note.label, text: note.text }, { root, now });
    return ok({ textOnly, rule: rule?.name || null });
  },

  // ---- the fix, from the agent that made it (modes/morrow.md, Fix)
  fix(p, root, now) {
    const [n] = nums(p);
    if (typeof p.label !== 'string' || typeof p.value !== 'string') return no('A fix needs a question and its new answer.');
    if (p.value.length > TEXT_MAX) return no('An answer can be at most 4,000 characters.');
    updateJob(n, (m, run) => {
      keepAnswer(run, p.label, p.value, { source: 'drafted' });
      m.changes = [...new Set([...(m.changes || []), p.label])];
      addStep(m, { words: `Changed "${p.label.slice(0, 60)}"`, at: now });
    }, root);
    return ok();
  },

  // The notes are dealt with: what the agent said it changed (fix) shows as Fixed, with Was from the
  // sheet he read. An answer only recorded again in other words is not a change (#1729).
  fixed(p, root, now) {
    const [n] = nums(p);
    const job = jobOf(n, root);
    updateJob(n, (m, run) => {
      const sheet = sheetOf(run, job);
      const open = openNotes(m);
      const whole = open.filter(x => !x.label).map(x => x.text).join('; ');
      const changed = new Set(m.changes || []);
      m.fixes = {};
      m.cleared = [...new Set([...(m.cleared || [])])];
      for (const q of sheet.questions) {
        const was = m.wasOf?.[q.label];
        const own = open.filter(x => x.label === q.label).map(x => x.text).join('; ');
        if (!changed.has(q.label) || was === undefined || (was ?? null) === (q.value ?? null)) {
          // His note on it was dealt with and the answer kept: it is no longer a guess.
          if (own) m.cleared.push(q.label);
          continue;
        }
        m.fixes[q.label] = { was: was ?? null, note: own || whole || null };
        m.cleared.push(q.label);
      }
      for (const x of open) x.done = true;
      m.fixed = true;
      m.fixedAt = now;
      delete m.fixing;
      delete m.changes;
      delete m.confirmed;
      const rule = newestRule(root);
      if (rule) m.rulesDone = [...new Set([...(m.rulesDone || []), rule.id])];
      addStep(m, { words: 'Fixed your note', at: now });
    }, root);
    return ok();
  },

  allow(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    if (!waiting(n, p, root)) return no(STALE);
    let ask = null;
    updateJob(n, (m) => {
      ask = takeAsk(m, p.ask);
      if (ask) (m.allowed ||= []).push({ words: ask.words, at: now });
    }, root);
    if (!ask) return no(STALE);
    // Remember this: only a sign-in with his own account has the offer.
    if (p.remember === true && ask.remember) addRule(ask.words, { root, now, applies: false });
    return ok({ words: ask.words });
  },

  // The companion's: a piece that ended unfinished becomes the job's ask, in the agent's own last words.
  'agent-ask'(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    if (!ASK_KINDS.includes(p.kind) || typeof p.words !== 'string' || !p.words.trim()) return no('An ask needs a kind and words.');
    let made = null;
    updateJob(n, (m) => {
      made = setAsk(m, n, p.kind, p.words.trim().slice(0, 300), { site: typeof p.site === 'string' ? p.site : null, at: now });
    }, root);
    return ok({ ask: made.id });
  },

  // The companion's: a Prepare or a Fix after which a page or his mail says the application went out (S18).
  // A report, not a decision: the job waits on him as a send not confirmed, with why, until I sent it or Retry.
  'looks-sent'(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    if (typeof p.words !== 'string' || !p.words.trim()) return no('Say why it looks sent.');
    let marked = false;
    updateJob(n, (m, run) => {
      if (run.submitted || run.pendingSubmit) return;
      const why = p.words.trim().slice(0, 300);
      run.pendingSubmit = { at: now, state: 'unknown', why };
      (run.events ||= []).push({ at: now, type: 'looks-sent', evidence: why });
      clearAsk(m);
      marked = true;
    }, root);
    return marked ? ok() : no('It is already sent, or a send waits to be confirmed.');
  },

  deny(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    if (typeof p.instead === 'string' && p.instead.length > TEXT_MAX) return no('A line can be at most 4,000 characters.');
    if (!waiting(n, p, root)) return no(STALE);
    let ask = null;
    updateJob(n, (m) => {
      ask = takeAsk(m, p.ask);
      if (ask) (m.denied ||= []).push({ words: ask.words, ...(p.instead?.trim() ? { instead: p.instead.trim() } : {}), at: now });
    }, root);
    return ask ? ok({ words: ask.words }) : no(STALE);
  },

  did(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    if (!waiting(n, p, root)) return no(STALE);
    let ask = null;
    updateJob(n, (m) => {
      ask = takeAsk(m, p.ask);
      if (ask) (m.did ||= []).push({ words: ask.words, at: now });
    }, root);
    return ask ? ok({ words: ask.words }) : no(STALE);
  },

  // His answers to an answer ask: kept for this job as his (the resumed agent's brief gives them as
  // his), ticked ones also in Your answers. A label the ask hasn't is left out.
  answered(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    const ask = readJob(n, root).morrow?.ask;
    if (ask?.kind !== 'answer' || (p.ask && ask.id !== p.ask)) return no('That question isn\'t waiting any more.');
    const labels = new Set((ask.questions || []).map(q => q.label));
    const typed = (Array.isArray(p.typed) ? p.typed : []).filter(t => labels.has(t?.label) && typeof t?.value === 'string' && t.value.trim());
    if (!typed.length) return no('There is no answer to send.');
    if (typed.some(t => t.value.length > TEXT_MAX)) return no('An answer can be at most 4,000 characters.');
    keepTyped(n, typed, root, now);
    updateJob(n, (m) => {
      clearAsk(m);
      (m.answered ||= []).push({ labels: typed.map(t => t.label), at: now });
      addStep(m, { words: typed.length === 1 ? 'You answered its question' : `You answered its ${typed.length} questions`, at: now });
    }, root);
    return ok({ words: ask.words });
  },

  retry(p, root, now) {
    for (const n of nums(p)) updateJob(n, (m, run) => {
      clearAsk(m);
      m.retryAt = now;
      // A site's refusal is gone with the try; the agent starts from the first page, and its refused
      // submits count again from none.
      delete run.pendingSubmit;
      delete m.refused;
    }, root);
    return ok();
  },

  // I sent it: a send that wasn't confirmed, which he finished himself (fixes-plan B4). Applied, as a
  // confirmed Submit is (form.mjs settle): the job's status, and the grant gone.
  'sent-by-hand'(p, root, now) {
    const [n] = nums(p);
    if (!int(n)) return no('That isn\'t a job.');
    if (!readJob(n, root).pendingSubmit) return no('No send is waiting to be confirmed.');
    updateJob(n, (m, run) => {
      run.submitted = { at: now, state: 'submitted', evidence: 'The person sent it themselves' };
      delete run.pendingSubmit;
      (run.events ||= []).push({ at: now, type: 'submit', state: 'submitted', evidence: 'The person sent it themselves' });
      clearAsk(m);
      finishSteps(m);
      addStep(m, { words: 'You sent it yourself', at: now });
    }, root);
    removeGrant(n, root);
    setStatus(root, n, 'applied', { now: new Date(now), by: 'sent by hand', note: `Sent by hand, marked in Morrow ${now.slice(0, 10)}` });
    return ok();
  },

  'fix-them'(p, root) {
    const list = buildJobs({ root }).rule?.nums || [];
    return ok({ nums: list });
  },

  answer(p, root, now) {
    if (typeof p.answer !== 'string' || typeof p.op !== 'string') return no('That isn\'t a change to Your answers.');
    if (typeof p.value === 'string' && p.value.length > TEXT_MAX) return no('An answer can be at most 4,000 characters.');
    return changeAnswer(p.answer, p.op, p.value, { root, now });
  },

  // ---- Find people
  'find-people'(p, root) {
    for (const n of nums(p)) setFinding(n, 'looking', root);
    return ok();
  },
  'found-person'(p, root, now) {
    const [n] = nums(p);
    const job = jobOf(n, root);
    try { return ok({ added: addContact(n, job?.company || p.company || '', p.person || {}, { root, now }) }); } catch (e) { return no(e.message); }
  },
  'find-done'(p, root) {
    const [n] = nums(p);
    const before = Number(p.before) || 0;
    const count = peopleFor(n, { company: jobOf(n, root)?.company || '', root }).length;
    setFinding(n, count > before ? null : 'none', root);
    return ok({ found: Math.max(0, count - before) });
  },
};

export const ACT_KINDS = Object.keys(ACTS);

// The acts only the owner makes, from the phone: they run only with the key the companion holds and passes
// as MORROW_ACT_KEY (an agent or an old companion without it is refused, and no grant is written).
export const OWNER_ACTS = new Set(['send', 'confirm', 'allow']);

// Run one act on data. `payload` is the act's own fields (nums, sheet, notes, ...).
export function doAct(kind, payload = {}, { root = ROOT, now = nowIso(), key = process.env.MORROW_ACT_KEY || '' } = {}) {
  if ((EXTERNAL_APPLICATION_ACTS.has(kind) || PEOPLE_SEARCH_ACTS.has(kind)) && !applicationAutomationAllowed(root)) return no(PACKETS_ONLY_MESSAGE);
  const fn = ACTS[kind];
  if (!fn) return no(`${kind} isn't something the computer does.`);
  if (OWNER_ACTS.has(kind) && !key) return no('Only the phone does that.');
  try { return fn(payload, root, now, key); } catch (e) { return no(`It didn't work: ${String(e.message || e).split('\n')[0].slice(0, 160)}`); }
}

// Used by the companion to tell a text-only fix: every open note is on an answer.
export const fixIsTextOnly = (num, root = ROOT) => openNotes(readJob(num, root).morrow || {}).every(n => n.label);
