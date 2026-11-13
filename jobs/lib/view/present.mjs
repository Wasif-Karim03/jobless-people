/**
 * present.mjs — turn report/job prose into something a one-line row can hold.
 *
 * These fields are written for a human reader, not for a table: `advertised_comp`
 * is free text and runs to 177 characters on 80 of the 199 rows that have it,
 * and a few role cells carry a whole scraped posting title with the company,
 * location and salary folded in. Normalizing at render time (rather than
 * "fixing" the reports) keeps the source files authoritative.
 *
 * Pure. Relative imports only.
 */

/** A currency figure: $60,900.00 · $130,000 · $18 · $80k */
const MONEY_RE = /\$\s?[\d,]+(?:\.\d{2})?(?:\s*[kK]\b)?/g;

/**
 * Compact a salary field to a range a column can show, or null.
 *
 * Returning null for prose with no figure in it is deliberate: a truncated
 * sentence tells the reader nothing and costs a whole column, so the cell
 * collapses instead.
 *
 * @param {string|null|undefined} raw
 * @returns {string|null}
 */
export function shortComp(raw) {
  if (raw == null) return null;
  const s = String(raw).replace(/\s+/g, " ").trim();
  if (!s) return null;

  const found = s.match(MONEY_RE);
  // No figure at all: a short label like "Competitive" is still worth showing,
  // a long sentence is not.
  if (!found || found.length === 0) return s.length <= 26 ? s : null;

  // Always rebuild from the figures, even when the source was already short.
  // Passing a short string through untouched is what left "$99,100.00 -
  // $163,400.00" sitting next to "$115K–$130K" in the same column.
  const clean = found.slice(0, 2).map(tidyMoney);
  const per = /\/\s*(hr|hour)\b/i.test(s) || /\bper hour\b/i.test(s) ? "/hr" : "";
  return (clean.length === 2 && clean[0] !== clean[1] ? `${clean[0]}–${clean[1]}` : clean[0]) + per;
}

/** Drop the noise cents that make two figures unreadable side by side. */
function tidyMoney(m) {
  return m.replace(/\s/g, "").replace(/\.00$/, "");
}

/** Segments that are plainly not the job title. */
const NOT_A_TITLE = [
  /^\$/,
  /\b(remote|onsite|on-site|hybrid)\b/i,
  /^(full|part)[\s-]?time$/i,
  /^(contract|permanent|intern(ship)?)$/i,
];

/**
 * Strip a scraped posting title down to the role.
 *
 * A handful of rows (HN "who is hiring" captures) hold
 * `Company / Location - ONSITE / Data Analyst / Full Time` in the role cell.
 * Splitting on " / " and dropping the company, the location and the employment
 * type leaves the actual title. Anything without that shape is returned
 * untouched — this must never rewrite a normal role.
 *
 * @param {string|null|undefined} role
 * @param {string|null|undefined} company
 * @returns {string}
 */
export function shortRole(role, company) {
  const raw = String(role ?? "").trim();
  if (!raw.includes(" / ")) return raw;

  const co = String(company ?? "").trim().toLowerCase();
  const parts = raw.split(" / ").map((p) => p.trim()).filter(Boolean);
  const kept = parts.filter((p) => {
    if (co && p.toLowerCase() === co) return false;
    return !NOT_A_TITLE.some((re) => re.test(p));
  });

  // Every segment looked like noise — better the original than nothing.
  return kept[0] ?? raw;
}
