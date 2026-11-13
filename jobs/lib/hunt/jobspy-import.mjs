// Offline adapter for JobSpy record exports. Never scrapes, evaluates or submits a job.
import { createHash } from 'node:crypto';
import { normalizeUrl } from './url-key.mjs';

export const IMPORT_LIMITS = Object.freeze({ bytes: 8_000_000, rows: 10_000, columns: 100 });
const text = value => typeof value === 'string' ? value.trim() : '';
const digest = value => createHash('sha256').update(value).digest('hex');
const number = value => value === null || value === undefined || value === '' || typeof value === 'boolean' ? null : Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;

// Strict RFC4180-style CSV with quoted multiline fields; no eval/formula execution.
export function parseJobSpyCsv(input) {
  if (Buffer.byteLength(input) > IMPORT_LIMITS.bytes) throw new Error('JobSpy export exceeds byte limit');
  const rows = []; let row = [], field = '', quoted = false, closed = false;
  const endField = () => { row.push(field); field = ''; closed = false; if (row.length > IMPORT_LIMITS.columns) throw new Error('Too many CSV columns'); };
  const endRow = () => { endField(); if (row.some(v => v !== '')) rows.push(row); row = []; if (rows.length > IMPORT_LIMITS.rows + 1) throw new Error('Too many JobSpy rows'); };
  input = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) { if (ch === '"') { if (input[i+1] === '"') { field += '"'; i++; } else { quoted = false; closed = true; } } else field += ch; continue; }
    if (ch === ',') { endField(); continue; }
    if (ch === '\n' || ch === '\r') { if (ch === '\r' && input[i+1] === '\n') i++; endRow(); continue; }
    if (ch === '"' && field === '' && !closed) { quoted = true; continue; }
    if (closed || ch === '"') throw new Error('Malformed CSV quoting');
    field += ch;
  }
  if (quoted) throw new Error('Unterminated CSV quote');
  if (field !== '' || row.length || closed) endRow();
  if (!rows.length) throw new Error('CSV header missing');
  const headers = rows.shift().map(h => h.trim());
  if (headers.some(h => !h) || new Set(headers).size !== headers.length) throw new Error('CSV headers must be nonempty and unique');
  return rows.map((values, i) => {
    if (values.length !== headers.length) throw new Error(`CSV row ${i+2} has wrong column count`);
    return Object.fromEntries(headers.map((h,j) => [h,values[j]]));
  });
}

function postingUrl(value) {
  if (!text(value)) return null;
  try { const u = new URL(value); return ['http:','https:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
function date(value) {
  if (!text(value) || !/^\d{4}-\d{2}-\d{2}(?:$|T| )/.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === value.slice(0,10) ? ms : null;
}
function messages(value, name) {
  if (value === undefined) return [];
  if (!Array.isArray(value) && (!value || typeof value !== 'object')) throw new Error(`${name} must be an array or site-keyed object`);
  return value; // Preserve the producer's details, including which site failed.
}

/** Source-aware conversion. Yearly pay can enter existing annual salary filters;
 * other intervals remain raw rather than silently assume hours/weeks per year. */
export function importJobSpy(input, { format = 'json', observedAt, sourceName = 'JobSpy export' } = {}) {
  if (typeof input !== 'string' || Buffer.byteLength(input) > IMPORT_LIMITS.bytes) throw new Error('JobSpy export must be text within byte limit');
  if (!['json','csv','jsonl'].includes(format)) throw new Error('Format must be json, jsonl or csv');
  if (typeof observedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(observedAt) || !Number.isFinite(Date.parse(observedAt))) throw new Error('An explicit ISO observedAt timestamp with timezone is required');
  const observed = new Date(observedAt).toISOString();
  let payload;
  try { payload = format === 'csv' ? parseJobSpyCsv(input) : format === 'jsonl' ? input.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l)) : JSON.parse(input); }
  catch (e) { throw new Error(`Invalid JobSpy ${format}: ${e.message}`); }
  const rows = Array.isArray(payload) ? payload : payload?.jobs;
  if (!Array.isArray(rows) || rows.length > IMPORT_LIMITS.rows) throw new Error('JobSpy payload must contain at most 10000 records (array or jobs[])');
  const errors = Array.isArray(payload) ? [] : messages(payload.errors, 'errors');
  const warnings = Array.isArray(payload) ? [] : messages(payload.warnings, 'warnings');
  const jobs = [], rejected = [], duplicates = [], seen = new Map();
  rows.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { rejected.push({index, reason:'record must be an object', raw}); return; }
    const title = text(raw.title), company = text(raw.company), url = postingUrl(raw.job_url);
    if (!title || !company || !url) { rejected.push({index, reason:'title, company and http(s) job_url without credentials required', raw}); return; }
    const key = normalizeUrl(url);
    const site = text(raw.site) || 'unknown';
    // Never merge people/companies or role names: only the existing exact URL key.
    if (seen.has(key)) { duplicates.push({index, firstIndex:seen.get(key), key, raw}); return; }
    seen.set(key,index);
    const min = number(raw.min_amount), max = number(raw.max_amount), interval = text(raw.interval).toLowerCase(), currency = text(raw.currency).toUpperCase();
    const issues = [];
    if (raw.date_posted && date(raw.date_posted) === null) issues.push('invalid_posted_date');
    const hasPay = min !== null || max !== null;
    if (hasPay && !['year','yearly','annual'].includes(interval)) issues.push('nonannual_salary_not_converted');
    if (hasPay && !/^[A-Z]{3}$/.test(currency)) issues.push('unknown_salary_currency');
    if (min !== null && max !== null && min > max) issues.push('reversed_salary_range');
    const annual = hasPay && ['year','yearly','annual'].includes(interval) && /^[A-Z]{3}$/.test(currency) && !(min !== null && max !== null && min > max);
    const rowHash = digest(JSON.stringify(raw));
    jobs.push({title, company, url, location:text(raw.location), description:text(raw.description), postedAt:date(raw.date_posted) ?? undefined,
      source:`jobspy:${site}`, sourceId:text(raw.id) || null, importId:digest(`${site}\n${text(raw.id) || key}`),
      salary:annual ? {min:min ?? max, max:max ?? min, currency} : null,
      compensation:{min,max,currency:currency || null,interval:interval || null,annualized:false},
      provenance:{producer:'JobSpy',sourceName,observedAt:observed,row:index,rowSha256:rowHash,raw},
      validation:{state:'requires_evaluation',liveness:'unchecked',issues},
      note:`Imported JobSpy record; eligibility/liveness unchecked; source row ${index}; sha256 ${rowHash}`});
  });
  const hasErrors = Array.isArray(errors) ? errors.length > 0 : Object.keys(errors).length > 0;
  return {schemaVersion:1,stage:'discovery-import',status:hasErrors || rejected.length ? 'partial' : 'complete',observedAt:observed,inputSha256:digest(input),sourceName,
    counts:{input:rows.length,accepted:jobs.length,rejected:rejected.length,duplicates:duplicates.length},errors,warnings,jobs,rejected,duplicates,
    limitations:['Imported source records are not verified live or eligible.','CSV/record arrays cannot carry producer errors; absent errors do not prove complete search coverage.','Nonannual compensation is not annualized and must not be compared as annual pay.']};
}
