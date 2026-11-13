# Jobless People — application engine

This is the job-application engine of the iPhone + Mac product. See `../README.md` for setup.

Use Node 24+: `npm ci`. Personal onboarding is `modes/onboard.md`; job discovery, evaluation and résumé preparation are in `docs/hunt.md`. The phone's list, sheets, saved answers and actions are `scripts/apply/jobs.mjs`. Application pieces follow `modes/morrow.md` (a retained internal filename).

Every write to `data/jobs/`, `data/people.tsv` and `data/memory.jsonl` must go through `bin/job.mjs` or `lib/store/write.mjs`. Never hand-edit the protected store. Data and personal profiles are ignored by git.

The product stops at application submission/history. No outreach or Duet export program is included, and no automatic contact/export task is scheduled. The read-only archive board helper remains for application-retention compatibility with existing fixtures/stores.

Tests: `node tests/run.mjs`. Tests use empty temporary roots, fake postings and synthetic browser forms.
