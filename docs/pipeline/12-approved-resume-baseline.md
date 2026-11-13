> Subsequent PDF testing: [compiler/layout and tailored PDF validation](18-tailoring-pdf-validation.md) supersedes the missing-compiler and standard-layout limitations below. The original source-installation notes remain historical.

# Approved personal resume baseline

The owner explicitly authorized promoting the reviewed three resume variants into the local tailoring source. The reproducible personal setup is documented in the baseline workspace (owner-only, not in this copy), with a hash-pinned approval manifest and installer.

The active engine reads ignored `jobs/cv.md`, `jobs/config/profile.yml`, `jobs/config/cv-facts.json` and `jobs/modes/_profile.md`. The runtime files were absent before installation and are now populated. Only claims selected in the approved current role models are included; raw questionnaire entries and the unused/historical claim bank are not automatically promoted. The source has a master union plus role maps, not three competing sources of truth. Later draft edits fail the approval-hash check until explicitly reviewed and approved.

Runtime configuration stays ignored; the personal-document exception allows the private tracked baseline and installer under `personal/owner/`. Existing different local config is backed up under scratch before replacement. An existing article digest that could override facts stops installation for review. Protected application records are never edited by the installer.

## Count-check correction

The existing source gate did not recognize singular compound counts such as an N-example benchmark. It now extracts hyphenated example/sample/test counts, compares them against source counts and includes them in coverage diagnostics. The change strengthens recognition; no metric exemptions or fact warnings were disabled. Regression tests cover supported restatement, inflated counts and coverage behavior.

The existing lexical limitation remains: an allowed number is not tied to a specific accomplishment/context. Selection rules and review are still required. Passing this gate is not semantic proof or submission authorization.

## Local checks and remaining limits

- Personal-layer onboarding check passes, with optional voice sample/portal overrides absent.
- All three pipeline-format role bases build LaTeX and pass source facts.
- Unsupported percentages and unknown benchmark counts are rejected.
- No actual job was tailored because no posting was supplied; no application was created or submitted.
- No LaTeX compiler is installed on this Mac; final pipeline PDF compilation was not tested. Existing reviewed personal PDFs remain available.
- Companion preflight still reports missing local pairing/configuration. This source installation does not pair the phone or start workers.
- The inherited standard LaTeX template remains distinct from the personal navy PDF layout; no renderer/frontend change was made. Each generated document needs visual inspection and final-PDF validation before checked filing.

Use `python3 personal/owner/install_pipeline.py --install` on another checkout, then the baseline verification command documented in the personal workspace. Read [evaluation/documents](03-evaluation-documents.md) and [staged validation](11-staged-upgrades.md) for the remaining generation and filing flow.
