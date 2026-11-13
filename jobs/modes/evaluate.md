# Evaluate

Score one posting, then keep it or drop it. Read `modes/_shared.md`, `modes/_writing.md` and `modes/_profile.md` first.

Input: a URL, or a row of `data/scan/found.tsv` (`url found company title location posted source note`, with optional last-seen/liveness fields; read by header), or pasted posting text. Scratch is a directory the caller gives you, else `$TMPDIR`. Nothing goes in `data/` except through `node bin/job.mjs`.

## Flow

1. **Known?** With a found.tsv row you have company and role: `node bin/job.mjs seen <url> --company "<c>" --role "<r>"`. It prints `not seen` for a new posting; anything else (`#<n> in data/jobs/…`, `in memory: …`) means known: stop, `skipped: known`. With a bare URL, run it after step 2 once you have both.
2. **Open the posting and check it is live.**
   - `node scripts/scan/browser-extract.mjs <url>` prints `{url, title, text}`. On failure it exits 1 with `{error, code}`. Save the text to `<scratch>/posting.md`: a title line, `Source: <url>`, then the text. Fallbacks, in order: WebFetch for static pages; one browser-tool session, only if no other agent is using it; ask the person for the text.
   - Many URLs: `node scripts/scan/check-liveness.mjs <url> …` (exit 0 only if all are active).
   - Active means a title, a real description, and an apply path. Closed means "expired", "no longer accepting", only nav and footer, a redirect to a generic careers page, or 404 or 410.
   - Closed: `node bin/job.mjs forget --url <u> --company "<c>" --role "<r>" --why closed`, then stop. A dead link never reaches Block A.
   - Pasted text has no link to check. Say so and go on.
3. **Blacklist.** If `data/scan/blacklist.md` exists, match the company, ignoring case and punctuation. On a hit stop before Block A. In their own chat, quote their recorded reason and ask whether to evaluate anyway; yes means go on and note the override in the report. A worker cannot ask: `skipped: blacklisted`. A blacklist entry never changes a score.
4. **Age.** Find the public posted date: the row's `posted` column, an ATS API field (greenhouse `first_published`, ashby `publishedAt`, lever `createdAt` in epoch ms, workday `jobPostingInfo.postedOn`), or "Posted X days ago" on the page. Never an internal creation stamp.
   - Older than `tracker.max_posting_age_days` in `config/profile.yml`: `forget … --why stale`, stop.
   - No date anywhere: do not add it. `skipped: undated`, no memory line, unless the person says to add it.
5. **Evaluate** Blocks A to D and G, then settle the score and decision. When Blocks A and B alone put it clearly below the bar, stop there: no research for a posting you will drop.
6. **The bar.** `tracker.min_score` in `config/profile.yml`. Below it, first distinguish missing evidence from an established poor fit. If the decision is Research first because a material requirement or eligibility question is unresolved, do not forget or create a memory rejection. Write the evidence question in scratch and return `skipped: needs evidence`; leave the unresolved discovery row available for owner review. A worker cannot ask the owner. For an established low-fit decision with no material unresolved question governing it, write a short `<scratch>/decision.md` containing the exact-company/role Machine Summary with `final_decision: Skip`, the provisional score, and explicit `unresolved_requirements: []`. Then run `node bin/job.mjs forget --url <u> --company "<c>" --role "<r>" --why scored-low --report <scratch>/decision.md` and stop. The CLI refuses Research first, missing evidence declarations or unresolved requirements on this path. No E, F, letter draft or full report is needed. A gate (stated citizenship, an already-active clearance, anything `_profile.md` names) at or above the bar is never dropped by you: quote the line, put it in `hard_stops`, set `final_decision` to Skip, and let them decide.
7. **Write the rest**: Blocks E and F, the Risk Summary, the cover letter draft, the header and the Machine Summary, into `<scratch>/report.md`. Skip the letter draft when Block G is Suspicious.
8. **Add:** `node bin/job.mjs add --url <u> --company "<c>" --role "<r>" --report <scratch>/report.md [--posted <YYYY-MM-DD>] [--found <YYYY-MM-DD>] [--via "<agency>"] [--location "<l>"] [--work-mode <remote|hybrid|onsite>] [--apply-url <u>]`. It prints the number. It refuses a bad Machine Summary (exit 1; fix and retry) and a known job (exit 3: `skipped: known`). Never pass `--score` or `--decision`; they come from the summary and a disagreeing flag is refused. `--apply-url` is the employer's own application link when the URL is a job board's row.
9. **Keep the posting:** `node bin/job.mjs file <n> posting <scratch>/posting.md`.
10. **Last line:** `#<n> Company: Role score decision`, or `skipped: Company: Role <why>`.

## Research budget

Blocks D and G share five WebSearch queries in total. Aim each query at more than one question and stop early when you have enough. No research skill, no subagent. When the cap is reached, say what is missing and mark it unavailable.

The posting states no salary: spend no query on market comp. Spend the budget on legitimacy. Exception: once the score is at or above the bar, one market-comp query is allowed to sanity-check the band.

## Step 0: archetype

Classify against `_profile.md` (defaults in `_shared.md`). It decides which proof points lead Block B, how Block E rewrites the framing, and which stories Block F picks.

## Block A: role summary

A table: archetype, domain, function (build, consult, manage, deploy), seniority, remote (full, hybrid, onsite), team size if stated, **culture screen** (pass, caution or fail, with the evidence found or missing; see `_shared.md`), a one-sentence TL;DR, and any cap or override from `_profile.md` you applied.

**Geo-mismatch.** Only when the posting has a structured location field. If it says remote but the body states a binding attendance requirement ("hybrid", "X days per week in office", "onsite", mandatory office attendance, a relocation requirement), add one line at the top of Block B quoting the evidence verbatim:
`⚠️ **Geo-mismatch:** location field says remote, but JD body says "<verbatim line>"`
Not a contradiction: "no onsite requirement", optional or occasional events, benefits boilerplate. A body that says nothing: no flag.

**Work authorization.** Read the approved profile's current authorization and future sponsorship needs separately. `authorized_in` describes current permission reported by the owner; it does not mean indefinite authorization or that future sponsorship is unnecessary. Do not infer a visa duration, extension approval, citizenship or clearance.

Record in Block A: current authorization (source), future sponsorship need (source), the employer's exact wording, and anything unresolved. The four-value machine field is a coarse routing signal, not a legal determination:
- `sponsors`: the posting explicitly supports the required employment sponsorship. Relocation assistance alone is not sponsorship evidence.
- `not_needed`: approved facts establish sponsorship is unnecessary for this role. Current temporary authorization alone does not establish this when future sponsorship is needed.
- `unstated`: employer support, timing or applicability is unknown. This includes current authorization plus future sponsorship need when the posting is silent. Use Research first when the unresolved condition determines eligibility.
- `no_sponsorship`: an explicit employer refusal conflicts with the candidate's confirmed current or future sponsorship need, including wording about sponsorship now or in the future. Quote the refusal and candidate evidence; put a confirmed conflict in hard_stops and choose Skip. If timing/wording is ambiguous, record an unresolved question instead of asserting a blocker.

A generic requirement to be currently authorized is not evidence of a future sponsorship refusal. Silence is neither support nor refusal. No sponsorship questions are answered on the owner's behalf during evaluation.

## Block B: match with CV

Apply confirmed scope conflicts before unresolved evidence questions: an explicitly non-US onsite role conflicts with a US-only search, an internship conflicts with full-time-only targets, and stated senior/staff-only requirements conflict with an approved early-career target. Keep those specific conflicts in hard_stops and choose Skip even if other skills are unknown. Do not turn an established scope conflict into Research first merely because some unrelated qualification is unverified. Distinguish an optional preference from a binding scope rule using the actual profile; NYC/SF preferences do not exclude other US cities.

Read `cv.md` (and an approved `article-digest.md` only when present). Map each material requirement with columns: exact JD excerpt; required/preferred/ambiguous; approved evidence and source; met/partial/not demonstrated/confirmed unmet; consequence or question. Evaluate alternative routes (e.g. degree OR degree plus experience) as alternatives, not cumulative requirements. Distinguish missing evidence from a qualification the owner has confirmed they lack. Unknown is not met and is not automatically a confirmed failure. Do not infer a graduation restriction from a title's year alone.

Count dated relevant experience conservatively: identify full-time roles, internships and projects separately; do not double-count overlaps or convert projects into years of professional tenure. Required and preferred criteria carry different consequences. Examples introduced by “such as” or “e.g.” are not automatically cumulative mandatory technologies; interpret the actual sentence and alternatives. Do not turn an interest in a technology into a requirement for prior production expertise. A maximum professional-experience cap needs its own accounting: exclude internships only when the posting says so; do not silently exclude paid part-time work, and do not count overlapping dates twice. If treatment of part-time work is unclear, mark the cap unresolved. A confirmed hard blocker prevents Apply regardless of the holistic score. A material unresolved requirement calls for Research first; do not invent facts to settle it. For robotics, lead with integration, calibration, synchronization and perception evidence; for computer vision, reconstruction, evaluation and data pipelines; for backend/full-stack, APIs, data consistency, tests and delivery boundaries. For other archetypes, lead with what the archetype values: delivery speed and client proof (forward deployed), system design and integrations (architect), discovery and metrics (PM), evals and pipelines (LLMOps), orchestration and error handling (agentic), adoption and scale (transformation). `_profile.md` has their own mapping.

Only owner-confirmed unmet conditions or a clear conflict with approved facts belong in `hard_stops`. A missing CV claim, unknown clearance/export authorization, or unverified skill is not a confirmed blocker. An unlisted credential, including a preferred PhD, is not evidence of confirmed absence: record decision-governing open required-evidence questions in `unresolved_requirements`; put other gaps in `soft_gaps` while preserving whether they are required or preferred; set Research first when it governs eligibility, and name the evidence needed. Do not place a condition in hard_stops while describing the same condition as unresolved. The summary must agree with the table: never say “all required criteria met” while a required row is partial or not demonstrated.

A **Gaps** list. For each gap: hard blocker or nice-to-have; adjacent experience; a portfolio piece that covers it; a concrete mitigation (a phrase for the letter, a quick project). An unmet years minimum is a gap: surface it in Block A, never absorb it.

## Block C: level and strategy

1. The level in the posting against their natural level for that archetype.
2. A truthful positioning plan at the supported level: personal ownership, relevant complexity and delivery boundaries. Never inflate an early-career candidate to senior.
3. An "if they downlevel me" plan: accept if comp is fair, ask for a 6-month review and clear promotion criteria.

## Block D: comp and demand

Use the research budget for current pay for the role (Glassdoor, Levels.fyi, Blind), the company's pay reputation, and the demand trend. Apply the competition lens from `_profile.md` here (below).

**Company type** comes first. Classify the actual contract or hiring entity (if the brand differs from the legal employer, classify the employer and mention the brand). State confidence. Unknown means reliability Low.

| Company type | Pay reliability |
|---|---|
| Public big tech, mature tech | High to medium |
| Growth-stage, VC-backed | Medium |
| Early-stage, pre-revenue | Medium to low (equity-heavy, vague bands) |
| Enterprise, traditional corporate | Medium |
| Agency, outsourcing, consulting vendor | Medium to low |
| Local SMB, service business | Low |
| Sales or commission-heavy | Low unless base is explicit |
| Recruiter or staffing listing | Low to medium (range may be the client's budget) |
| Government, academic, nonprofit | Medium to high (published bands, lower market) |
| Open-source or education community | Medium to low (unclear employer) |

**No salary in the posting.** Two lines after the demand trend, and stop:
- **Company type:** category or Unknown, confidence and one evidence phrase.
- **Compensation reliability:** tier. No advertised figure; no component split, market rows or HR questions.

**Salary in the posting.** Split it: advertised range (verbatim); likely guaranteed base (conservative); variable or conditional cash (bonus, commission, allowance, attendance, KPI, overtime, 13th salary, sign-on); expected stable cash (before tax); non-cash benefits (equity, insurance, pension, meals, learning budget). Tiers: **High** (stated as base, or consistent structured sources), **Medium** (plausible, components not separated), **Low** (likely includes variable, subsidy or "up to"), **Unknown**. Treat "comprehensive salary", "total package", "up to", "OTE", "uncapped", "including allowances", "KPI bonus", "base + variable" and very wide ranges as Low unless the fixed base is separated. If a number may be inflated, say so plainly. Never present advertised pay as take-home.

Add 3 to 6 HR questions fitted to the posting and company type: the fixed base in the contract; whether the range includes bonus, commission or allowances; probation pay; whether pension is computed on base or total; which parts are guaranteed monthly; vesting, payout history and realistic value of any equity.

A table with cited sources. **Its first row is always the posting's own figure, verbatim:** `| Advertised (JD) | <figure or "not stated"> | JD |`. Market rows follow; never blend them. The same verbatim figure goes in `advertised_comp`.

**Competition and odds.** Apply the lens in `_profile.md`: classify the tier, adjust the score within its bounds, show the arithmetic, print the tier in the header, and add `competition` to the Machine Summary. The tier never blocks by itself. State observed competition evidence and its limitations in the recommendation. Omit interview odds when evidence or the personal policy does not support them.

Comp score: 5 top quartile, 4 above market, 3 median (also the score when the posting shows no salary), 2 slightly below, 1 clearly below.

## Block E: customization plan

A table `# | Section | Current status | Proposed change | Why`. The top 5 changes to the resume and the top 5 to the LinkedIn profile. Inspect the approved role base and renderer before proposing section edits. If a summary is present and supported, tailor it truthfully; otherwise use the first relevant experience bullet and project selection. Preserve the approved section organization rather than assuming a summary is absent.

## Block F: interview plan

6 to 10 STAR+R stories mapped to posting requirements:
`# | Requirement | Story | S | T | A | R | Reflection`
Reflection is what they learned or would change. Frame by archetype. Add one recommended case study, and red-flag questions with answers.

Stories may not invent outcomes. Forbidden unless `cv.md` records it: zero-incident claims ("zero regressions", "no downtime"), trends never measured ("incidents fell"), sequences and timelines never given, tools they have not used named as if considered, whole invented arcs. Say what the mechanism is, not the outcome record. An empty cell costs nothing; a fabricated one gets repeated in an interview. A story slot with no sourced outcome reads `(theirs to fill)`. State the degree exactly as `_profile.md` has it.

## Block G: posting legitimacy

Tiers, weights and framing are in `_shared.md`. Present observations, not accusations. Signals, in order:

1. **Freshness.** Date posted or "X days ago", apply button state (active, closed, missing, redirects), a redirect to a generic page. Unavailable for pasted text.
2. **Description quality.** Specific technologies; team size, reporting line, org context; realistic requirements for the technology's age; a clear first 6 to 12 months; salary shown; role-specific versus boilerplate share; contradictions (entry-level title with staff requirements).
3. **Company hiring signals.** `"<company>" layoffs <year>` and `"<company>" hiring freeze <year>`. Note date, scale and whether it is the same department.
4. **Reposting.** `node scripts/scan/detect-reposts.mjs` prints JSON; filter it for the company. Never read `data/scan/history.tsv` wholesale. Note how many times and over what period.
5. **Role market context.** Does it usually fill in 4 to 6 weeks? Does it make sense for the business? Is the level one that takes longer?
6. **Employment classification** (jurisdiction from `location.country` in `config/profile.yml`). Contractor terms: Canada "T4A", "independent contractor", "self-employed", "invoice for services"; US "1099", "independent contractor", "W-2 not provided"; UK "self-employed", "umbrella company", "inside or outside IR35"; elsewhere a "services" or "consulting" agreement in place of an employment contract. "Contract position" alone is not enough. Flag only with explicit contractor wording (asked to invoice, operate as consultant or freelancer) and at least one corroborating omission (no benefits, no PTO, no end date, no statutory deductions). Then add, descriptive and never prescriptive:
   `⚠️ **Employment classification signal:** This posting uses language associated with contractor or services status rather than standard employee status, e.g. "<phrase>". If eligibility for programs like CEC or PR depends on employee status, or you want statutory benefits and protections, confirm classification with the employer before accepting.`
7. **AI-buzzword versus infrastructure.** Flag only when 2 or more of three hold: heavy AI, transformation or enablement language that the title, level and duties do not own (a mid-level IC told to "drive AI transformation"); a small team (about 5 or fewer) owning transformation for a large org; a legacy-heavy industry (manufacturing, aerospace, defense, industrial, heavy logistics) where digitization is often unfinished. Base rate, not a verdict. Then add:
   `⚠️ **Buzzword/infrastructure mismatch signal:** This JD leans on AI or transformation language ("<phrases>") while <signals seen>. The day-to-day may be foundational digitization before any AI work. If you proceed, probe the state of their systems in interviews, e.g. "What are the top 3 most urgent things this role needs to fix right now?" and "Which systems would I work with, and how mature are they?"`
8. **Benefits terminology mismatch.** The stated location is in country A but the benefits text uses a marker exclusive to country B: US-only "401(k)", "W-2 employment"; Canada-only "RRSP", "T4". "PTO" counts only beside a strong marker. A bare "ESA" never counts; "Employment Standards Act" spelled out only corroborates. Generic terms ("health benefits") never trigger. Then add:
   `⚠️ **Benefits terminology mismatch signal:** This posting is listed in <location>, but its benefits section uses <country B>-specific terms ("<phrase>"). Often a copy-paste from another country's template, not a fake posting. Confirm with the employer which country's terms apply.`
9. **Platform location tag versus the employer's own page.** Only when both are in hand and confirmed to be the same requisition (matching job or req ID), and the two name different countries (not just cities). Then add:
   `⚠️ **Location tag mismatch signal:** This posting shows "<platform location>" on <platform>, but the employer's own page for the same posting states "<employer location>". Confirm the real work location before assuming the platform's tag.`
10. **Pay range width.** Arithmetic on the posting's own range only. Needs both bounds, one stated currency and period, same currency, lower bound above zero. Normalize to one period. If `top − bottom > 0.5 × bottom`, add: `⚠️ **Pay-transparency range-width signal:** this advertised range is <width> wide on a <floor> floor, more than half the floor.` Then: unusually wide ranges often mean the band for the level is undecided or the posting is templated; ask the recruiter for the real band. A general heuristic on the posting's numbers, not a legal threshold, not legal advice.
11. **Minimum-wage question.** Only when `advertised_comp` is one guaranteed fixed cash figure (no range, no bonus, commission, allowance or overtime) and the posting's own stated work location names a jurisdiction (never their profile location). Convert to hourly using the posting's stated hours, else 2080 hours a year (monthly × 12 first); say which. If hours or currency are missing, skip. Add: `**[ask your lawyer]** This offer works out to <X>/hour (<hours basis>). Is that at or above the statutory minimum for my role in <jurisdiction>, and are any special rates (student, homeworker) relevant to me?` Never state or look up a minimum wage, and never claim compliance or breach.

Signals 6 to 11 never move the tier. They are reported on their own.

**Output.** `Assessment:` one tier. `Signals:` a table, each with its finding and a weight (Positive, Neutral, Concerning). `Context notes:` caveats.

Edge cases: government and academic postings run long (60 to 90 days is normal). "Ongoing" or "rolling" postings are pipeline roles, not ghosts. Staff, VP, director and niche roles stay open for months. Early-stage startups write vague postings because the role is vague: weight vagueness less. A recruiter-sourced role with no public posting has no freshness signal; active recruiter contact is itself positive.

## Risk Summary

Directly after Block G, one row per signal, fixed order. Aggregation only: quote the verdict the source signal already gave; never re-score. Each row is `✅ <clear verdict>`, `⚠️ <finding>` or `— not evaluated`. A signal that could not run is declared, never omitted.

```markdown
## Risk Summary

| Signal | Status |
|--------|--------|
| Posting legitimacy | ✅ High Confidence |
| Employment classification | ⚠️ contractor-style language: "<phrase>" |
| Culture screen | ⚠️ caution: <evidence> |
| AI claims vs. infrastructure | — not evaluated |
```

## Cover letter draft

After the Risk Summary, a starting point, not the letter. `resume.md` writes the real one. Skip it when Block G is Suspicious.

1. Pick 4 achievement bullets from `cv.md` that match the posting's top requirements: exact wording, real metrics only.
2. Read the name, current role and years of experience from `config/profile.yml`.
3. Write a 2-sentence opening from the role title and the posting's mission language.
4. Write a one-paragraph profile intro from `cv.md`, adapted to the domain.
5. Leave "Problems I will solve" as a placeholder: it needs their input.
6. Flag gaps the letter must handle: domain mismatch, language requirement, start-date urgency, title mismatch.

```markdown
## Cover Letter Draft

> Draft at evaluation time. Gaps are flagged below.

**Opening** *(placeholder: refine with their why-this-role angle)*
<2 sentences>

**Profile introduction**
<1 paragraph>

**Key achievements** *(from cv.md, exact wording)*
- **<lead from cv.md>,** <impact sentence with metric>.
(four bullets)

**Problems I will solve** *(placeholder: needs company research and their input)*

**Closing**
I am happy to discuss further at your convenience.

**Gaps flagged:** <list, or "None detected.">
**Keywords to mirror:** <8 to 10 exact phrases from the posting>
```

Follow `_writing.md`. No em dashes, no buzzwords, active voice, concrete claims.

## The report

`<scratch>/report.md`, in this order. The header lines are fixed: `job add` and the phone read them.

```markdown
# Evaluation: <Company> — <Role>

**Date:** <YYYY-MM-DD>
**URL:** <url>
**Posted:** <YYYY-MM-DD or unknown> (<N>d old)
**Location:** <where the work is>
**Work mode:** <remote | hybrid | onsite | unstated>
**Via:** <agency or recruiter firm, or —>
**Archetype:** <detected>
**Score:** <X.X>/5
**Legitimacy:** <High Confidence | Proceed with Caution | Suspicious>
**Competition:** <Low | Medium | High> — <one-line reason>
**Work Auth:** <✅ Sponsors | ➖ Not needed | ⚠️ Unstated | ⛔ No sponsorship>
**Applicants:** <count if the page shows one, else unknown>
**Check:** <only if location, date or job type is unconfirmed: what to check before applying>

---

## Machine Summary
(the yaml block below)

## A) Role Summary
## B) Match with CV
## C) Level and Strategy
## D) Comp and Demand
## E) Customization Plan
## F) Interview Plan
## G) Posting Legitimacy
## Risk Summary
## Cover Letter Draft

---

## Keywords extracted
(15 to 20 posting keywords, for the resume)
```

Drop `Applicants` and `Check` when they have nothing to say. Agency listing with an unknown end employer: the company is `?`, `Via` names the agency, and a descriptor follows the role (`Data Analyst (fintech, Leeds)`) so company and role stay unique; if the row came from a scanner note flagging a cross-listing, say in `Check` to apply through one channel only. The report always has `**URL:**` and the `**Posted:**` line.

## Machine Summary

The block directly after the header. `job add` refuses a report without it. Field names are exact. No prose inside the fence. Use one block only, exact decision values (no conditional prose in final_decision), and the same company/role as the job command. Conditional next steps go in next_action. The Score header must agree with the machine value.

```yaml
company: "<company>"
role: "<role>"
score: <X.X>
legitimacy_tier: "<High Confidence | Proceed with Caution | Suspicious>"
archetype: "<detected>"
competition: "<Low | Medium | High>"
# Optional only when evidence and personal policy support it:
# interview_odds: "<High | Medium | Low>"
final_decision: "<Apply | Consider | Research first | Skip>"
hard_stops:
  - "<confirmed unmet gate or approved-fact conflict; governing required questions go in unresolved_requirements>"
unresolved_requirements:
  - "<open required-evidence question that governs eligibility or recommendation; [] if none>"
soft_gaps:
  - "<other gap, preserving required versus preferred status>"
top_strengths:
  - "<strength most relevant to this role>"
risk_level: "<Low | Medium | High>"
confidence: "<Low | Medium | High>"
next_action: "<one concrete next step>"
work_auth: "<sponsors | not_needed | unstated | no_sponsorship>"
discard_reasons:
  - "<evidence-based evaluation reason if Skip or Consider: salary_too_low, hybrid_required, tech_stack_mismatch, seniority_mismatch, geo_restriction, size_mismatch, company_culture, or another specific reason>"
via: <quoted agency string, or null>
company_confidential: <true when the end employer is unknown, else false>
advertised_comp: <the posting's own figure, verbatim, quoted; null when it states none>
reports_to: <the posting's stated reporting line, quoted; null when it names none>
risk_summary:
  legitimacy: "<high_confidence | proceed_with_caution | suspicious>"
  classification: "<clear | flagged | not_evaluated>"
  culture: "<pass | caution | fail | not_evaluated>"
  ai_infra: "<consistent | mismatch | not_evaluated>"
```

- New reports include `unresolved_requirements`: decision-governing questions, never every optional learning opportunity. If an independent confirmed scope blocker already settles Skip, unrelated skill unknowns belong in soft_gaps rather than questions needed to settle that recommendation. Apply with any unresolved_requirements is refused. Old reports without the field remain readable; scored-low rejection reports must explicitly supply it.
- `score` is a number from 0 to 5, no `/5`; it matches the header. Empty lists are `[]`.
- `final_decision` reflects the whole evaluation, not the CV match.
- `advertised_comp` is the posting's own figure. Never estimated, never replaced by researched pay.
- `reports_to` is the posting's own wording. Never inferred from the title or team size.
- `interview_odds` is optional. Omit it when unsupported or the personal policy forbids invented odds. Any supplied tier is an explicitly uncertain qualitative judgment, never a calibrated probability or a prediction of rejection.
- `work_auth` is the Block A tier; confirmed future sponsorship need matters even inside `authorized_in`. Relocation alone is not sponsorship support.
- `risk_summary` mirrors the Risk Summary row by row, snake_cased. Any `— not evaluated` row is `not_evaluated`.
- Do not invent missing data. Thin evidence: `confidence: "Low"`, with the limit stated in the prose.
