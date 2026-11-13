/**
 * dates.mjs — the two dates that decide when to act on a posting.
 *
 * The close date lives in the job's notes, written by the evaluator in
 * a few phrasings ("closes 2026-09-26", "unposts 2026-09-28", "window closes
 * 2026-09-21"). The posted date is the report's `**Posted:**` header. Neither
 * is a schema, so both degrade to null.
 *
 * Pure. Relative imports only.
 */

const CLOSE_RE = /\b(?:closes|closing|unposts|apply by|deadline)\s*:?\s*(\d{4}-\d{2}-\d{2})\b/i;
const ISO_RE = /\b(\d{4}-\d{2}-\d{2})\b/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** @param {unknown} notes @returns {string|null} ISO date */
export function closeDate(notes) {
  const m = String(notes ?? "").match(CLOSE_RE);
  return m ? m[1] : null;
}

/** `**Posted:** 2026-09-17 (4d old; ...)` → "2026-09-17"; "unknown" → null. */
export function postedDate(raw) {
  const m = String(raw ?? "").match(ISO_RE);
  return m ? m[1] : null;
}

/** "2026-09-26" → "Sep 26". */
export function shortDate(iso) {
  const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${month} ${Number(m[3])}` : null;
}

/** Whole days from `today` to `iso`, both YYYY-MM-DD. */
export function daysUntil(iso, today) {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

/**
 * The deadline chip, or null when the notes name no close date.
 *
 * Only a close inside a week gets a colour: that is the one case where the
 * date changes what to do today.
 *
 * @param {string|null} iso
 * @param {string} today - YYYY-MM-DD, local
 * @returns {{date: string, label: string, tone: "bad"|"warn"|"muted"} | null}
 */
export function closeChip(iso, today) {
  if (!iso) return null;
  const days = daysUntil(iso, today);
  const label = shortDate(iso);
  if (days == null || !label) return null;
  if (days < 0) return { date: iso, label: `closed ${label}`, tone: "bad" };
  if (days === 0) return { date: iso, label: "closes today", tone: "bad" };
  if (days <= 7) return { date: iso, label: `closes ${label}`, tone: "warn" };
  return { date: iso, label: `closes ${label}`, tone: "muted" };
}

/** Local calendar date as YYYY-MM-DD. */
export function localToday(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
