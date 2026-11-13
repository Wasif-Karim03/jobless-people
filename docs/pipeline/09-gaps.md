# Gaps, mismatches and follow-up investigations

These notes are an investigation queue, not silent fixes. No runtime code was changed during this review. Evidence refers to current source unless explicitly historical. Treat “implication” as a hypothesis to reproduce in a focused fixture before changing behavior.

Subsequent implementation is recorded in [staged upgrades](11-staged-upgrades.md). In particular, reviewed hashes now bind document bytes, `form grant` verifies signed epoch-bound grants/current answers/artifacts and policy-required document manifests, and checked filing validates extracted PDF facts/text. The original observations below describe the pre-upgrade baseline; raw browser interception, live upload/DOM verification and multi-step crash consistency remain unresolved.

## First: the current setup is not ready for a personal live hunt

Observed presence-only snapshot: `readiness-snapshot.json`. Local profile, approved CV, personal mode policy, fact configuration and personal portal overlay are absent. Companion secret/relay/door files are absent. Node is installed at a custom path used by earlier checks, but it is absent from this tool shell's default PATH; companion `find_node` checks explicit NODE, PATH and nvm, not every custom installation. TeX engines were not found on that PATH. Claude's executable is present; executable presence does not establish a signed-in isolated worker configuration or model access.

Consequences: phone installation is not end-to-end configuration; default preferences are not the user's preferences; document generation and worker startup need environment checks. This snapshot deliberately reads no private contents or credential values. Do not automatically install/configure services during a read-only understanding task.

## Submission and review boundaries

| Finding | Evidence / confidence | Follow-up |
|---|---|---|
| Raw browser tools bypass comprehensive Send enforcement | **Observed:** `gate.kind_of` allows piece Playwright tools before action classification; browser mode grants click/type tools; prompt says don't submit | Fake employer fixture must attempt Submit/Enter/form submission through every permitted browser path during Prepare/Fix. Define a technical action boundary, not just stronger prompt wording |
| `form grant` checks file existence, not the full authorization/live-form snapshot | **Observed:** branch in `scripts/apply/form.mjs`; Mac `grant_ok` is a different check | Test forged/stale/changed grants and Undo between check and press; decide where authenticated atomic authorization is consumed |
| Sheet hash covers pairs + resume path | **Observed:** `sheetPairs/sheetHash` | Change PDF bytes at same path, cover-letter bytes and live DOM without recording; determine what exact artifact version the owner authorizes |
| Outcome is the agent's report of evidence | **Observed:** `outcome --sent` feeds settlement, including `withoutSend`; later Mac receipt/page heuristics are secondary | Model accepted/pending/rejected/ambiguous outcomes explicitly; make evidence inspectable; do not confuse optimistic `done` with employer acceptance |
| Submit and local metadata update span multiple steps | **Observed:** `carryOut` saves run, removes grant, then updates status; errors can be partial | Crash/restart tests around external effect/run/status/grant changes; reconcile already-submitted without duplicate application |

Historical audit F01 matches the remaining raw-browser gap; epoch/password fixes from earlier extraction should not be falsely described as still unchanged upstream defects.

## Discovery and evaluation

- **Observed:** `appendToFound` retains old unresolved rows, first duplicate URL wins, unlike prose describing a pure latest-scan rewrite. Decide whether backlog rows should refresh dates/location/trust/liveness rather than keep stale metadata.
- **Implication:** scanner marks in-run URL/company-role seen before survivor enrichment can drop a posting. A second better cross-listing may be skipped. Reproduce with two provider records and mixed detail evidence.
- **Observed:** iCIMS exposes `enrichDate`, generic scanner calls `provider.enrich`. Trace any other callers before claiming its live date enrichment runs.
- **Observed:** missing age/description/location often passes scanner but evaluation ordinarily rejects undated jobs. Keep confidence/reason metadata so “passed filter” is not displayed as “verified eligible.”
- **Observed:** no enabled trust config returns 100/high. UI/reporting should distinguish unchecked from evidence-backed high confidence.
- **Observed:** scores are agent judgments with prompt-level research limits; parser enforces shape/range, not truth or calibrated accuracy. Need a labeled evaluation set before optimizing a scoring “algorithm.”
- **Observed:** shared configs contain inherited role/seniority/geography choices and several older docs name nonexistent providers/export paths. Future onboarding should review effective merged config instead of importing those assumptions silently.
- **Implication:** company/role dedup intentionally collapses some suffixes; opportunities in multiple requisitions/locations can become one key. Review desired product semantics before broadening matching.

## Answers, facts and credentials

- **Observed:** global Tidy code accepts model-provided merge names/values and does not itself enforce semantic equivalence or “never rewrite rule words.” Test conflicting answer values, rules and undo provenance. Prompt-only restrictions need explicit classification.
- **Observed:** fuzzy answer matching paths differ; the negation check in `keptFor` is not a universal guarantee for every `sameQuestion` call. Need opposite-meaning/short-label/duplicate-label test cases at all call sites.
- **Observed:** CV fact gate is lexical/source-aware, not universal semantic truth verification. Missing personal config falls back to an example. Filing/build tools do not centrally require a verifiable successful fact-check record.
- **Observed:** one job-site password is reused by the current helper design. HTTPS/exact-frame checks were added; broad ATS-family/domain matching remains. Test cross-tenant expected-host boundaries separately from the fixed hostile-iframe case.
- **Observed:** mail exposes all recent All Mail/Spam messages, not just the target employer's code. Request files and responses live on disk. Future mail design needs an explicit scope/retention choice, with usefulness vs unrelated-mail disclosure understood.
- **Observed:** private-path hook and browser command rules are not same-user OS isolation. Per-job prompts/environment do not prove every allowed helper is restricted to only that job number. Scope tests should include cross-job helper calls.

- **Implication:** account metadata uses whole-map TSV reads/writes without the main store lock, while browser slots can operate concurrently. Check for lost account-result updates under simultaneous sign-ins; this does not imply passwords themselves are stored in the TSV.
- **Observed:** metadata can also be set to `applied` through the general CLI status verb. Applied status alone is not independent proof of a browser submission. **Implication:** review permitted-helper scope before assuming a worker cannot falsely mark completion or alter another numbered job.

## Phone/relay recovery

- **Observed:** the restored `ComputerLink` does not call assigned `onConnect`. Original `unanswered()` expiry/reset behavior is therefore unwired, including clearing already-asked sheet hashes. A reconnect after lost sheet delivery can need an explicit refresh/retry path.
- **Observed:** received list triggers replay, but no request-generation correlation proves it is the newest list. Mac epoch rejection prevents old-number actions; same-epoch stale content/order deserves a synthetic delayed-relay test.
- **Observed:** current transport does not act on relay queue-full/size/error/sent/synced responses as a complete delivery state machine; persistence errors are mostly best-effort/logged. The root does not currently surface every asynchronous `ComputerLink.error` through a dedicated error view. Test disk-write/queue pressure, malformed payload, dead peer and repeated reconnects.
- **Observed:** Mac raw file cap is 573,440 bytes (560 KiB); relay cap is base64 length; phone cache permits 20 MB. Larger PDFs need clear refusal or a versioned chunking design, not silent perpetual retry.
- **Observed:** Mac `socket_url` preserves an address path prefix, phone constructs root `/v1/rooms`; current Worker routes at root. Relay settings should either reject prefixes or normalize consistently.
- **Observed:** phone is foreground-oriented; notification/ready-time/disconnect features from upstream are not all wired in the new shell. Do not restore general companion dependencies to gain one Jobs feature.
- **Observed:** active deck excludes archived folders, so Applied is not guaranteed all-time history. Decide retention/history expectations before real volume grows.

## Removal completeness

The phone has no people/outreach flow and the Mac rejects Find; export/migration entry points are removed. However `jobs.mjs found/find-done`, `lib/jobs/people`, CLI `person` CRUD, legacy board readers, unused Find/Duet/general-chat constants and compatibility schema remain. **Observed retained code is not an active exported feature**, but the requirement “nothing else” may warrant a later focused removal once tests/contracts are separated. Avoid deleting storage compatibility blindly and breaking old stores/fixtures.

## Suggested order for detailed work

1. Agree personal search inputs and success criteria; check effective configuration/environment.
2. Make deterministic fake end-to-end tests cover discovery → accepted job/documents → phone review/Send, including blocked submission attempts.
3. Fix submission authorization boundary and immutable reviewed artifact binding before broad live automation.
4. Harden reconnect/action/result reconciliation and document transfer limits.
5. Improve discovery freshness/dedup/score evidence using fixtures and a small labeled posting set.
6. Resolve answer-learning/mail/privacy/retention choices and trim remaining out-of-scope internals.

This is a proposed investigation order, not authorization to perform real applications or deploy services.

### Cover-letter readiness

Reviewer-based letter guidance now exists in `_writing.md` and is referenced by the letter mode. It is instruction-level guidance, not an enforced semantic quality gate. Three review drafts remain unapproved and unrendered. Aurora's required tracking/C++/tenure evidence is unresolved; letters cannot repair that through wording. The PSNR/SSIM lexical block is resolved by using the exact approved combined notation; all three letters pass current fact/style checks, while role-fit and owner-approval statuses remain separate. See [letter stage](20-cover-letter-drafts.md) and the personal workspace hiring review for current statuses.

### First application: account wall and device setup

Direct preparation produced two validated one-page review documents and passed the local fill/upload/submit-refusal checks. Actual downstream employer questions and upload acceptance remain untested because the first live target requires owner sign-in. A stored stuck ask and dedicated local view retain the resume point. Companion pairing configuration remains absent; no physical-phone/relay test occurred. See [first preparation run](21-first-application-preparation.md). Do not mistake the synthetic form's 22 checks or the 224 passing apply tests for a completed employer application.

### Current scope supersedes live account-wall work

The owner now requests local packets and manual applications only. Account-wall/phone-pairing work is not a blocker to this workflow. Chapter 22 records enforced helper/dispatch policy, offline tracker/export, independent content review and current tests. Existing browser helpers are not OS-isolated from arbitrary same-user code. Missing owner facts/role-fit caveats remain in the tracker; technical checks do not turn them into confirmed qualifications. Local tracking changes require JSON export/import for portability and are not Git-synchronized runtime data.

### Whole packet-pipeline audit follow-up

Chapter 23 supersedes the initial packet-only implementation. Current safeguards bind reviewed state to exact document/evidence/source versions and freshness, preserve manual history, withdraw stale active PDFs safely and close background account/preflight gaps. Remaining limits are staged AI/discovery orchestration, semantic/source-provenance judgment, browser-local backups and per-file publication; they are not silently counted as passed automated stages. iPhone/relay and all employer interaction remain outside this packet-only audit.

### 2026-11-13 whole-repository audit

[Chapter 33](33-audit-hardening.md) closes several gaps: a missing policy enabling automation, legacy phone messages and dailies running in packet mode, stale-counter job overwrite, paused runs blocking Run, the runner-lock reclaim race, an unguarded legacy viewer, the open base relay config, and Chrome helper code-name, section, sign-in and undo issues. Open items it still lists: bounded but not time-limited replay protection, socket replacement by credentialed peers, heuristic section detection, and where `withdrawn` belongs.

### 2026-11-13 startup discovery

[Chapter 34](34-startup-discovery.md) adds Run sources for YC startups, Simplify new-grad roles and LinkedIn public jobs, plus a 60-day window and NYC-first ranking. Open gaps: the stale reverse-ATS directory, the 50 manual handoffs (including big tech), irrelevant inherited employers, LinkedIn's per-query cap, and LinkedIn posts (which need sign-in or a search API).

### 2026-11-13 deep stage audit

[Chapter 35](35-deep-pipeline-audit.md) closes the discovery, evaluation, document, lifecycle, client and configuration findings, with tests. Still open: same-model letter review beyond the lexical checks, prompt-injection judgment, generic-HTML career sites (Amazon/iCIMS/Oracle), LinkedIn caps, the stale reverse-ATS directory, the manual big-tech handoffs, store pruning, and command replay after a database restore.

