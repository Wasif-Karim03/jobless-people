# AienTech/dossier

[Repository](https://github.com/AienTech/dossier) · researched 2026-11-09 · selected implementation-path review

Role: Profile-grounded documents and application tracking.

## Inputs, flow and technique

Tailor-resume and cover-letter tasks generate structured units and apply fact-guard annotations. The guard extracts/normalizes numbers, names, acronyms and qualifications against a source pool, while selected profile-built units bypass generated-text checks. Scoring modules compute structured job-evaluation components.

## Limits and trust boundaries

The source pool includes profile, job posting and derived context. That makes the trust domain crucial: a job requirement or company number does not prove applicant experience. Unit-level flags are useful review evidence but lexical matching cannot prove semantic fidelity. AGPL-labeled project.

## Fit and unresolved validation

Borrow the concept of per-unit provenance and warning placement, with candidate-only factual sources separated from posting context. Test posting-only credentials/numbers, ownership shifts, invented skills and exempted section handling.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [src/lib/ai/fact-guard.ts](https://github.com/AienTech/dossier/blob/6773f4886415b0600ec1f40b5367a816a2a74593/src/lib/ai/fact-guard.ts) — blob `2ebd109da689f9342c04b6d67f90e5ffaabed5a6`.
- [src/lib/ai/tasks/tailor-resume.ts](https://github.com/AienTech/dossier/blob/6773f4886415b0600ec1f40b5367a816a2a74593/src/lib/ai/tasks/tailor-resume.ts) — blob `b29b9e827cf7e98ee8e377d473b9a1334fbf139c`.
- [src/lib/ai/tasks/write-cover-letter.ts](https://github.com/AienTech/dossier/blob/6773f4886415b0600ec1f40b5367a816a2a74593/src/lib/ai/tasks/write-cover-letter.ts) — blob `c57b1582dd9fa038f59ebc39f400dd015c3306ad`.
- [src/lib/scoring/jev.ts](https://github.com/AienTech/dossier/blob/6773f4886415b0600ec1f40b5367a816a2a74593/src/lib/scoring/jev.ts) — blob `5aa2e351c2a6566989d313a848fb23f27b5f0c56`.
- [src/lib/scoring/scorers.ts](https://github.com/AienTech/dossier/blob/6773f4886415b0600ec1f40b5367a816a2a74593/src/lib/scoring/scorers.ts) — blob `ece943ce5b54cbac37f35917e8648996787387fd`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
