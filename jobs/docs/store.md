# The store

All of the search's data lives under one root (`JOB_SEARCH_ROOT`, or this checkout), in `data/`.
`lib/root.mjs` builds every path; nothing else does.

```
data/
  jobs/<n>/          one folder per job, n a plain number (1, 2, … 612)
    job.json         the job: the only file that says the job exists
    report.md        the evaluation
    posting.md       the posting as captured
    resume.pdf .tex .json, letter.pdf .html
    run.json         the apply run (form.mjs, account.mjs, the acts)
    replies.json     replies carried over once for Duet's brief; nothing new is written
    grant.json       an OK held for a submit
  jobs/.counter      the next number
  jobs/.changed      touched on every write (the companion watches this one file)
  jobs/.epoch        the numbering epoch, 1 until bumped
  jobs/.view         the hash of the last generated view
  archive/<n>/       applied jobs that left (same files)
  people.tsv         people found for jobs
  memory.jsonl       one line per job that left or was never kept
  applications.md    generated tracker view, never edited
  store.lock/        the lock (a directory, with owner.json)
  answers.json       Your answers (the phone's list, your rules)
  apply-answers.tsv  answers learned from forms
  accounts.tsv       the sites you have an account on
  sites/             one notes file per site or ATS (form.mjs note)
  morrow/            the companion's shared files: daily.json, closed.json (checkedAt), gaps.md, mail/, view.key
  scan/              the scanner's: found.tsv (new postings from the last scan), history.tsv (its seen
                     log, for cross-listings; dedupes nothing), runs.tsv, portal-health.tsv,
                     blacklist.md, cache/
  work/<n>/          scratch for one job's resume and letter; `job file` takes them into jobs/<n>/
```

Your config sits beside `data/`: `config/profile.yml` (not in git), `config/portals.yml` (the
boards), `config/cv-facts.json` (the resume fact check), `cv.md` and `voice-dna.md` (not in git).

These shared files sit beside the jobs and are written by the apply code with `writeAtomic`; they are
not the store's truth about any one job.

## job.json

Fields, in this order: `num`, `old` (the career-ops number, if migrated), `company`, `role`,
`via`, `url`, `key` (the URL key), `applyUrl`, `found`, `posted`, `score` (0–5), `decision`,
`location`, `workMode`, `status`, `applied` (`{date, source}`), `history`, `closed`, `notes`,
`files` (`{report, posting, resume, letter}` booleans), `hash`.

- `status` is one of `evaluated`, `discarded`, `applied`. Application history remains local.
- `history` only grows: `{at, from, to, by, note?}`.
- `closed` is the daily check's word on the posting: `{state: open|closed|unsure, why?, at?,
  checkedAt, putBackAt?}`. A job you put back is never closed by the check again.
- `hash` is sha256 of the canonical JSON of every other field. A file whose hash doesn't match was
  edited by hand: the next write refuses it, and `job check` lists it.

## Numbers

From `.counter`, under the lock, never from folder names. A number is never given twice: not
after a delete, an archive or a memory line. A refused add takes no number.

## Writes

Only `bin/job.mjs` writes `jobs/`, `people.tsv` and `memory.jsonl`. Each write takes the lock,
reads, changes, validates, writes a temp file and renames it over the old one (EBUSY, EPERM and
EACCES are retried), and touches `.changed`. A repeat that changes nothing writes nothing. A
folder without `job.json` (an add that crashed) is invisible to readers and reported by `check`.
Files the store doesn't own are reported, never deleted.

## people.tsv

Columns: `jobs` (numbers, comma-separated; empty for someone kept by company), `company`, `name`,
`title`, `kind` (`employee`, `recruiter`, `hiring-manager`, `hr`, `peer`), `owu` (the school column: went to the school
`config/profile.yml` names, shown as `candidate.school_short`: `yes` or `no`; set with `--school`), `degree`,
`linkedin`, `email`, `note`, `found`, `check` (`current`, `left`, `unsure`: what a page of theirs
showed), `checked` (that day) and `owuSeen` (the day a check read their Education; an `owu` without
it is unconfirmed). One row per person, merged by LinkedIn page (a `-` is no link), else by name
and company (a find with a page fills a same-name row that has none; a different page is a different
person). Legacy records show the school by `candidate.school_short`. A re-find never clears an `owu` yes; `person check` and `person set` may. The `old` column
(career-ops numbers) went with the rollback on November 5; a file that still has it is read the same.

## memory.jsonl

`{url, key, applyKey, company, role, outcome, date, num, old}`; `outcome` is `applied`, `stale`,
`discarded`, `scored-low` or `closed`. `num` is null for jobs dropped at scan time (`job forget`).
`add` and `seen` check it, so a job that left is never found again.

## Leaving (`job leave`)

- Applied more than 45 days ago (by the applied date) and not open on Duet's board
  (`data/duet/tracking/board.md`, or a `stage:` line in `tracking/jobs/<n>.md`) → `archive/<n>/` and a memory line.
- Evaluated and found more than 20 days ago → deleted, with a memory line.
- Discarded → deleted, with a memory line.
- Never: a job in work (`--work <work.json>`), with `grant.json`, or with `run.pendingSubmit`.

A deleted job's people keep their link to its number; `job check` finds the number in its memory line.

## The epoch

`.epoch` names the numbering. When it changes, the phone and the companion drop everything they
keyed by number. A store reset or rollback must bump it.
