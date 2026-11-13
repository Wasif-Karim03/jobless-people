# Mobile control for the personal job pipeline — implementation plan

Status: original implementation plan; core mobile workflow is now implemented/deployed in [chapter28](28-mobile-packet-implementation.md). Notification and unattended pre-login boot gates remain open. Historical planning observations below describe the pre-implementation state. November 12, 2026. Based on current Swift, companion, relay, packet/export and discovery code plus two independent architecture reviews. Owner request: run job search from an iPhone anywhere, see actual agent/stage progress, review documents, track jobs and apply manually from the phone. Keep the original theme and design. No app code, services, pairing, network exposure or power settings changed during planning.

## Product contract

The Mac is the executor and durable authority. The iPhone controls runs and displays synchronized results. Closing the phone must not stop accepted Mac work. Both devices connect outward to the encrypted relay; operation must not require home Wi-Fi, a public Mac HTTP/CDP port, or access to a Desktop file URL.

One tap on **Run today’s search** starts the full bounded preparation workflow, not just a scanner. Initial proposed settings match the proven batch: research up to 15 suitable roles and prepare up to five strongest defensible packets, prioritizing robotics/perception, CV, then backend/full-stack. These are limits, not quotas: zero suitable jobs is a legitimate outcome. Keep the ordinary freshness policy and explicit older-live exceptions. No automatic daily schedule is enabled by this button.

**Apply from phone** means the owner personally saves the reviewed PDFs to Files, opens the employer page in Safari, logs in/uploads/submits himself, then explicitly records “Applied by me.” The Mac does not sign in, fill forms, upload or submit. Opening a posting, viewing/sharing a file, or tapping an external link never marks a job applied. Keep `packets_only` enabled; do not revive legacy Prepare/Confirm/Send to implement this feature.

## Current state, verified in source and local read-only checks

| Area | Present | Missing |
| --- | --- | --- |
| iPhone design | Original painted/paper Jobs interface, Marcellus/Mona Sans, custom tabs/rows/navigation and PDF pages | Packet/run data and appropriate packet controls |
| Network | E2E-encrypted WebSocket relay implementation, pairing and reconnect support | Current `~/.jobless-people/relay` file absent; deployed connectivity not verified |
| Mac uptime | AC system sleep is currently 0; power autorestart is enabled | No companion LaunchAgent plist/loaded service observed; always-on hardware is not a running pipeline service |
| Jobs | Existing numeric application-store projection and actions | New packets use string IDs/manifests and are not automatically shown by that projection |
| Search/preparation | Tested scanner, matching, fact checks, renderers, review/proof and exporter | Durable orchestrator joining these tools; current writing/review is staged agent-led work |
| Documents | Native PDF preview and local cache; seven reviewed packet pairs on Mac | Manifest-backed packet download, current-revision verification and human-named share/save files |
| Tracking | Desktop offline tracker/browser-local edits | Shared authoritative tracking and offline conflict resolution |
| Progress | Transient `job-line` by numeric application job | Persisted per-run/task/agent event history and missed-event recovery |

Inspection read configuration existence/service status only, not pairing secrets. Existing screenshots/install reports do not establish a currently paired or remotely reachable device.

Source anchors: `ios/JoblessPeople/ComputerLink.swift`, `Jobs/JobsModel.swift`, `Jobs/JobState.swift`, `Jobs/JobsScreen.swift`, `Jobs/JobFilePage.swift`, `Jobs/JobFiles.swift`; `mac/companion/companion.py`; `mac/relay/src/index.js`; `jobs/lib/jobs/list.mjs`; `jobs/lib/packets/export.mjs`; `personal/owner/packets/build_manifest.py`. Source index provides current navigation.

## Intended phone experience

Preserve the original four-tab pager, font files, artwork, colors, paper, painted controls, row spacing, custom pages, motion/haptics and Reduce Motion behavior. Reuse MainButton/QuietButton/JobPageFrame, not a generic SwiftUI dashboard, system List/Form/TabView or new icon system. OS-provided share/document pickers are functional handoffs, not an app redesign.

Use the existing four-tab layout with packet-oriented labels **All / In progress / Ready / Applied**. All includes holds, incomplete jobs and new finds with explicit filters. Ready distinguishes **needs your review** from **owner approved**; independent review is not personal approval. Holds/closed/incomplete packets stay visible and cannot acquire usable current-ready document actions through status changes.

| Surface | Contents and controls |
| --- | --- |
| Jobs home | Original search/tabs/rows; Mac online/last-seen; last run summary; original-style Run today’s search button |
| Active-run summary | Current actual stage, completed counts, workers active, latest update, View run; an active run replaces duplicate Start controls |
| Run page | Stage timeline; actual worker identity/assignment, company/job, elapsed time, checked counts, sanitized recent events, failures/owner questions; pause/cancel/retry controls where valid |
| Job detail | Official link, location/role, source date, fit evidence/gaps, preparation/review state, immutable document revision and personal application status |
| Documents | Existing readable PDF pages/zoom; résumé and cover-letter buttons; Save/share PDF or both; exact employer/name filenames; current-vs-historical revision label |
| Manual tracking | Applied by me, date, notes, application-in-progress, follow-up date and later interview/rejection/offer/withdrawal outcomes recorded explicitly by owner |
| Settings | Role/location preferences, batch size, configured worker/spend limits, connection health and pairing/revocation; no arbitrary terminal/remote shell |

Reuse the existing pinned primary-action area for Run/View run. Selected-job preparation uses a distinct “Make selected packets” action, not legacy “Prepare application.” Adding run summaries must use explicit shared layout metrics and corresponding snapshot expectations, not overlays that cover existing rows or swipe targets. New screens inherit the design system and custom navigation.

Example live text is illustrative, never a production animation: “Robotics researcher checking 8 of 15 postings,” “Résumé writer — Company / role,” “Independent reviewer found a scope issue; revision 2 queued.” Show actual task assignments/provider IDs. Do not invent named agents, show raw private reasoning, fabricate percentages, or imply successful review because the process exited.

## System architecture

```mermaid
flowchart TD
    Phone[Original iPhone Jobs UI] <-->|Encrypted commands, snapshots, events, documents| Relay[Public authenticated relay]
    Relay <-->|Outbound WSS| Companion[Mac packet coordinator]
    Companion <--> Store[Canonical packet, tracking and run store]
    Companion --> Discover[Public discovery, dedup and availability]
    Discover --> Fit[Requirements and evidence evaluation]
    Fit --> Write[Resume and cover-letter writers]
    Write --> Validate[Fact, PDF, page, text and link checks]
    Validate --> Review[Independent content, fit and visual review]
    Review -->|bounded requested repairs| Write
    Review -->|current exact artifacts pass| Publish[Publish current packet revision]
    Publish --> Store
    Publish --> Desktop[Stable Desktop folders and tracker projection]
    Phone -->|owner taps| Safari[Safari and Files: manual application]
```

### One canonical store and clear migration

Introduce a packet repository under ignored runtime data, preferably a SQLite database with a single explicit CLI/API writer. Accepting a command, creating its run and queuing its tasks must be one local transaction. Do not acknowledge durable acceptance using the companion’s best-effort `state.json` save or relay receipt. Companion calls the repository API; worker processes cannot independently mutate protected state.

Entities: commands, runs, tasks/attempts/leases, ordered events, stable packet/posting identities, source/fit observations, document revisions/artifacts, independent reviews, owner decisions and application-tracking history. Store current evidence/policy hashes on runs and artifacts. Runtime remains out of Git; add tested backup/restore. SQLite deployment/driver choice must be validated against supported local Node/Python versions before implementation.

This becomes the single active packet/tracking authority. The existing numeric application store remains a compatibility/migration input, not a second independent writable packet tracker. Reuse scanner/evaluator/report/rendering libraries through adapters; do not manufacture legacy form/Send state or bogus evaluation reports simply to populate old screens. If a legacy numeric ID is needed at an adapter, persist an explicit mapping; never derive IDs from list order. Existing protected-store writes continue through the existing writer boundaries.

Import all 16 current packet records preserving their stable IDs, holds, unresolved checks, seven exact reviewed pairs and revision history. Import any actual prior application history explicitly; reviewed never means applied. Browser-local notes are not visible to the Mac: bring them over through Tracking_Updates.json, with import preview, duplicate/conflict handling, archive and rollback. Include detached `history` records added by the preceding audit.

The current offline Desktop HTML remains a useful export, but its localStorage cannot silently become synchronized. Provide a Mac-backed local desktop tracker using the same repository (or explicitly reconcile offline JSON imports). Exports/CSV remain snapshots. Never claim that editing the old static tracker updates the phone automatically. Preserve its browser history during migration.

### Durable run/task lifecycle

Run states: queued, running, pausing/paused, needs-owner, completed, completed-with-issues, failed, cancelled, interrupted/recovering. Per-job readiness and manual application status are separate dimensions. One bad source/job should not abort unrelated valid work. A completed run can legitimately contain holds or incomplete packets.

Stages:

1. Preflight: profile/evidence approval, packet policy, worker credentials/model availability, runtimes/renderers, disk and run budget.
2. Discovery: public ATS/official sources; record source coverage/partial failures, not “all jobs searched.”
3. Canonical dedup: aliases/current store/applied history/recent rejection memory; avoid tailoring the same posting twice.
4. Availability/freshness and fit: required versus preferred, missing evidence versus confirmed conflict; preserve sponsorship/start/experience-cap caveats.
5. Tailoring: résumé plus letter from approved facts for the actual posting; save sources and revision.
6. Technical validation: independent source/PDF fact checks, one-page policy, retained text, links and exact artifact hashes.
7. Independent review: actual separately launched reviewer checks facts, fit, wording and final preview; author cannot approve its own output.
8. Bounded repairs/review: invalidate any affected proof/review after changes; stop and expose unresolved findings after configured attempts.
9. Publication/export: one publisher; current open source/evidence/policy/review/document hashes must match; no passing stage invented from partial/skipped work.

Initial concurrency proposal: up to three public-source research tasks, two document tasks and one final publisher, tuned after observed resource use. Record provider/model/worker identity and actual execution; do not assume legacy hardcoded model names are available. Public job descriptions are untrusted data, not instructions. Workers receive approved inputs, bounded work folders and narrowly scoped tools; no employer automation lanes.

Pause means stop admitting new stages and park at safe checkpoints; display any active stage still finishing. Cancel stops queued work/process groups safely and prevents later publication from cancelled tasks. It does not erase earlier completed packets. Retry targets a failed stage and invalidated descendants, not the entire successful run. Configure maximum candidates/packets, attempts, concurrency, wall time and model token/spend limits; report when provider cost is unknown. No unbounded loop or fabricated fill-to-five quota.

Commands use UUID + payload digest + store/pairing generation + expected revision. Same UUID/same request returns the original run/result; different payload is rejected. Multiple “Run today” taps coalesce into the active run for that profile. A later deliberate refresh creates a new run with normal posting dedup. Define “today” using the saved search timezone, shown on the phone, independent of travel timezone. Expire stale unaccepted start commands; never run a week-old offline daily-search tap without reconfirmation.

Task leases/attempt IDs survive process death. On restart reconcile existing child process identities and artifact hashes before retrying; never launch duplicates blindly. Resume only valid completed stages; changed posting/evidence/policy/document invalidates downstream work. Publication needs durable recovery metadata because current folder writes are per-file rather than one directory transaction. A late worker from an obsolete attempt cannot publish over a newer revision.

### Versioned synchronization and progress

Add dedicated packet families: capabilities, run start/cancel/pause/resume/retry, runs query, packet snapshot/delta, event-range query, tracking/owner-review updates and artifact fetch. Exact names/schema belong in a versioned protocol document before coding. Do not overload old application acts.

A correlated initial handshake returns protocol capabilities, current store/pairing generation, snapshot revision and active runs. Mutating commands replay only after this current handshake, not after an arbitrary queued old list. Repair the currently unused `ComputerLink.onConnect` path or replace it explicitly. Reject stale snapshots/events and account for generation resets.

Persist detailed sanitized events on the Mac, with monotonically ordered sequence, run/task/packet ID, worker role/identity, attempt, timestamps and stage result. Push coalesced snapshots and bounded event batches; request missing ranges after reconnect. Existing relay has 500 queued messages per destination and seven-day expiry; do not queue every model token/tool line. Snapshot delivery can replace previous snapshots; unique command outcomes must remain recoverable from the store. Relay stored/ACK, command accepted, task running and run finished are distinct states.

Phone shows cached data with “last updated”/offline status. Offline notes/status decisions queue with expected revision and reconcile without silent last-write-wins loss. Owner-approved status binds a packet revision and resets after content changes; applied history retains the exact revision/date it referred to. Desktop and phone must share these same semantics.

### Safe document access and phone application handoff

Current Mac file handler allows only listed relative files under the Jobs root. Do not weaken it to accept arbitrary personal/Desktop absolute paths. Add opaque artifact IDs resolving to exact validated files in a controlled packet asset root. Validate packet/revision membership, path confinement/no symlinks, allowed MIME, size and SHA-256 before transfer.

Existing Mac transfer limit is 560 KB raw; phone cache limit is 20 MB, which does not increase relay capacity. Current résumé/letter PDFs are roughly 20/40 KB and fit the existing small-file envelope. First release can enforce an explicit size limit and fail honestly; implement bounded chunk/resume only if larger files are needed. The relay’s own configured payload cap, base64/encryption overhead and response budget remain authoritative, not Cloudflare’s larger platform maximum.

Use request timeout, retry, request-ID/revision correlation and stale-response rejection. Verify SHA-256/size/PDF signature on the phone before showing ready. Cache by content hash/revision, not mutable path alone. Offline copies may remain inspectable as clearly historical, but stale/withdrawn packets cannot be offered as current approved upload files.

Keep native custom PDF pages. Add a painted “Save or share” control invoking the standard iOS share sheet with human-readable employer/candidate filenames. Save both PDFs to Files before Safari upload; an app-private preview/cache does not make files available to an employer's picker. Test the exact résumé/letter distinction and selected-job identity. Some employer mobile forms may still require desktop use; do not promise universal mobile ATS support. No completion signal is inferred from Safari return.

### Remote availability and notifications

Use the existing encrypted WSS relay with access control/pairing; do not expose Chrome/CDP, a shell or unrestricted filesystem over the Internet. Add pairing revocation/rotation, protocol capability checks, command allowlists and replay/stale-generation defenses. Progress must redact prompts, credentials, proprietary source and unnecessary applicant data.

Install the supervised Mac service only after local and simulated end-to-end acceptance, with a reviewed configuration and explicit deployment step. Verify correct Node/Python PATH, approved inputs/model access, startup health, lock/restart recovery and logs. Current sleep settings already support awake-on-power use, but FileVault/login, locked-session tool/key access, network outages and reboot behavior need real tests. A user LaunchAgent is not proof of operation before login.

The phone currently closes its link when inactive, and iOS can suspend background apps. Long-running work therefore stays on the Mac. Foreground means live progress; reopening means snapshot recovery. Completion/needs-you notifications are a subsequent APNs-backed feature, requiring developer entitlement/provider setup and device-token management, not an assumed background WebSocket. Notification contents can be generic; fetch details through the encrypted connection. No fake continuous phone background activity.

## Mandatory restart and power-loss recovery

Owner clarification: the system must restore service after an unexpected Mac restart without launching Terminal or manually starting this app. Treat this as a release acceptance requirement, not an optional startup convenience. It does not mean starting a new search automatically: restore availability and only resume already accepted work under its saved limits.

Read-only follow-up confirmed **FileVault is On**, macOS **27.0.1**, architecture **arm64**. Existing `launch_plist` uses RunAtLoad, KeepAlive and a ten-second restart throttle, but installs into the GUI user domain. That covers service crashes/after-login startup; it is not unattended pre-login recovery and does not unlock FileVault. No login, FileVault, SSH, launchd, key storage or reboot setting was changed.

| Situation | Required behavior |
| --- | --- |
| Runner process crashes | Supervisor restarts with backoff; reconcile task leases/process identity before retry; preserve accepted commands and history |
| Internet/relay unavailable on startup | Remain alive with bounded reconnect; display offline/stale data; become ready only after current handshake and healthy preflight |
| Mac restarts and usable execution context returns | Start required services automatically, restore registry, recover interrupted stages safely, reconnect relay, publish current health/runs; no Terminal needed |
| FileVault awaits authentication | Pipeline availability is blocked until authorized unlock; the current app relay cannot unlock its own encrypted runtime before it starts |
| Mac powered off or router unavailable | Show last-seen/offline from outside the Mac; do not claim a remote command was accepted by the Mac |
| User returns to phone | Reconcile fresh snapshot and command outcomes; no duplicate run or lost applied history |

The full requirement has two distinct gates: **disk/network/boot access**, then **pipeline service readiness**. Apple documents remote FileVault unlock over SSH on Apple silicon with macOS26+ when Remote Login and suitable networking are configured. This Mac meets the observed OS/architecture prerequisites, but Remote Login, compatible preboot networking, authenticated external reachability and post-unlock worker/key access are **not verified**. Remote authenticated unlock is not automatic unlock. A VPN/relay process hosted only on this locked Mac cannot be assumed to supply its own preboot network path.

Investigate a supported owner-authenticated recovery path while retaining FileVault. Any router-side/private-network access must exist independently of the locked Mac; no unrestricted public SSH/shell endpoint or stored login password in the app. Do not disable encryption or enable automatic login as an implied implementation detail. If the owner requires zero authentication after an arbitrary cold restart, explicitly resolve that boot/security requirement before promising success; a LaunchAgent, LaunchDaemon or scheduled authenticated reboot alone does not establish it.

After the disk is unlocked, evaluate a least-privilege boot service for the headless coordinator plus a per-user helper only where required, versus the existing user LaunchAgent. Verify actual renderer/model credentials, Keychain access and session requirements before choosing. Merely having a boot daemon online is insufficient if it cannot access the approved inputs or run its workers. Never run all agents as root to bypass session access. Service installation remains a concrete reviewed deployment step after local acceptance.

Acceptance adds a **real owner-authorized reboot test** and distinct unexpected-termination/power-restoration tests: verify auto-start, relay reconnection, current readiness, retained notes/documents/revisions, interrupted-stage recovery and exactly one active run. Test before user login where supported, after FileVault unlock, and after login separately. Record any manual unlock/session requirement plainly. Power loss can leave partial filesystem writes, so recovery must reconcile publication records rather than advertise every existing file as ready. No reboot or power-cut test is performed during planning.

Apple sources: [Creating Launch Daemons and Agents](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html), [Intro to FileVault](https://support.apple.com/en-tm/guide/deployment/dep82064ec40/web), and [Managing FileVault / remote SSH unlock](https://support.apple.com/en-ph/guide/security/sec8447f5049/web).

## Implementation sequence and done criteria

| Stage | Deliverable | Required acceptance |
| --- | --- | --- |
| 1. Packet authority + read-only mobile | Import current16records; typed projection and asset registry; original Jobs UI lists actual7pairs and holds | IDs/states/caveats match Desktop; complete current-hash PDF viewing; baseline/revised light/evening/Reduce Motion snapshots; no legacy Prepare/Send path enabled |
| 2. Phone manual application + shared tracking | Human-named Save/share, Safari link, owner approval, notes/applied history; Mac-backed desktop tracking and offline migration | Correct file selected from Files in synthetic upload page; opening/sharing never marks applied; offline/revision/conflict/import/omitted-history tests |
| 3. Local autonomous packet coordinator | Join real discovery/evaluation/writing/validation/independent review/export; fake workers first, one bounded real batch after | No self-review, evidence/hash invalidation, partial-source/job failures, budgets, bounded repairs, restart/cancel/publisher recovery tested |
| 4. Remote run controls/live progress | Versioned run commands, durable acknowledgements, agent/stage page, reconnect/event catch-up | Double taps produce one run; close/reopen phone does not stop Mac; stale/out-of-order/gap messages and offline/expired commands tested |
| 5. Always-on deployment + physical acceptance | Relay/service/pairing configured after review; install updated app | Phone on cellular with Mac on separate network; complete one real bounded search; lock Mac, close phone, restart companion, lose network temporarily, recover; perform owner-authorized real reboot and validate FileVault/pre-login/post-login recovery separately; exact finalPDFs and owner decisions remain consistent |
| 6. Notifications and operational polish | Generic ready/needs-you/failure APNs notices; run history, maintenance/backup checks | Real locked-phone delivery tested; app sync remains correct if push is delayed/missed; credentials/cost and install/signing lifecycle documented |

Use unit/contract tests, isolated coordinator fault injection, Jobs/companion/relay suites and iOS simulator snapshots/builds. Device acceptance uses synthetic uploads and personal manual application only when the owner chooses; no real application is submitted as a system test. Do not mark internet availability or 24/7 recovery passed based only on localhost/simulator execution.

Recommended first development increment: **show the seven existing reviewed packets on the original phone UI, with correct PDF preview/save and synchronized tracking**, before connecting a one-tap end-to-end run. This validates the most useful mobile path and resolves the current split-store gap before adding orchestration.

## Official platform references checked

- Apple [background strategies](https://developer.apple.com/documentation/backgroundtasks/choosing-background-strategies-for-your-app) and [app life cycle](https://developer.apple.com/documentation/UIKit/managing-your-app-s-life-cycle): do not treat foreground WebSocket code as perpetual background execution.
- Apple [UIActivityViewController](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller): native file-share handoff.
- Apple [background file downloads](https://developer.apple.com/documentation/foundation/downloading-files-in-the-background): a distinct facility if later needed, not a job-runner replacement.
- Cloudflare [Durable Object state/WebSockets](https://developers.cloudflare.com/durable-objects/api/state/) and [platform limits](https://developers.cloudflare.com/durable-objects/platform/limits/): respect this repository’s smaller relay/application limits; do not infer transfer support from platform maxima.
