/**
 * odds.mjs — order the queue by the chance of an interview, not the score alone.
 *
 * The score says how well the job fits; `interview_odds` and the competition
 * tier say how likely an application is to be read. The rank adds small,
 * fixed nudges to the score so a 4.3 with Medium odds can pass a 4.5 that
 * 200 people have already applied to:
 *
 *   score + odds (High +0.6, Medium +0.3) + competition (Low +0.15, High −0.2) + 0.1 near home
 *
 * Near home: the location holds one of the person's home words (profile.yml location.home_words).
 *
 * Rows carrying a `**Check:**` note (location, date or job type unconfirmed)
 * sort after every row without one: they are real finds, but not ones to act
 * on first. Pure. Relative imports only.
 */
import { byScoreDesc, scoreNum } from "./score.mjs";

export const ODDS_BONUS = { High: 0.6, Medium: 0.3, Low: 0 };
export const COMPETITION_ADJ = { Low: 0.15, Medium: 0, High: -0.2 };
const HOME_BONUS = 0.1;

/** The competition field can carry a reason after the tier ("High (penalty waived…)"). */
function tier(raw) {
  const m = String(raw ?? "").match(/^\s*(Low|Medium|High)\b/i);
  return m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : null;
}

/**
 * @param {{score: string, interviewOdds?: string|null, competition?: string|null, location?: string|null}} row
 * @param {string[]} homeWords whole words, case as written ("CO", "Colorado")
 * @returns {number} NaN when the row has no numeric score — it sorts last.
 */
export function oddsRank(row, homeWords = []) {
  const s = scoreNum(row?.score);
  if (Number.isNaN(s)) return NaN;
  const odds = ODDS_BONUS[row?.interviewOdds ?? ""] ?? 0;
  const comp = COMPETITION_ADJ[tier(row?.competition) ?? ""] ?? 0;
  const words = (homeWords ?? []).filter(Boolean).map((w) => String(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const home = words.length && new RegExp(`\\b(${words.join("|")})\\b`).test(String(row?.location ?? "")) ? HOME_BONUS : 0;
  return s + odds + comp + home;
}

/** Unflagged rows first, then highest rank, then the score order as a tiebreak. */
export function byOddsRank(a, b, homeWords = []) {
  const ac = a?.check ? 1 : 0;
  const bc = b?.check ? 1 : 0;
  if (ac !== bc) return ac - bc;
  const ar = oddsRank(a, homeWords);
  const br = oddsRank(b, homeWords);
  const av = Number.isNaN(ar) ? -Infinity : ar;
  const bv = Number.isNaN(br) ? -Infinity : br;
  if (av !== bv) return bv - av;
  return byScoreDesc(a, b);
}
