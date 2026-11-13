# Whole-repository audit and hardening (2026-11-13)

The owner requested a full A-to-Z check of the checkout. All suites were run. Git, secret and dependency hygiene, the Markdown links and both pipeline validators were checked. Independent reviews covered Jobs, the Mac companion, the relay, the Chrome helper, the web client and the docs. The owner then asked for every finding to be fixed. This chapter records what changed, where it is **enforced in code** (with its test) and what remains a limit.

No employer site was visited, no application was submitted, and no store under `jobs/data/` was written. Nothing was deployed or pushed. The iPhone design is unchanged.

## Enforced changes

| Area | Before | Now (enforced) | Regression test |
|---|---|---|---|
| Workflow policy (JS, `jobs/lib/shared/workflow-policy.mjs`) | A missing `config/workflow-policy.json` meant `applications`: legacy form, account, browser and Send checks passed | Missing ⇒ `packets_only`. Only an explicit `{"mode":"applications"}` file enables legacy automation | `packet-workflow-policy.test.mjs` |
| Workflow policy (Python, `mac/companion`) | `application_automation_allowed` returned True when the file was missing. `packet_mode` returned False on a missing or malformed file, which started the legacy browser and mail threads | Both fail closed. `packet_mode` (thread choice, legacy blocking) is True unless the policy explicitly says `applications`. A separate `packet_policy_configured` serves packet requests only under an explicit `packets_only` file, so with no file nothing runs, and the companion prints why at startup (the phone otherwise looks disconnected). The Node packet runner treats a missing policy as packets-only, but the companion still refuses the phone's packet requests until the file says `packets_only` | `test_packet_mode.py`, `test_packet_bridge.py` |
| Companion messages | One `jobs-ask` set the persistent `v8` flag. Housekeeping then ran weekly `tidy` (a `claude -p` run), `closed-check` (headless Chromium) and `job.mjs leave` even in packet mode. `act`, `file`, `sheet-ask` and `answers-ask` were still handled | In packet mode `on_message` accepts only `type: "packet"`. `housekeeping` and `check_dailies` return immediately, even if an older build had already persisted `v8` | `test_legacy_phone_messages_and_dailies_never_run_in_packet_mode` |
| Packet CLI bridge output | The child's temp-file output could grow without limit until the 30 s timeout | Output size is polled while waiting, and the process group is stopped past `OUTPUT_MAX`. Stdin is fed from a thread, so a child that never reads cannot outlast the timeout | `test_runaway_output_is_stopped_before_it_fills_the_disk` |
| Job numbers (`jobs/lib/store/counter.mjs`) | `peekCounter` trusted any `.counter` value. A counter restored behind existing folders made `job add` overwrite an existing job | The next number is never below one past every live or archived folder. `check` still reports a raw counter that has fallen behind | `store-write.test.mjs` 4b |
| Paused runs (`mobile-store.mjs` `start`) | Run coalesced into a `paused`/`needs_owner` run that the runner never picks up, so tapping Run did nothing | Run on a held run resumes it (same transition as `resume`), with no duplicate run. An already-running run still only coalesces | `packet-mobile-store.test.mjs` |
| Packet import identity | The duplicate-URL/identity check ran before `BEGIN IMMEDIATE`, so two concurrent imports could both pass | The check runs inside the import transaction | existing import tests |
| Tracking backup import | `appliedRevision` was copied from the backup without checking it | It is set only when `(packet_id, revision)` exists in `packet_versions`. Re-importing the backup after the packet version exists restores it, and that alone is not a conflict | `packet-mobile-store.test.mjs` |
| Runner lock (`scripts/packets/runner.mjs`) | Two runners judging the same stale lock could each rename the other's fresh lock away and both win | Reclaim happens under an exclusive `runner.lock.reclaim` guard (aged out after 120 s). It re-reads `owner.json` and proceeds only if it is byte-identical to the stale owner it judged. The new `owner.json` is written before the guard is released, and an abandoned guard is taken over by an atomic rename | `packet-runner.test.mjs` |
| Legacy surfaces | `scripts/apply/view.mjs` (including its LAN phone listener) had no policy check. The `find-people`/`found-person` acts ran in packet mode | `view.mjs` exits 2 unless automation is explicitly allowed. People-search acts are refused like external application acts | `packet-workflow-policy.test.mjs` |
| Relay base config | `mac/relay/wrangler.toml` deployed an open relay (no `REQUIRE_ACCESS`) | The base config sets `REQUIRE_ACCESS = "true"` and fails with 503 until secrets exist. `npm run dev` and the protocol fixture pass `--var REQUIRE_ACCESS:false` locally only | `relay.test.mjs`, `access*.test.mjs` |
| Chrome helper labels | Unlabelled fields fell back to `name`/`id` (e.g. `name="country"` on a citizenship question) | Only accessible labels and placeholders count. Unlabelled fields are offered as manual only | `autofill.test.mjs` |
| Chrome helper sections | The applicant's name/email could fill Reference, Emergency-contact or Referrer fields. A repeated School/Degree got the same value in every entry | The field's section (legend, labelled group, nearest preceding h2–h6 heading; the page-title `h1` is ignored) is scanned. Profile values are refused in other-person sections. In the popup, one profile value that matches several fields is left to the owner | `autofill.test.mjs` |
| Chrome helper sign-in | Only a password inside the same `<form>` excluded a field | Also excluded: `username`, `current-password`, `new-password` and `one-time-code` autocomplete tokens, and form-less fields on a page with a *visible* password input. A hidden header/modal sign-in box does not disable the page | `autofill.test.mjs` |
| Chrome helper undo | A second Fill that changed nothing erased the first fill's undo. Fields that left the page were reported as owner-changed | Undo is replaced only by a fill that changed something. Fields that are gone are reported separately | `autofill.test.mjs` |
| Chrome helper packaging | Output inside the repository could write the personal seed into the working tree. Name and location were typed into the script. An existing seed was never refreshed | Output inside the repo is refused (real paths compared, so a symlink into the repo is refused too), and `**/Your_Application_Profile*.json` is gitignored. Name and location come from the hash-checked `profile.json` (an unknown region stops packaging). Approved changes go to `Your_Application_Profile.updated.json` beside the owner's edited seed | manual package run |
| CV refresh script (`personal/owner/refresh_cv_collection.mjs`) | Opened (and could create) the packet SQLite store directly | It never creates a store: with none, it exports masters and the Aurora hold only, and it reports when no finalized packets exist. Opening an existing store still runs `openStore`'s idempotent schema/WAL setup; no rows are written | syntax check (owner script) |

## Withdrawn tab (owner request)

The owner chose a separate page for withdrawn applications. The iPhone (`PacketTab.withdrawn`), the web workspace and the loopback tracker (both served from `web/app.mjs`) now have a sixth exclusive tab, **Withdrawn**. Applied holds only `applied_by_owner`. Withdrawn rows are dated by their status change. The tab strip already scrolls sideways beyond four tabs, so the original painted design is unchanged. Regression: `sixTabsAreExclusiveAndOnlyJobsRequireFinishedDocuments` (iOS) asserts each status lands in exactly one tab.

## Test corrections

- `lock.test.mjs` S35 assumed launchd (PID 1) had run for over an hour. It failed deterministically in the first hour after every reboot; the lock code was correct. The PID 1 lock is now dated after launchd's real start.
- `test_missing_pairing_keeps_local_runner_active_and_sigterm_cleans_up` failed under heavy load (load average 168). It now waits up to 5 s for the orphaned runner to be reaped before asserting.
- The Chrome duplicate-question test passed for the wrong reason, because its answers had no `scopeUrl`. It now reaches duplicate detection and checks that the same question for another URL is a separate answer.
- Legacy application tests now opt in with `legacyApplicationsPolicy(root)` in `tests/fixtures/jobs-env.mjs`.

## Remaining limits

- These are application/helper boundaries, not OS isolation. A same-user program can still edit the policy file.
- Mac-side replay protection keeps the last 20,000 nonces with no timestamp. The browser bridge relies on SQLite request-ID deduplication. A very old captured message is bounded but not cryptographically time-limited.
- Anyone holding the room ID and relay credentials (in practice only paired devices) can replace a socket and acknowledge queued messages.
- Chrome section detection is heuristic. A reference block with no legend, heading or labelled group still looks like the applicant's own section, and the preview remains the owner's check.
- Cellular, pre-unlock FileVault boot and live employer compatibility remain unverified, as before.

## Independent verification

An independent reviewer who saw only the diff found no regressions. It did raise four gaps in the first fixes, all fixed above with tests: an ownerless-lock reclaim window, an applied revision lost when tracking was restored before its packet version, hidden sign-in boxes disabling whole pages, and page titles misread as sections. It also flagged two smaller items: the packager's symlink and `..`-name loophole, and the CV script's read-only comment. Both are fixed. The full suites were then rerun.
