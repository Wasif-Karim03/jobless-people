// tests/cv-latex-track-tags.test.mjs — a bullet's authoring tag must not reach
// the rendered CV.
//
// cv.md marks each bullet with the target track it belongs to (`[data] Built
// the canonical sales dataset…`), so the tailoring step can SELECT bullets by
// track. The tag is scaffolding for that selection, never part of the sentence:
// copied verbatim into the .tex it opens the bullet with "[data]", which reads
// as a formatting bug to a recruiter and as noise to an ATS keyword extractor.
// And nothing else would catch it — the builder exits 0, the fact gate sees a
// bracket rather than a claim, and the PDF looks fine until someone reads it.
//
// The strip is deliberately narrow, because a CV bullet legitimately contains
// brackets. Only a tag from the CLOSED set below, only at the very start of the
// bullet, only when followed by whitespace. An unknown tag, a bracket in the
// middle of a sentence, and a bracket with no space after it are all ordinary
// text and must survive byte-for-byte — a strip that guessed would silently
// delete a citation marker or a "[sic]".
//
// End-to-end through the real builder and the shipped template, because
// build-cv-latex.mjs exports nothing.
import { pass, fail, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

console.log('\nbuild-cv-latex — leading track tags are stripped from bullets');

const PAYLOAD = {
  name: 'Track Tags',
  contact_line: 'City, State',
  email: { url: 'tags@example.com', display: 'tags@example.com' },
  linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
  github: { url: 'https://github.com/test', display: 'github.com/test' },
  education: [{
    institution: 'Uni',
    location: 'City',
    degree: 'BSc',
    dates: '2024',
    // Coursework renders inside a \resumeItem, so it is a bullet by shape even
    // though the payload key is not `bullets` — same rule the bold gate uses.
    coursework: ['[people] Organizational Behavior'],
  }],
  experience: [{
    role: 'Engineer',
    company: 'Corp',
    location: 'Remote',
    dates: '2024',
    bullets: [
      '[data] Built the canonical sales dataset behind demand forecasting',
      '[ops] Ran the deploy pipeline',
      '[web] Own the storefront end to end',
      '[core] Designed the production-planning system',
      // Added to cv.md after the first five: the closed set has to grow with
      // the file it serves, or the newest track is the one that ships visibly.
      '[frontend] Rebuilt the storefront checkout flow',
      '[swe] Shipped the ingestion service',
      '[ref] Reference implementation of the scoring rubric',
      // Not in the closed set: ordinary text, must survive.
      '[misc] Did a thing nobody categorized',
      // Not at the start: ordinary text, must survive.
      'Reported the result [sic] as measured',
      // No space after the tag: not the tag shape, must survive.
      '[data]Built something without a space',
      // A second tag after the first is text, not a second tag to strip.
      '[data] [ops] Two tags, only the first is scaffolding',
    ],
  }],
  projects: [{
    name: 'Archive',
    context: 'Python',
    dates: '2025',
    bullets: ['[core] Built a production archive of a university newspaper'],
  }],
  skills: [{ category: 'Languages', items: 'Python' }],
};

const dir = mkdtempSync(join(tmpdir(), 'cv-latex-tags-'));
try {
  const input = join(dir, 'tags.json');
  const output = join(dir, 'tags.tex');
  writeFileSync(input, JSON.stringify(PAYLOAD));

  if (run(NODE, [join(ROOT, 'scripts/cv/build-cv-latex.mjs'), input, output]) === null) {
    const f = lastRunFailure();
    fail(`build-cv-latex.mjs crashed (exit ${f?.status}) - ${(f?.stderr || '').trim().split('\n').pop()}`);
  } else if (!existsSync(output)) {
    fail('scripts/cv/build-cv-latex.mjs exited 0 but wrote no output file');
  } else {
    const tex = readFileSync(output, 'utf-8');

    // Every tag in the closed set, each on its own bullet: the strip must not
    // be a special case for whichever one the author happened to test with.
    const STRIPPED = [
      ['[data]', '\\resumeItem{Built the canonical sales dataset'],
      ['[ops]', '\\resumeItem{Ran the deploy pipeline}'],
      ['[web]', '\\resumeItem{Own the storefront end to end}'],
      ['[core] (experience)', '\\resumeItem{Designed the production-planning system}'],
      ['[core] (project bullet)', '\\resumeItem{Built a production archive of a university newspaper}'],
      ['[frontend]', '\\resumeItem{Rebuilt the storefront checkout flow}'],
      ['[swe]', '\\resumeItem{Shipped the ingestion service}'],
      ['[ref]', '\\resumeItem{Reference implementation of the scoring rubric}'],
      ['[people] (coursework)', '\\textbf{Coursework:} Organizational Behavior'],
    ];
    for (const [tag, needle] of STRIPPED) {
      tex.includes(needle)
        ? pass(`${tag} is stripped from the rendered bullet`)
        : fail(`${tag} was not stripped — expected ${JSON.stringify(needle)} in the .tex`);
    }

    // The brackets themselves are escaped-free in LaTeX (`[` and `]` are not
    // special), so a surviving tag shows up literally. Assert on that shape.
    const SURVIVES = [
      ['an unknown tag is ordinary text', '{[misc] Did a thing nobody categorized}'],
      ['a mid-sentence bracket is ordinary text', 'Reported the result [sic] as measured'],
      ['a tag with no trailing space is ordinary text', '{[data]Built something without a space}'],
      ['only the leading tag goes; a second one is text', '{[ops] Two tags, only the first is scaffolding}'],
    ];
    for (const [what, needle] of SURVIVES) {
      tex.includes(needle)
        ? pass(what)
        : fail(`${what} — expected to find ${JSON.stringify(needle)} in the .tex`);
    }

    // Sweep: which rendered bullets still OPEN with a recognized tag? Exactly
    // one may — the two-tag fixture, whose second tag is text by construction.
    // Stated as the full expected set rather than "none", because "none" would
    // be satisfied by a strip that ran repeatedly, which is the opposite bug.
    const openingTags = [...tex.matchAll(/\\resumeItem\{([^}]*)\}/g)]
      .map((m) => m[1])
      .filter((body) => /^\[(?:core|data|web|ops|people|frontend|swe|ref)\]\s/.test(body));
    const expected = ['[ops] Two tags, only the first is scaffolding'];
    JSON.stringify(openingTags) === JSON.stringify(expected)
      ? pass('exactly the expected bullet still opens with a tag (the strip runs once, not repeatedly)')
      : fail(`bullets opening with a recognized track tag: ${JSON.stringify(openingTags)} — expected ${JSON.stringify(expected)}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
