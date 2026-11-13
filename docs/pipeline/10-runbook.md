# Working runbook

## Resume work without losing context

Read `README.md` in this directory, the chapter for the segment and `09-gaps.md`. Locate exact declarations in `symbols.md` or `source-inventory.json`; read the current source before editing. The index fingerprints identify the reviewed version. Update notes with decisions and test evidence whenever behavior changes.

Do not edit the original repositories. Do not read/copy credentials, personal profile/CV or runtime mail into these tracked notes. Use fictional fixtures to understand flows first. Protected data writes go through the writer API. Keep original phone design.

## Readiness checklist for a future live test

This is an operational dependency list, not a claim it has been completed:

- Approved personal `profile.yml`, CV facts/wording, `_profile.md`, search overlay and private-term list.
- Node 24+ accessible to both interactive and login-agent environments; Python 3.11+ rather than system 3.9.
- LaTeX engine for resume PDF; Playwright Chromium/Google Chrome for the appropriate scan/render/apply paths.
- Signed-in Claude Code with intended isolated config and confirmed configured model availability.
- Application password setup, optional Gmail reader only if needed; deliberate scope of account creation/mail access.
- Own protected relay URL + Mac pairing + phone pairing. USB is only how we install the app; it is not the job-data transport.
- One reviewed known test job, no parallel live actions, clear evidence trail and explicit owner Send.

Use `readiness-snapshot.json` only as a timestamped presence/PATH snapshot. Recheck when setup changes; it is not an account-health check.

## Safe inspection commands

Run from project root unless stated. Supply the intended Node/Python executables; earlier local checks used Node from `~/.local/node-v26.13.0-darwin-arm64/bin` and uv-managed Python 3.13.

```sh
# Rebuild navigation/fingerprints; no application modules imported.
python3 tools/index_pipeline.py

# Read-only store diagnostics once personal data exists.
node jobs/bin/job.mjs list --json
node jobs/bin/job.mjs show 1 --json
node jobs/bin/job.mjs check --json

# A scanner dry run performs network reads, though it avoids normal output writes.
# Do not use this as a no-network/unit-test substitute.
node jobs/scripts/scan/scan.mjs --help
```

Prefer existing isolated fixtures for examples rather than creating fake entries in the user's real `data/`.

## Test map

| Change | Relevant existing suites / checks |
|---|---|
| Store/counter/epoch/lock | `store-*`, `root-guard`, `jobs-*`; concurrent/crash/dry-run fixtures |
| Discovery/providers | `scan-*`, `providers*` and provider-specific tests, title/location/date/content/visa, fingerprint/repost/liveness |
| Evaluation report contracts | Machine Summary/report/ready-row/score tests and fictional report inputs |
| CV/templates/facts | `cv-*`, `latex-*`, `generate-*`, `verify-*`, template/fact/ATS cases |
| DOM/control changes | `apply-fill`, `apply-press`, `apply-replay`, account/robot/sites/browser tests |
| Data acts and review | `jobs-*`, sheet/kept/answers, Send/refusal/Undo fixtures |
| Companion scheduling/gate | `mac/companion/test_companion.py`, `test_rig.py`, `test_jobs_only.py` |
| Encryption/relay | Python crypto fixtures, iPhone pairing vector, `mac/relay npm test` |
| Original phone design/model | iPhone `ApplicationTests`, build/launch, compare original Jobs baselines and actual phone screenshots |
| End-to-end behavior | Temporary copied jobs root + fake Claude + synthetic forms; local relay test fixture before a deployed relay |

Earlier local results (not rerun for this documentation-only review): 2,099 job-engine tests, 100 inherited Mac tests plus two protocol tests, seven relay tests and six restored-iPhone tests passed. See `checks/jobs-tests-final.log`, `mac-tests.log`, `protocol-tests.log`, `relay-tests.log`, `design-tests.log`. Original full app2 snapshots were not all revalidated against the smaller shell; original screenshots are reference assets, not proof of a current pixel-perfect baseline pass.

```sh
node jobs/tests/run.mjs --only jobs-
node jobs/tests/run.mjs --only apply-
python3 -m unittest discover -s mac/companion
(cd mac/relay && npm test)
xcodebuild test -project ios/JoblessPeople.xcodeproj -scheme JoblessPeople \
  -destination 'platform=iOS Simulator,id=27A7E25C-23EF-487B-A516-9C0856AF5704' \
  -collect-test-diagnostics never
```

Use the focused meaningful suites for the changed contract. A passing fake form cannot prove real ATS HTML is unchanged. A passing crypto vector does not prove deployment Access policy. A successful device launch does not prove a live personal job pipeline.

## Trace one job end to end

1. Find source row(s), normalized URL, source provider/filter counts and any cross-listing/repost note.
2. Inspect accepted report/Machine Summary and posting; compare score/decision and personal thresholds.
3. Inspect `job.json` integrity, status/history and filed document flags; inspect actual artifacts, not flags alone.
4. Inspect `run.agent.pages`, events, answers/source/time, `lastFill`, `morrow` notes/asks/confirmation and submission/refusals.
5. Build/read the derived list and sheet to see which precedence rule selected the state.
6. Match phone act UUID/epoch to companion `acts` result and live worker run/slot.
7. Verify expected Chrome CDP/profile/tab target; distinguish prepared record from current DOM.
8. Inspect grant identity/hash/answers without exposing key, then actual outcome evidence and metadata transition.
9. If absent from the deck, check discard/deck threshold/closed/dropped/archive before assuming a sync failure.

## Failure triage

| Symptom | First places to inspect |
|---|---|
| No jobs found | Effective portal config, provider resolution/health, filter counts, date window and known-job suppression |
| Found but no application row | Evaluation not run; below keep/deck bar; report contract; discarded/archived state |
| CV missing | Resume mode not run, hard-stop/legitimacy hold, fact gate, engine/error/page count, file step |
| Phone empty | Pairing/relay, missing personal jobs, list error, score/deck filtering; not a USB data issue |
| Action queued forever | Foreground socket/peer, first-list readiness, relay errors/size/queue, epoch, Mac dispatcher result, persistence |
| Wrong/stale sheet | Advertised hash, asked-hash cache, reconnect reset, `record/finish` events, actual vs typed answer times |
| Prepare stalled | Slot affinity/held tab, account/robot/answer ask, helper control failure, worker start/config/timeouts |
| Send says unknown | Actual page/receipt evidence, pending marker, grant, run vs metadata mismatch; do not blindly repeat Submit |
| Applied disappeared | 45-day archival/active-deck behavior before debugging transport |

## Record decisions as we go

For each future change add: problem/trigger, source path and contract, intended behavior, implementation decision, fixture/live validation, remaining limitations. Keep an open item in gaps until evidence closes it. Avoid claiming a guardrail enforces something that remains only in instructions.
