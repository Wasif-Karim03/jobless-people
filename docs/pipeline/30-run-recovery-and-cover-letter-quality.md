# Run recovery and cover-letter quality

Owner reported repeated phone searches ending with issues, then requested a
Google Docs-style cover letter and a complete pipeline cross-check. This chapter
supersedes the earlier extractor-only fixes; search connectivity alone was not
proof that document preparation worked.

## Substantiated faults and fixes

- Candidate batches sorted only by date, allowing senior/specialist roles to fill
  the verified batch. Early-career/new-grad/associate titles and direct ATS sources
  now rank ahead of weak leads. This is prioritization, not a title-based hard
  eligibility decision. Fit remains evaluated against the actual description.
- Known-job deduplication also suppressed previously selected packets whose
  documents failed. Explicit selected/failed-preparation states are now recovered,
  freshly fetched and re-evaluated. Jobs deferred by the per-run packet cap remain
  recoverable in a future run. Applied records, genuine holds and closed sources
  are not retried as unfinished writing.
- Repair prompts contained feedback but not the prior draft. They now carry the
  previous draft and cumulative blocking findings; unrelated valid text/claim
  selections should stay fixed. Nonblocking review commentary no longer buries
  the corrections. Three bounded attempts remain inside the existing run budget.
- The renderer supplied a closing while the author sometimes wrote it again.
  Deterministic normalization removes that exact closing from the body before
  HTML/Markdown rendering; the renderer owns the single thank-you/sign-off.
- A deterministic language check rejects recurring unsupported sole-ownership
  and invented negative-experience assertions. Independent substantive fit,
  factual, final-PDF and visual review still applies; this is not AI detection.
- The runner incorrectly read `facts.findings`, which is not the validator's
  contract. It was sending an unhelpful pages/errors-only failure back to the
  writer. Exact invented/unsupported/forbidden claims, PDF errors and page errors
  now reach repairs. Each failed validation and independent review is retained
  by attempt. No fact exemption, invented skill or review bypass was added.
- A completed source scan was lost on pause/resume. Found rows now have a durable
  checkpoint. The verification run's completed scan was reconciled only while
  paused, bound to its observed-at/hash, and resumed with its budget intact.
- A reviewer qualification hold is a real hold, not an endless writing failure.
  It persists across resume and does not re-enter automatic preparation. Actual
  document failures remain distinct from ordinary fit holds and source warnings.

## Run status meaning

`completed_with_warnings` is terminal and forward-compatible with the installed
phone. It means finished work with explicit incomplete source checks; it does not
mean documents passed if none exist. Result counters distinguish verified,
selected, held/skipped, prepared, source warnings and document failures. Zero
verified sources or unrepaired document failures remain issues. A run with no
suitable roles says so; it is not represented as a new ready packet. Failed
historical runs are not rewritten to successful ones after later repairs.

The visible Jobs list still requires fresh independently reviewed PDF pairs.
The old exported HTML is explicitly labeled an offline archive and links to the
synced live workspace, so its local status storage cannot be mistaken for the
phone/web dashboard.

## Cover-letter presentation

The template now uses a conventional business-letter layout: Arial11, one-inch
Letter-page margins, left-aligned name/contact header, date, actual company/hiring
team, a short Re: line, four substantive paragraphs and a single Sincerely/name
sign-off. Default ink is neutral charcoal; existing theme-variable overrides are
still supported. No address, recipient name, skill, achievement or metric is
invented. Resume templates/design are unchanged.

Existing independently reviewed documents remain version-bound. Newly generated
letters use the new layout. A local WHOOP style-only preview was rendered from
its existing reviewed text without changing the original packet; newly prepared
Notion/Jamf letters were generated, validated and independently reviewed under
the new template. No claim of undetectable AI authorship or guaranteed interviews
is made.

## Real verification and cross-check

- Normal verification run `b266b10e-7465-4a72-b459-350ab278d944`:15verified roles,
  three selected, two independently reviewed packets, one document failure and
  five incomplete posting checks. Reported model cost about1.61USD. This history
  remains accurate.
- Targeted repair `7a726f63-7b96-419b-aa8a-738f36ada211`:reused the completed source
  scan with provenance, freshly checked the remaining Jamf posting, evaluated fit,
  wrote/rendered/validated both documents and received an independent final-image
  pass. Final result:one prepared pair, zero document failures, zero source
  warnings, completed. Reported model cost about0.67USD.
- Three new finalized pairs:Notion Web Infrastructure, Jamf Associate Software
  Engineer and Jamf Associate Software Engineer(Full Stack). Ten ready packets
  total;20current source/PDF validation manifests and20exported PDF hashes verified.
  No selected preparation remained pending at this cross-check.
- Full Jobs suite:2,376passed/0failed. Mac companion:126passed/0failed. iPhone:
  33passed/0failed. Relay:15passed/0failed. Independent live reviews were real model
  workers; unit fixtures were isolated and did not change owner tracking.

Unavailable/blocked public sources and actual qualification gaps still occur.
They must remain visible as warnings/holds, not be fabricated away. No employer
application was submitted. Repeated future generations remain nondeterministic;
a failed final check still withholds that packet instead of calling it ready.

## Existing cover-letter layout refresh

After the owner requested cover letters only, nine older finalized letters were re-rendered with the current template and two already-current PDFs retained. Existing four body paragraphs were compared exactly; résumé hashes and owner tracking remained unchanged. All eleven letters passed current source/PDF facts, text-retention, one-page and geometry/link checks. Nonbreaking spans around compound words prevent PDF line wrapping from creating a spurious unsupported-tool finding; no fact-gate exemption was added. A separate bounded reviewer inspected all nine changed final images and passed them with no blocking findings before new hash-bound letter revisions were imported. Prior résumé/content/fit review provenance remains explicit rather than being represented as a new résumé review.

The updated PDFs are in the existing Desktop job folders, the canonical phone/web workspace and `~/Desktop/Updated Cover Letters/`. Seven previously tracked personal letters have separately saved current-style versions (owner-only, not in this copy); originals remain historical. Raw live-search records and private worker logs remain outside Git. A live local-dashboard download matched the new WHOOP bytes; packet exporter tests24passed. The held Aurora Markdown draft remains research, not a finalized application letter.
