# Staged upgrades from the repository comparison

Implemented 2026-11-09 in this fork. This chapter supersedes the affected pre-upgrade descriptions in chapters 03–05 and 09; those chapters retain the original analysis as context. The original notebook remains preserved in the checksummed archive named in [preserved-research.json](../research/preserved-research.json). External code/skills were not installed or copied. The native iPhone design and relay message schema remain unchanged.

## Stage 0 — explicit readiness and stage evidence

From `jobs/`, run `node scripts/pipeline/preflight.mjs`. It reports missing personal files/keys, local Node runtime, document policy, compiler and PDF-extractor availability, Claude CLI presence and companion configuration-file presence. It never prints candidate values or credentials. YAML errors are sanitized. It makes no live requests. A passed executable/presence check does not establish worker login, effective LaunchAgent PATH, account access, Chrome health, pairing connectivity or successful compilation/extraction.

The current personal profile/CV/fact policy and pairing are not fabricated. A blocked report is an honest setup result. If using the locally installed Node outside the shell PATH, put its bin directory on PATH before starting the Mac companion; invoking Node by absolute path alone does not fix subprocess PATH.

`node scripts/pipeline/run-stage.mjs <stage> --input input.json` wraps these allowlisted local stages:

| Stage | JSON input | Output / boundary |
|---|---|---|
| `preflight` | `{}` | Presence/readiness report; no service requests |
| `jobspy-import` | `{ "path": "export.json", "options": { "format": "json", "observedAt": "2026-11-09T12:00:00Z" } }` | Normalized preview, raw provenance and source failures; no enqueue/live search |
| `fit-diagnostics` | Requirements/facts object described below | Literal evidence coverage with fact IDs |
| `revision` | `{ "before": "original claim", "after": "replacement", "options": { "genre": "resume", "knownTerms": [] } }` | Conservative per-claim preservation report |
| `writing-review` | `{ "text": "draft", "options": { "genre": "letter" } }` | Located advisory findings |
| `stories` | Story-bank object | Shape/provenance-declaration validation |
| `document-validation` | `{ "kind": "resume", "source": "data/work/1/resume.tex", "pdf": "data/work/1/resume.pdf" }` | Full validation result, not an automatically filed manifest |

Records under `data/work/pipeline/<UUID>.json` retain timestamps and input/output hashes, without raw input/result text. Status is running/passed/blocked/partial/failed; a process interruption can leave running and is not an automatic resume guarantee. The wrapper exits nonzero for partial/blocked and writes failed execution records. Invalid invocation/input JSON before execution has no stage record. These records are diagnostics, not store transactions or signed approval evidence. For a file-producing validation manifest, use the dedicated command below.

## Stage 1 — supplemental discovery and explainable coverage

`node scripts/scan/import-jobspy.mjs --input export.json --observed-at <ISO-time>` reads JSON/JSONL/CSV, validates shape and preserves raw rows, timestamps, site/record IDs, source errors, rejected rows and exact-URL duplicates. Nonannual compensation is not silently annualized. Preview writes nothing. Explicit `--enqueue` writes local provenance and uses the existing locked unresolved backlog; normal evaluation/eligibility/liveness still applies. JobSpy itself is not installed or executed. See [import guide](../../jobs/docs/import-jobspy.md).

`node scripts/scan/diagnose-fit.mjs --input evidence.json` accepts separate requirements and explicitly approved fact records, returning term coverage and supporting fact IDs. It is not a fit probability and does not interpret negation, proficiency, tenure or eligibility. An approval field is a declaration, not authenticated owner action. Keep our richer agent evaluation and legitimacy review.

## Stage 2 — approved stories, local style findings and guarded edits

`review-writing.mjs` supports `style`, `revision`, `apply` and `stories`; run with no arguments for usage. Style findings locate filler, vague verbs, stock contrasts, selected punctuation and resume-specific issues. Genre and ignored-rule options allow exceptions. Findings are advisory, not authorship scores.

Before/after revision checks protect numeric sequences/metrics, selected facts, common/supplied tool terms, currency and English ownership/negation/qualifiers. Protected clause edits are conservatively held for review, including legitimate rewordings. Batches require unambiguous originals and apply all-or-nothing. These checks cannot prove semantic equivalence. Source fact validation and actual applicant review remain necessary.

Optional `config/story-bank.json` uses stable story IDs, text, role/theme tags, source IDs and declared owner approval/date. The [example](../../jobs/config/story-bank.example.json) intentionally lacks approval and fails validation until actually completed. Personal banks are ignored by git. Existing approved `_profile.md` stories remain supported; nothing auto-approves fictional examples or missing personal data.

## Stage 3 — exact source/final-PDF validation and checked filing

```sh
node scripts/cv/validate-document.mjs resume \
  data/work/1/resume.tex data/work/1/resume.pdf data/work/1/resume.validation.json
node bin/job.mjs file 1 resume data/work/1/resume.tex
node bin/job.mjs file 1 resume data/work/1/resume.pdf \
  --validation data/work/1/resume.validation.json
```

The corresponding letter source is `letter.html`, with kind `letter`. File source first, then the checked PDF; JSON resume filing stays supported. The current checkout's `config/document-policy.json` requires validated PDF filing. Older separate roots without that policy retain legacy behavior; this is a migration distinction, not a security boundary.

Validation requires real `cv.md` and personal `config/cv-facts.json`. It checks both source and extracted final-PDF facts, then source-term retention and missing numbers. Extraction uses pdftotext or macOS PDFKit via the local Swift helper. Missing/failed extraction is not passed. No extractor installation happens automatically. A successful manifest records actual artifact/evidence SHA-256 hashes, narrow stage results, advisory writing findings and explicit skipped checks. Output is confined to `data/work/` with symlinks resolved.

Filing rechecks the existing filed source, incoming PDF and candidate evidence against the manifest under the store lock. The store recognizes `resume.validation.json` and `letter.validation.json`; changing a source or filing an unchecked legacy PDF invalidates its old manifest. Validation is rechecked at the Send helper for attached documents when required by policy. The manifest is unsigned integrity evidence; it is not proof that a local actor has not fabricated the entire record. Per-file atomic writes do not make a multi-file transaction.

These are lexical source/retention checks, not geometric reading-order, hyperlink-destination or universal semantic checks. Those remain explicit skipped items and still need visual review or a future extractor extension. RenderCV adoption remains an unimplemented renderer experiment; the current renderer/design stays.

## Stage 4 — reviewed bytes and authenticated Send preflight

The reviewed sheet hash now includes resume and cover-letter byte identities, not only answers and a resume path. Same-path replacement, letter addition/removal or answer changes invalidate the reviewed sheet. The original rapid Confirm->Send path remains covered by tests.

Owner Send retains the Mac's existing HMAC and additionally signs the grant with an Ed25519 key derived from the owner action key. A separately stored public verifier lets the worker check the signed job/epoch/answers/artifacts/timestamp/HMAC fields without receiving the owner secret. Signature/epoch checks, document confinement, current answer/artifact comparison and required validation manifests run in `form grant`. Already submitted/pending records cannot use that helper for a fresh submit. Missing/invalid document policy is handled according to explicit legacy/strict behavior; malformed present policy fails closed.

Old unsigned pending grants require fresh owner review and Send. This is intentional. The public verifier and records use local existing state paths; no secrets are added to the repository.

This does **not** technically intercept every raw browser click/Enter/script path, establish the current live DOM or prove the bytes already uploaded to the browser match the snapshot. Cancellation between check and click remains a race. Existing outcome/reconciliation handling is retained; there is no new exactly-once website transaction claim.

## Stage 5 — changed phone reviews refresh document caches

The phone now invalidates cached job documents, freshness markers and outstanding request IDs when its list/sheet review hash changes. Previously opened files are requested again; delayed responses to invalidated requests cannot restore old bytes. An unchanged review retains its offline cache. This changes model/cache behavior only, with no view/layout/font/asset changes.

The relay file response still carries no expected document digest for the phone to verify. Cache invalidation closes the known same-path stale-copy path; it is not cryptographic proof of exactly which bytes the applicant saw. Existing list/sheet message-order correlation remains a separate limitation.

## Validation and remaining work

Three implementation agents also tested each other's work. Their adversarial cases exposed invented PDF additions, top-level manifest flag tampering, diagnostic value leaks, meaning relocation/currency/tool swaps and partial-import mislabeling; regression cases now cover those paths.

The synthetic integrated test runs discovery import -> literal coverage -> real Chromium PDF -> local text extraction -> checked store filing -> recorded form review -> signed Send preflight -> post-review substitution rejection. It does not contact an employer or submit the fake form. Existing browser/phone/relay tests complement that path. Current exact totals/logs are in [staged-validation.json](staged-validation.json).

Remaining: genuine personal onboarding/pairing; bounded live source trials; a multilingual semantic evaluation corpus; geometric/link PDF checks; a comprehensive browser action boundary and live-upload evidence; graph-wide automatic resume/reconciliation; optional separately scoped contact research. No contacts/outreach features or browser-framework replacement were added.

## Subsequent discovery audit

The [November 11 discovery review](13-discovery-readiness.md) adds owner-specific policy installation, verified source additions/handoffs, an enrichment/dedup recall fix and supplemental LinkedIn recency/detail rechecks. It distinguishes fixture coverage, current source probes and unverified actual role fit.
