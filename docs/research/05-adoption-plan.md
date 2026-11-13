# Fit with Jobless People's current pipeline

The [existing notebook](../pipeline/README.md) remains authoritative for our current iPhone/Mac code. External projects are references, not installed integrations. Preserve the original app2 interface and the application-only scope.

## Prioritized experiments

| Priority | Experiment | Existing boundary | Evidence needed before adoption |
|---|---|---|---|
| 1 | Verified fact/experience bank and writing review | Profile, evaluation, CV/letter generation and review | Source-tagged claims; added/dropped fact checks; ownership/negation cases; explicit missing-data state; bounded revisions |
| 2 | JobSpy discovery adapter | Discovery -> normalized candidate -> existing store writer | Stable source IDs and canonical URLs; salary units/currency; provenance; dedup; partial failure visibility; stale/reposted jobs |
| 3 | Document round-trip validation using RenderCV/OpenResume/Reactive Resume techniques | Structured document -> rendered artifact -> phone review | Extracted text/order, hyperlinks, headings, long entries, glyphs, dates, English/multilingual samples and artifact identity |
| 4 | Submission outcome reconciliation using narrow AIHawk ideas | Prepare -> review -> Send -> verify -> store | Clear unsubmitted/confirmed/ambiguous states, evidence retention, no blind retry after a possible submit |
| Later, separate scope | Contact evidence/import/enrichment | No existing contacts/outreach product surface | Identity, current employer, ambiguity and source freshness; explicit product decision before any feature work |

The order favors truthful, reviewable documents and reliable state over adding a second dashboard or swapping the frontend. No experiment in this table was implemented during this research.

## Reuse versus reference

- **Potential adapter or library candidates:** JobSpy, a selected Vale ruleset, and a prototype RenderCV renderer, subject to exact package/version dependencies and our acceptance cases.
- **Architecture/algorithm references:** Resume Matcher preservation and revision stages; AIHawk's explicit unknown outcome; jobapply's graph/ledger; Reactive Resume's structured schema and PDF diagnostics; toolkit experience/voice bank patterns.
- **License-sensitive references:** JobOps's inspected LICENSE adds Commons Clause to AGPL; OpenResume and Dossier have AGPL labels. Awesome-CV uses LPPL. Missing identified licenses include resume-tailor and opportunity-hunter. Visibility does not establish reuse permission. Review the exact component/license before copying or distributing code.
- **Lower-priority infrastructure:** General browser agents, CRM suites, broad security OSINT and full resume web products add dependencies and scope. Study individual techniques rather than importing a whole product by default.

These are technical selection notes, not legal conclusions. API `NOASSERTION` is a classification result and must be checked against actual files; JobOps illustrates why.

## Proposed interfaces, not committed implementation

A discovery worker should return source/site ID, canonical URL, observed timestamp, raw source fields, normalized title/company/location, compensation units and source-level errors. It should not write directly around our protected job-store boundary. A separate normalizer/deduper can produce store candidates and retain conflicts.

A document generator should take versioned candidate facts, selected approved stories, job requirements and style preferences as separate inputs. It should emit a structured document, per-claim references, missing-information list, lint findings, revision history and rendered artifact digest. A posting's desired skill or revenue figure must never become a candidate achievement merely because it appears in the context window.

A submission executor should take the existing reviewed artifact and action identity, prepare the form, expose any changed fields/documents for review, submit only through the intended action boundary and retain confirmation evidence. A timeout after a click should produce an ambiguous outcome requiring reconciliation, not an automatic new submission. Framework prompts alone cannot enforce this.

## Acceptance matrix for later implementation

| Segment | Offline cases | Failure that must remain visible |
|---|---|---|
| Discovery | Two sources for same job; reposted ID; missing salary; annual/hourly currency; one adapter failing | Partial results misreported as a complete empty search |
| Fit | Required versus preferred skills; missing eligibility; equivalent experience; unknown location | Fabricated fit from keyword repetition |
| Writing | Added metric, lost qualifier, employer swap, supported->led, negation removal, posting-only qualification | Smooth prose hiding an invented claim |
| Rendering | Long name, multiline title, Unicode, URLs, page break, hidden sections | Attractive PDF whose extracted order or text is wrong |
| Application | Changed form, stale approval, duplicate action, timeout after click, missing confirmation | Unknown treated as failed and retried blindly |
| Contact research | Same name, old employer, weak match, two people at one company, provider timeout | Top-ranked candidate silently treated as verified |

Before any live trial, use the readiness/runbook in the current notebook. The existing signed iPhone build does not imply that missing personal profile/facts, relay pairing, credentials and Mac runtime configuration are already supplied. This research did not change readiness.

## Open questions retained for future work

What applicant facts and approved writing samples will be supplied? Which job sources/regions/languages matter? Which document formats and employer portals are common? What is the acceptable handling of an ambiguous submission? These are evaluation inputs, not reasons to replace the app design or expand product scope now.
