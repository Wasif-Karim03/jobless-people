# Local review packets

```
node scripts/packets/export.mjs /path/to/manifest.json --out "/path/to/Job Applications"
```

Uses the current `JOB_SEARCH_ROOT` (or this checkout) and validates every exact PDF/source pair against current candidate evidence and document policy before exporting. The destination must be outside the root's `data/`. Nothing opens an employer form, accesses credentials or changes the application store.

Manifest paths resolve relative to the manifest file. Both documents are required per reviewed row. A `hold` or `needs_review` row may omit both documents; it gets no PDF links, cannot be promoted to reviewed in the tracker, and is explicitly unvalidated. A partially specified pair is refused:

```json
{"packets":[{"id":"stable-job-id","company":"Example","role":"Software Engineer I","track":"Backend","url":"https://example.com/jobs/123","location":"Example City","status":"needs_review","reviewNotes":["Confirm availability"],"resume":{"source":"resume.tex","pdf":"resume.pdf","validation":"resume.validation.json"},"letter":{"source":"letter.html","pdf":"letter.pdf","validation":"letter.validation.json"},"review":{"summary":"Independent review notes; owner checks remain."}}]}
```

Statuses: `reviewed_owner_checks_pending`, `needs_review`, `hold`, `applied_by_owner`. “Applied by me” is a self-reported manual tracking state, never proof of employer submission. Technical document checks do not establish semantic correctness, job eligibility or owner approval; put actual independent review results and unresolved matters into `review`/`reviewNotes`.

Output: `index.html`, `Job_Tracker.csv`, `Packets.json`, and stable per-job folders containing `Resume.pdf`, `Cover_Letter.pdf`, validation records and review notes. Use Finder to drag the two PDFs into the application you complete yourself. Output tracking and actual applications should remain outside Git.

Open `index.html` directly. It has search/status filters, PDF/folder/posting links, status and personal notes, browser-local persistence and tracking JSON import/export. Browser changes cannot silently write back to arbitrary local files: download JSON to back them up and import it in another browser. CSV download includes current statuses/notes; the initial CSV on disk is the export snapshot. No network service is used. Optional browser storage failure is surfaced; downloaded JSON is the portable backup.

Re-export validates inputs first and checks every collision before writing output. Export-owned unchanged files may be replaced; owner-modified or unrelated colliding files are refused. PDFs are copied byte-for-byte. Do not delete `.packet-export.json` to bypass a refusal. Unlisted old folders are not deleted. Writes use staged files and atomic per-file renames, not a whole-directory transaction; a filesystem failure during publication can leave a partial update, so rerun only after inspecting the reported error.


## Reviewed provenance

A `reviewed_owner_checks_pending` row additionally requires an identified review with `verdict` equal to that status, nonempty `reviewer`, empty `blockingContentFindings`, and `artifacts.resume` / `artifacts.letter` objects containing the exact `sourceSha256` and `pdfSha256` values. `review.evidence.cvSha256` and `review.evidence.factsSha256` must match the current root's `cv.md` and `config/cv-facts.json`. A source declaration `posting` must include the same HTTPS `url`, `state: "open"`, `verifiedAt` within seven days and a 64-character lowercase `descriptionSha256` matching `review.postingSha256`. Future timestamps beyond five minutes of clock skew are refused. The exporter makes no live requests and cannot attest who reviewed or fetched the posting; it checks the declared provenance against current bytes and timestamps, not reviewer identity or semantic truth. All packet PDFs must have a validated page count of exactly one.

Tracker updates carry the document revision. It does not let absent/incomplete review become reviewed through a dropdown or imported backup. If documents/review have changed, incompatible saved review status is reset while notes are retained. A self-reported applied status remains historical and is visibly marked when the documents have since changed, avoiding a silent suggestion to apply again. Notes save on each input rather than waiting for blur. Duplicate/unknown import IDs are refused atomically; an import file can be retried after correcting it.

Cooperative exports to the same directory serialize on a sibling lock. An interrupted export may leave a lock; inspect it and confirm no exporter is running before removing it. Destination ownership is rechecked before each file publication. If a current packet becomes incomplete/held, its unchanged export-owned PDFs and validation files are moved out of the active folder into `.previous-packets/` archive storage; owner-modified documents are refused, not silently removed. Entire removed job folders remain untouched. Publication is still per-file rather than an all-directory transaction, and arbitrary external edits can race the final filesystem operation; this is not filesystem isolation.

The browser also rechecks posting age whenever it loads, imports, renders or exports tracking state. Once the seven-day check expires, a reviewed status becomes needs review and the reviewed option is unavailable until a newly verified/reviewed packet is exported. Historical applied-by-owner records remain intact. No online freshness request is made.

Canonical posting URLs are unique within an export: tracking-only URL aliases are rejected even if packet IDs differ, while meaningful job-identifier query parameters remain distinct.

Public-source refresh: `check-sources.mjs targets.json --live --out data/work/packet-run/source-checks.json` performs bounded public GET checks for explicit target IDs. HTML, official Ashby board and official Greenhouse job sources are supported; exact target/source identities must match. A failed, changed, insufficient or ambiguous page remains unknown. Source fingerprints and check times are local metadata, not independent source attestations. The personal shortlist planner consumes this file and an actual independent review to build the export manifest; it does not perform autonomous AI writing or approve missing evidence.

## Finder folder layout

The managed layout groups folders by role area, company and stable job ID:

```
Job Applications/
  index.html
  Job_Tracker.csv
  Jobs/
    01 Robotics/Company/Role - reference/
    02 Computer Vision/Company/Role - reference/
    03 Software Engineering/Company/Role - reference/
```

Each complete job folder contains candidate/company-named résumé and cover-letter PDFs, `Job Posting.webloc`, `Job Details.html`, and a `Review/` subfolder for proof and reviewer records. With no `candidateName` in a generic manifest, filenames default to `Resume.pdf` / `Cover_Letter.pdf`. Job Details labels its status as an export snapshot and links back to the main tracker. `.webloc` is a native macOS website shortcut. Held/incomplete folders contain details but no application PDFs.

Folder assignments are persisted by job ID. Status, title or track updates do not silently move existing folders or lose the user's saved progress; Job Details and the tracker show the current labels. New jobs receive the current role/company grouping. Tracking updates still happen through the tracker; moving a folder by hand does not update browser links.

To migrate an existing export safely:

```
node scripts/packets/organize.mjs /path/to/manifest.json --out "/path/to/Job Applications"
```

The organizer builds and validates the new layout in a sibling staging directory first. It then preserves the entire previous directory under `Archive/Previous layout ...`, including unknown files, edited documents and the old CSV. The root tracker URL and job IDs stay unchanged. An invalid new packet does not move the old output. A second call on the current layout performs a normal safe export rather than making another archive. If archiving cannot complete after the swap, the previous directory is preserved beside the new one with `MIGRATION_RECOVERY.txt` identifying it. Cooperative locks apply; this is not OS isolation against arbitrary file changes.

A previous layout is deliberately preserved, not merged as an implicit approval of personally edited PDFs. Compare edited archive files before adopting them as new reviewed inputs. Current supported layout version is recorded in `.packet-export.json`; do not edit that ownership/folder map to force an overwrite. Normal exports continue to protect owner changes and archive withdrawn application PDFs.
