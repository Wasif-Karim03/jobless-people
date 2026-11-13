# Aboudjem/humanizer-skill

[Repository](https://github.com/Aboudjem/humanizer-skill) · researched 2026-11-09 · selected implementation-path review

Role: Prompt plus local metrics/fact-token CLI.

## Inputs, flow and technique

facts.js extracts hard tokens such as numbers, dates, percentages, URLs, versions and acronyms, then reports original tokens lost in the rewrite. Metrics/scanning add lexical/readability indicators alongside skill instructions.

## Limits and trust boundaries

The helper explicitly permits added details. Our four synthetic offline cases reject a dropped 20 but accept invented 90%, supported->led and negation removal. Lexical diversity/readability are not calibrated AI probabilities or semantic truth checks.

## Fit and unresolved validation

Use as a cautionary narrow-contract example. A real fact gate needs bidirectional and semantic checks against approved candidate evidence. Saved probe and result JSON document exactly what ran; no model requests were made.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [cli/lib/facts.js](https://github.com/Aboudjem/humanizer-skill/blob/a58df065367550b6ce40ff3f648335018d8e0589/cli/lib/facts.js) — blob `1079d5505d2997355b65fe0676248f9b64115583`.
- [cli/lib/metrics.js](https://github.com/Aboudjem/humanizer-skill/blob/a58df065367550b6ce40ff3f648335018d8e0589/cli/lib/metrics.js) — blob `031cbc83b6e70aed183e04a00b43d90cf2be473f`.
- [cli/lib/scan.js](https://github.com/Aboudjem/humanizer-skill/blob/a58df065367550b6ce40ff3f648335018d8e0589/cli/lib/scan.js) — blob `f970b4e409c14e5cef3779171679c32f328dd626`.
- [skills/humanizer/SKILL.md](https://github.com/Aboudjem/humanizer-skill/blob/a58df065367550b6ce40ff3f648335018d8e0589/skills/humanizer/SKILL.md) — blob `574e4cd95e0d35fca569d5eed207e8a087ab7995`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
