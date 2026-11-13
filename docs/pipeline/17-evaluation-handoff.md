# Evaluation report handoff — 2026-11-11

Follow-up to the [19-posting benchmark](16-real-posting-benchmark.md). This pass strengthens deterministic boundaries rather than continuing to tune subjective match scores. No owner applications, résumé facts or original phone layout were changed.

## Additional defects and repairs

| Observed defect | Changed behavior | Verification |
|---|---|---|
| `job file N report` copied arbitrary Markdown without the add-path validator and left job.json score/decision unchanged. | Validate one captured set of report bytes, bind company/role to the existing job, synchronize score/decision under the store lock. Invalid or dry-run replacements preserve both files. | Actual command tests cover valid replacement, mismatched identities, invalid summaries, blocked Apply and dry-run byte preservation. |
| `job add` accepted a report naming a different company/role from its flags. | Compare identities before taking a number or writing report/job files. Case, Unicode compatibility and whitespace normalize; employer suffixes and distinct role wording do not silently collapse. | Wrong company/role refused; normalized equivalent accepted with number 1. |
| Prefix folding treated conditional prose like “Apply after checking sponsorship” as Apply. Multiple Machine Summary blocks could conceal conflicting interpretations. | Strict decision values for new writes, exactly one summary, supplied numeric Score header agrees. Historical display remains lenient. | Conditional/prototype-like values, duplicate blocks and score disagreement rejected. |
| Missing-evidence handling was prompt-only. `forget --why scored-low` accepted any reason without an evaluation. | Scored-low now requires a matching Skip decision report and explicit empty unresolved_requirements. Research-first, absent declarations and decision-governing open requirements cannot become scored-low memory through this CLI path. | Actual CLI refusals leave memory empty; settled Skip writes one memory record in a temporary root. |
| Required open questions had no separate machine declaration. | Add optional backward-compatible unresolved_requirements; new mode reports populate it. Apply with a nonempty list is refused. Existing soft-gap fields expose those questions without a new phone design. | Add/replacement guards, list-shape tests, reader check, and four live model diagnostics. |

A scored-low rejection uses a short scratch decision.md; it does not require the full E/F/interview/letter report. Existing stale, closed and discarded reasons retain their contract. Existing memory lines and saved reports are not retroactively rewritten. Updated command/hunt/evaluate docs describe the new required report argument.

## Live-model and command checks

Four original real-posting cases were rerun using the existing text-only adapter and supplied approved evidence: WHOOP Backend Growth (B2), Aurora Perception (C2), Zipline senior/staff perception (C4), Intrinsic Singapore perception (C6). All four agreed with the sealed acceptable recommendation sets and passed the report contract. B2/C2 declared open evidence; C4/C6 declared settled scope conflicts with no questions needed to decide Skip. This is a selected four-case regression, not another full benchmark or calibrated accuracy result.

The actual diagnostics were adapted into Machine Summary reports and replayed through job add/file/forget in disposable stores. Research decisions were stored consistently; their open questions reached existing gap-reader fields; scored-low rejection and mutated Apply replacements were refused without report/metadata changes. Confirmed-scope Skip reports could enter isolated rejection memory. Raw employer/model text stays outside Git. See handoff results (owner-only, not in this copy) and validation (owner-only, not in this copy).

Final full Jobs suite: **2,184 passed, 0 failed**. The focused evaluation suites pass nine tests, including six new isolated command-boundary cases. One existing test assumed its deliberate outside-store write could never also make the change stamp stale; under full-suite load that timing assumption failed. Its assertion now checks the intended unknown-file warning and retained bytes without excluding the legitimate additional stale-stamp warning. No production stamp logic was weakened.

## Limits and further useful work

- These checks validate declared identity, decisions and evidence state, not the truth or completeness of the agent's reasoning. Omitted/misclassified requirements can still pass. Low-level store helpers or other memory reasons are not comprehensive semantic enforcement.
- Ordinary add/replacement retains compatibility with old reports lacking unresolved_requirements. New evaluation instructions require the field; only scored-low explicitly requires its presence in code.
- The scored-low report is checked at invocation; its complete reasoning is not retained as a new permanent audit artifact by memory.jsonl. No new employer-text cache was committed.
- Report and metadata writes share a lock but are not a crash-atomic multi-file transaction. A sudden process/filesystem failure between writes remains a recovery question.
- Questions appear through existing gap fields for stored jobs; this does not guarantee every below-threshold/backlog question is surfaced on the phone. A dedicated owner-question review flow remains separate work.
- The prior C1 degree-evidence judgment disagreement, independent human/held-out validation and complete autonomous-worker/company-research testing remain open. No new hiring-outcome claim follows from passing code tests.
- No physical-phone session, résumé PDF compilation or submission was exercised in this pass.

## Reproduce

```sh
node jobs/tests/run.mjs --only evaluation
node jobs/tests/run.mjs
# Given the four-case raw model run under OS temp:
node personal/owner/evaluation/verify-handoff.mjs /path/to/model-run
```

The replay writes only disposable temporary stores, then removes them. Do not point testing at owner runtime stores.
