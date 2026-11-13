// Simplify's community-maintained New-Grad-Positions dataset (public GitHub JSON).
// Entries link to the employer's own posting (Workday, Greenhouse, Ashby, Lever, ...), which
// the packet runner then verifies independently. `date_posted` is the list's own date.
// The dataset's sponsorship field is not reliable for this owner (observed "Other" throughout),
// so it is never used to infer eligibility.

export const SIMPLIFY_NEWGRAD_URL = 'https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json';

const plain = (v, max) => typeof v === 'string' ? v.replace(/[\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** Normalize one listing into a discovery row, or null when inactive/unusable. */
export function simplifyOffer(entry, { now = new Date(), sinceDays = 60 } = {}) {
  if (!entry || typeof entry !== 'object' || entry.active !== true || entry.is_visible === false) return null;
  let url;
  try { url = new URL(String(entry.url)); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const seconds = Number(entry.date_posted);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const postedAt = seconds * 1000, age = now.getTime() - postedAt;
  if (age < -86_400_000 || age > sinceDays * 86_400_000) return null;
  const title = plain(entry.title, 300), company = plain(entry.company_name, 200);
  if (!title || !company) return null;
  const degrees = Array.isArray(entry.degrees) ? entry.degrees.filter(d => typeof d === 'string') : [];
  // A posting that lists only a doctorate states a requirement above a bachelor's; not a guess.
  if (degrees.length && degrees.every(d => /ph\.?d|doctor/i.test(d))) return null;
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'ref', 'src']) url.searchParams.delete(key);
  const locations = Array.isArray(entry.locations) ? entry.locations.filter(l => typeof l === 'string').map(l => plain(l, 120)) : [];
  return {
    url: url.href,
    company,
    title,
    location: locations.join('; ').slice(0, 300),
    postedAt,
    posted: new Date(postedAt).toISOString().slice(0, 10),
    source: 'simplify-newgrad',
    note: ['Simplify new-grad list', plain(entry.category, 40), degrees.length ? 'degrees ' + degrees.join('/') : ''].filter(Boolean).join('; '),
  };
}

export function simplifyOffers(payload, options) {
  return Array.isArray(payload) ? payload.map(entry => simplifyOffer(entry, options)).filter(Boolean) : [];
}
