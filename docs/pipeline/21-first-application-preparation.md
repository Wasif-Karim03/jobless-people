# First real application preparation

A role was manually chosen after comparing current official postings against the approved profile. The chosen case prioritizes robotics and does not introduce a confirmed degree-window conflict. The posting date, application-specific sponsorship and timing still need verification; this is not an automatically queue-qualified discovery result. Personal selection reasoning and application state remain in ignored local storage.

## Completed

- Rechecked the official posting and application entry point using both web access and the actual Chromium/apply stack.
- Revalidated the existing tailored resume PDF against current installed candidate evidence. Generated a cover-letter review PDF using the existing template/renderer after the owner's instruction to prepare and review final PDFs. Both are one page. Source/PDF fact checks, text-retention checks and exact-artifact validation passed.
- Inspected the letter preview and its contact email destination. Owner wording approval remains separate from technical document validation.
- Created a local job record through `jobs/bin/job.mjs`, filed documents with their validation manifests and opened the application through `scripts/apply/form.mjs` in a dedicated browser profile. Store integrity check passed. No raw protected writes were used.
- Prepared known facts and unresolved/conditional answers with provenance in the ignored work folder. These are not claimed to be observed employer questions.
- Exercised actual fill/readback/file-upload/press/record helpers against a network-free synthetic form: **22 assertions passed**, **11 fields verified**, **two actual PDFs loaded**, unknown date/salary remained blank, optional demographics remained untouched, Submit was refused, zero network requests and zero submission events. Recorded state remained `answers`, not `ready`.
- Existing focused `apply-` suite: **224 passed, 0 failed**. No app source change was necessary. This suite and the synthetic fixture do not prove real downstream ATS behavior.

## Live limit and resume point

The employer's application redirects to its own login/create-account screen. Only an empty login email field was observed. No credentials, personal profile values or files were supplied to the employer. A stored stuck ask requests owner sign-in. A dedicated local browser view is available on this Mac at `http://127.0.0.1:9344`; it is not a hosted service. Credentials/session state are not committed.

The ignored local runbook is `jobs/data/work/first-real-application/README.md`. Resume the existing tab after owner sign-in, inspect the real questions, resolve required unknowns, perform real fill/readback/upload checks, then show the completed application before any explicit Send. The live form is **not prepared**, and live document upload is **not tested**. Do not call finish or claim end-to-end success from the synthetic test.

## Other limits

Companion pairing configuration is absent according to presence-only preflight. This run does not establish phone/relay operation, Claude account/model access or employer account health. Direct local document preparation works without those components; the generic preflight's combined readiness value remains false.

Durable candidate-authored review documents stay in the authorized personal workspace. Real answers, runtime job records, browser state and downloaded employer observations stay ignored. No application was submitted, no Send grant issued and no email/message sent. This chapter records a partial live test, not hiring or interview guarantees.

Superseded by [local packets](22-local-packets.md): owner no longer wants account/form/application automation. The dedicated browser was closed and sign-in ask cancelled. Use reviewed local documents and the manual tracker instead; do not resume the account flow above.
