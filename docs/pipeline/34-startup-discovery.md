# Startup, new-grad and LinkedIn discovery (2026-11-13)

The owner asked the search to dig further: beyond large companies into startups and mid-size employers, with a focus on Y Combinator companies, LinkedIn and a bigger search window. This chapter records what the phone/Mac **Run** now searches, what is enforced in code, the measured yield and the limits.

## Before

`scan.mjs --since 30` checked 104 provider-routable employers (much of the list inherited from an Ohio-focused template) plus ten remote boards. Another 50 configured employers, including Google, Microsoft, Apple, Amazon and NVIDIA, were manual handoffs. A run fetched about 29,600 listings and about 200 survived. The backlog was dominated by OpenAI, Anthropic and Stripe. Hacker News "Who's Hiring" was the only startup-heavy source. The existing LinkedIn guest scanner, reverse ATS scanner and VC seed loader were not called by Run.

## What Run searches now

After the curated employer scan, `executeRun` launches four supplementary public sources (`discoverySources()` in `jobs/lib/packets/runner-core.mjs`). All of them append to the same `data/scan/found.tsv` backlog. A source that fails is reported as a run issue and never fails the run.

| Source | Command | Notes |
|---|---|---|
| Y Combinator startups | `startup-sources-scan.mjs --source yc` | Every hiring YC company with a US or remote presence, taken from the yc-oss public directory mirror, then each company's public `ycombinator.com/companies/<slug>/jobs` page. Full-time engineering roles only. Roles that state more than 2 years' experience are dropped. "Founding/Product/Forward Deployed Engineer" titles count only when the posting states its experience requirement. Applying uses YC's Work at a Startup sign-in, which the owner does. |
| Simplify New-Grad-Positions | `--source simplify` | Public GitHub dataset whose links point to the employers' own postings. Doctorate-only roles are dropped. |
| LinkedIn public jobs, NYC | `linkedin-guest-scan.mjs --location "New York, New York, United States"` | Existing guest scanner (no login), 250-row cap, the profile's 12 queries |
| LinkedIn public jobs, US | same, `--location "United States"` | Covers the Bay Area and remote roles |

All sources use the shared `portals.yml` rules: title, seniority tier, location, posting age, blacklist, and URL plus company+role dedup.

## Window, ranking and selection (enforced)

- **Window:** `search_window_days: 60` in `personal/owner/search/policy.json` flows into the overlay's `max_posting_age_days` and the runner config's `maxPostingAgeDays`. `searchWindowDays()` accepts 7–120 days and defaults to 60. The curated scan and every supplementary source use it. The policy hash and approval record (`pipeline-approval.json`) were updated for this owner request.
- **Ranking (`candidatePriority`):** the existing early-career, robotics/vision and seniority rules stay. Added on top: NYC +40, Bay Area +20, remote +10, YC +25, Simplify new-grad +35, YC "new grads ok" +20, posted within 14 days +10. A senior title still ranks below everything.
- **Selection (`eligibleRows`):**
  - Staffing intermediaries are excluded (`lib/scan/staffing.mjs`: explicit names plus unambiguous staffing words).
  - The same company and role from several sources is checked once, from the highest-priority source, so an official board copy wins over a LinkedIn repost.
  - At most 2 roles per company.
  - The candidate pool grows to `min(200, 8 × maxCandidates)`.
- **Verification before documents:** `sourceFor` maps YC job URLs to a `yc` extractor (embedded job JSON, job path bound to the URL) and LinkedIn `/jobs/view/<id>` URLs to a `linkedin` extractor (public guest job fragment: title, "No longer accepting applications" means closed). The title-match and 300-character description rules apply as for other sources. For Simplify rows whose exact job ID is already bound by the official Greenhouse, Ashby or Workday API, the employer's own title replaces Simplify's reworded title.

## Measured yield (public dry runs, 2026-11-13; nothing saved)

| Source | Scanned | Kept after filters | Time |
|---|---|---|---|
| YC | 1,388 companies, 5,928 jobs, 0 errors | 85: 61 "new grads ok", 17 NYC, 12 robotics/vision titles | 2 min 47 s |
| Simplify (60 days) | 1,584 listings | 400 (output cap reached); many mid-size and defense/aerospace employers | seconds |
| LinkedIn NYC (60 days) | 1,138 cards | 214, including Bedrock Robotics, Nominal, Hebbia, Rogo, Ande, Edra, Clay | 4 min 19 s, partial (10 queries hit LinkedIn's 120-card cap, 2 were rate-limited) |
| Live verification sample | 2 YC, 8 Simplify, 1 LinkedIn | YC 2/2 open; Simplify 6/8 open after official-title adoption (2 had insufficient page content); LinkedIn 1/1 open | — |

Expect a Run to take roughly 10–15 minutes longer than before. These are lead counts, not qualified matches. Evaluation, qualification review and owner checks still apply.

## Tests

- `tests/startup-sources.test.mjs` (11):
  - YC: directory filtering, relative dates and experience, page parsing and URL binding, rate-limit stop.
  - Simplify: window, visibility, doctorate rule, tracking-parameter strip.
  - Staffing recognition and shared screening counts.
  - LinkedIn and YC verification.
- `tests/packet-runner.test.mjs` (5 new):
  - NYC > Bay Area > remote ranking and the startup boosts.
  - Staffing, cross-source and per-company selection.
  - Extractor mapping and window validation.
  - A full run that launches every source with the 60-day window and finishes `completed_with_issues` when one LinkedIn source fails.
- Full Jobs suite: 2,402 passed, 0 failed.

## Limits

- **YC:** dates are approximate (last active, not original publication), and the hiring directory is a community mirror. YC's experience and visa text is the company's own statement, not verified eligibility. Founder-written titles are uneven, so some relevant roles are still missed and some generic ones pass.
- **LinkedIn:** guest results are capped at 120 cards per query and can be rate-limited, so coverage is reported partial. LinkedIn copies of an employer's job are deduplicated only when company and title match. Posts and feed content are **not** searched: that needs a signed-in account, which is outside scope.
- **Simplify:** its sponsorship field is unused, and some links lead to pages without enough extractable text, which stay unverified.
- **Not yet done** (proposed next):
  - refresh the stale reverse-ATS company directory (488 of 1,200 sampled boards were unreachable);
  - add public adapters for the 50 manual handoffs, including big tech;
  - prune the irrelevant inherited employers;
  - optionally search indexed public LinkedIn "hiring" posts through a search API, which needs an owner-supplied key.
