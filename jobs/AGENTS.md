# Jobless People: application engine

Follow the parent AGENTS.md. The active personal workflow is local packets only: discovery, tailored documents, independent reviews and local tracker/export; employer sign-in, form filling, uploads and submission are out of scope. See `modes/packets.md`. This engine discovers and evaluates jobs, generates application documents, fills forms, supports review and submits applications. Outreach exports and legacy migration programs are removed.

**Every write to `data/jobs/`, `data/people.tsv` and `data/memory.jsonl` goes through `bin/job.mjs`, or `lib/store/write.mjs`.** Never edit those protected files by hand. The store checks hashes and uses a shared lock.

All data paths derive from `lib/root.mjs`. Personal profiles, résumé facts, credentials and job data stay ignored. New users follow `modes/onboard.md`; application workers follow `modes/morrow.md`.

Run `node tests/run.mjs`; use `--only <file-prefix>` for focused checks. The runner supplies an isolated fictional root per test file. Browser checks require Playwright Chromium. Run the private-terms scan before committing personal configuration; never commit secrets or personal applications.

Retained legacy archive readers may understand old records; do not restore active outreach workflows or export scheduling.
