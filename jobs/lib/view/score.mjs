/**
 * score.mjs — score parsing and tone. Pure .mjs so both the view-model builders
 * (also .mjs, unit-tested by node --test) and the TSX can share one definition.
 *
 * Thresholds mirror the core's TUI and web/'s format.ts so a 4.1 is the same
 * colour everywhere.
 */

/** Backfilled rows carry a sentinel instead of a score (AGENTS.md #1799). */
const SENTINELS = new Set(["n/a", "—", "–", "-", ""]);

/**
 * First number in a score cell ("4.1/5", "3.0") → number, or NaN for a
 * sentinel. NaN is the signal to render "—" and sort last; it must never
 * reach the screen as the string "NaN".
 * @param {string} s
 * @returns {number}
 */
export function scoreNum(s) {
  const raw = String(s ?? "").trim();
  if (SENTINELS.has(raw.toLowerCase())) return NaN;
  const m = raw.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : NaN;
}

/** Score → tone bucket. @param {string} s @returns {"good"|"warn"|"muted"|"bad"} */
export function scoreTone(s) {
  const n = scoreNum(s);
  if (Number.isNaN(n)) return "muted";
  if (n >= 4.2) return "good";
  if (n >= 3.8) return "warn";
  if (n >= 3.0) return "muted";
  return "bad";
}

/** Display form: the bare number, or an em dash for a sentinel. */
export function scoreLabel(s) {
  const n = scoreNum(s);
  return Number.isNaN(n) ? "—" : n.toFixed(1);
}

/**
 * Descending by score with sentinels last, then company as a stable tiebreak.
 * Sorting on NaN directly is undefined behaviour — hence the explicit floor.
 */
export function byScoreDesc(a, b) {
  const an = scoreNum(a.score);
  const bn = scoreNum(b.score);
  const av = Number.isNaN(an) ? -Infinity : an;
  const bv = Number.isNaN(bn) ? -Infinity : bn;
  if (av !== bv) return bv - av;
  return String(a.company ?? "").localeCompare(String(b.company ?? ""));
}
