# Evaluation: evidence and consistency — 2026-11-11

Search is saved at commit 9eca334. This next-stage pass traces evaluate-worker → evaluate instructions → Machine Summary → job add → store/phone readers. No real posting was added, forgotten, tailored or submitted.

## Findings and changes

1. **Authorization conflation.** Shared instructions previously classified roles inside authorized_in as not_needed even when future sponsorship was explicitly needed. Relocation could also count as sponsorship evidence. Instructions now separate current permission, future need, employer wording and unresolved timing. A refusal that conflicts with confirmed future need matters inside an authorized country too. Silence remains unstated, not a refusal. This is report-routing guidance, not a legal eligibility decision or a form answer.
2. **Contradictory acceptance.** checkMachineSummary previously checked basic shape/range and accepted Apply alongside hard_stops or no_sponsorship. It now rejects that contradiction before job add takes a number or writes records. Optional hard_stops must be a list of nonempty strings. Skip/Research first reports remain possible. Legacy minimal reports without this optional field remain compatible; existing saved records are not retroactively rewritten.
3. **Weak evidence distinction.** Evaluation now requests exact requirement excerpts, required/preferred/ambiguous classification, approved source evidence, and met/partial/not demonstrated/confirmed unmet status. Alternative degree/experience routes are alternatives; unknown facts are not confirmed failures. Overlapping internships/projects cannot become invented full-time tenure. These are agent instructions, not a semantic code verifier.
4. **Inherited positioning.** Removed the instruction to sell senior and the assumption that every resume has no summary. Added robotics/CV/backend evidence priorities and made interview-odds output optional when unsupported or prohibited by personal policy. Scoring remains a qualitative judgment, not an interview probability or ATS score.

## Verification

`evaluation-consistency.test.mjs` covers contradictory decisions, malformed/absent blocker lists, valid research/skip reports, absent interview odds, and the actual job command refusing a contradiction without creating data. Final full Jobs regression suite: **2,176 passed, 0 failed** (including the three new tests). Inventory/link checks pass with 349 indexed source files and no stale fingerprints. Private scan reports authorized personal/existing shared-term matches; no runtime profile or application data is included.

Follow-up: the [real-posting benchmark](16-real-posting-benchmark.md) now exercises a text-only evaluation adapter on 19 captured postings and records additional fixes. It does not establish full-worker or human-validated accuracy.

## Remaining limits

- No calibrated matching model or human-labeled fit benchmark exists. Requirement extraction, evidence attribution, degree alternatives and sponsorship interpretation still depend on the agent and owner review.
- Validator checks internal consistency, not whether blockers are true or whether omitted requirements were noticed. A report can still be wrong while structurally valid.
- No live evaluation worker/model, companion or physical-phone flow was launched in this pass. Fake reports establish deterministic behavior only.
- Undated listings still skip normal evaluation absent explicit owner direction. The ten undated Skydio discovery leads are not automatically promoted.
- A material unresolved requirement should produce Research first; a high score cannot erase a confirmed blocker. Existing user review is retained, and no automatic application is authorized.
- Before trusting ranking quality, build reviewed examples across all three role families with required/preferred distinctions, OR degree routes, contradictory location language, temporary authorization/future sponsorship, and missing evidence. Measure decisions and evidence fidelity separately from score agreement.

Source files: jobs/modes/evaluate.md, jobs/modes/evaluate-worker.md, jobs/lib/view/machine-summary.mjs and jobs/bin/job.mjs. Approved personal policy remains hash-pinned; this pass changes no resume facts or baseline approval.
