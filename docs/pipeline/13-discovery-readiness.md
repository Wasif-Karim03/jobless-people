> Historical first-pass audit. The [deeper command and live-source audit](14-discovery-deep-tests.md) supersedes source counts, reverse-policy/checkpoint and backlog/liveness gaps below.

# Role-specific discovery readiness — November 11, 2026

## Assessment

The engine already has substantial discovery infrastructure, but the effective policy was not well aligned with the owner's robotics/CV/backend targets. An installed resume profile does not automatically replace shared portal filters. The highest-priority update was policy wiring rather than swapping scrapers.

The saved GitHub comparison and a read-only Astra planning review were used. No external repository code or package was installed. See personal audit (owner-only, not in this copy) and Astra findings (owner-only, not in this copy) for the detailed evidence and remaining work.

## Implemented

1. Reproducible, approval-pinned personal search policy composes `config/portals.local.yml` and profile aliases. Removes inherited analytics-first criteria and blanket Embedded/Firmware exclusions; adds robotics, perception, autonomy, CV/3D, motion planning, sensor fusion and backend/full-stack aliases. Senior/intern exclusions remain, while unmarked/Engineer II/new-grad titles go to actual posting evaluation.
2. US-wide location behavior retains NYC/SF as preferences and extends US rescues for mixed-location/city-name collisions. The existing country/location heuristics are not legal or geographic proof; unspecified remote eligibility stays uncertain.
3. Six direct employer ATS additions verified in a bounded experiment; two failed ATS mappings retained only as explicit career-site handoffs. Five omitted large-tech official sites were checked and added as web handoffs, not invented adapters. Effective registry: 154 employers, 102 provider-routable and 52 handoffs. Routable does not mean live-tested/healthy.
4. Curated-scan intra-run dedup commits only accepted post-enrichment identities. Rejected details no longer suppress a later eligible same-title record. A synchronous post-await recheck retains concurrent duplicate suppression.
5. LinkedIn returned-card recency is checked independently; configured content/country/visa filters are reapplied after optional description retrieval. Rate limits/errors/page/result caps yield explicit partial coverage rather than an exhaustive/no-jobs conclusion.
6. Persistent `found.tsv` backlog semantics and current adapter examples corrected in hunt/scan instructions. No application-store writes or original UI changes.

## Evidence

- Full isolated Jobs suite: **2160 passed, 0 failed**.
- Two enrichment/dedup regression cases, two supplemental-screen/profile cases; existing provider-enrichment tests remain passing.
- Personal policy corpus: **50 cases passed**; 17 intended positive title cases were rejected by the inherited policy. This labeled regression set is not market-wide recall/precision.
- Eight bounded public employer-board probes: six fetched 902 listings; two attempted endpoints returned 404. The errors were not reported as zero vacancies or installed as working API routes.
- Five preliminary, unique title/tier/geo/age survivors on that snapshot; two PERM-title/unresolved-location rows explicitly flagged. No minimum-requirement, sponsorship or individual liveness certification was performed. Results were not enqueued.
- Existing reviewed resume content is unchanged. Baseline installer/source-fact checks remain passing; local search config/profile updated with backups.

## Remaining limitations

The primary unresolved quality layer is operational coverage, not a lack of title keywords:

- 52 employer sites still require web/manual handoff; large-tech sites are not all direct API adapters.
- Reverse ATS/import paths do not share the entire curated filter/enrichment contract.
- Reverse checkpoints are not yet bound to the role/location policy hash; do not resume an old-policy sweep as if it used the new configuration.
- Workday partial/mixed-undated pages, uncertain liveness and backlog freshness need more consistent persisted evidence.
- Company/title dedup can conflate distinct requisitions; existing-row-first backlog merging need not refresh richer observations.
- Actual job fit requires description-level required/preferred experience, graduation-window and eligibility review. Unknowns are not positive evidence.
- A wider source pilot and human-reviewed candidate precision are needed before claiming strong market coverage.

No automated application, form filling, outreach, paid service, dependency replacement, phone deployment or Send authorization was performed by this audit. The existing compiler/pairing setup limits remain separate from discovery.
