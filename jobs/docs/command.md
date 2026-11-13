# The command: `bin/job.mjs`

The one writer of the store (`docs/store.md`), and the reads the companion and the agents use.
Agents and scripts call it; nobody edits `data/jobs/`, `people.tsv` or `memory.jsonl` by hand.

## Writes

| Verb | Does |
|---|---|
| `add --url --company --role --report <file\|->` `[--score --decision --posted --found --via --location --work-mode --apply-url --old --by]` | Refuses a report without a sound Machine Summary (company, role, score 0–5, final_decision; work_auth one of its four words), and a `--score` or `--decision` that disagrees with it: the score and decision come from the summary. Refuses a URL or company+role already in `jobs/`, `archive/` or memory (exit 3, with where). Takes the next number, writes `report.md` and `job.json`, prints the number |
| `status <n> <evaluated\|discarded\|applied> [--note --date --by]` | Appends to history; `applied` sets `applied.date` (today, or `--date`). The same status again writes nothing |
| `note <n> <text>` | Appends to notes |
| `file <n> <report\|posting\|resume\|letter> <path>` | Copies the file under its fixed name and marks it in `files`. A report must have a valid, matching company/role Machine Summary; filing it synchronizes stored score/decision. Invalid reports leave both unchanged |
| `run <n> '<json>'` | Merges a JSON merge patch (RFC 7386) into `run.json`; `null` removes a key |
| `person add <n> \| --no-job --name --company [--title --kind --linkedin --email --school --degree --note --checked]` | One row in `people.tsv`, merged by LinkedIn page, else name+company; the job number is added to the row (`--no-job`: kept by company, shown under any job there); `--checked` marks it current today, and with `--school` the school as read (`--owu` is its old name, in every verb) |
| `person check --name --company \| --linkedin --as <current\|left\|unsure> [--title --email --school --note]` | Records one look at a listed person: what the page showed and the day (`modes/check.md`) |
| `person set <who> [--name --company --title --kind --linkedin --email --school --degree --note] [--clear <field,…>]` | Changes or empties fields of one person (`--note` replaces the note; `--clear` never takes name or company). A school mark changed here is unconfirmed. Refuses a change that makes two rows one person: merge those |
| `person merge <keep> <fold in>` | One row from two: jobs joined, keep's fields first, the school a check read, the later check, the first find |
| `person remove <who>` | Takes one person off. `<who>` everywhere is `"Name @ Company"` or a LinkedIn page, and must name one row |
| `forget --url --company --role --why <scored-low\|stale\|discarded\|closed>` | A memory line with no folder: a scan-time drop. `scored-low` requires `--report <decision.md>` with matching company/role, Skip, and explicit empty unresolved_requirements; open evidence cannot become scored-low memory |
| `leave --work <work.json>` | The leave rules (`docs/store.md`); prints each job's action and why |
| `view` | Regenerates `data/applications.md`; says if it was edited by hand |
| `epoch --bump` | Moves the epoch on by one |

## Reads

These take no lock and work on a store they can't write.

| Verb | Prints |
|---|---|
| `seen <url> [--company --role]` | Whether the job is known, and where (`jobs`, `archive`, `memory`) |
| `list` | Every job's `job.json` and the epoch. The companion's list, with the fields from `run.json`, is `scripts/apply/jobs.mjs list` (`docs/companion-contract.md`) |
| `show <n>` | One job (also from the archive) and its `run.json` |
| `check` | Exit 1 with the problems, or "the store is sound": folders without `job.json`, hand edits, unknown files, invalid fields, a counter at or below the top number, people pointing at missing jobs, a stale `.changed` |
| `epoch` | The epoch |

## Flags and exits

- `--json`: one JSON document on the last stdout line, failures too (`{ok: false, code, error}`).
- `--dry-run`: does everything but write (an add shows the number it would take).
- Exit 0 done, 1 refused or usage, 2 no such job, 3 already known, 4 the lock stayed busy.
- `JOB_SEARCH_ROOT` picks the root. `JOB_SEARCH_NOW` (ISO time) stands in for now, for tests.
  `JOB_SEARCH_LOCK_TIMEOUT_MS` and `JOB_SEARCH_LOCK_MAX_WAIT_MS` bound the wait for the lock.

## From code

`import { job } from './bin/job.mjs'` → `await job(argv, { root, now, input })` returns
`{ code, stdout, stderr }`, the same as the command line.

The apply code (`lib/apply/`, `lib/jobs/`, `scripts/apply/`) writes through `lib/store/write.mjs`
instead: `withStore` (the lock, re-entrant in one process; touches the stamp), `changeJob`,
`setStatus` (`form.mjs outcome` and the sent-by-hand act mark a job applied this way), and
`updateRun` / `writeGrantFile` for the job's `run.json` and `grant.json`.

Report writes accept exact decision values (case-insensitive Apply/Consider/Research first/Research/Skip/Do not apply), not conditional prose. Duplicate Machine Summary blocks, mismatching supplied Score headers and Apply with declared unresolved requirements are refused. Existing reports retain lenient display parsing. Identity comparison folds case, Unicode compatibility and whitespace, not employer suffixes or distinct role wording.

Checked document filing requires a current version 2 validation record. The current résumé policy caps measured pages at one; unknown or excessive page counts block. Changing policy, source, PDF, or the candidate-evidence set (including adding/removing article-digest.md) requires revalidation. Existing résumé files are not deleted or silently rebuilt.
