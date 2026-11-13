// Resolve a job (or a bare posting URL) into everything an application needs: posting URL, posted
// date, tailored resume, and which ATS runs the form. Read from the job folders (data/jobs/<n>/).

import { existsSync } from 'fs';
import { join, relative } from 'path';
import { localDay, paths, rootOf } from '../root.mjs';
import { jobNumbers, readJob, readRun } from '../store/job.mjs';
import { changeJob, withStore } from '../store/write.mjs';

export const ROOT = rootOf();

// ATS families the apply tool has adapters for. `account` = the form sits behind a
// candidate account, which only the user can create or sign in to.
export const ATS = {
  greenhouse: { account: false },
  lever: { account: false },
  ashby: { account: false },
  workday: { account: true },
  icims: { account: true },
  smartrecruiters: { account: false },
  rippling: { account: false },
  oracle: { account: true },
  taleo: { account: true },
  dayforce: { account: true },
  successfactors: { account: true },
  ukg: { account: true }, // UKG Pro (UltiPro): Apply now goes to a sign-in page
  avature: { account: true },
  linkedin: { account: null },
  other: { account: null },
};

export function detectAts(url) {
  let u;
  try { u = new URL(url); } catch { return 'other'; }
  const host = u.hostname.toLowerCase();
  if (host.endsWith('greenhouse.io') || u.searchParams.has('gh_jid')) return 'greenhouse';
  if (host === 'jobs.lever.co' || host.endsWith('.lever.co')) return 'lever';
  if (host === 'jobs.ashbyhq.com' || u.searchParams.has('ashby_jid')) return 'ashby';
  if (host.includes('myworkdayjobs.com') || host.includes('myworkdaysite.com')) return 'workday';
  if (host.endsWith('icims.com')) return 'icims';
  if (host.includes('smartrecruiters.com')) return 'smartrecruiters';
  if (host === 'ats.rippling.com') return 'rippling';
  if (host.endsWith('oraclecloud.com')) return 'oracle';
  if (host.endsWith('taleo.net')) return 'taleo';
  if (host.includes('dayforcehcm.com')) return 'dayforce';
  if (host.includes('successfactors') || host.includes('sapsf')) return 'successfactors';
  if (host.endsWith('ultipro.com') || host.endsWith('ukg.net')) return 'ukg';
  if (host.endsWith('avature.net')) return 'avature';
  if (host.endsWith('linkedin.com')) return 'linkedin';
  return 'other';
}

export function parsePostedDate(value) {
  const m = String(value || '').match(/(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function daysBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

// One job.json as the apply code sees it. Paths are relative to the root.
export function jobView(j, root = ROOT, today = localDay(new Date())) {
  const r = rootOf(root);
  const dir = relative(r, paths(r).job(j.num));
  const url = j.applyUrl || j.url;
  const ats = url ? detectAts(url) : 'other';
  const has = (name) => existsSync(join(r, dir, name));
  const view = {
    num: j.num,
    company: j.company,
    role: j.role,
    score: typeof j.score === 'number' ? j.score : null,
    status: j.status,
    url,
    postingUrl: j.url,
    posted: j.posted,
    ageDays: j.posted ? daysBetween(j.posted, today) : null,
    ats,
    needsAccount: ATS[ats]?.account ?? null,
    resume: has('resume.pdf') ? join(dir, 'resume.pdf') : null,
    coverLetter: has('letter.pdf') ? join(dir, 'letter.pdf') : null,
    report: has('report.md') ? join(dir, 'report.md') : null,
    posting: has('posting.md') ? join(dir, 'posting.md') : null,
  };
  Object.defineProperty(view, '_root', { value: r });
  return view;
}

export function listJobs({ root = ROOT, today = localDay(new Date()) } = {}) {
  return jobNumbers(root).map(n => readJob(root, n)).filter(Boolean).map(j => jobView(j, root, today));
}

// `ref` is a job number ("12" / "#12") or a posting URL.
export function resolveJob(ref, opts = {}) {
  const s = String(ref).trim().replace(/^#/, '');
  if (/^\d+$/.test(s)) {
    const j = readJob(opts.root ?? ROOT, Number(s));
    if (!j) throw new Error(`no job #${s}`);
    return jobView(j, opts.root ?? ROOT, opts.today);
  }
  if (/^https?:\/\//.test(s)) {
    const job = listJobs(opts).find(j => (j.url && sameUrl(j.url, s)) || (j.postingUrl && sameUrl(j.postingUrl, s)));
    if (job) return job;
    return { num: null, company: null, role: null, score: null, status: null, url: s, posted: null,
      ageDays: null, ats: detectAts(s), needsAccount: ATS[detectAts(s)]?.account ?? null,
      resume: null, coverLetter: null, report: null };
  }
  throw new Error(`not a job number or URL: ${ref}`);
}

function sameUrl(a, b) {
  const norm = (x) => { try { const u = new URL(x); return (u.host + u.pathname).replace(/\/+$/, '').toLowerCase(); } catch { return x; } };
  return norm(a) === norm(b);
}

// The posting a form address belongs to: host and path, without a trailing /apply… (Workday's applyManually).
const postingKey = (x) => { try { const u = new URL(x); return (u.host + u.pathname).replace(/\/apply(\/.*)?$/i, '').replace(/\/+$/, '').toLowerCase(); } catch { return null; } };

// The other tracked jobs at that posting (November 1: #1756 was #1361's LinkedIn copy and found #1361's application).
export function samePosting(num, url, opts = {}) {
  const key = postingKey(url);
  if (!key) return [];
  return listJobs(opts).filter(j => j.num !== Number(num) && [j.url, j.postingUrl].some(u => u && postingKey(u) === key));
}

// Record where a job is actually applied to, when its URL is a job board or a careers page that hands
// off to another site: job.json's applyUrl, through the store. The note goes into the job's notes.
export function setApplyUrl(num, url, note = '', root = ROOT) {
  withStore(root, () => changeJob(root, num, (job) => {
    if (job.applyUrl === url) return null;
    job.applyUrl = url;
    const words = `apply at ${url}${note ? ` (${String(note).replace(/[\t\n]/g, ' ')})` : ''}`;
    job.notes = job.notes ? `${job.notes}; ${words}` : words;
    return job;
  }));
}

// What stands between the job and its form, for splitting batches.
export function wallOf(job) {
  return job.ats === 'linkedin' ? 'linkedin' : job.needsAccount === true ? 'account' : job.needsAccount === false ? 'none' : 'unknown';
}

// Job numbers whose apply run saw the posting closed (data/jobs/<n>/run.json).
export function closedNums(root = ROOT) {
  const out = new Set();
  for (const n of jobNumbers(root)) {
    if (readRun(root, n)?.events?.some(e => e.type === 'closed')) out.add(n);
  }
  return out;
}
