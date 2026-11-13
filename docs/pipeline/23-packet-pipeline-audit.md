# Packet pipeline audit and repairs

Audit scope: public discovery/matching handoff, approved facts and tailoring, PDF proof, independent review, local export/tracking, and packet-only policy/preflight. Independent agents audited export/tracking, policy/worker boundaries, and discovery/document validation. Findings below were reproduced or tied to concrete source behavior; tests do not establish a perfect or continuously autonomous pipeline.

## Material findings and fixes

| Finding | Why it mattered | Repair |
| --- | --- | --- |
| Reviewed export accepted arbitrary summary text | A technically valid PDF could acquire a reviewed label without bound content/fit review | Require declared reviewer/verdict, no blocking findings, exact source/PDF hashes, current CV/fact hashes and matching source fingerprint |
| No posting freshness in packet handoff | Closed, changed or stale jobs could keep reviewed status | Explicit public source checker; open/closed/unknown states; seven-day check age; source fingerprint bound to review; stale browser review state also expires |
| Hardcoded starter specs | Adding a real target required editing Python code; incomplete stages were not represented | Separate example target data; arbitrary shortlist input; stage planner classifies missing documents/review/source evidence without reusing starter documents |
| Held/incomplete and stale saved states could be promoted to reviewed | Tracking could overstate readiness | Restrict transitions/imports; bind statuses to document revision and current source age; preserve applied-by-owner history and notes |
| Notes saved only on blur | Closing the tab while typing could lose notes | Save on input, with explicit unavailable-storage fallback and portable JSON export/import |
| Duplicate imports and prototype-like IDs were fragile | Imported progress could become ambiguous or unsafe | Checked imports, duplicate rejection and safe keyed storage; imports can be retried after correction |
| Duplicate posting aliases could create multiple packets | A user might track/apply to the same posting twice | Reject duplicate canonical posting URLs, retaining meaningful job-ID query parameters |
| Concurrent export/publication gaps | Parallel writes or intervening owner edits could overwrite results | Cooperative export lock, preflight and publication ownership rechecks, staged per-file writes |
| Withdrawn documents stayed in active folders | Finder drag/drop could select obsolete PDFs despite no tracker links | Archive unchanged previously owned PDFs/validation files under `.previous-packets/`; refuse owner-modified withdrawal |
| Letter page limit was absent | A multi-page letter could receive a passing page stage | Active policy now requires one page for resumes and letters; packet exporter independently requires measured one-page PDFs |
| Ownership/employment qualifiers could disappear under percentage coverage | Losing “existing” or part-time/full-time scope can materially alter a claim | Protect those tokens/phrases with occurrence-aware checks; require current `scope-v2` proof and reject old manifests |
| Recoverable macOS PDF page counting failed | `pdftotext` could work while missing `pdfinfo` blocked validation | Use PDFKit page counting fallback, tested independently |
| Stale background account work survived packet mode | Old mailbox wait/receipt/setup paths could still run | Block account setup/credentials and background mailbox/receipt work; discard stale queued browser pieces before mutation/worker startup |
| Dangling policy symlink looked like absent legacy config | A damaged policy could reopen supported automation | Fail closed for configured dangling/unreadable policy in JS and Python |
| Preflight omitted actual letter renderer/page-limit checks | It could report ready while PDF generation would fail | Detect bundled Chromium and validate configured page limits; pairing/Claude worker access remain optional for local packets |
| Public source identities were too loose in the new handoff | Wrong boards, ID substrings, redirects or disabled apply markers could appear open | Bind exact ATS host/board/job path and final API endpoint; require exact HTML role heading and enabled markers; mixed closure signals remain unknown |
| Legacy same-page challenge race | A retained disabled helper could return a stale state after the test page changed | Refresh before returning; deterministic race regression; browser test verifies actual transition rather than Node timing assumptions |

## Source and document checks

The two active posting descriptions were fetched from official public sources and matched the fingerprints used in their existing reviews. Their packets remain reviewed with owner checks pending. The held vision posting is open in source evidence but remains held because role qualifications are unresolved. Availability never resolves qualifications automatically.

All active document proofs were refreshed under one-page policy and `scope-v2`; document bytes were unchanged by this audit. The additional tailored sample proof was refreshed too. Reviews bind six authored artifacts per packet, the document pairs, CV/facts and the saved posting fingerprint. Changed facts/documents/source need new substantive review, not a copied verdict.

Public checks are bounded GET-only reads, with public HTTPS/credential rejection, redirect/egress checks, response limits, exact API identity and explicit unknown outcomes for failures. Raw employer contents remain in ignored storage. HTML fingerprints represent extracted page text, including some page chrome, so harmless source changes can conservatively require rereview. Raw HTML cannot establish all computed visibility or employer-side acceptance.

## Verification evidence

The machine-readable [audit validation summary](packet-audit-validation.json) records final test totals and current exported-packet checks. Runtime logs and real tracking state remain under ignored `jobs/data/work/pipeline-audit/` and the Desktop output.

Actual tracker checks cover three entries, four PDF links, CSV row count, search, mobile width, offline operation and page errors. Separate focused browser tests exercise imports, revisions, age expiry, incomplete entries, historical applied records, note persistence and duplicate IDs. Existing iPhone design and relay implementation were unchanged, so no physical-device/relay test is claimed.

## Remaining limits and improvements

- Discovery, AI tailoring and substantive review are explicitly staged, not an unattended continuous scheduler. The shortlist and public checks now have a reproducible handoff; new documents still need actual writing and independent judgment.
- Reviewer/source declarations are not cryptographically authenticated. Hash checks establish declared-byte consistency, not whether a human or a particular model actually reviewed them or whether every claim is true.
- Lexical proof cannot establish semantic truth, complete reading order, personal voice or employer eligibility. Independent content and preview review remain necessary.
- Publication is per-file, not a whole-directory transaction or OS isolation. Cooperative locking and ownership checks reduce corruption risk; arbitrary same-user edits can still race final filesystem operations.
- Browser progress is local. JSON export/import remains the backup and cross-laptop route; CSV on disk is a snapshot. Entire unlisted job folders are preserved rather than deleted.
- Public postings can change after a check. A seven-day review-expiry guard helps, but the owner should verify the posting when applying. No employer login, form fill, document upload or submission is used to validate packet readiness.
