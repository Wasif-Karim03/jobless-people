# External repository research

Research date: 2026-11-09. This is a saved, source-backed survey for improving Jobless People. The existing [pipeline notebook](../pipeline/README.md) remains the reference for our current implementation. Its backup path and SHA-256 are recorded in [preserved-research.json](preserved-research.json).

The subsequent [staged implementation](../pipeline/11-staged-upgrades.md) records which recommendations are now implemented and tested. The comparison below is the pre-upgrade baseline, not a claim those gaps remain unchanged.

## What was researched

- **54 repositories** with verified GitHub metadata and documentation retrieval, covering discovery, job applications, tracking, resume parsing/building/rendering/matching, cover letters, contacts, browser infrastructure and writing quality.
- **26 repositories with selected implementation-path reviews**, using **91 pinned source files** and their commit/blob IDs. This is deeper than a README comparison, but is not a whole-codebase audit of every file in those 26 projects.
- An offline, four-case synthetic probe of one fact-token preservation helper. No live applications, account scraping, contact searches, paid API calls or model requests were performed.
- Current license labels, archival status and last-push snapshots; a small sample of open issue titles, explicitly not independently reproduced bugs.

“All GitHub repos” is an unbounded moving target. This survey prioritizes direct relevance, distinct techniques, source availability, maintenance signals and practical fit. It does not claim an exhaustive list of every fork/template or that popularity proves quality. Every catalog entry shows the depth of review; a documentation-level entry is not mislabeled a source/security audit.

## Read in this order

For a direct assessment of our implementation, start with [where other projects improve on our pipeline](06-comparison-with-our-pipeline.md). It distinguishes missing enforcement from techniques we already have, including story banks, voice guidance and uncertain-submission handling.

1. [Repository comparison](catalog.md): all 54, role, license label, maintenance snapshot, review depth and assessment.
2. [Discovery, automation and tracking](01-discovery-applications.md).
3. [Resumes, matching and cover letters](02-materials.md).
4. [Contact research](03-contacts.md).
5. [Writing quality and avoiding generic AI prose](04-writing-quality.md).
6. [Fit with our pipeline and experiments](05-adoption-plan.md).
7. [Repository dossiers](dossiers/README.md): inputs, implementation flow, techniques, limits, our use case and pinned source links.
8. [Pinned source index](source-index.md) and [symbol navigation](symbols.json).

Machine-readable [catalog.json](catalog.json), [assessments.json](assessments.json), metadata, search results, tree inventories and [validation](validation.json) keep the evidence inspectable. Regenerate catalog/navigation with `python3 tools/build_repo_research.py` using the saved data; this command performs no network calls or upstream code execution.

Validate source blob hashes, the preserved notebook, catalog coverage and local links with `python3 tools/validate_repo_research.py`. On a fresh clone, first run `python3 tools/restore_research_sources.py` to recreate the ignored source cache from pinned public files and verify their blob IDs. The original notebook archive is included in Git; other local snapshots and downloaded source caches remain excluded.

## Most useful directions

| Need | Candidates to investigate first | What we would evaluate |
|---|---|---|
| Additional job sources | JobSpy | Normalized adapter with provenance, error/partial-result reporting and our dedup/liveness policy |
| Match quality and truthful writing edits | Resume Matcher | Separate fit, parseability and writing signals; bounded revision and bidirectional fact checks |
| Structured resume/PDF quality | RenderCV, Reactive Resume, OpenResume | Typed data, actual PDF extraction/round-trip checks, conservative layout and language coverage |
| Specific cover letters in the person's voice | Job Application Toolkit; resume-tailor as concept reference | Approved experience/story bank, voice evidence, explicit missing-fact handling |
| Plain, less templated prose | Vale + a small selected rule set; avoid-ai-writing/WRITING.md as editorial references | Explainable findings, genre exceptions, preserve facts and factual scope |
| Contact identities and evidence | Public/company evidence + reviewed imports; fire-enrich and con.cli patterns | Identity/current-employer/relevance evidence before optional paid enrichment |
| Application execution | Current Playwright plus narrow ideas from AIHawk | Owner-granted action boundary, evidence and ambiguous-outcome reconciliation |

These are research priorities, not installed dependencies or a frontend replacement plan. The original app design stays. Contact discovery was researched because requested; it was not added to the application-only product.

## Conclusions that affect architecture

1. Separate **fit**, **document parsing**, **writing style** and **factual validity**. Several projects mix their scores in marketing language; they do not measure the same thing.
2. Writing that sounds personal usually needs a verified story/experience bank and voice samples. A synonym pass over a generic letter cannot supply missing substance.
3. Phrase/grammar linters can produce useful, reproducible suggestions. They do not establish whether a human or model wrote a document.
4. “Preserve facts” often means less than it sounds. The tested one-way token checker misses invented additions, ownership changes and negation. Our pipeline needs stricter checks and human review.
5. Contact enrichment is not contact discovery, identity verification or current-role verification. An email-shaped string is not a qualified referral lead.
6. General browser agents do not supply our approval and idempotency guarantees automatically. A framework switch cannot replace the submission-boundary work identified in the pipeline notebook.
7. Code visibility is not blanket reuse permission. JobOps's actual LICENSE includes Commons Clause in addition to AGPL; some attractive small repos have no license identified. Exact components/versions need review before reuse.

## Evidence and boundaries

Repository features in documentation are reported as claims unless traced in selected code. Last-push dates and GitHub license identifiers are metadata snapshots, not legal conclusions or maintenance guarantees. `NOASSERTION` means the API did not classify the license. Source links use pinned commits for implementation reviews; metadata and README snapshots can be from a slightly different moving HEAD. No version number is inferred from old tutorials.

External `SKILL.md`, AGENTS and setup commands were read as research material, never installed or adopted as instructions. Third-party source caches live under ignored `research/upstreams/`; their GitHub links and hashes remain in tracked notes. No unrelated app feature, outreach sender, credential or service connection was enabled.
