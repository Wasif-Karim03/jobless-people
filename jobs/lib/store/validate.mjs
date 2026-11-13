// What a job.json may hold (docs/store.md). Every write is checked before it lands; a job that fails says
// why in one line per problem.

export const STATES = ['evaluated', 'discarded', 'applied'];
export const FILES = ['report', 'posting', 'resume', 'letter'];
export const CLOSED_STATES = ['open', 'closed', 'unsure'];

// The fields of job.json, in the order they are written.
export const FIELDS = [
  'num', 'old', 'company', 'role', 'via', 'url', 'key', 'applyUrl', 'found', 'posted', 'score', 'decision',
  'location', 'workMode', 'status', 'applied', 'history', 'closed', 'notes', 'files', 'hash',
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s) => typeof s === 'string' && DATE.test(s) && !Number.isNaN(new Date(`${s}T00:00:00Z`).getTime())
  && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const isTime = (s) => typeof s === 'string' && !Number.isNaN(Date.parse(s)) && /^\d{4}-\d{2}-\d{2}T/.test(s);
export const isUrl = (s) => { try { return ['http:', 'https:'].includes(new URL(s).protocol); } catch { return false; } };
const text = (v) => typeof v === 'string' && v.trim() !== '';
const textOrNull = (v) => v === null || typeof v === 'string';

export function problems(job) {
  const out = [];
  const bad = (field, why) => out.push(`${field}: ${why}`);
  if (!job || typeof job !== 'object' || Array.isArray(job)) return ['the job is not an object'];
  for (const k of Object.keys(job)) if (!FIELDS.includes(k)) bad(k, 'unknown field');
  if (!Number.isInteger(job.num) || job.num < 1) bad('num', 'a whole number from 1');
  if (!(job.old === null || (Number.isInteger(job.old) && job.old > 0))) bad('old', 'a whole number or null');
  if (!text(job.company)) bad('company', 'required');
  if (!text(job.role)) bad('role', 'required');
  if (!textOrNull(job.via)) bad('via', 'text or null');
  if (!isUrl(job.url)) bad('url', 'an http(s) address is required');
  if (!text(job.key)) bad('key', 'required');
  if (!(job.applyUrl === null || isUrl(job.applyUrl))) bad('applyUrl', 'an http(s) address or null');
  if (!isDate(job.found)) bad('found', 'a date, YYYY-MM-DD');
  if (!(job.posted === null || isDate(job.posted))) bad('posted', 'a date, YYYY-MM-DD, or null');
  if (!(job.score === null || (typeof job.score === 'number' && job.score >= 0 && job.score <= 5))) bad('score', 'a number from 0 to 5, or null');
  for (const f of ['decision', 'location', 'workMode']) if (!textOrNull(job[f])) bad(f, 'text or null');
  if (!STATES.includes(job.status)) bad('status', `one of ${STATES.join(', ')}`);
  if (job.applied !== null) {
    if (!job.applied || !isDate(job.applied.date) || !text(job.applied.source) || Object.keys(job.applied).some(k => !['date', 'source'].includes(k))) bad('applied', '{ date, source } or null');
  }
  if (job.status === 'applied' && !job.applied) bad('applied', 'required when the status is applied');
  if (!Array.isArray(job.history)) bad('history', 'a list');
  else job.history.forEach((e, i) => {
    if (!e || !isTime(e.at) || !(e.from === null || STATES.includes(e.from)) || !STATES.includes(e.to) || !text(e.by)
      || Object.keys(e).some(k => !['at', 'from', 'to', 'by', 'note'].includes(k))) bad(`history[${i}]`, '{ at, from, to, by, note? }');
  });
  if (job.closed !== null) {
    const c = job.closed;
    if (!c || !CLOSED_STATES.includes(c.state) || !(c.checkedAt === null || isTime(c.checkedAt))
      || ['at', 'putBackAt'].some(k => c[k] !== undefined && !isTime(c[k]))
      || Object.keys(c).some(k => !['state', 'checkedAt', 'why', 'at', 'putBackAt'].includes(k))) bad('closed', '{ state, checkedAt, why?, at?, putBackAt? } or null');
  }
  if (typeof job.notes !== 'string') bad('notes', 'text');
  if (!job.files || typeof job.files !== 'object' || Object.keys(job.files).some(k => !FILES.includes(k)) || FILES.some(k => typeof job.files[k] !== 'boolean')) {
    bad('files', `{ ${FILES.join(', ')} } as true or false`);
  }
  return out;
}
