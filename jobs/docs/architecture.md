# Architecture

The parts, and how a job moves through them. Details are in the other docs: the store (`docs/store.md`), the command (`docs/command.md`), a hunt (`docs/hunt.md`), the companion (`docs/companion-contract.md`).

## The parts

```
boards ── scan ──► data/scan/found.tsv ── evaluate ──► data/jobs/<n>/ ◄── bin/job.mjs (the one writer)
                                          resume ───►        ▲  ▲
                                                             │  └── lib/store (same lock, from code)
phone (Morrow) ◄─► relay ◄─► companion ──► scripts/apply/*  ─┘
                                           (form.mjs, jobs.mjs, account.mjs, closed-check.mjs)
```

- **The store**: `data/jobs/<n>/job.json` plus the files beside it, `data/archive/<n>/`, and the shared files (`people.tsv`, `memory.jsonl`, `answers.json`, `accounts.tsv`, `sites/`, `scan/`, `morrow/`). `lib/root.mjs` builds every path under one root (`JOB_SEARCH_ROOT`, or this checkout).
- **The one writer**: `bin/job.mjs`. Code that writes (the apply scripts, the acts) goes through `lib/store/write.mjs`: the same lock, the same checks. Nothing else writes `data/jobs/`, `data/people.tsv` or `data/memory.jsonl`.
- **The hunt**: `scripts/scan/` finds postings, `modes/evaluate.md` scores them, `modes/resume.md` builds a resume and letter. Agents do the work; every write is a `job` command.
- **The Jobs flow**: what Morrow's pieces run. `scripts/apply/form.mjs` (the form), `jobs.mjs` (the list, sheets, acts), `account.mjs`, `closed-check.mjs`, `view.mjs`, over `lib/apply/` and `lib/jobs/`.
- **The companion** (`~/Desktop/morrow-mac`, `companion/`): a Python program on the Mac. It talks to the phone through a relay, starts `claude -p` pieces under `modes/morrow.md`, and runs this repo's scripts. It reads this root with `--jobs` (`docs/companion-contract.md`).

## Lists are built from folders

There is no index file. A job exists when `data/jobs/<n>/job.json` does. `job list`, the companion's `jobs.mjs list`, the tracker view (`data/applications.md`) and `job check` all read the folders. A folder without `job.json` (a crashed add) is invisible and reported by `check`.

Numbers are plain, from 1, from `data/jobs/.counter`, taken under the lock. A number is never given twice.

## Every write

Take the lock (`data/store.lock/`), read, change, validate, write a temp file, rename it over the old one, write the hash, touch `data/jobs/.changed`. A hand edit breaks the hash; the next write refuses it.

- `.changed` is the stamp. The companion watches it (and `.epoch`, `answers.json`, `people.tsv`, `memory.jsonl`, `data/morrow/closed.json`) instead of every folder.
- `.epoch` names the numbering. When it changes, the phone and the companion drop everything they keyed by job number. The migration bumped it once; a rollback bumps it.

## A job's life

1. **Found.** `scan.mjs` reads `config/portals.yml`, asks every board, and writes `data/scan/found.tsv`. A posting the store knows (job, archive or memory) is never in it.
2. **Evaluated.** An evaluate worker runs `job seen`, scores the posting, then `job add` (a job, status `evaluated`) or `job forget` (below the bar, a memory line). `job file <n> posting` stores the posting.
3. **Resume.** For jobs at or above the resume bar, the resume agent builds in `data/work/<n>/` (`build-cv-latex`, `generate-latex`, `generate-pdf` for the letter) and `job file <n> resume|letter` takes the files in.
4. **Prepared.** Morrow's Prepare piece runs `form.mjs begin`, fills the form through the browser tools, and keeps the record in `run.json` (`job run`, `updateRun`). It never presses Submit.
5. **Sent.** Your Send on the phone is a grant (`grant.json`). The Send piece presses the control and `form.mjs outcome --sent` marks the job `applied` (`setStatus`).
6. **Leaving.** The companion runs `job leave --work <file>` daily. Applied jobs older than 45 days (by applied date, and not open on Duet's board) move to `data/archive/<n>/`; evaluated jobs older than 20 days and discarded jobs are deleted. Each leaves a memory line, so a hunt never finds it again.

Statuses on this side are three: `evaluated`, `discarded`, `applied`. The Jobs list adds states of its own (new, account, line, preparing, check, ready, sending, fixing, ask kinds, stuck, dropped, closed, sent) derived from `job.json`, `run.json` and the companion's work file; `sent` is the last.

## Where code lives

| Folder | What |
|---|---|
| `bin/` | `job.mjs` |
| `lib/store/` | lock, atomic writes, counter, job and run files, people, memory, leaving, view, check, stamp, validation, `write.mjs` |
| `lib/apply/`, `lib/jobs/` | the form work, the list, sheets, acts (`docs/companion-contract.md`) |
| `lib/view/` | report fields, the Machine Summary, the ready rows |
| `lib/hunt/` | URL keys, fingerprints, role and title matching, liveness |
| `lib/cv/` | LaTeX escaping, templates, theme tokens |
| `scripts/scan`, `cv`, `apply` | entry points |
| `providers/` | one file per board or ATS that `config/portals.yml` names |
| `modes/` | what agents read (`docs/modes.md`) |
| `templates/` | the resume and letter templates |
| `tests/` | `node:test` files; `run.mjs` gives each its own root |

## Where it came from

A cut-down fork of career-ops (MIT; `LICENSE`, `NOTICE.md`). The decisions and the build plan are kept outside git, in `notes/decisions/`.
