// Y Combinator startup jobs: pure parsing helpers (no network).
//
// Sources are public pages only. The hiring-company list comes from the community
// yc-oss mirror of YC's public directory; each company's jobs come from its public
// https://www.ycombinator.com/companies/<slug>/jobs page, whose server render embeds the
// postings as JSON in a `data-page` attribute. No login is used. Applying happens through
// YC's Work at a Startup sign-in, which the owner does personally.
//
// YC reports dates only as relative text ("4 days", "about 1 month"). Rows therefore carry
// an *approximate* date derived from `lastActive` (when the role was last active), and the
// note says so. It is not an original publication date.

export const YC_HIRING_URL = 'https://yc-oss.github.io/api/companies/hiring.json';
export const YC_ORIGIN = 'https://www.ycombinator.com';
const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
const MAX_PAGE_JSON = 3_000_000;
const DAY = 86_400_000;

const decode = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Parse the JSON props embedded in a YC page's `data-page` attribute, or null. */
export function ycPageProps(html) {
  const m = /\bdata-page="([^"]*)"/.exec(String(html || ''));
  if (!m || m[1].length > MAX_PAGE_JSON) return null;
  try {
    const page = JSON.parse(decode(m[1]));
    return page && typeof page === 'object' && page.props && typeof page.props === 'object' ? page.props : null;
  } catch { return null; }
}

const US_REGIONS = new Set(['United States of America', 'America / Canada', 'Remote', 'Fully Remote', 'Partly Remote']);

/** Active hiring YC companies with US/remote presence, from the public directory mirror. */
export function ycHiringCompanies(payload) {
  if (!Array.isArray(payload)) return [];
  const out = [], seen = new Set();
  for (const c of payload) {
    if (!c || typeof c !== 'object' || c.isHiring === false) continue;
    if (c.status && !['Active', 'Public'].includes(c.status)) continue;
    const slug = typeof c.slug === 'string' ? c.slug.trim().toLowerCase() : '';
    if (!SLUG.test(slug) || seen.has(slug)) continue;
    const regions = Array.isArray(c.regions) ? c.regions.filter(r => typeof r === 'string') : [];
    if (regions.length && !regions.some(r => US_REGIONS.has(r))) continue;
    seen.add(slug);
    out.push({
      slug,
      name: typeof c.name === 'string' ? c.name.trim().slice(0, 200) : slug,
      batch: typeof c.batch === 'string' ? c.batch.slice(0, 40) : '',
      teamSize: Number.isInteger(c.team_size) && c.team_size >= 0 ? c.team_size : null,
      tags: Array.isArray(c.tags) ? c.tags.filter(t => typeof t === 'string').slice(0, 20) : [],
      locations: typeof c.all_locations === 'string' ? c.all_locations.slice(0, 300) : '',
    });
  }
  return out;
}

const UNIT = { minute: 60_000, hour: 3_600_000, day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY };

/** "4 days" / "about 1 month" / "less than a minute" → age in ms, or null when unreadable. */
export function relativeAgeMs(text) {
  const s = String(text || '').toLowerCase().trim();
  if (!s) return null;
  if (/less than a minute|just now|today/.test(s)) return 0;
  const m = /(?:(\d+)|\b(a|an|one)\b)\s+(minute|hour|day|week|month|year)s?/.exec(s);
  if (!m) return null;
  const n = m[1] ? Number(m[1]) : 1;
  return Number.isFinite(n) ? n * UNIT[m[3]] : null;
}

/** "Any (new grads ok)" → 0, "1+ years" → 1, "3+ years" → 3; null when unknown. */
export function minExperienceYears(text) {
  const s = String(text || '').toLowerCase();
  if (!s.trim()) return null;
  if (/new grad|any/.test(s)) return 0;
  const m = /(\d+)\s*\+?\s*(?:-\s*\d+\s*)?years?/.exec(s);
  return m ? Number(m[1]) : null;
}

const plain = (v, max) => typeof v === 'string' ? v.replace(/[\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** Normalize one public YC job posting into a discovery row, or null when unusable. */
export function ycOffer(job, company, { now = new Date() } = {}) {
  if (!job || typeof job !== 'object' || typeof job.url !== 'string') return null;
  const path = job.url.startsWith('/') ? job.url : '';
  const m = /^\/companies\/([a-z0-9-]+)\/jobs\/[A-Za-z0-9-]+$/.exec(path);
  if (!m || (company?.slug && m[1] !== company.slug)) return null;
  const title = plain(job.title, 300);
  if (!title) return null;
  // The row date is when the role was created (closest to a posting date); last activity is only a fallback,
  // so a year-old opening that was merely touched recently does not look new or stay in the window forever.
  const activeAge = relativeAgeMs(job.lastActive), createdAge = relativeAgeMs(job.createdAt);
  const age = createdAge ?? activeAge;
  const posted = age == null ? '' : new Date(now.getTime() - age).toISOString().slice(0, 10);
  const experience = minExperienceYears(job.minExperience);
  const facts = [
    'YC' + (job.companyBatchName || company?.batch ? ' ' + plain(job.companyBatchName || company.batch, 20) : ''),
    company?.teamSize != null ? `team ${company.teamSize}` : '',
    job.minExperience ? 'experience ' + plain(job.minExperience, 40) : '',
    job.visa ? plain(job.visa, 60) : '',
    job.salaryRange ? 'salary ' + plain(job.salaryRange, 40) : '',
    job.createdAt ? `created ~${plain(job.createdAt, 30)} ago (approximate date)` : '',
    job.lastActive ? `last active ~${plain(job.lastActive, 30)} ago` : '',
  ].filter(Boolean).join('; ');
  return {
    url: YC_ORIGIN + path,
    company: plain(job.companyName, 200) || company?.name || m[1],
    title,
    location: plain(job.location, 300),
    postedAt: posted ? Date.parse(posted) : undefined,
    posted,
    type: plain(job.type, 40),
    role: plain(job.role, 40),
    experienceYears: experience,
    source: 'yc-' + m[1],
    note: facts.slice(0, 400),
  };
}

/** Jobs embedded in a company jobs page. */
export function ycCompanyJobs(html, company, options) {
  const props = ycPageProps(html);
  const list = Array.isArray(props?.jobPostings) ? props.jobPostings : [];
  return list.map(job => ycOffer(job, company, options)).filter(Boolean);
}

/** The single job on a YC job page: { title, description, open } or null. */
export function ycJobDetail(html) {
  const job = ycPageProps(html)?.job;
  if (!job || typeof job !== 'object' || typeof job.title !== 'string') return null;
  return { title: job.title.trim(), description: typeof job.description === 'string' ? job.description : '', url: typeof job.url === 'string' ? job.url : '' };
}
