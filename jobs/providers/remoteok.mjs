// @ts-check
/** @typedef {import('./_types.js').Provider} Provider */

// RemoteOK provider — board-wide aggregator feed (https://remoteok.com/api).
// Returns the latest ~100 remote postings as a JSON array; index 0 is a
// {last_updated, legal} metadata object and is skipped. scan.mjs applies the
// configured title_filter / location_filter to the returned rows.
//
// Wire in via a `job_boards:` entry with `provider: remoteok`.
// RemoteOK API ToS asks for a follow link-back when republishing — N/A for
// private scanning, but don't redistribute this feed publicly without it.

const FEED_URL = 'https://remoteok.com/api';

// The feed serves some UTF-8 text already decoded once as Latin-1, so Arabic place
// names arrive as "Ø¯Ø¨..." and a middle dot as "Â·" (seen 2026-09-15, 4 of 100 rows). Re-decode
// only strings that carry that byte pattern, are Latin-1 representable, and
// decode to valid UTF-8; anything else is returned untouched.
const REPLACEMENT_CHAR = String.fromCharCode(0xfffd);
/** @param {string} s @returns {string} */
export function repairMojibake(s) {
  let signature = false;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code > 0xff) return s;
    const next = s.charCodeAt(i + 1);
    if (code >= 0xc2 && code <= 0xdf && next >= 0x80 && next <= 0xbf) signature = true;
  }
  if (!signature) return s;
  const fixed = Buffer.from(s, 'latin1').toString('utf8');
  return fixed.includes(REPLACEMENT_CHAR) ? s : fixed;
}

/** @type {Provider} */
export default {
  id: 'remoteok',

  /**
   * Fetches and normalizes postings from the RemoteOK public feed.
   * @param {{ name?: string }} entry - The job_boards entry being processed.
   * @param {{ fetchJson: (url: string, opts?: { redirect?: 'error'|'follow'|'manual' }) => Promise<any> }} ctx - HTTP context.
   * @returns {Promise<Array<{title: string, url: string, company: string, location: string}>>}
   */
  async fetch(entry, ctx) {
    // redirect:'error' prevents SSRF via server-side redirects
    const data = await ctx.fetchJson(FEED_URL, { redirect: 'error' });
    if (!Array.isArray(data)) {
      throw new Error(`remoteok: unexpected API response — expected a JSON array, got ${data === null ? 'null' : typeof data}`);
    }

    return data
      .filter(j => j && typeof j === 'object'
        && typeof j.position === 'string' && j.position.trim() !== ''
        && typeof j.url === 'string' && /^https?:\/\//i.test(j.url.trim()))
      .map(j => ({
        title: repairMojibake(j.position.trim()),
        url: j.url.trim(),
        company: typeof j.company === 'string' && j.company.trim() ? repairMojibake(j.company.trim()) : (entry.name || 'RemoteOK'),
        location: typeof j.location === 'string' ? repairMojibake(j.location.trim()) : '',
      }));
  },
};
