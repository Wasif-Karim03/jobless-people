# Job pipeline working notebook

Reviewed 2026-11-09 against the `jobless-people` working tree. Start here when resuming work. The original-design fork was previously installed on the phone; subsequent cache changes are simulator-tested and are not yet reinstalled on the currently unavailable physical device. This notebook describes this fork rather than assuming upstream Morrow still runs unchanged.

Implementation update: read [staged upgrades](11-staged-upgrades.md) first for the new document validation, revision/style checks, supplemental discovery, stage records and signed Send preflight. It supersedes affected original gap descriptions below; the original notebook is preserved in a checksummed archive. Backend changes require the updated checkout on the Mac; phone installation alone does not configure the pipeline.

Personal-source update: the owner-approved three-version master is now installed locally. See [approved baseline integration](12-approved-resume-baseline.md) for reproducibility, fact-gate checks and remaining compiler/companion limits.

PDF validation follow-up: [stronger text, evidence and page checks](19-pdf-validation-hardening.md) supersedes version 1 manifests; the existing three samples have refreshed version 2 records without PDF changes.

PDF pipeline update: [tailoring and compiled PDF checks](18-tailoring-pdf-validation.md) records the installed compiler, navy layout, three one-page samples and validated filing tests.

Evaluation handoff update: [enforced report checks](17-evaluation-handoff.md) covers consistent report replacement, identity binding and evidence-aware scored-low memory.

Real-posting test: [matching benchmark](16-real-posting-benchmark.md) records the bounded 19-posting model/reviewer comparison and subsequent repairs.

Evaluation update: [evidence and consistency audit](15-evaluation-readiness.md) records the next-stage review, sponsorship guidance and enforced report consistency checks.

Latest discovery verification: [deep command and live-source tests](14-discovery-deep-tests.md) supersedes the first-pass discovery gaps and records limitations.

Discovery update: [role-specific search audit](13-discovery-readiness.md) records corrected role wiring, direct-source/handoff coverage, enrichment/dedup and LinkedIn changes, current tests and unresolved discovery limits.

Laptop update: [remote laptop web workspace](29-laptop-web-workspace.md) adds the same tabs (six since 2026-11-13, with Withdrawn), live controls, reviewed PDF preview/download and encrypted personal access from another laptop.

Run-quality update: [recovery and cover-letter quality](30-run-recovery-and-cover-letter-quality.md) records the real successful document runs, ranking/retry/feedback repairs, Docs-style letters and final full-suite cross-check.

## Reading order

1. [System and execution map](01-system.md): boundaries, lifecycle and the most important distinctions.
2. [Configuration and discovery](02-discovery.md): onboarding, providers, filtering, deduplication and liveness.
3. [Evaluation and documents](03-evaluation-documents.md): agent techniques, scoring, facts, templates and PDFs.
4. [Data and state](04-store-state.md): persistence, locks, schemas, state precedence and retention.
5. [Application browser engine](05-application-engine.md): forms, accounts, mail, replay, review and submission.
6. [Mac orchestration and controls](06-mac.md): processes, slots, scheduling, recovery, gate and credentials.
7. [Phone and encrypted transport](07-phone-relay.md): original UI, outbox, messages, pairing and relay limits.
8. [Module responsibilities](08-module-map.md): map of the smaller modules and entry points.
9. [Gaps and next investigations](09-gaps.md): observed facts, implications and unresolved questions.
10. [Working runbook](10-runbook.md): safe inspection, testing, debugging and rules for future changes.
11. [Staged upgrades and validation](11-staged-upgrades.md): implemented improvements and remaining limits.

Startup/new-grad/LinkedIn discovery and the 60-day window: [chapter 34](34-startup-discovery.md). Stage-by-stage deep audit with live end-to-end discovery: [chapter 35](35-deep-pipeline-audit.md).

Latest whole-repository audit: [chapter 33](33-audit-hardening.md) records fail-closed policy, packet-mode companion message blocking, counter/run/lock fixes, Chrome helper matching limits and relay base-config hardening, with tests and remaining limits.

The current [readiness snapshot](readiness-snapshot.json) records presence/PATH checks without private contents; [validation](validation.json) records note-link and fingerprint checks.

The generated [module index](module-index.md), [symbol index](symbols.md) and [machine-readable inventory](source-inventory.json) record paths, line numbers, local JS imports and SHA-256 source fingerprints. Rebuild with `python3 tools/index_pipeline.py`. Python uses AST declarations; JavaScript and Swift use lexical declaration candidates. This is a navigation aid, not a complete dynamic call graph or a claim that each declaration was individually tested. The JSON is useful for locating functions without rereading the whole repo.

## Review method and confidence

Core paths were traced in source: scanner → provider/filter/dedup → store; evaluation/resume instructions → report/document tools; phone action → Mac dispatcher → data action → worker/browser → run record → phone list/sheet. The notebook explains how these interact, not just filenames. The source index additionally covers supporting modules, iPhone design support and iPhone tests.

Code is the authority when prose disagrees. Findings marked **observed** are visible in current source; **implication** is a consequence needing targeted reproduction before a repair; **unverified** needs real execution or product decisions. Old audit findings from `morrow-review/audit/findings.json` are historical evidence, not automatically current bugs.

This review does not run a hunt, log into a site, read personal profiles/mail/passwords, submit an application, deploy a relay or modify runtime data. Earlier local tests are recorded in `checks/`; passing them does not establish live employer compatibility. Research writes in this pass are confined to this notebook and its inventory tooling.

## Permanent product constraints

- iPhone + Mac, job applications only.
- Keep original app2 Jobs design, fonts, painted assets, controls and page layouts. See `ios/AGENTS.md`.
- No Today, habits, notes/planning, puzzles, general chat, personal-context sync or outreach exports.
- Originals under `morrow-review` stay untouched; source revisions are in `UPSTREAM.json`.
- Protected job-store writes go through `jobs/bin/job.mjs` or `jobs/lib/store/write.mjs`.
- Durable UUID action IDs and store epochs are required across reconnect/reset.
- Agent rules and the command gate are not OS isolation or comprehensive submit interception.

## How to keep these notes useful

Before changing a segment, read its chapter, follow its source links, and inspect the relevant symbols in the inventory. Update the behavior and gap notes with the change, its test and any changed contract. Refresh fingerprints after source changes. Record decisions here rather than relying on chat memory. Keep personal facts and secrets out of the notebook.

Cover-letter drafting and approval status: [20-cover-letter-drafts.md](20-cover-letter-drafts.md).

First real-target preparation and account-wall limits: [21-first-application-preparation.md](21-first-application-preparation.md).

**Active owner workflow:** [local packets and manual applications](22-local-packets.md). This supersedes the account/form preparation steps in chapter 21; employer automation is disabled by the configured policy.

Latest review: [whole packet-pipeline audit](23-packet-pipeline-audit.md) records reproduced flaws, repairs, stricter review/freshness rules and remaining staged-workflow limits.

Folder organization: [managed local job folders](24-folder-management.md) covers role/company grouping, named PDFs, native posting shortcuts, stable paths and preserved previous layouts.

Real work batch: [first researched 15-role batch](25-first-search-batch.md) records five new reviewed packets, explicit freshness/eligibility caveats and integration fixes discovered while rendering actual documents.

Quality follow-up: [whole-pipeline and tailored-document audit](26-followup-quality-audit.md) records subset-export history/ownership repairs, reviewer-identity planning checks, eight résumé reviews, derived wording improvements and remaining qualification/evidence limits.

Proposed next stage: [mobile packet control and remote runs](27-mobile-packet-control-plan.md) plans preserved-design iPhone tracking/documents/manual applications, a shared packet authority, durable multi-agent run orchestration and staged internet/deployment acceptance. This is a plan, not implemented mobile functionality.

Implemented mobile workflow: [phone packet control, shared tracking and deployed relay](28-mobile-packet-implementation.md) records the signed device installation, owner-confirmed pairing, durable coordinator, real pipeline smoke test, automatic login-service recovery and remaining cold-boot/notification limits.

Public website follow-up: [cross-check and session recovery](31-public-web-cross-check.md) records disconnect/session/offline repairs, public deployment and live browser verification.

Application helper: [owner-invoked Chrome extension](32-application-helper-extension.md) records the explicitly authorized fill-assistance exception, local profile and independent test/install boundary.
