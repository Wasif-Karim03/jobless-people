# Supplemental discovery and fit diagnostics

These commands implement the import/diagnostic stages identified in the repository comparison. They do not install/run JobSpy, contact job boards or change the phone interface.

## Import an existing JobSpy export

From `jobs/`, preview the synthetic fixture:

```sh
node scripts/scan/import-jobspy.mjs \
  --input tests/fixtures/jobspy-import/example.json \
  --observed-at 2026-11-09T12:00:00Z
```

Use the same command with your own `.json`, `.jsonl` or `.csv` export. Supply the actual source observation time, including timezone. JSON input can be a records array or `{ "jobs": [...], "errors": {"site": "reason"}, "warnings": {...} }`. Standard CSV/record arrays do not include JobSpy DataFrame attributes; absence of error metadata cannot establish a complete search. The saved fixture intentionally demonstrates one source failure.

Default output is a JSON preview with no data writes. `--enqueue` saves the full provenance report under the root's `data/scan/imports/` and appends through the existing locked `appendToFound` helper. It enters the unresolved discovery backlog only: normal job evaluation, blacklist/eligibility, freshness and liveness checks still apply. It never adds an evaluated job or marks an application sent. Existing store/memory URL dedup remains in use.

Each normalized candidate retains its raw row, source/site ID, observation timestamp, stable import ID, row hash and issues. Only explicitly annual salary with a three-letter currency enters the annual salary field; hourly/monthly amounts remain separate and unconverted. Malformed identity/URLs are rejected with reasons. Tracking-only URL duplicates retain an explicit duplicate record; distinct requisition URLs remain separate. Input is limited to 8 MB and 10,000 rows with strict CSV field/quote checks.

Provenance contains the source export, including descriptions/URLs. Treat imports as local private data. The importer validates shape and supported normalization; it does not verify publisher identity, truth, live vacancy status, platform coverage or work eligibility.

## Inspect evidence coverage

```sh
node scripts/scan/diagnose-fit.mjs \
  --input tests/fixtures/jobspy-import/fit-example.json
```

Input separates `requirements[]` (`id`, `text`, `terms[]`, optional `required`) from approved candidate `facts[]` (`id`, `text`, `approved:true`). Output names the source fact IDs for each literal term and labels coverage/partial/not-evidenced. It records rubric and input digest. It does not emit interview odds, a hiring probability or a substitute for the existing contextual evaluation. A caller-supplied approval flag must correspond to actually approved applicant evidence; the tool cannot authenticate that assertion. Posting text must not be supplied as applicant facts. Literal matching does not interpret negation, tenure, proficiency or synonyms; all covered terms still require semantic review.

## Checks

```sh
node tests/run.mjs --only jobspy-import-stage
```

The isolated tests cover partial-source failures, raw provenance, salary intervals, strict multiline CSV, JSONL, hostile URL schemes/credentials, duplicates, stable IDs, bounds, preview versus enqueue, repeated enqueue and evidence-bound literal diagnostics. No live search or account is used.
