# Persistence, data contracts and state

## Source of truth

[jobs/lib/root.mjs](../../jobs/lib/root.mjs) anchors paths to an explicit root / `JOB_SEARCH_ROOT` / the checkout. The store is filesystem-based, not a server database. A job exists when `data/jobs/N/job.json` exists; a directory without that file is not a listed job and should be diagnosed by `check`.

| Artifact | Contents / owner |
|---|---|
| `data/jobs/N/job.json` | Job number, company/role/URL/apply URL, dates, score/decision, three-state status, history, closed metadata, file flags and hash |
| `report.md`, `posting.md` | Accepted evaluation and source posting; used by documents and deck presentation |
| `resume.json/.tex/.pdf`, `letter.html/.pdf` | Fixed artifact filenames, filed through CLI |
| `run.json` | Form tab/page, agent page records, fills/events, answers, refusals, submission evidence and `morrow` workflow metadata |
| `grant.json` | Owner Send authorization: number, sheet hash, answer pairs, time, optional HMAC |
| `.counter`, `.epoch`, `.changed` under jobs | Number allocation, numbering namespace and change signal |
| `data/answers.json` | Cross-application answers/rules, removed entries, tidy provenance and no-merge keys |
| `data/memory.jsonl` | Durable known-job outcomes after skips/deletion/archive |
| `data/archive/N/` | Archived applied job folder |
| `data/scan/*` | Discovery backlog, scan/fingerprint history, health, blacklist |
| `data/sites/*.md` | Learned employer/ATS form instructions read by later workers |
| `data/accounts.tsv` | Site-host account result/dates, not the passwords |
| `data/morrow/closed.json`, `daily.json`, mail files, view key | Maintenance, mail bridge and local view support |
| `~/.jobless-people/state.json`, `work.json`, gate/run folders | Companion action dedup, slot/held mappings, work projection and tool records |
| iPhone SwiftData `JobsRecord`/`JobSheet` | Cached list and individual sheets |
| iPhone UserDefaults `jobs.phone` | Outbox, draft/typed/ask answers, cached global answers, epoch and other phone state |
| iPhone Jobs cache | Downloaded PDFs/Markdown under hashed path names |

No personal data files are bundled by this review.

## Write protocol

`bin/job.mjs` and in-process `lib/store/write.mjs` are the protected writers. The main pattern is:

```text
withStore → acquire cross-process directory lock
          → verify/read current job
          → change a copy/run
          → validate job fields and dates
          → write temp file then rename
          → hash job.json / touch .changed
          → release only the owned lock
```

The lock library has async and synchronous variants, owner PID/token metadata, inode/directory identity checks, ownerless grace, stale recovery serialization, process-start/PID-reuse checks and bounded retries. It handles mkdir/rm contention rather than treating every transient error as data loss. `withStore` is reentrant within the process, so nested answer/run/grant writes do not deadlock themselves.

`writeJob` validates closed sets of fields/statuses, dates, URLs, file booleans and history shape before hashing/serializing. `readJob(... verify:true)` refuses a hand-edited hash. The hash is integrity/change detection, not an authentication signature; it does not establish that an agent's claimed facts are true. Hash coverage is not a content hash of every attachment.

Atomic rename protects an individual file. A sequence touching `report.md`, counter, `job.json`, run, grant and history is not a multi-file ACID transaction. Crash windows and orphan files still matter. `readRun` can fall back to null on parse/read failure; malformed workflow JSON must not be mistaken for an intentional fresh start during recovery design.

Dry run avoids writes and lock acquisition where supported. Do not generalize a `--dry-run` option from one CLI to all programs.

## CLI responsibilities

`job add` validates the Machine Summary and duplicate identity **inside the lock**, peeks/validates the next record before consuming its number, then files report and metadata. The status path adds an audit history entry and applied date. `file` permits only expected extensions and fixed destination names, refreshing file flags. `run` accepts RFC 7386 merge patches but refuses `submitted`/`pendingSubmit` so normal agent patching cannot directly assert a submission. `forget` appends dedup memory for allowed reasons. `leave` requires a companion work file. `seen/list/show/view/check/epoch` support reads, projections, integrity and namespace reset.

Legacy `person` CRUD/merge and contact records remain in the engine even though the phone/search/export workflows are removed. They are not evidence that outreach is active. Their continued presence is a scope-cleanup decision, noted in gaps.

## Three statuses, many displayed states

The persistent `job.status` is `evaluated`, `discarded` or `applied`. [buildJobs](../../jobs/lib/jobs/list.mjs) constructs displayed states; the phone does not directly set them in job.json.

For non-applied jobs, precedence is roughly:

1. Dropped marker.
2. Closed-check verdict.
3. Current explicit ask (`allow`, `robot`, `stuck`, `answer`).
4. Companion work (`sending`, `fixing`, `preparing`, `making`, `line`).
5. Application-run stage: closed, unconfirmed submit, blocker, filled/reviewed/ready.
6. New vs account wall.

Applied status branches into Sent before that evaluated-state logic. `discarded` jobs are omitted. Initial deck admission also checks score/Apply-or-Consider, with exceptions once a job is engaged or dropped. Thus the same malformed run, missing report or stale work snapshot can affect visible state without changing the metadata status.

| Phone tab | States |
|---|---|
| New | `new`, `account`; Dropped/Closed folds |
| In progress | queue and working states; permission/robot/answer/stuck asks |
| Ready | `check` (uncertain/fixed answers) and `ready` |
| Applied | `sent` |

`stageOf` in `lib/apply/sheet.mjs` independently reduces form events: submitted first, then pending submit, closed/account/consent/no-form, missing fill, blocked/failed/empty fill, unanswered required questions, flagged answers, untyped answers, ready. These stage words are not the phone's exact state enum.

## Sheet and confirmation

`sheetOf` combines earlier/current filled fields, kept values, optional questions and consent. It tracks answer value, source, confirmation and whether it was actually typed. Later kept answers override the recorded display but may need replay.

`sheetPairs` sorts label/value pairs; ignores rows with no real form field and empty optional questions; represents checkbox/null consent with a stable token. `sheetHash` is SHA-256 of those pairs plus the resume **path**. `sheetV8` adds UI metadata, unsure/fixed/was/notes, steps and legacy contacts. Fields named v8 still participate in the current epoch-aware protocol.

Confirm refuses a stale sheet, keeps edited answers, then records the resulting hash and the pre-edit read hash. Send accepts the current hash or that immediately prior confirmed-read hash, applies typed changes and snapshots final answer pairs into the grant. This supports rapid Confirm→Send while the updated sheet is still in flight.

The hash is not a byte-level digest of uploaded PDFs, cover letter and full live form. Replacing an attachment at the same path or changing the live form outside the record can escape that binding. Do not call it a complete immutable submission snapshot.

## Retention and resets

`leavePlan` keeps jobs in work, holding a grant or pending submit. Discarded jobs are deleted; evaluated jobs older than 20 days are deleted; applied jobs older than 45 days move to archive unless an optional legacy board says still open. Memory is appended before movement/removal. No export is scheduled; the old board reader is passive compatibility.

Archive folders are not traversed by the phone's active `jobNumbers(root)` deck. Applied on the phone is therefore not necessarily permanent all-time history. Archived data and dedup memory have separate purposes.

Epoch changes clear number-indexed state on Mac and phone and stop stale work; every phone action carries its originating epoch and the Mac rejects mismatches. Resetting files/counter without bumping epoch violates this contract. An epoch is not a device/user identity and does not replace pairing authentication.
