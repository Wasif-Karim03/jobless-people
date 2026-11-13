/**
 * ready-rows.mjs — build the jobs list's view models (called from lib/jobs/list.mjs).
 *
 * Pure: takes rows list.mjs builds from the job folders (state lives there, not in a
 * tracker) and already-parsed report data, returns plain objects. No fs, no yaml, no
 * Next — so `node --test` covers the whole selection rule, which is the part most
 * likely to go quietly wrong.
 *
 * THE SELECTION RULE: a row is "ready to apply" when its status is still `Evaluated`
 * (list.mjs passes that for every job it reads) AND the REPORT's own `final_decision`
 * says Apply. The verdict comes from the evaluation, never from a score threshold
 * invented here — that is the whole point.
 */
import { byScoreDesc, scoreNum } from "./score.mjs";
import { byOddsRank } from "./odds.mjs";
import { shortLocation } from "./report-fields.mjs";
import { shortComp, shortRole } from "./present.mjs";
import { closeChip, closeDate, postedDate } from "./dates.mjs";

/** Only rows still sitting at Evaluated are candidates for tab 1. */
const READY_STATUS_RE = /^\s*evaluated\s*$/i;

/**
 * @param {Array<object>} rows - Job rows ({num, company, role, score, status, url, ...}).
 * @param {Map<number, {summary: object, fields: object}>} reports - Keyed by job number.
 * @param {string} decision - One of "apply" | "consider" | "research" | "skip" | "all".
 * @param {{today?: string, sort?: string, homeWords?: string[]}} [extras] - The local date the close chip is
 *   measured from, and the order:
 *   "score" (default) or "odds" (see odds.mjs, which reads homeWords).
 * @returns {Array<object>} View models, best score (or best odds) first.
 */
export function buildReadyRows(rows, reports, decision = "apply", { today = "", sort = "score", homeWords = [] } = {}) {
  const out = [];
  for (const row of rows ?? []) {
    if (!READY_STATUS_RE.test(String(row?.status ?? ""))) continue;
    const rep = reports?.get?.(row.num) ?? null;
    const summary = rep?.summary ?? null;
    const fields = rep?.fields ?? null;
    const rowDecision = summary?.decision ?? "unknown";
    if (decision !== "all" && rowDecision !== decision) continue;
    out.push({
      num: row.num,
      company: row.company ?? "",
      role: shortRole(row.role, row.company),
      score: row.score ?? "",
      scoreValue: scoreNum(row.score),
      // The job's own URL is authoritative; the report header is the
      // fallback when the job has none. Null means no link at
      // all — render nothing rather than a dead control.
      url: pickUrl(row?.url, fields?.url),
      location: shortLocation(fields?.location ?? null),
      workMode: fields?.workMode ?? null,
      comp: shortComp(summary?.advertisedComp ?? null),
      legitimacy: fields?.legitimacy ?? null,
      competition: summary?.competition ?? null,
      interviewOdds: summary?.interviewOdds ?? null,
      applicants: fields?.applicants ?? null,
      check: fields?.check ?? null,
      decision: rowDecision,
      nextAction: summary?.nextAction ?? null,
      topStrengths: summary?.topStrengths ?? [],
      softGaps: summary?.softGaps ?? [],
      hardStops: summary?.hardStops ?? [],
      // False when the report had no Machine Summary block: the row still
      // renders, but the expander says so instead of showing an empty panel.
      hasSummary: Boolean(summary?.present),
      reportFile: rep?.file ?? null,
      closes: today ? closeChip(closeDate(row.notes), today) : null,
      posted: postedDate(fields?.posted ?? null),
    });
  }
  return out.sort(sort === "odds" ? (a, b) => byOddsRank(a, b, homeWords) : byScoreDesc);
}

function pickUrl(jobUrl, reportUrl) {
  const t = String(jobUrl ?? "").trim();
  if (/^https?:\/\//i.test(t)) return t;
  const r = String(reportUrl ?? "").trim();
  return /^https?:\/\//i.test(r) ? r : null;
}

/**
 * Count rows per decision, for the filter's labels. Computed over the same
 * Evaluated-only population the filter selects from, so the numbers on the
 * control always add up to what clicking it shows.
 * @returns {Record<string, number>}
 */
export function decisionCounts(rows, reports) {
  const counts = { apply: 0, consider: 0, research: 0, skip: 0, unknown: 0, all: 0 };
  for (const row of rows ?? []) {
    if (!READY_STATUS_RE.test(String(row?.status ?? ""))) continue;
    const key = reports?.get?.(row.num)?.summary?.decision ?? "unknown";
    counts[key] = (counts[key] ?? 0) + 1;
    counts.all += 1;
  }
  return counts;
}
