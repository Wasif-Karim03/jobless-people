# Active workflow: local packets, manual applications

The owner explicitly changed scope on November 12, 2026. Find appropriate jobs, tailor resume and cover letter, deploy independent reviewers, validate documents and organize local packets with an offline tracker. The owner opens employer pages, drags in PDFs and submits applications personally. No employer account creation/sign-in, form filling, uploads or submission is part of the active workflow.

## Implemented boundaries

`jobs/config/workflow-policy.json` sets `mode: packets_only`. Shared JS policy checks deny automated application owner actions, supported form/account CLIs, application-browser startup and Send-grant validation before those operations. Mac dispatch, browser-piece queueing and worker startup also deny them. Invalid/unknown configured policy fails closed. Since 2026-11-13 an absent policy also fails closed (packets-only); legacy fixtures must write `{"mode":"applications"}` explicitly ([chapter 33](33-audit-hardening.md)). Discovery's public posting reads, local PDF rendering, store notes and packet export remain available. This is an application/helper boundary, not OS isolation against arbitrary same-user programs or every low-level browser API.

Preflight now treats companion pairing and Claude worker CLI as not required for local packets. Candidate configuration and actual document prerequisites remain required. The current local preflight reports ready for local preparation. Original iPhone design remains unchanged; the old form code is retained for compatibility, but stale phone actions are rejected under the active policy.

The prior dedicated browser was closed, its local viewer stopped, and the login ask was cancelled through the store API. No employer credentials or personal field values/files were supplied, no Send grant issued and nothing submitted.

## Export and tracker

`jobs/scripts/packets/export.mjs` takes an explicit manifest and validates exact PDF/source bytes against current candidate evidence and document policy before writing. It then rechecks bytes to reject producer races. It copies named PDFs into stable per-job folders, with review notes and a posting link, and emits offline HTML, CSV and JSON. A held entry may omit both documents and receives no PDF links. Partial document pairs and unvalidated documents are refused.

Output is outside protected runtime data. Owner-modified files, unsafe URLs, symlinked output and unowned collisions are refused. Per-file publication uses atomic renames; a filesystem failure is not a whole-directory transaction. Re-export leaves unrelated older folders alone. Browser progress updates save locally when storage permits; JSON download/import is the portable backup, and CSV download reflects current statuses. The CSV initially on disk is a snapshot. “Applied by me” is a manual self-report, not an employer receipt.

The actual destination is `~/Desktop/Job Applications/`, with `index.html`, `Job_Tracker.csv` and one folder per job. Current starter set: two full packets reviewed with owner checks pending and one held role without PDFs. The tracker uses direct local PDF links and HTTPS posting links. Public posting availability/eligibility can change; caveats are retained and no hiring odds are promised.

## Review and content repairs

Independent agent reviewed the two packet resumes, letters and final PDF previews against approved facts and saved posting requirements. Fixed a missing resume/letter evidence connection by selecting approved camera-repair/hold-out evaluation work and replacing a vague project; clarified approved Part-time employment context in the other tailored resume. Masters/source facts remain unchanged. Current selection script reproduces those changes, and the selected payload hashes are refreshed. All tailored resume PDFs remain one page; both exported letter PDFs are one page with source/PDF validation.

Candidate-specific reviews and six-artifact hash bindings per packet are versioned in `personal/owner/packets/reviews/`. `build_manifest.py` refuses changed reviewed bytes; `revalidate.mjs` refreshes path-bound validation on another checkout without silently changing the documents. Real tracking output/runtime and employer caches stay local and excluded from Git. Authored personal documents/reviews/tools remain within the authorized private-repository exception.

## Verification

- Full Jobs suite: **2,256 passed, 0 failed**, including nine exporter tests and four new packet-policy tests.
- Full Mac suite: **105 passed**, including three packet-policy regressions. Legacy fake-worker rig explicitly uses application mode inside its disposable test root, never in the real configuration.
- Earlier focused apply run hit one frozen-tab timing assertion; isolated rerun passed, and the final full Jobs run passed. No production behavior was loosened to mask it.
- Actual exported tracker: three cards, four PDF links, correct four-row CSV download, search behavior, no mobile overflow, no external requests and no page errors.
- Exact artifact/source checks, one-page PDF checks, independent preview review and protected-store integrity pass. A real form begin command is rejected by the active packet policy.

This establishes local packet preparation and tracking, not semantic infallibility, employer eligibility, personal voice approval, physical-phone integration or application outcomes. Owner checks remain visible in each packet.

Superseding hardening: [chapter 23](23-packet-pipeline-audit.md) adds bound independent/source/evidence review, public-source freshness checks and shortlist planning, `scope-v2` one-page proof for both documents, safer exports/tracker transitions and stricter packet-mode background-work guards. Earlier test totals in this chapter are historical; current results are in the audit summary.
