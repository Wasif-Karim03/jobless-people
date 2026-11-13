> Historical application-workflow reference. The active packet-native phone, shared store, durable runner and deployed relay are documented in [chapter28](28-mobile-packet-implementation.md). Legacy Prepare/Send is blocked; this chapter’s earlier current-state statements do not supersede that workflow.

# Mac orchestration and controls

## Startup and command boundaries

[companion.py](../../mac/companion/companion.py) runs on Python 3.11+ with standard-library crypto/WebSocket/mail/process helpers and Node subprocesses for the job engine. Main commands are `run`, `pair`, `check`, `mail`, `access`, `install`, `uninstall`. Default jobs path is this fork's `jobs/`; explicit CLI configuration wins. Runtime state is `~/.jobless-people`, distinct from upstream Morrow. Login-agent label is `com.joblesspeople.companion`; legacy launcher executable name remains internal.

`run` reads pairing/relay, obtains a single-companion file lock, constructs the model, restores held browser mappings, starts one application-data worker, three browser workers and mail service, then runs the relay connection. General request/copy/chat handlers are absent. `on_message` only accepts `jobs-ask`, `act`, `answers-ask`, `file` and `sheet-ask`; unsupported types are ignored.

There are three important concurrency domains:

- `career_work`: serialized list/sheet/action/file/answers operations. A model run never blocks the relay receive loop.
- `browser_work` plus `pieces8/running8`: queued and running application pieces; a condition/lock protects slot selection.
- The link/housekeeping/mail/daily tasks: reconnect, outbound envelopes, change detection and maintenance.

## Action execution and dedup

`handle_act` reads the current list/epoch first and rejects a mismatch before side effects. It validates the ID length/format, writes an in-progress act record to state, executes the allowlisted dispatcher and persists the `done` result. Repeated IDs return the stored result. If state contains an unfinished record after a crash, it refuses with an interrupted-work message rather than blindly executing it again.

`perform` explicitly rejects `find-people` despite old names in constants. It routes to `act_prepare/drop/put_back/confirm/send/send_back/undo/allow/deny/did/answered/retry/sent_by_hand/fix_them/answer`. Each owns scheduling around the deterministic data act: e.g. Send writes grant then queues Send; Drop stops work and releases Chrome; Send back stops earlier Fix then queues another; an answered ask chooses Send under a signed grant, Fix under fixing metadata, otherwise Prepare.

ID records plus durable phone outbox are a replay defense. The data change and action-result record are not one transaction. A crash after an external browser effect but before durable reporting still requires reconciliation; an interrupted record deliberately asks for inspection.

## Browser slots and resumptions

Three persistent Chrome profiles use CDP ports 9333/9335/9337; live-view ports are one higher. A single browser's session stays attached to one slot. `next_browser` prevents two workers using the same job, pins Send/Fix to the preparation slot and prefers work resuming a held human-waiting page. A held Chrome can yield when no free slot can take other work, so preserving a waiting page is best-effort, not infinite reservation.

`restore_holds` checks stored slot mapping against currently listed waiting jobs and live CDP target IDs. A later worker may reopen/replay if its old tab is gone. Merely restarting the Python process does not restore a closed Chrome tab's DOM from the run JSON.

Each piece launches fresh `claude -p`, never resumes a conversation session. `mode_rules` slices the application charter by required headings. Missing/unusable mode sections cause a startup failure rather than free-form work. This makes headings a functional API.

Configured model strings in source, not externally verified availability:

| Piece | Configuration |
|---|---|
| Prepare / Fix | `claude-opus-5-5`, medium effort |
| Send | `claude-sonnet-5-5`, medium effort |
| Resume after owner answer | Sonnet override |
| Tidy | Sonnet, low effort |

Browser pieces have 160-turn caps. Timeouts: Prepare/Fix 2700 s, Send 1800 s, Tidy 600 s. Slot zero also handles eligible nonbrowser/text work; this is not an unconstrained global pool. Some old Find model/timeout constants survive even though no phone Find workflow is dispatched.

## Worker environment and tool lane

`run_agent` builds a job-bound prompt, selected mode sections and generated gate/MCP settings. It starts the slot Chrome outside the worker before execution. `stream` starts a separate process group, reads Claude stream-json, collects result/stderr/progress, times out the group and reports changes. Tool/result events update plain-language progress and detect form completion/possible unexpected submission.

Browser pieces receive Bash/Read plus the Playwright MCP connection to the slot CDP endpoint. Several risky/irrelevant browser tools are disallowed. The MCP package is pinned in the source configuration. Shell/data writes must use project helper scripts; inline code/env injection/foreign executables and protected direct writes are inspected by gate logic.

Environment handling strips the owner act key from ordinary workers, supplies `MORROW_JOB`, `MORROW_PIECE`, fresh `MORROW_RUN`, slot ports and policy settings, and disables several background/memory/plugin behaviors. A separate `~/.jobless-people/claude` configuration is used **when `logged_in` says it is ready**. Otherwise code does not set that override; do not state that every run is always isolated from the default Claude configuration. Generated settings and source selection still need inspection.

## Gate: enforced checks and limits

[gate.py](../../mac/companion/gate.py) is a PreToolUse hook. `private_reason` protects selected private paths/companion code. `RootWrites` and `PieceRuns` inspect shell syntax, redirections, path changes, allowed project programs, protected data and attempts to change environment or run inline code. Owner-only data acts include Send/Confirm/Allow. Failure to parse the hook request fails closed. Piece refusals do not invite mid-run approval; the worker must stop or continue within its job.

This is command inspection under the same macOS user, not a container/OS capability sandbox. Tool-level private-path checks are not universal filesystem isolation. The per-job number in prompt/environment is not proof that every permitted helper command is technically bound to that number.

Most importantly, `kind_of` returns no refusal for `mcp__playwright__*` inside a piece before classifying the browser action. Thus prompt instructions distinguish Prepare from Send, and helpers refuse Submit, but raw browser clicks are not comprehensively grant-gated. Changing mode wording alone cannot close that boundary. See [gaps](09-gaps.md).

## Completion, monitoring and maintenance

`after_agent` rereads derived state. It respects explicit asks, reports failures/stalled unchanged Prepare and incomplete Send as Stuck, closes a Fix that forgot its final fixed act, pushes sheets and requests a new list. `looks_sent` examines recent page evidence from Prepare/Fix; a delayed receipt check can also report unexpected submission as pending/unconfirmed. Detection/reporting is not prevention, and evidence heuristics can need human interpretation.

`signature/check_watched/request_jobs/pump_jobs` coalesce filesystem changes and throttle list generation (roughly 2 s). The watcher observes `.changed`, epoch and shared files rather than re-reading every job on every tick. `read_list` writes `work.json` then calls `jobs.mjs list --work`; `fit_jobs` limits payload size/history. File/sheet allowlists come from the listed jobs, not arbitrary requested Mac paths.

`check_dailies` polls due work about once a minute once the application protocol is active. Closed check and leave run deterministic tasks; Tidy is an agent task. Failed closed checks have a one-hour retry gap. `jobs.mjs due` uses approximately 20-hour daily windows and a seven-day answer-tidy cadence. There is no active outreach/export timer. Closed checks retain previous closed state when a page cannot be read rather than inventing that it reopened.

## Credentials and operational setup

Pairing secret and optional Cloudflare Access door credentials are local private files; phone pairing secret is Keychain. Application-site password and Gmail app password are different Keychain services. IMAP reader is read-only but has broad recent-mail visibility. The compiled launcher exists to give a stable executable the required macOS permissions and login behavior. `install --dry-run` should remain nonmutating; actual installation/deployment is a separate operation.

For troubleshooting, first identify whether failure was relay connection, data-command failure, scheduling/slot allocation, worker start, browser state, human ask or outcome recording. They have distinct logs and should not all become a generic Retry.
