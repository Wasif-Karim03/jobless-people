# Mobile packet workflow — implemented and deployed

November 12, 2026. Implements the main workflow in [the mobile plan](27-mobile-packet-control-plan.md), with actual-device pairing and deployment. The later notification and pre-login-unlock work remains separate. The original iPhone theme/assets/fonts remain in use; employer automation stays disabled.

## Working path

The original-style iPhone Jobs screen uses packet data rather than the legacy application form deck. It shows All / In progress / Ready / Applied, current Mac connection state, run controls, actual recent worker/stage events, source/fit caveats, notes and manual application status. A run continues on the Mac after the phone closes. Reconnect obtains a correlated, validated current snapshot before mutation replay.

The SQLite authority is under ignored `jobs/data/packets/`. It holds stable posting IDs/numbers, packet/review/document revisions, owner tracking/history, immutable assets, commands, runs, leases, private checkpoints and ordered events. The phone and loopback Desktop tracker use that same authority. The older exported Desktop `index.html` is still an offline snapshot, not a synchronized editor; import downloaded tracking JSON explicitly when needed. A native `Live Tracker.webloc` opens the shared tracker at `http://127.0.0.1:8769/`.

The current 16 records and seven reviewed document pairs were imported with exact original proof/review checks. Fourteen controlled PDF copies match reviewed bytes. An optional **ignored** device bootstrap contains these real records/PDFs, allowing offline initial viewing without fake jobs; it is not synchronization or fresh mutation authority. It is not committed with generic app source.

The physical iPhone build was signed, installed and launched on the intended iPhone 15 Pro. The owner confirmed **Computer connected** after QR pairing. A separate personal Cloudflare account was used, leaving the prior login unchanged. The personal relay uses HTTPS/WSS, application payload encryption and an enforced Worker gateway; unauthenticated requests return401, authenticated requests200, and an authenticated WebSocket handshake passed. The gateway uses the existing service-header transport; it is explicitly **not** a Cloudflare Access policy.

## Components

| Source | Responsibility |
| --- | --- |
| `jobs/lib/packets/mobile-store.mjs` | SQLite writer, exact validation imports, readiness, revisions/tracking/history, source observations, commands/runs/leases and guarded publication |
| `jobs/lib/packets/mobile-server.mjs` | Same-origin JSON tracker/API bound only to127.0.0.1, controlled PDF access, no arbitrary paths or public listener |
| `jobs/scripts/packets/mobile.mjs` | Local import/snapshot/request/asset/tracking-import/server entry points |
| `jobs/lib/packets/runner-core.mjs` | Public discovery, existing-source refresh, fit, claim selection, rendering/proof, independent review and publication orchestration |
| `jobs/lib/packets/model-worker.mjs` | Separate bounded structured worker processes; no shell/browser/file tools, explicit supplied image inputs, private logs and cost accounting |
| `jobs/lib/packets/process-identity.mjs` | Boot/start identity and bounded TERM/KILL recovery for recorded detached child groups |
| `jobs/scripts/packets/runner.mjs` | Persistent watch loop, process-identity singleton lock, leases, health, output-access probe and safe restart |
| `jobs/lib/scan/progress.mjs` | Bounded public source-completion events; opt-in scanner `--progress-json` |
| `jobs/scripts/packets/preview.swift` | Synchronous actual-PDF rasterization for independent visual input |
| `mac/companion/packet_bridge.py` | Fixed CLI bridge, bounded reply validation, stable coalesced snapshots, runner/local-tracker supervision |
| `ios/JoblessPeople/Packets/` | Typed contract, durable cache/outbox/drafts, original-design packet/run/document pages and manual controls |
| `ios/JoblessPeople/PairingInvitation.swift` | Strict custom-scheme pairing invitation validation; prefills original settings and requires owner Pair tap |
| `tools/render_pairing_qr.swift` | Local private pairing QR; never prints the secret |
| `mac/relay/wrangler.personal.toml` | Separate protected personal Worker configuration; secrets supplied outside Git |

The [v1 protocol](mobile-protocol-v1.json) describes request/reply shapes. It is a contract reference; runtime validation is performed by the actual Swift/Python/Node implementations and tests.

## Run and document correctness

- Start uses durable UUID/payload deduplication, store epoch, original sent time/expiry and active-run coalescing. Same ID/different request is refused. Stale offline daily-search commands do not run a week later.
- Initially research up to15 candidate roles and prepare up to5 selected packets; they are limits, not success quotas. Ordinary30day discovery remains intact. Actual provider progress is streamed without raw errors, credentials or posting bodies. Provider failures/partial coverage are not a successful exhaustive search.
- Workers are launched separately for access, fit, writing and independent content/visual review. Actual identity/model/cost records remain private. The reviewer receives final résumé and letter images plus facts/posting context, not a copied author verdict. No fake reviewer is inserted on failure.
- Résumé bullets select approved, correctly attributed claims; editorial derivatives were applied until 2026-11-13, when the owner chose approved claim text only (chapter 35). Role models preserve design, chronology and three projects where available. Letters are escaped as text and checked independently.
- Source/PDF facts, retained text, one-page limits, exact hashes and final image review gate reviewed publication. Changed inputs/policy invalidate old checkpoints/reviews. Evidence hashes captured for the reviewed inputs cannot be replaced with newly read unseen facts at publication.
- Previously reviewed sources are rechecked when older than a day, bounded per run. Availability renewal requires the identical bound description plus full current document/evidence validation. Unknown/closed/changed sources withdraw current readiness; they cannot promote an incomplete packet. Current source observations agree across phone/export.
- Repairs are bounded. Failed/held work stays incomplete with reasons. Current files become unavailable when proof, evidence or freshness expires. Owner approval binds the exact revision and is separate from independent review.
- Manual Applied records never result from opening/sharing files. An unknown uploaded version remains unknown. Known applied PDF revisions are immutable historical assets, explicitly labeled read-only; they remain viewable after current-source expiry or later document revisions without becoming current upload-ready documents.

## Recovery and supervision

The installed user LaunchAgent uses RunAtLoad/KeepAlive, a restart throttle, the correct Node/Python/compiler PATH and the intended Jobs root. In packet mode it runs the packet coordinator and local tracker rather than browser/account/mail workers. Missing relay configuration is a waiting state rather than an endless startup crash; local tracking can still work.

A real supervised process restart was performed. The service, runner and local tracker returned, the same16records/14PDFs remained available, and remote authenticated checks passed. The owner exercised a real phone start/cancel: a durable run reached discovery and remained cancelled, with existing packets unchanged.

Singleton identity includes boot session and process start, preventing unrelated PID reuse after reboot from blocking startup. Checkpoints record worker processes privately; matching orphans are stopped before retry. Timeouts/cancellation escalate TERM to KILL, and stale process identities are never signalled. Model budgets reserve allowance before dispatch, surviving a lost response/restart; only known reported usage is refunded. Completed roles and cached successful selections can be reused only with matching inputs. A single live lease plus transactional publication prevents cancelled/obsolete attempts from publishing.

Publication still uses per-file filesystem renames; SQLite cannot make a whole exported directory transactionally atomic. Existing owner-edit protection and recovery metadata remain important. The control plane is not OS isolation against arbitrary same-user programs. Reviewer records prove declared-byte consistency, not cryptographic reviewer identity or semantic truth.

**Cold-boot limitation:** FileVault remains enabled. Automatic service recovery after a usable user session returns is installed; fully unattended availability before disk unlock is not established. No encryption/login/SSH setting was changed and no real Mac power cut/reboot was performed. Supported authenticated remote unlock requires an independently reachable preboot network path and separate verified setup. A LaunchAgent alone does not satisfy that requirement. See the explicit gates in chapter27.

## Phone use

1. Open Jobless People. Existing jobs and saved PDFs remain readable offline; the current connection/freshness state is visible.
2. Tap Run today’s search once; View run opens the actual recent timeline. Pause parks at a safe boundary, Cancel stops the run, Retry resumes unfinished work within the saved budget.
3. Open a reviewed job, inspect both PDFs and the caveats, then Save/share them to Files with human-readable employer/candidate names.
4. Open the official employer page (Safari on the phone, or Chrome with the owner-invoked helper on a laptop), upload and submit personally. Return and explicitly record your application status/date/note.
5. Notes retain their original editing revision. If Desktop edits conflict, choose which text to keep; the app does not silently overwrite it.

Use Settings to pair. A private QR on the Mac opens the existing settings page with relay/code prefilled. Only the owner’s Pair tap stores it. Pairing secrets remain in Keychain/private files and Worker secrets, never Git, public logs or chat. Close/remove the temporary QR when setup is finished.

The phone works over Wi-Fi; cellular is not required. The owner has no SIM, so a cellular/separate-network physical test was not performed. Notifications are not implemented: foreground shows live progress; reopening catches up. Snapshots carry recent bounded events, while full run/checkpoint data remains on the Mac. Large-history pagination and selected-existing-job regeneration controls are follow-up work, not claimed here.

## Reproduce and operate

Use Node24+ and Python3.11+ on PATH (systemPython3.9 is unsupported). For this authorized personal workspace, `python3 personal/owner/packets/configure_mobile.py` pins role/profile/provenance/editorial inputs into ignored runtime config. `node jobs/scripts/packets/mobile.mjs import --manifest MANIFEST` validates and imports local packets. `import-tracking --file FILE` previews; `--apply` reconciles explicit updates and never silently discards conflicts.

`node jobs/scripts/packets/runner.mjs --check` checks configuration; `--watch` runs persistently. Companion install/dry-run instructions remain in [Mac setup](../../mac/README.md). The service reports blocked health if its output directory cannot be written; do not grant broad access merely because an old note suggested it. Test the actual installed execution context first.

Personal Cloudflare login uses separate `XDG_CONFIG_HOME` under the private companion home. Provision `RELAY_ACCESS_ID`/`RELAY_ACCESS_SECRET` through private stdin, not vars/source/command text; deploy the personal config only to the selected personal account. Existing account configuration is not replaced. Generic setup notes are in [relay setup](../../mac/relay/README.md). Credentials/runtime/DB/bootstrap/signing products remain excluded from Git.

## Validation and limits

Machine results: [mobile validation](mobile-implementation-validation.json). Tests cover serialization/real PDF integrity, duplicate/stale commands, leases/crashes/PID reuse, evidence changes, cancellation publication, history/conflicts, wrong files/paths/corruption, public-source progress and gateway auth. Actual private logs/screenshots are ignored. iOS tests include original-theme light/evening and actual16row footer inspection, handshake/draft races, document boundary checks and strict QR parsing. A signed physical-device install and owner-confirmed pairing are separate evidence from simulator tests.

A real one-role pipeline smoke test used an official source in an isolated workspace: fit → writing → actual PDF proof → separate final-image reviewer → organized export completed, one reviewed pair, reported model cost about0.48USD. It did not overwrite the current seven packets or touch an employer form. Test results do not establish interview odds, proprietary ATS parsing, universal mobile upload support or perfect market coverage.


### November 12 list cleanup

The canonical phone/local-tracker snapshot excludes held jobs unless they have a recorded application; private audit records and source deduplication remain intact. New imports persist first `listedAt` using Mac receipt time, preserving it across refreshes; older records without a recorded date stay undated. The original painted iPhone list and loopback tracker group by local calendar date, newest first, with an explicit unknown-date section. The phone detail shows receipt date/time. Starting a search immediately changes the phone button while its durable request is pending; repeat taps cannot enqueue another start. Active runs link to progress. Desktop starts disable and relabel immediately, including during request acknowledgement. No employer applications are submitted.


### November 12 real phone-run audit

Owner-triggered run accepted19:53:35UTC, scanning19:53:42–19:57:43, evaluation19:57:50–19:58:03. Total4m28s. All114 configured scanner tasks ended; coverage was partial:105fetched,5empty,2partial,2failed; another50sources were handoffs, not performed web research. found.tsv contained208rows, not208verified new suitable jobs. Only15date-eligible candidates were verified;14failed/unknown and1DoorDashrole was held by fit. No author, PDF renderer or independent document reviewer ran; zero new ready packets. Export republished existing records. “Completed with issues” is accurate and cannot imply full pipeline completion.

Fresh read-only rechecks reproduced14unverified candidates:3OpenAI/Ashby checks hit12MBwhole-board response limit;5Workday checks read JS shells instead of structured descriptions;4custom Greenhouse-hosted links lacked a direct API mapping or hit429;2aggregator pages were403/no verified apply control. These are current reproductions, not a recovered original per-request failure log: original runner counted issues without storing their reasons. Sources.latest.json separately reports Hex404,TheMuse403,Target andAbercrombie capped/partial; these source failures are not the14posting-check count.

Material follow-ups: provider-specific verified extraction for Workday and custom Greenhouse, bounded per-job Ashby extraction, continue to later candidates when the first15fail, persist source-level and posting-level issue details and run-owned search evidence, display phase-specific completion/skip counts. Do not relax verification or invent eligibility to obtain output. Hiding held rows exposed a duplicate-suppression regression; fixed runner to use all canonical known posting identities, independent of visible list. Regression17runner tests passed. No new search/model spend or employer actions initiated for this audit; only public GET diagnostic checks.


### Verification extractor repairs after repeated owner run

Repeated owner run20:08–20:13UTC produced2verified roles,13unresolved checks and0ready PDFs. Implemented Workday public CXS detail verification using the existing safe URL resolver; require exact endpoint, returned external URL, title, posted/canApply flags and substantive description. Custom Greenhouse gh_jid URLs now route only through an enabled matching company/host in configured portals; require exact returned ID and branded page origin/path/job query. Ashby board reads have an explicit48MBbound (other sources12MB); no unbounded fetch or verification bypass. All official API redirects remain bound to expected origin and endpoint.

Candidate checking now considers up to5times the requested verified count (maximum150attempts) and stops at requested verified candidates, instead of stopping after15attempts regardless of failures. Failed checks emit public-safe reasons into the timeline and persist company/URL/state/reason in the private durable checkpoint. Final summary distinguishes verified roles, held/skipped roles, prepared packets and unresolved checks. Unknown pages remain unknown; no invented eligibility or unsupported document claims.

Live read-only verification against the first15non-duplicate rows now established12open descriptions (OpenAI3, Brex, FifthThird, Rockwell, CoverMyMeds2, MongoDB, Jamf2, Relativity);3remainedunknown (blocked aggregator, missing apply evidence, title mismatch). This measures extraction only, not qualification or document readiness.101packet regression tests pass, including exact identity/open-state failures and continuation beyond15failed checks. A fresh normal production verification run was queued with the existing15candidate/5packet/20USDmaximum; it submits no employer applications.


### Completed-packet dashboard semantics

Owner clarified that every listed job should already have its documents finished. The phone list now admits only fresh independently reviewed résumé/letter pairs or owner-recorded applications. All/To apply/Applying are filters on finished packets, not pipeline states: Applying means the owner set in_progress; To apply excludes those and submitted applications. All also retains submitted history even if its current posting or documents expire. Held, research-only, stale and incomplete/unreviewed candidates do not appear in these tabs; raw synchronized records remain for audit, details and recovery and do not become ready through hiding. Search/preparation stays in the run timeline. The loopback tracker applies the same conditions before rendering. Original painted brush tabs/pager support optional label overrides so legacy design surfaces are unchanged. Each pane explains its meaning and continues date grouping.

Verified101packet tests,31iPhone tests (including complete-only visibility, manual-applying semantics, stale/apply history and original-theme renders). Live tracker shows7existing completed cards,0unfinished cards. The real run now verified15roles,selected3andpublished0newpairs because independent reviewers still requested corrections; do not label these candidates ready or claim successful document production. No additional search/model run was started for this dashboard change.


### Owner-defined five-tab tracker (supersedes previous dashboard labels)

> Update 2026-11-13: the owner added a sixth exclusive tab, **Withdrawn**. Withdrawn records no longer appear under Applied; see [chapter 33](33-audit-hardening.md).

Owner rejected All/In progress/Ready and specified Jobs, Applied, Rejection, Interview, Acceptance. Implemented dedicated PacketTab cases with exclusive lists: Jobs is fresh completed reviewed résumé/letter pairs not submitted (legacy in_progress stays here); Applied is applied_by_owner, plus explicitly labeled legacy withdrawn records; Rejection=rejected; Interview=interview; Acceptance=offer (presented honestly as offers/acceptances). No employer submission automation or inferred outcomes. Manual status controls move a record between tabs; underlying tracking history, PDF versions and draft/conflict checks are retained. Research and failed/unfinished preparation remain in recorded run progress and never appear as Jobs.

Generalized the existing original painted brush controls and swipe pager across the legacy four-tab type and new five-tab type. Five labels use a horizontally scrolling brush row, automatically exposing the selected tab; original fonts, images, theme, pager motion and row design remain. Each tab has its own explanation and empty state. Jobs retains date sections, newest first, with per-row clock time. New successful reviewed publication records immutable first finalizedAt; previously undated finalized records remain unknown. Applied uses its original appliedAt; outcome tabs use statusChangedAt, which changes only on actual status transitions, not note edits or approval. Local Mac tracker uses the same five explicit tabs and date semantics.

Regression coverage:102packet tests and32iPhone tests, including exclusive tabs, no unfinished cards, application history after freshness loss, finalized timestamps, outcome-time stability under note edits and10original-theme render checks (five tabs in two looks). Signed device build and installation recorded in the worklog; raw signing/device credentials remain excluded. No real owner status changed for testing.
