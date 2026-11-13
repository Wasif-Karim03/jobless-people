# Writing quality without generic AI prose

The useful goal is specific, truthful writing in the applicant's voice. Phrase detectors can identify editing opportunities; they cannot establish authorship or guarantee that text will pass a third-party AI detector. Resume bullets, cover letters, technical documents and marketing copy need different rules.

## Implementation patterns reviewed

| Tool | Mechanism inspected | Best use | Main limit |
|---|---|---|---|
| [vale-ai-tells](https://github.com/tbhb/vale-ai-tells) with [Vale](https://github.com/vale-cli/vale) | YAML rules for contrastive formulas, padding and dash usage; separate experimental metrics notes | Small selected rule set with located, explainable findings | EmDashUsage marks both em and en dashes as errors. En dashes are normal in resume date ranges; do not enable the whole pack blindly |
| [write-good](https://github.com/btford/write-good) | Aggregates lexical/style checkers for wordiness, passive voice, weasels and related patterns; optional e-prime | Lightweight local advisory pass | Context and genre can make suggestions wrong; passive voice is sometimes accurate |
| [avoid-ai-writing](https://github.com/conorbronsdon/avoid-ai-writing) | Context-aware editorial guidance plus a JS gate based on number of findings and selected context/source mode | Reviewable warning budget and targeted editorial checklist | Gate count is not a calibrated authorship probability or a semantic truth score |
| [WRITING.md](https://github.com/Anbeeld/WRITING.md) | Genre/reader guidance; preserve names, dates, claim scope and uncertainty | Prompt/editorial reference | Instruction compliance needs validation; no deterministic enforcement by itself |
| [humanizer](https://github.com/blader/humanizer) | Prompt-based pattern inventory and critique/rewrite workflow | Identify repetitive prose patterns | Package validator validates distribution structure, not factual fidelity or writing quality |
| [humanizer-skill](https://github.com/Aboudjem/humanizer-skill) | Token preservation helper, readability/diversity metrics, scanning and rewrite instructions | Inspectable examples of narrow checks | One-way hard-token preservation misses additions and semantic changes; see probe below |
| [stop-slop](https://github.com/hardikpandya/stop-slop) | Compact editorial instructions against filler, templates and excessive hand-holding | Short checklist, selectively adapted | Blanket rhythm/adverb rules can erase a real applicant's voice or necessary qualifications |
| [plain-prose](https://github.com/dripips/plain-prose) | Local checker with contextual exceptions and English/Russian/German material | Context/exception architecture | Pattern count and multilingual coverage are not independently validated quality estimates |
| [textlint-rule-preset-ai-writing](https://github.com/textlint-ja/textlint-rule-preset-ai-writing) | Five-rule preset including hype and colon-continuation patterns | Architecture reference for composable lint rules | Japanese contexts and expressions; an English resume needs its own examples and exceptions |

Pinned implementation files are listed in [source-index.md](source-index.md). Vale itself, Harper, LanguageTool, alex, proselint and textlint were surveyed at metadata/documentation depth; this is not an engine-level audit of those projects.

## Offline fact-preservation probe

The inspected `diffFacts` helper in Aboudjem/humanizer-skill reports original hard tokens missing from the rewrite. Its deliberately narrow contract permits new details. A four-case synthetic probe produced:

| Change | Probe result | Meaning |
|---|---|---|
| Drop the original number 20 | Rejected | Lost-token check works for this example |
| Add an invented 90% achievement | Accepted | Added claims need a separate check |
| Change supported to led | Accepted | Same tokens can imply different ownership |
| Change did not lead to did lead | Accepted | Negation/meaning can change without losing tracked hard tokens |

Reproduction: `node research/probes/fact-preservation.cjs`; requires the inspected cache path documented in that script. Saved results: [fact-preservation-probe.json](fact-preservation-probe.json). These are four examples against one helper, not a benchmark of all humanizers or proof that upstream promises a full truth checker.

Resume Matcher's reviewed quality/preservation code checks added as well as dropped fact tokens and uses bounded revisions. That is a better reference for our use case, but lexical checks still cannot prove who owned an outcome or whether a responsibility was overstated. Dossier also guards generated units; its source pool can include the job posting, which is appropriate context but cannot establish the applicant's experience. See [materials notes](02-materials.md).

## Recommended editorial pipeline for our documents

1. Start from the approved candidate fact bank and a selected experience/story bank. Tag candidate facts separately from job requirements and general company facts.
2. Generate a short draft tied to those sources. Mark missing facts for review instead of filling plausible details. Record model/prompt version and source IDs with the artifact.
3. Check dates, amounts, units, employers, qualifications and skill claims in both directions. Compare ownership, seniority, scope, certainty and negation explicitly.
4. Run a small local, genre-specific lint pass. Report a phrase, location, reason and possible edit; allow exceptions with context. Do not ban all dashes, passive constructions or technical terms.
5. Revise within a bounded budget. Re-run factual checks after every rewrite and retain the original/diff. Reject an edit that changes a fact even if its style score improves.
6. Show the final document and evidence to the applicant in the existing review flow. Submission authorization remains a separate boundary.

Voice evidence should come from approved writing samples and the applicant's preferred level of formality, directness and detail. Do not manufacture spelling mistakes, random anecdotes, fake imperfections or personal stories. A concrete example with honest scope usually improves a letter more than replacing a list of supposedly AI-associated words.

## Evaluation set before integration

Use paired examples covering quantified outcomes, no-metric achievements, team versus individual ownership, approximate dates, negation, unfamiliar proper nouns, regulated qualifications, job-posting numbers, technical jargon and legitimate date-range dashes. Include strong human prose that should remain unchanged. Track invented/dropped claims separately from style findings, suggestion acceptance and reviewer time. Do not optimize an opaque combined score.
