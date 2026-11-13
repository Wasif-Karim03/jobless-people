#!/usr/bin/env node
// The one command that writes the store (docs/command.md): every write takes the lock, reads, changes,
// validates, writes temp-then-rename with the hash, and touches data/jobs/.changed. Also the reads the
// companion and the agents use.
//
//   job add --url <u> --company <c> --role <r> --report <file|-> [--score --decision --posted --found
//           --via --location --work-mode --apply-url --old --by]
//   job status <n> <evaluated|discarded|applied> [--note <text>] [--date <YYYY-MM-DD>] [--by <who>]
//   job note <n> <text>
//   job file <n> <report|posting|resume|letter> <path>
//   job run <n> '<json merge patch>'
//   job person add <n> | --no-job  --name <x> --company <c> [--title --kind --linkedin --email --school --degree --note --checked]
//   job person check --name <x> --company <c> | --linkedin <url>  --as <current|left|unsure> [--title --email --school --note]
//   job person set <who> [--name --company --title --kind --linkedin --email --school --degree --note] [--clear <field,…>]
//   job person merge <keep> <fold in>     job person remove <who>      (who: "Name @ Company" or a LinkedIn page)
//   (--school yes|no: went to the person's school; --owu is its old name)
//   job forget --url <u> --company <c> --role <r> --why <scored-low|stale|discarded|closed> [--report <file> (required for scored-low)]
//   job leave --work <work.json> [--dry-run]
//   job seen <url> [--company <c> --role <r>]     job list     job show <n>
//   job view     job check     job epoch [--bump]
//
// --json prints one JSON document on the last line of stdout; --dry-run writes nothing.
// Exit: 0 done, 1 refused or usage, 2 no such job, 3 already known, 4 the lock was busy too long.
// JOB_SEARCH_ROOT picks the root; JOB_SEARCH_NOW stands in for now.

import { copyFileSync, existsSync, readFileSync, rmSync } from 'fs';
import { extname, join } from 'path';
import { localDay, nowOf, paths, rootOf } from '../lib/root.mjs';
import { isMainModule } from '../lib/shared/is-main-module.mjs';
import { changeJob, changeStatus, missing, withStore } from '../lib/store/write.mjs';
import { writeAtomic } from '../lib/store/atomic.mjs';
import { peekCounter, takeNumber } from '../lib/store/counter.mjs';
import { StoreError, jobNumbers, mergePatch, readJob, readRun, writeJob } from '../lib/store/job.mjs';
import { addPerson, checkOne, mergePeople, parseWho, removePerson, setPerson } from '../lib/store/people.mjs';
import { OUTCOMES, appendMemory, known, urlKey } from '../lib/store/memory.mjs';
import { leave } from '../lib/store/archive.mjs';
import { writeView } from '../lib/store/view.mjs';
import { checkStore } from '../lib/store/check.mjs';
import { checkMachineSummary, decisionKey } from '../lib/view/machine-summary.mjs';
import { bumpEpoch, readEpoch } from '../lib/store/stamp.mjs';
import { verifyDocumentManifest } from '../lib/cv/document-validation.mjs';

const VALUE_FLAGS = new Set(['url', 'company', 'role', 'report', 'score', 'decision', 'posted', 'found', 'via', 'location', 'work-mode',
  'apply-url', 'old', 'by', 'note', 'date', 'name', 'title', 'kind', 'linkedin', 'email', 'owu', 'school', 'degree', 'why', 'work', 'as', 'clear', 'validation']);
const BOOL_FLAGS = new Set(['json', 'dry-run', 'bump', 'checked', 'no-job']);

const usage = (why) => new StoreError('usage', why, 1);

export function parseArgs(argv) {
  const args = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { args.push(a); continue; }
    const name = a.slice(2);
    if (BOOL_FLAGS.has(name)) flags[name] = true;
    else if (VALUE_FLAGS.has(name)) {
      if (i + 1 >= argv.length) throw usage(`--${name} needs a value`);
      flags[name] = argv[++i];
    } else throw usage(`unknown flag --${name}`);
  }
  // --school is the people column owu (went to the person's school); --owu is its old name.
  if (flags.school !== undefined) { flags.owu ??= flags.school; delete flags.school; }
  return { args, flags };
}

const jobNum = (s) => {
  if (!/^[1-9]\d*$/.test(String(s ?? ''))) throw usage(`not a job number: ${s ?? '(none)'}`);
  return Number(s);
};

const appendNote = (notes, text) => (notes ? `${notes}; ${text}` : text);

const VERBS = {
  add(root, { flags }, { now, input, dryRun }) {
    for (const f of ['url', 'company', 'role', 'report']) if (!flags[f]) throw usage(`add needs --${f}`);
    const report = flags.report === '-' ? input() : (() => { try { return readFileSync(flags.report, 'utf8'); } catch { throw usage(`can't read the report at ${flags.report}`); } })();
    if (!report.trim()) throw new StoreError('invalid', 'not written: the report is empty');
    // The report's Machine Summary is the score and decision; a flag may only repeat it.
    const summary = checkMachineSummary(report);
    if (summary.problems.length) throw new StoreError('invalid', `not written: the Machine Summary — ${summary.problems.join('; ')}`);
    const flagScore = flags.score === undefined ? null : Number(flags.score);
    if (flagScore !== null && !Number.isNaN(flagScore) && flagScore !== summary.score) throw usage(`--score ${flags.score}, but the Machine Summary says ${summary.score}`);
    if (flags.decision !== undefined && decisionKey(flags.decision, { strict: true }) !== summary.decision) throw usage(`--decision ${flags.decision}, but the Machine Summary says ${summary.decision}`);
    const score = flagScore ?? summary.score;
    flags.decision = summary.decision;
    const today = localDay(now);
    const job = {
      num: 0, old: flags.old ? Number(flags.old) : null, company: flags.company.trim(), role: flags.role.trim(), via: flags.via ?? null,
      url: flags.url, key: urlKey(flags.url), applyUrl: flags['apply-url'] ?? null, found: flags.found ?? today, posted: flags.posted ?? null,
      score: Number.isNaN(score) ? flags.score : score, decision: flags.decision ?? null, location: flags.location ?? null,
      workMode: flags['work-mode'] ?? null, status: 'evaluated', applied: null,
      history: [{ at: now.toISOString(), from: null, to: 'evaluated', by: flags.by || 'job add' }],
      closed: null, notes: '', files: { report: true, posting: false, resume: false, letter: false },
    };
    return withStore(root, () => {
      const seen = known(root, { url: flags.url, company: flags.company, role: flags.role });
      if (seen) {
        const where = seen.where === 'memory' ? `in memory (${seen.outcome} ${seen.date}${seen.old ? `, old #${seen.old}` : ''})` : `#${seen.num} in data/${seen.where}/`;
        throw Object.assign(new StoreError('known', `already known: ${where}`, 3), { known: seen });
      }
      job.num = peekCounter(root);
      const { job: written } = writeJob(root, job, { dryRun: true }); // validate before a number is taken or a file lands
      const identity = checkMachineSummary(report, { company: flags.company, role: flags.role });
      if (identity.problems.length) throw new StoreError('invalid', `not written: the Machine Summary — ${identity.problems.join('; ')}`);
      if (!dryRun) {
        takeNumber(root);
        writeAtomic(join(paths(root).job(job.num), 'report.md'), report);
        writeJob(root, job);
      }
      return { num: job.num, job: written, words: `#${job.num} ${job.company}: ${job.role}` };
    }, { dryRun });
  },

  status(root, { args, flags }, { now, dryRun }) {
    const n = jobNum(args[0]);
    const to = args[1];
    return withStore(root, () => {
      const out = changeStatus(root, n, to, { now, by: flags.by || 'job status', date: flags.date, note: flags.note, dryRun });
      return { num: n, status: to, changed: out.changed, wrote: out.wrote, words: out.changed ? `#${n} is ${to}` : `#${n} was already ${to}` };
    }, { dryRun });
  },

  note(root, { args }, { dryRun }) {
    const n = jobNum(args[0]);
    const text = args.slice(1).join(' ').trim();
    if (!text) throw usage('note needs the text');
    return withStore(root, () => {
      const out = changeJob(root, n, (job) => { job.notes = appendNote(job.notes, text); return job; }, { dryRun });
      return { num: n, notes: out.job.notes, wrote: out.wrote, words: `#${n}: noted` };
    }, { dryRun });
  },

  file(root, { args, flags }, { dryRun }) {
    const n = jobNum(args[0]);
    const kind = args[1];
    const from = args[2];
    if (!from) throw usage('file needs <n> <report|posting|resume|letter> <path>');
    const ext = extname(from).toLowerCase();
    const names = { report: { '.md': 'report.md' }, posting: { '.md': 'posting.md', '.txt': 'posting.md' },
      resume: { '.pdf': 'resume.pdf', '.tex': 'resume.tex', '.json': 'resume.json' }, letter: { '.pdf': 'letter.pdf', '.html': 'letter.html' } };
    if (!names[kind]) throw usage('the kind is report, posting, resume or letter');
    const name = names[kind][ext];
    if (!name) throw usage(`a ${kind} is ${Object.keys(names[kind]).join(' or ')}, not ${ext || 'a file with no extension'}`);
    if (!existsSync(from)) throw usage(`no file at ${from}`);
    return withStore(root, () => {
      const candidateDocument = ['resume', 'letter'].includes(kind);
      const validationPath = join(paths(root).job(n), `${kind}.validation.json`);
      let validation = null;
      try {
        const policyPath = join(root, 'config', 'document-policy.json');
        const policy = existsSync(policyPath) ? JSON.parse(readFileSync(policyPath, 'utf8')) : {};
        if (candidateDocument && ext === '.pdf' && policy.requireValidatedPdf === true && !flags.validation) {
          throw new Error('PDF filing requires --validation <manifest.json>; run scripts/cv/validate-document.mjs first');
        }
        if (flags.validation) {
          if (!candidateDocument || ext !== '.pdf') throw new Error('--validation applies to resume/letter PDFs');
          validation = JSON.parse(readFileSync(flags.validation, 'utf8'));
          const sourceName = kind === 'resume' ? 'resume.tex' : 'letter.html';
          verifyDocumentManifest(validation, { pdf: from, source: join(paths(root).job(n), sourceName), root, kind });
        }
      } catch (e) { throw usage(`document validation: ${e.message}`); }
      // Read report bytes once: validate the same snapshot that will be filed.
      const reportBytes = kind === 'report' ? readFileSync(from) : null;
      const out = changeJob(root, n, (job) => {
        if (reportBytes) {
          const summary = checkMachineSummary(reportBytes.toString('utf8'), { company: job.company, role: job.role });
          if (summary.problems.length) throw new StoreError('invalid', `not written: the Machine Summary — ${summary.problems.join('; ')}`);
          job.score = summary.score;
          job.decision = summary.decision;
        }
        if (!dryRun) {
          writeAtomic(join(paths(root).job(n), name), reportBytes ?? readFileSync(from));
          if (candidateDocument && ['.pdf', '.tex', '.html'].includes(ext)) {
            if (validation) writeAtomic(validationPath, JSON.stringify(validation, null, 2) + '\n');
            else rmSync(validationPath, { force: true });
          }
        }
        const has = (f) => dryRun ? f === name || existsSync(join(paths(root).job(n), f)) : existsSync(join(paths(root).job(n), f));
        job.files = { report: has('report.md'), posting: has('posting.md'), resume: has('resume.pdf'), letter: has('letter.pdf') };
        return job;
      }, { dryRun });
      return { num: n, file: name, files: out.job.files, wrote: out.wrote, words: `#${n}: ${name}` };
    }, { dryRun });
  },

  run(root, { args }, { dryRun }) {
    const n = jobNum(args[0]);
    let patch;
    try { patch = JSON.parse(args[1] ?? ''); } catch { throw usage('run needs a JSON object (a merge patch)'); }
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw usage('run needs a JSON object (a merge patch)');
    // The submit's record is the submit's own: an agent can't mark a job sent through run.
    if ('submitted' in patch || 'pendingSubmit' in patch) throw usage('run: form.mjs writes submitted and pendingSubmit, never run');
    return withStore(root, () => {
      if (!readJob(root, n, { verify: true })) throw missing(n);
      const run = mergePatch(readRun(root, n) || {}, patch);
      if (!dryRun) writeAtomic(join(paths(root).job(n), 'run.json'), JSON.stringify(run, null, 2) + '\n');
      return { num: n, run, words: `#${n}: run.json updated` };
    }, { dryRun });
  },

  person(root, { args, flags }, { now, dryRun }) {
    if (args[0] === 'check') {
      if (!flags.linkedin && !(flags.name && flags.company)) throw usage('person check needs --name and --company, or --linkedin');
      return withStore(root, () => {
        const { person } = checkOne(root, { name: flags.name, company: flags.company, linkedin: flags.linkedin },
          { as: flags.as, title: flags.title, email: flags.email, owu: flags.owu, linkedin: flags.linkedin, note: flags.note }, { today: localDay(now), dryRun });
        return { person, words: `${person.name} (${person.company}): ${person.check} on ${person.checked}` };
      }, { dryRun });
    }
    const FIELDS = ['name', 'company', 'title', 'kind', 'linkedin', 'email', 'owu', 'degree', 'note'];
    const given = () => Object.fromEntries(FIELDS.filter(k => flags[k] !== undefined).map(k => [k, flags[k]]));
    const label = (p) => `${p.name} @ ${p.company}`;
    if (args[0] === 'set') {
      if (!args[1]) throw usage('person set "<Name @ Company>"|<linkedin> [--name --company --title …] [--clear <field,…>]');
      const clear = String(flags.clear || '').split(',').map(s => s.trim()).filter(Boolean);
      return withStore(root, () => {
        const { person, changed } = setPerson(root, parseWho(args[1]), given(), clear, { dryRun });
        const set = changed.filter(k => !clear.includes(k));
        return { person, words: `${label(person)}: ${[set.length && `set ${set.join(', ')}`, clear.length && `cleared ${clear.join(', ')}`].filter(Boolean).join('; ')}` };
      }, { dryRun });
    }
    if (args[0] === 'merge') {
      if (!args[1] || !args[2]) throw usage('person merge "<keep: Name @ Company>"|<linkedin> "<fold in>"|<linkedin>');
      return withStore(root, () => {
        const { person } = mergePeople(root, parseWho(args[1]), parseWho(args[2]), { dryRun });
        return { person, words: `merged into ${label(person)}${person.jobs.length ? `, for #${person.jobs.join(', #')}` : ''}` };
      }, { dryRun });
    }
    if (args[0] === 'remove') {
      if (!args[1]) throw usage('person remove "<Name @ Company>"|<linkedin>');
      return withStore(root, () => {
        const { person } = removePerson(root, parseWho(args[1]), { dryRun });
        return { person, words: `removed ${label(person)}` };
      }, { dryRun });
    }
    if (args[0] !== 'add') throw usage('person add|check|set|merge|remove (docs/command.md)');
    if (flags['no-job'] && args[1]) throw usage('person add: a job number or --no-job, not both');
    const n = flags['no-job'] ? null : jobNum(args[1]);
    return withStore(root, () => {
      if (n != null && !readJob(root, n)) throw missing(n);
      const fields = given();
      // A fresh find read on their page; with --school it read Education too.
      if (flags.checked) Object.assign(fields, { check: 'current', checked: localDay(now), ...(flags.owu ? { owuSeen: localDay(now) } : {}) });
      const { person, added } = addPerson(root, n, fields, { today: localDay(now), dryRun });
      return { num: n, person, added, words: `${person.name}: ${added ? 'added' : 'merged'} ${n == null ? `at ${person.company}, no job` : `for #${n}`}` };
    }, { dryRun });
  },

  forget(root, { flags }, { now, dryRun }) {
    for (const f of ['url', 'company', 'role', 'why']) if (!flags[f]) throw usage(`forget needs --${f}`);
    if (!OUTCOMES.includes(flags.why) || flags.why === 'applied') throw usage('--why is scored-low, stale, discarded or closed');
    if (flags.why === 'scored-low') {
      if (!flags.report) throw usage('scored-low needs --report <decision.md>; unresolved evidence must not become rejection memory');
      let report;
      try { report = readFileSync(flags.report, 'utf8'); } catch { throw usage('cannot read scored-low decision report'); }
      const summary = checkMachineSummary(report, { company: flags.company, role: flags.role, rejection: true });
      if (summary.problems.length) throw new StoreError('invalid', `not remembered: ${summary.problems.join('; ')}`);
    }
    return withStore(root, () => {
      const seen = known(root, flags);
      if (seen && seen.where !== 'memory') throw new StoreError('known', `#${seen.num} has a folder in data/${seen.where}/: set its status instead`, 3);
      if (seen) return { line: null, wrote: false, words: `already in memory (${seen.outcome} ${seen.date})` };
      const line = appendMemory(root, { url: flags.url, key: urlKey(flags.url), applyKey: null, company: flags.company, role: flags.role,
        outcome: flags.why, date: localDay(now), num: null, old: null }, { dryRun });
      return { line, words: `remembered: ${flags.company}, ${flags.role} (${flags.why})` };
    }, { dryRun });
  },

  leave(root, { flags }, { now, dryRun }) {
    if (!flags.work) throw usage('leave needs --work <work.json>');
    let work;
    try { work = JSON.parse(readFileSync(flags.work, 'utf8')); } catch { throw usage(`can't read the work file at ${flags.work}`); }
    const nums = Array.isArray(work) ? work : Array.isArray(work?.jobs) ? work.jobs.map(j => j?.num ?? j) : Object.keys(work || {});
    const inWork = new Set(nums.map(Number).filter(Number.isInteger));
    return withStore(root, () => {
      const plan = leave(root, { now, work: inWork, dryRun });
      const moved = plan.filter(s => s.action !== 'kept');
      return { plan, wrote: !dryRun && moved.length > 0, words: moved.length ? moved.map(s => `#${s.num} ${s.action} (${s.outcome})`).join('\n') : 'nothing leaves' };
    }, { dryRun });
  },

  seen(root, { args, flags }) {
    if (!args[0] && !(flags.company && flags.role)) throw usage('seen needs a URL, or --company and --role');
    const hit = known(root, { url: args[0], company: flags.company, role: flags.role });
    return { known: hit, words: hit ? (hit.where === 'memory' ? `in memory: ${hit.outcome} ${hit.date}` : `#${hit.num} in data/${hit.where}/ (${hit.status})`) : 'not seen' };
  },

  list(root) {
    const jobs = jobNumbers(root).map(n => readJob(root, n)).filter(Boolean);
    return { epoch: readEpoch(root), jobs, words: jobs.map(j => `#${j.num} ${j.status} ${j.company}: ${j.role}`).join('\n') || 'no jobs' };
  },

  show(root, { args }) {
    const n = jobNum(args[0]);
    const job = readJob(root, n) || readJob(root, n, { where: 'archive' });
    if (!job) throw missing(n);
    return { job, run: readRun(root, n), words: JSON.stringify(job, null, 2) };
  },

  view(root, _parsed, { dryRun }) {
    return withStore(root, () => {
      const { changed, handEdited } = writeView(root, { dryRun });
      return { changed, handEdited, wrote: false, words: `${handEdited ? 'data/applications.md had been edited by hand; rewritten. ' : ''}${changed ? 'view written' : 'view unchanged'}` };
    }, { dryRun });
  },

  check(root) {
    const found = checkStore(root);
    if (found.length) throw Object.assign(new StoreError('problems', found.join('\n'), 1), { problems: found });
    return { problems: [], words: 'the store is sound' };
  },

  epoch(root, { flags }, { dryRun }) {
    if (!flags.bump) return { epoch: readEpoch(root), words: String(readEpoch(root)) };
    return withStore(root, () => {
      const epoch = dryRun ? readEpoch(root) + 1 : bumpEpoch(root);
      return { epoch, words: String(epoch) };
    }, { dryRun });
  },
};

// The command as a function, for tests and in-process callers: { code, stdout, stderr }.
export async function job(argv, { root, now, input } = {}) {
  const r = rootOf(root);
  let flags = {};
  try {
    const parsed = parseArgs(argv);
    flags = parsed.flags;
    const verb = VERBS[parsed.args[0]];
    if (!verb) throw usage(`unknown verb: ${parsed.args[0] ?? '(none)'}; see docs/command.md`);
    const result = await verb(r, { args: parsed.args.slice(1), flags }, {
      now: nowOf(now), dryRun: !!flags['dry-run'], input: input || (() => readFileSync(0, 'utf8')),
    });
    const { words, wrote: _w, ...data } = result;
    return { code: 0, stdout: flags.json ? JSON.stringify({ ok: true, ...data }) : words, stderr: '' };
  } catch (e) {
    if (!(e instanceof StoreError)) throw e;
    const data = { ok: false, code: e.code, error: e.message, ...(e.known ? { known: e.known } : {}), ...(e.problems ? { problems: e.problems } : {}) };
    return { code: e.exit, stdout: flags.json ? JSON.stringify(data) : '', stderr: e.message };
  }
}

if (isMainModule(import.meta.url)) {
  const out = await job(process.argv.slice(2));
  if (out.stdout) process.stdout.write(out.stdout + '\n');
  if (out.stderr) process.stderr.write(out.stderr + '\n');
  process.exitCode = out.code;
}
