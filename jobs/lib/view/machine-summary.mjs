/**
 * machine-summary.mjs — pull the `## Machine Summary` block out of a report.
 *
 * Takes report TEXT, never a path. Keeping `fs` out is what lets the unit test
 * feed fixtures inline, and it is the reason this is a separate module at all.
 *
 * Relative imports only, and `import * as yaml` — js-yaml 5.x is ESM with named
 * exports, so a default import throws at runtime. Node resolves neither the
 * `@/` alias nor a default that isn't there.
 */
import * as yaml from "js-yaml";

const MACHINE_SUMMARY_RE = /##\s*Machine Summary\s*\n+```(?:ya?ml)?\s*\n([\s\S]*?)\n```/i;

/** Values `final_decision` takes, folded to a stable key. */
export const DECISIONS = ["apply", "consider", "research", "skip"];

/**
 * Fold a raw `final_decision` to one of DECISIONS, or "unknown".
 * The YAML quotes these ("Apply"), so they only ever arrive via yaml.load —
 * never grep for them.
 * @param {unknown} raw
 * @returns {string}
 */
export function decisionKey(raw, { strict = false } = {}) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return "unknown";
  if (strict) {
    const values = {apply:"apply",consider:"consider",research:"research","research first":"research",skip:"skip","do not apply":"skip"};
    return Object.hasOwn(values, s) ? values[s] : "unknown";
  }
  if (s.startsWith("apply")) return "apply";
  if (s.startsWith("consider")) return "consider";
  if (s.startsWith("research")) return "research";
  if (s.startsWith("skip") || s.startsWith("do not")) return "skip";
  return "unknown";
}

/**
 * Fold `interview_odds` to its three tiers. Anything else is null rather than
 * shown raw: the chip's colour depends on the tier, so an unexpected value must
 * not arrive looking like one.
 * @param {unknown} raw
 * @returns {"High"|"Medium"|"Low"|null}
 */
export function oddsKey(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s.startsWith("high")) return "High";
  if (s.startsWith("medium")) return "Medium";
  if (s.startsWith("low")) return "Low";
  return null;
}

const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : []);
const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * @param {string} text - Full report markdown.
 * @returns {{decision: string, finalDecision: string|null, nextAction: string|null,
 *   topStrengths: string[], softGaps: string[], hardStops: string[],
 *   competition: string|null, archetype: string|null, riskLevel: string|null,
 *   advertisedComp: string|null, workAuth: string|null,
 *   interviewOdds: "High"|"Medium"|"Low"|null, present: boolean}}
 *   A report with no block (or unparseable YAML) yields nulls and empty arrays
 *   with `present: false` — never a throw, so one malformed report cannot take
 *   the whole list down.
 */
export function parseMachineSummary(text) {
  const empty = {
    decision: "unknown", finalDecision: null, nextAction: null,
    topStrengths: [], softGaps: [], hardStops: [],
    competition: null, archetype: null, riskLevel: null,
    advertisedComp: null, workAuth: null, interviewOdds: null, present: false,
  };
  const m = String(text ?? "").match(MACHINE_SUMMARY_RE);
  if (!m) return empty;
  let y;
  try {
    y = yaml.load(m[1]) || {};
  } catch {
    return empty;
  }
  if (typeof y !== "object" || y === null) return empty;
  return {
    decision: decisionKey(y.final_decision),
    finalDecision: str(y.final_decision),
    nextAction: str(y.next_action),
    topStrengths: arr(y.top_strengths),
    softGaps: [...new Set([...arr(y.soft_gaps), ...arr(y.unresolved_requirements).map(x => `Unverified requirement: ${x}`)])],
    hardStops: arr(y.hard_stops),
    competition: str(y.competition),
    archetype: str(y.archetype),
    riskLevel: str(y.risk_level),
    advertisedComp: str(y.advertised_comp),
    workAuth: str(y.work_auth),
    interviewOdds: oddsKey(y.interview_odds),
    present: true,
  };
}

const WORK_AUTH = ["sponsors", "not_needed", "unstated", "no_sponsorship"];

/**
 * What `job add` holds a report to: a Machine Summary that parses, with a company, a role, a score
 * from 0 to 5 and a final_decision it can fold. work_auth, when given, is one of its four words.
 * @param {string} text - Full report markdown.
 * @param {{company?: string, role?: string, rejection?: boolean}} [expected] Write context; rejection requires a settled Skip report.
 * @returns {{problems: string[], score: number|null, decision: string|null}}
 */
export function checkMachineSummary(text, expected = {}) {
  const m = String(text ?? "").match(MACHINE_SUMMARY_RE);
  if (!m) return { problems: ["no ## Machine Summary yaml block"], score: null, decision: null };
  let y;
  try {
    y = yaml.load(m[1]);
  } catch (err) {
    return { problems: [`the Machine Summary isn't YAML: ${String(err.message).split("\n")[0]}`], score: null, decision: null };
  }
  if (typeof y !== "object" || y === null) return { problems: ["the Machine Summary is empty"], score: null, decision: null };
  const problems = [];
  if ([...String(text).matchAll(new RegExp(MACHINE_SUMMARY_RE.source, 'gi'))].length !== 1) problems.push("multiple Machine Summary blocks: use exactly one");
  const identity = value => String(value).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  for (const key of ["company", "role"]) if (expected[key] != null && str(y[key]) && identity(y[key]) !== identity(expected[key])) problems.push(`${key}: Machine Summary does not match this job`);
  for (const key of ["company", "role"]) if (!str(y[key])) problems.push(`${key}: missing`);
  const score = typeof y.score === "number" && y.score >= 0 && y.score <= 5 ? y.score : null;
  if (score === null) problems.push("score: a number from 0 to 5");
  const decision = decisionKey(y.final_decision, { strict: true });
  if (decision === "unknown") problems.push("final_decision: Apply, Consider, Research first or Skip");
  if (y.work_auth != null && !WORK_AUTH.includes(y.work_auth)) problems.push(`work_auth: one of ${WORK_AUTH.join(", ")}`);
  if (y.hard_stops != null && (!Array.isArray(y.hard_stops) || y.hard_stops.some(x => typeof x !== "string" || !x.trim()))) {
    problems.push("hard_stops: a list of nonempty strings");
  }
  if (y.unresolved_requirements != null && (!Array.isArray(y.unresolved_requirements) || y.unresolved_requirements.some(x => typeof x !== "string" || !x.trim()))) problems.push("unresolved_requirements: a list of nonempty strings");
  if (expected.rejection === true) {
    if (!Array.isArray(y.unresolved_requirements)) problems.push("scored-low rejection needs an explicit unresolved_requirements list");
    if (arr(y.unresolved_requirements).length) problems.push("scored-low rejection cannot discard unresolved required evidence");
    if (decision !== "skip") problems.push("scored-low rejection needs a Skip decision, not Research first/Consider/Apply");
  }
  const headerScore = String(text).match(/^\*\*Score:\*\*\s*([0-9]+(?:\.[0-9]+)?)\s*\/\s*5\s*$/mi);
  if (headerScore && score !== null && Number(headerScore[1]) !== score) problems.push("Score header does not match Machine Summary");
  if (decision === "apply" && arr(y.unresolved_requirements).length) problems.push("final_decision: Apply contradicts unresolved_requirements; use Research first until resolved");
  if (decision === "apply" && (arr(y.hard_stops).length || y.work_auth === "no_sponsorship")) {
    problems.push("final_decision: Apply contradicts hard_stops or no_sponsorship; resolve the blocker or choose Skip/Research first");
  }
  return { problems, score, decision: decision === "unknown" ? null : decision };
}
