> Historical application-workflow reference. The active packet-native phone, shared store, durable runner and deployed relay are documented in [chapter28](28-mobile-packet-implementation.md). Legacy Prepare/Send is blocked; this chapter’s earlier current-state statements do not supersede that workflow.

# System and execution map

## Three runtimes, two workflows

| Runtime | Responsibility | Entry points |
|---|---|---|
| Mac discovery/evaluation workspace (`jobs/`) | Find and score postings; create tailored documents | `scripts/scan/*.mjs`, `modes/evaluate*.md`, `modes/resume.md`, `bin/job.mjs` |
| Mac application companion (`mac/`) | Read phone actions, schedule fresh Claude Code workers, coordinate Chrome and mail | `companion/companion.py`, `gate.py`, `mailcodes.py` |
| iPhone (`ios/`) | Show original Jobs interface; collect review decisions; cache data and queue actions | `JoblessPeopleApp.swift`, `Jobs/JobsModel.swift`, `ComputerLink.swift` |
| Relay (`mac/relay/`) | Store and forward encrypted envelopes and peer presence | Cloudflare Worker `src/index.js`, SQLite Durable Object `Room` |

Discovery/evaluation is an agent-led hunt. The companion does not autonomously run the whole hunt and the phone has no discovery button. Installing the iPhone app does not create a profile, scan employers or generate jobs. Conversely, scanning does not prepare applications or submit anything.

```mermaid
flowchart TD
    P[Profile, approved CV facts, search configuration] --> S[Public boards and ATS scanning]
    S --> F[found.tsv unresolved discoveries]
    F --> E[Agent evaluation and legitimacy research]
    E -->|below keep bar / stale / closed| M[memory.jsonl]
    E -->|accepted report| J[data/jobs/N/job.json + report + posting]
    J --> D[Tailored resume and letter in data/work/N]
    D -->|job file| J
    J --> L[Derived list and application sheets]
    L <--> C[Mac companion]
    C <-->|encrypted envelopes through relay| I[iPhone original Jobs UI]
    I --> A[Prepare / review / revise / Send / Undo]
    A --> C
    C --> W[Fresh application worker and slot Chrome]
    W --> R[run.json, answers, grants, account/mail events]
    R --> L
    R -->|confirmed submission evidence| H[applied status and history]
    H --> K[Retention / archive / memory]
```

## The full lifecycle

1. Onboarding creates local ignored profile/fact/writing inputs. Shared defaults are inherited policy, not this person's approved preferences.
2. Scanner gets structured listings through provider adapters and applies deterministic filters. Some optional discovery paths use a browser or search tools.
3. Scanner writes unresolved candidates to `data/scan/found.tsv`; it does not produce an accepted application record.
4. Evaluation agent reads the live posting, approved CV and personal policy; checks known jobs, blacklist, age and legitimacy; writes a report with a Machine Summary.
5. `job add` validates that report and allocates a job number under the store lock. `job file` stores posting and later documents.
6. Resume/letter agents generate per-job artifacts in `data/work/N/`; tools build/verify/render them and file fixed names into the job folder.
7. `buildJobs` derives the phone deck from job metadata, report fields, run state, closed checks and companion work. Accepted jobs can still be hidden by the deck threshold.
8. Prepare on the phone queues an epoch-bound action. The Mac deduplicates its ID, changes data and schedules a fresh worker on an available browser slot.
9. Worker opens the employer form, builds a brief, fills pages and records answers. A question/permission/robot blocker ends the worker; the phone answer starts another fresh worker.
10. At review, the phone shows sourced/guessed/fixed answers and documents. Confirm records a reviewed hash. Send writes a signed grant with answer pairs and queues the Send worker.
11. Send reuses the tab or replays recorded pages, checks the grant, submits through browser tools, reads evidence and records an outcome. Refusal/uncertainty are separate from success.
12. Successful outcome records `run.submitted`, marks `job.status = applied`, and removes the grant. Phone renders Sent in Applied. Later maintenance can archive the job and keep dedup memory.

## Important distinctions

- **Job number vs action ID vs epoch vs worker run ID:** job number identifies a folder within an epoch; UUID identifies one phone command; epoch changes when numbering is reset; worker run ID distinguishes fresh executions of the same job.
- **Metadata status vs phone state:** three persistent statuses (`evaluated`, `discarded`, `applied`) do not capture the many application states. The phone state is a projection of multiple sources, not a single mutable `status` column.
- **Prepare vs Send:** filling and recording is distinct from the owner authorizing submission. Current raw browser access weakens technical enforcement of this boundary; see gaps.
- **Recorded vs actually typed vs reviewed:** an answer can be saved after the last browser fill. It may appear on the sheet but still need replay into the form. Confirmation hashes bind recorded pairs and a resume path, not a complete browser snapshot.
- **Delivery ACK vs action completion:** relay `sent` means stored; relay `ack` means consumed by recipient; application `done` means the Mac dispatcher handled an act. None alone means an employer accepted an application.
- **Retry vs exactly once:** at-least-once transport plus ID records prevents routine duplicate commands. There is no transactional exactly-once guarantee covering external websites and all local files.
- **Original design vs original entire product:** original Jobs views and design support are retained. Other Morrow features are not reachable product flows. Some compatibility types/constants and legacy contact CLI handlers remain.

## Navigation sources

- [Scanner](../../jobs/scripts/scan/scan.mjs), [hunt instructions](../../jobs/docs/hunt.md)
- [CLI writer](../../jobs/bin/job.mjs), [derived list](../../jobs/lib/jobs/list.mjs)
- [application commands](../../jobs/scripts/apply/form.mjs), [application charter](../../jobs/modes/morrow.md)
- [Mac companion](../../mac/companion/companion.py)
- [phone model](../../ios/JoblessPeople/Jobs/JobsModel.swift), [phone transport](../../ios/JoblessPeople/ComputerLink.swift)
