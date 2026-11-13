# Local folder management

The owner requested reliable, organized access to each job's tailored documents during manual applications. The Desktop export now uses managed layout 3, with stable per-job assignments:

```
Job Applications/
  index.html
  Job_Tracker.csv
  Jobs/
    01 Robotics/
      Company/
        Role - stable reference/
    02 Computer Vision/
    03 Software Engineering/
    04 Other Roles/              # created when needed
  Archive/
```

Each complete job folder contains two candidate/company-named PDFs, `Job Posting.webloc`, `Job Details.html`, and `Review/` for reviewer/proof JSON. Held/incomplete jobs have details and a posting link but no application PDFs. The readable details page has current role/location/reference, export-time status, owner checks, document links and a main-tracker link. Browser tracker state is authoritative only as a self-report; the details page explicitly labels its status snapshot.

## Stable identities and safe updates

Folder grouping is assigned when a job is first exported. The ownership index persists ID-to-folder mappings, so later status/title/track updates do not scatter files or create another active folder for the same job. Current names appear in the tracker/details. Unlisted jobs' stored folder assignments are retained. The exporter still refuses owner-modified document replacement; obsolete filenames or withdrawn PDFs leave active folders for the existing archive path. Unrelated personal files remain untouched.

The organizer stages and validates the full new export before moving the old root. It preserves the complete old tree, including personal/unknown files, edited PDFs and CSVs, inside `Archive/Previous layout ...`. The tracker root URL and IDs stay fixed, preserving browser-saved status/notes. Existing-layout calls are idempotent. Older-layout normal export refuses with instructions to use the organizer, avoiding a silent mixture of layouts. Recovery preserves the previous tree beside the new root if the final archive move fails and writes its location explicitly. All these operations are local and involve no employer interaction.

The migration uses the same cooperative publication lock as normal export. It is not an OS-level transaction; unexpected process/filesystem failures may leave staged recovery folders. No previous user files are intentionally deleted. Do not edit the ownership index, move active folders manually or remove locks to bypass a refusal. Use the explicit organizer and inspect recovery messages.

## Verification

- Focused exporter tests cover grouping, candidate filenames, escaped job details, native posting shortcut, stable folder identity, document withdrawal and existing review/freshness protections.
- Migration tests cover complete backup of personal edits/unknown notes/CSV, refusal before moving invalid output, idempotence, and browser status/notes surviving at the unchanged tracker URL.
- Actual Desktop checks verify three job-details pages and shortcuts, all four PDF-copy hashes against reviewed inputs, metadata under Review, tracker links, and zero external requests.
- The machine-readable [folder validation](folder-management-validation.json) records final test totals and actual-export results. No iPhone/relay code or résumé/letter contents changed.

See `jobs/scripts/packets/README.md` for CLI/schema details and `personal/owner/packets/README.md` for personal use. Runtime output and archival copies remain local and excluded from Git.
