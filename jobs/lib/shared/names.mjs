// Keys for comparing names: one text key, a company key, and a looser company-name key for matching
// names written by different hands (a board vs a report).

// NFKC, lower case, the combining dot a Turkish dotted capital leaves behind dropped, everything but
// letters, marks and digits removed. No NFD: it would collapse Żubr/Zubr and similar.
export function normalizeTextKey(value, separator = '') {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/̇/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, separator)
    .trim();
}

export const normalizeCompany = (name) => normalizeTextKey(name);

const LEGAL_SUFFIXES = ['incorporated', 'inc', 'corporation', 'corp', 'company', 'co', 'limited', 'ltd', 'llc', 'llp', 'lp', 'plc'];
const GENERIC_DESCRIPTORS = ['group', 'holdings', 'technologies', 'technology', 'solutions', 'canada', 'international'];

// Parentheticals and punctuation gone, legal suffixes stripped (chained), then at most one generic
// descriptor word: "Acme Technologies Inc." → "acme".
export function normalizeCompanyName(name) {
  let key = String(name ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const suffix of LEGAL_SUFFIXES) {
      const re = new RegExp(`\\s${suffix}$`);
      if (re.test(key)) { key = key.replace(re, '').trim(); changed = true; }
    }
  }
  for (const word of GENERIC_DESCRIPTORS) {
    const re = new RegExp(`\\s${word}$`);
    if (re.test(key)) { key = key.replace(re, '').trim(); break; }
  }
  return key;
}

// A label as a path segment: "Acme Corp." → "acme-corp". The fallback stands in for an empty result.
export function slugifySegment(value, fallback = 'application') {
  const slug = String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || fallback;
}
