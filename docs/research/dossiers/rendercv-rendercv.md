# rendercv/rendercv

[Repository](https://github.com/rendercv/rendercv) · researched 2026-11-09 · selected implementation-path review

Role: Typed CV model to Typst/PDF.

## Inputs, flow and technique

Typed CV models feed templates and a current Typst rendering path. PDF/PNG modules invoke Typst and font support; other output formats are available in project documentation. The empty renderer __init__.py is part of the fetched source inventory, not missing evidence.

## Limits and trust boundaries

This is a document schema/rendering candidate, not candidate-fact generation. Current implementation is Typst, so old LaTeX assumptions are incorrect. Fonts, schema migration, environment and actual extracted PDF text remain integration concerns.

## Fit and unresolved validation

Prototype behind a renderer interface while retaining current artifact/review contracts. Test long entries, Unicode, page breaks, links, reproducible output and PDF text extraction before choosing a replacement for the existing renderer.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [src/rendercv/renderer/__init__.py](https://github.com/rendercv/rendercv/blob/1d4b87bc427e4cf61c0ef49623c971b0e2224708/src/rendercv/renderer/__init__.py) — blob `e69de29bb2d1d6434b8b29ae775ad8c2e48c5391`.
- [src/rendercv/renderer/pdf_png.py](https://github.com/rendercv/rendercv/blob/1d4b87bc427e4cf61c0ef49623c971b0e2224708/src/rendercv/renderer/pdf_png.py) — blob `f736dcdeb00ae94ea2b9f61f69225d2168f955cf`.
- [src/rendercv/renderer/typst.py](https://github.com/rendercv/rendercv/blob/1d4b87bc427e4cf61c0ef49623c971b0e2224708/src/rendercv/renderer/typst.py) — blob `49d67768dab80fdd56242021be2a0db0df91fc0d`.
- [src/rendercv/schema/models/cv/cv.py](https://github.com/rendercv/rendercv/blob/1d4b87bc427e4cf61c0ef49623c971b0e2224708/src/rendercv/schema/models/cv/cv.py) — blob `a2594a55479d5c0fe234b043087ed5020a32e93f`.
- [docs/ats_compatibility.md](https://github.com/rendercv/rendercv/blob/1d4b87bc427e4cf61c0ef49623c971b0e2224708/docs/ats_compatibility.md) — blob `484e60deb5886d6b82cfbeda4b1b7c10e9799595`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
