/**
 * report-fields.mjs — the bold key/value header block at the top of a report.
 *
 * Separate from machine-summary.mjs because these live OUTSIDE the YAML block,
 * in the report prose: `**Location:** New York City office`. All six fields are
 * present in 321/321 current reports, but each degrades to null independently —
 * a report is prose, not a schema.
 *
 * Takes report TEXT, never a path. Relative imports only.
 */

/** Read one `**Label:** value` line. Anchored per-line, first match wins. */
function field(text, label) {
  const re = new RegExp(`^\\*\\*${label}:\\*\\*\\s*(.+)$`, "im");
  const m = String(text ?? "").match(re);
  const v = m ? m[1].trim() : "";
  return v || null;
}

/**
 * @param {string} text - Full report markdown.
 * @returns {{url: string|null, location: string|null, workMode: string|null,
 *   posted: string|null, legitimacy: string|null, score: string|null,
 *   applicants: string|null, check: string|null}}
 */
export function parseReportFields(text) {
  const url = field(text, "URL");
  return {
    // Only a real http(s) URL counts. A report whose URL line reads "—" or
    // "(not captured)" must yield null so the caller hides the link rather
    // than rendering one that goes nowhere.
    url: url && /^https?:\/\//i.test(url) ? url.split(/\s+/)[0] : null,
    location: field(text, "Location"),
    // "hybrid — \"3 days per week\"" → keep just the mode word; the quoted
    // justification is a sentence, too long for a row.
    workMode: shortMode(field(text, "Work mode")),
    posted: field(text, "Posted"),
    legitimacy: field(text, "Legitimacy"),
    score: field(text, "Score"),
    applicants: shortApplicants(field(text, "Applicants")),
    // Written into the header when something about the posting is unconfirmed
    // (location, date, job type) and must be checked before applying.
    check: field(text, "Check"),
  };
}

/**
 * First clause of the work-mode line, capped — the rest is justification prose.
 *
 * "unstated" (49 of 321 reports) is dropped: it is an honest value in the
 * report, but in a row it spends a column to say nothing. Absent reads the same
 * and costs no space.
 */
function shortMode(raw) {
  if (!raw) return null;
  const head = raw.split(/\s+[—–-]\s+/)[0].trim();
  if (!head || /^unstated\b/i.test(head)) return null;
  return head.slice(0, 40);
}

/**
 * "Over 200 applicants (LinkedIn, 2026-09-23)" → "200+ applicants". The
 * parenthetical is provenance, not a count; "unknown" says nothing in a row.
 * @param {string|null} raw
 * @returns {string|null}
 */
export function shortApplicants(raw) {
  if (!raw) return null;
  const head = String(raw).split(/\s+\(/)[0].trim();
  if (!head || /^unknown\b/i.test(head)) return null;
  const over = head.match(/^over\s+([\d,]+)\s+applicants?/i);
  if (over) return `${over[1]}+ applicants`;
  const first = head.match(/^be among the first\s+([\d,]+)\s+applicants?/i);
  if (first) return `under ${first[1]} applicants`;
  return head.slice(0, 40);
}

/**
 * Location lines are written for a human ("New York City office, in the
 * Financial District"). A row has one line, so keep the leading clause.
 * @param {string|null} raw
 * @returns {string|null}
 */
export function shortLocation(raw) {
  if (!raw) return null;
  const head = String(raw).split(/[;(]|,\s+(?:in|on|near|with)\b/i)[0].trim().replace(/[,.]$/, "");
  return head ? head.slice(0, 48) : null;
}
