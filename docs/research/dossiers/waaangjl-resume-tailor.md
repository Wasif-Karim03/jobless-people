# Waaangjl/resume-tailor

[Repository](https://github.com/Waaangjl/resume-tailor) · researched 2026-11-09 · selected implementation-path review

Role: Local LaTeX tailoring with story-bank voice.

## Inputs, flow and technique

Python orchestration combines LLM prompts, LaTeX build handling and an example story bank. Prompts aim to preserve dates/employers/titles/metrics while tailoring wording; selected approved stories and writing examples support specificity and voice. Missing information can be bracketed.

## Limits and trust boundaries

Page-fill expansion/compression and keyword alignment can tempt unsupported elaboration. Prompt instructions do not enforce preservation. No identified repository license was found in the surveyed metadata/tree, so this is a conceptual reference rather than assumed reusable code.

## Fit and unresolved validation

Evaluate a story-bank approach independently with explicit candidate fact IDs. Check title synonyms, scope expansion, page-length edits and placeholders surviving export; never optimize a rendered page by inventing achievements.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [tailor.py](https://github.com/Waaangjl/resume-tailor/blob/975f7229e1cbc7c3ea8cee92e1e15a173f3ddf74/tailor.py) — blob `8aabd5f2d2c414d1b71680869ec93ffe000d0492`.
- [prompts.py](https://github.com/Waaangjl/resume-tailor/blob/975f7229e1cbc7c3ea8cee92e1e15a173f3ddf74/prompts.py) — blob `b036c7398fac277e9612fd9e4dc0306a0150954d`.
- [build.py](https://github.com/Waaangjl/resume-tailor/blob/975f7229e1cbc7c3ea8cee92e1e15a173f3ddf74/build.py) — blob `680b0eb0a5951aebe0467f473a725c6cefc43a10`.
- [llm.py](https://github.com/Waaangjl/resume-tailor/blob/975f7229e1cbc7c3ea8cee92e1e15a173f3ddf74/llm.py) — blob `7c168d4edf9a78d6b5222da147fff9594234a36b`.
- [story_bank.example.yaml](https://github.com/Waaangjl/resume-tailor/blob/975f7229e1cbc7c3ea8cee92e1e15a173f3ddf74/story_bank.example.yaml) — blob `c46fee3f1c1729e7c97dd61e45aa1e190b4b302f`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
