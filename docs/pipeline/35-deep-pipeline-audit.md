# Deep pipeline audit, stage by stage (2026-11-13)

The owner asked for a deeper A-to-Z check of the whole pipeline before merging. Six independent reviewers each traced one stage without seeing the others' conclusions:

1. discovery
2. evaluation and model worker
3. documents
4. run lifecycle and store
5. client surfaces
6. personal configuration and docs

Separately, the full discovery path ran live in a disposable copy of the configuration. Every source ran for real, then candidates were selected and verified exactly as Run does. No model call, store write, login or application was involved. Each confirmed finding below was checked against the code, fixed and covered by a test.

## Live end-to-end discovery (disposable root)

| Step | Result |
|---|---|
| Curated scan (60 days) | 252 s |
| YC | 1,388 companies, 78 kept, 169 s |
| Simplify | 425 kept, 2 s |
| LinkedIn | NYC 249 s and US 204 s |
| Backlog | 1,270 rows: 291 curated, 78 YC, 419 Simplify, 476 LinkedIn |
| First selection pass | 40 checks to verify 15 roles. 25 failures, mostly Simplify links to Ashby `/application`, Lever, Workable and SmartRecruiters pages that only had the generic HTML check. Salesforce was selected twice from two differently worded list entries. Only 2 YC roles were in the top 120. |
| After the fixes below | 19 checks to verify 15 roles, 3 failures. One duplicate official title was caught. 8 YC roles were in the top 40, 2 of them verified (Ultra robotics, Verse Medical). Also verified: Affirm, Stripe, Salesforce, Anysphere, Ande, StubHub, Palantir, Intuit, Chalk, Adobe and Authentic, almost all NYC new-grad roles. |

## Findings fixed (enforced in code)

### Discovery

- **Curated scan failures.** A failed or timed-out curated scan no longer fails the whole Run. It is reported and the other sources still run. A missing `found.tsv` is treated as empty.
- **Repeated failed checks.** Rows that fail verification are remembered in `data/packets/verification-skips.json`: closed for 30 days, unresolved for 3. They are no longer refetched at the top of every run.
- **Cap and dedup after verification.** The per-company cap (2) and the role dedup now apply to *verified* roles (`candidateGate`), so a closed copy never hides a live copy of the same job. After verification the employer's official title is also checked, so two list entries for one job are selected once.
- **Source field growth.** `found.tsv` source labels merge part by part and no longer grow on every rescan.
- **Official-board bonus.** It now applies to merged sources such as `LinkedIn — … | greenhouse-…`.
- **YC startup titles.** These still obey configured title negatives (e.g. Sales).
- **YC dates.** They use `createdAt`, falling back to `lastActive`, so a long-open role does not stay "new" forever.
- **Response size.** Bodies are streamed with a byte cap. A removed YC company page (404) is not counted as a coverage failure.
- **New official extractors.** Lever, Workable and SmartRecruiters now have public posting-API extractors. Ashby `/application` and Lever/Workable `/apply` links map to canonical pages, and `packetKey` gives every variant one identity.
- **YC ranking.** A YC posting's explicit "new grads ok" now ranks like a new-grad title.

### Evaluation and model worker

- **Paid results and pauses.** A paid model result is saved before any pause parks the run; `ask()` no longer calls `boundary()` after the call. A pause during the independent review is re-thrown as a pause, never counted as a document failure. The review verdict is cached against the exact final images, so resuming does not pay for the same review twice.
- **Malformed evaluator output.** It is rejected *before* it is checkpointed, so a retry evaluates again instead of failing forever.
- **Hard stops.** A "select" with hard stops is stored as `hold`, never as a recovery candidate that returns every run.
- **Access check.** It must return `ready: true`.

### Documents

- **Letter fact gate.** Cover-letter paragraphs now get deterministic claim checks against the approved evidence (`cv.md`, selected claims, profile), the posting and the target company (`checkDraftLanguage`). It rejects:
  - eligibility, sponsorship, availability, relocation and compensation statements
  - greetings, named recipients and referrals
  - spelled-out counts
  - leadership and sole-ownership claims
  - degrees
  - "production" and "from scratch" claims
  - organizations or tools not found in that evidence

  The adversarial examples that previously passed now fail with specific feedback that drives the repair loop.
- **Template injection.** The letter template fills values with a function replacement, so `$&`, `` $` `` and `$$` in text stay literal.
- **Role titles in the letter.** Parenthetical qualifiers containing numbers, e.g. "(5+ years)", are dropped from the letter's role line, so the fact gate cannot block every attempt.
- **Editorial rewordings (owner decision).** Tailoring uses approved claim text only. The 2026-11-12 editorial rewordings, which were review-pending and outside the approval record, are no longer pinned or applied (`configure_mobile.py`).

### Run lifecycle, store and export

- **Pausing.** A pausing worker keeps its lease until it parks, so the unit it is finishing can publish. Run during a pending pause cancels the pause and keeps working.
- **Resume.** Resume refuses to create a second active run.
- **Tracking backup import.** It refuses to apply if a record changed after the preview, and it records `statusChangedAt`.
- **Jobs-tab date.** A newly reviewed revision gets a fresh `finalizedAt`.
- **SQLite.** `busy_timeout` is set before any write. An `events(run_id, seq)` index was added.
- **Health text.** The default health reason follows readiness, and the runner reports `offline` when it exits.
- **Runner.** Lease renewal tolerates a transient busy write; three consecutive failures abort. A busy `recoverRuns` no longer ends `--watch`.
- **Export.**
  - Owner-edited generated tracker files (CSV, `index.html`, `Job Details.html`, …) are kept as dated copies and regenerated instead of blocking every later export. Documents are still never overwritten.
  - A lock left by a killed exporter (dead PID, or older than 6 h) is reclaimed.
  - Prior-index entries are path-checked before withdrawal.

### Clients

- **iPhone dates.** The iPhone now decodes and caches `listedAt` and `finalizedAt`. Previously every Jobs card read "Date not recorded".
- **Interrupted runs.** These are no longer "active" on the iPhone (matching the store), so an old interrupted run cannot block a new search. They can still be cancelled or retried.
- **Pause and cancel.** Pause is offered for `recovering` on the iPhone. Cancel is offered for `interrupted` on the web.
- **Status labels.** "Rejected" now matches the Rejection tab. The web keeps a legacy `in_progress` status instead of silently resetting it on save.
- **Start message.** The web tells the owner when Run resumed a paused search or joined an active one.
- **Oversized replies.** The web bridge sends an explicit error instead of silently dropping an oversized encrypted reply.

### Configuration and docs

- **Search-policy verifier.** Its age fixture follows the configured window. The installed `profile.yml` tracker age now follows the 60-day policy, and all fallbacks agree on 60.
- **the current employer start date.** `MASTER_PROFILE.md` now gives August 2026–present, matching the owner's correction.
- **Setup docs.** `NEW-LAPTOP.md` documents the install, check and runner-configuration commands. The runner's "input changed" error names the command to rerun.
- **Stale wording.** Tab counts, Safari-only wording and protocol fields were corrected (`resumed`, `coalesced`, `listedAt`, `finalizedAt`, `statusChangedAt`, run statuses).

## Tests

- **Jobs:** 2,415 passed, 0 failed. New coverage:
  - verification skips and the verified-role gate
  - official-title dedup and YC ranking
  - board extractors and identities
  - letter claim checks
  - malformed evaluation retry, hard-stop holds and the access check
  - curated-scan failure
  - pause during review (resume reuses the paid review)
  - tracker-file preservation and stale export locks
  - source-label merging, YC title negatives and YC dates
- **Other suites:** iOS 35 passed (date decoding and cache, interrupted runs); Mac companion 128; relay 16; Chrome helper 19.
- **Pipeline checks:** installer `--check`, `verify_pipeline.mjs`, the search-policy verifier and `validate_pipeline.py` pass.

## Remaining limits

- **Independent review.** The independent reviewer is the same model family in a separate session. Letter truthfulness beyond the deterministic checks still rests on it and on owner review. The letter checks are lexical: a fabricated claim worded differently, or using an approved organization name in an unapproved way, can still pass.
- **Injected posting text.** Posting text can try to steer the evaluator or reviewer. Tools and MCP are off and the schemas are strict, but the decision itself is a model judgment.
- **Unsupported career sites.** Some sites (Amazon, iCIMS, Oracle, custom career sites) still rely on the generic HTML check and often stay unverified. They are skipped for 3 days, not wrongly opened.
- **Coverage gaps.**
  - LinkedIn guest results are capped per query.
  - The reverse-ATS directory is stale.
  - The 50 manual handoffs (including big tech) are not searched.
- **Store gaps.**
  - Run limits sent with Run are ignored when it resumes an existing run.
  - Event, history and run folders still grow without pruning.
  - Restoring an old database copy keeps its epoch, so command replay against it was not tested.
- **Unchanged decisions.**
  - The extension popup still contains the owner's relay URL.
  - `install_pipeline.py` still hard-codes questionnaire-derived facts (`needs_sponsorship`, OPT, OWU short name).
  - Some validators write their own tracked `validation.json` files; their headers now say so.
