# Local job packets for manual applications

Active owner scope: find jobs, tailor documents, deploy review agents, organize reviewed PDFs and a local tracker. The owner completes employer forms and submits applications personally. No employer sign-in, account creation, form filling, remote upload, Send grant or submission is part of this workflow.

1. Discover public official postings for the approved targets. Verify the actual requirements and current availability; distinguish confirmed mismatches from missing evidence. Prefer robotics/perception, then CV/3D, then backend/full-stack. Record source URL/date and role-specific caveats. Do not treat a title's year as a restriction absent posting evidence.
2. Tailor from the installed approved facts and role models. Use only approved selected claims; do not invent metrics, proficiency, production delivery or personal employer motivation. Keep the original resume design and approved content layout.
3. Generate a resume and cover letter for the actual posting. Owner has requested these documents for local review and manual application; rendering does not establish owner content approval. Save readable sources and final PDFs; validate exact artifact bytes, source facts, extracted text, page count and links. Inspect previews for clipping/reading issues. Failed documents must not be exported as reviewed-ready PDFs.
4. Use independent agents to review content/fit and technical/document quality. Give reviewers the actual posting and approved evidence. Record material findings, unresolved requirements and fixes. After any fix, rerun affected validation and bind the review to current hashes. An advisory style pass alone is not an independent substantive review.
5. Export one stable folder per job with candidate/company-named resume and cover-letter PDFs, job URL, concise review notes and unresolved owner checks. The local tracker needs search/status filters, direct PDF links and manual progress tracking. Keep statuses such as needs review, reviewed with owner checks, hold, and applied by owner separate. Do not mark documents approved or applications submitted automatically.
6. Use the packet exporter with an explicit local manifest. Existing candidate-edited PDFs must not be silently overwritten. Retain hashes and a reproducible manifest; keep job runtime, personal answers and downloaded employer caches out of Git. Authorized authored personal documents and tools/notes may be pushed to the private repository.
7. Present the local tracker path and job folders. The owner opens the job link and drags PDFs from Finder into their browser. Status changes are local self-reports, not verified employer receipts. Browser-local state must have an export/import route for backups or another laptop.

Never use the old application-form test as a reason to reopen an employer account flow. Earlier account-wall asks are obsolete for packet preparation. Pairing the iPhone, employer sign-in and mail access are not prerequisites for local packets. This mode is a workflow instruction; the configured helper/dispatch guards add explicit boundaries, not OS-level isolation against arbitrary tools.

## Refresh and handoff checks

Use an explicit shortlist file rather than hardcoded starter cases. Public source checks are made with `scripts/packets/check-sources.mjs TARGETS.json --live --out data/work/.../source-checks.json`; the command performs bounded public GETs with redirect/egress and identity checks, not application actions. Keep failed/ambiguous sources unknown. The personal planner accepts `--targets`/`--checks`/`--reviews`, records missing stages, and cannot silently reuse starter documents for a new job.

A reviewed export requires current independent review bindings for the exact source/PDF pairs, current CV/facts and matching public posting checked within seven days. It also requires one-page PDFs validated under current scope rules. These are declared-provenance/integrity checks, not cryptographic reviewer authentication or proof of semantic truth. Recheck when source/evidence/document bytes change. New or incomplete targets belong in needs review, without stale packet PDFs; known qualification holds remain held.

After export, review status is revision-aware and expires with source freshness, while applied-by-owner history remains a manual record. Do not interpret a saved browser status, stale grant or old validation manifest as new owner approval.


## Managed folders

Use the organizer to migrate older exports and the exporter for current layouts. Active job folders are grouped under `Jobs/` by role area, company and stable reference. Persist folder assignments by job ID; do not shuffle paths on status updates. Keep application PDFs, job shortcut and readable details at the top of each folder, with validation records inside `Review/`. Preserve the entire old tree during layout migration and keep archive folders out of active tracker links. Check actual PDF hashes and shortcut destinations after migration. The owner applies from active job folders, not archived copies.
