#!/usr/bin/env node

// build-cv-latex.mjs — turn a resume's JSON payload into a .tex file from templates/cv-template.tex.
//   node scripts/cv/build-cv-latex.mjs <input.json> <output.tex> [--template=<name>]
// Escapes the text for LaTeX; scripts/cv/generate-latex.mjs compiles the result to PDF.

import { readFile, writeFile, stat } from 'fs/promises';
import { existsSync } from 'fs';
import { resolve, dirname, basename, join } from 'path';
import { fileURLToPath } from 'url';
import { tmpdir } from 'os';
import { escapeLatex, sanitizeUrl } from '../../lib/cv/latex-escape.mjs';
import { resolveTemplate } from '../../lib/cv/cv-templates.mjs';
import { stripEmptySections } from '../../lib/cv/cv-sections-core.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { TRACK_TAG_RE } from '../../lib/cv/track-tags.mjs';

const __dirname = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const TEMPLATE_PATH = resolve(__dirname, 'templates', 'cv-template.tex');
const PLACEHOLDER_RE = /\{\{[A-Z_]+\}\}/g;

// Markdown bold inside bullets — the LaTeX half of #1728, which taught the HTML
// path to render `**text**` as <strong> (normalizeTextForATS in generate-pdf.mjs).
// escapeLatex() leaves `*` alone because it is not a LaTeX special character, so
// the markers reached the .tex verbatim and printed as literal asterisks (#3351).
//
// Order is the safety property, and it mirrors the HTML twin: escapeLatex() runs
// FIRST, so every backslash and brace in the payload is already neutralized
// (`\` becomes \textbackslash{}, braces become \{ \}). Nothing the candidate wrote
// can survive as a real control sequence — this pass only reinterprets the `**`
// markers, which escaping deliberately left untouched. Same regex as the HTML
// path so the two twins agree on what counts as bold.
//
// The gate covers every field this builder emits inside a \resumeItem: experience
// bullets, project bullets, and the education coursework line. Coursework does not
// carry the payload key `bullets`, but it renders as a bullet, and a bullet whose
// emphasis silently prints as `**` is the bug being fixed — the shape of the
// output decides what goes through the gate, not the name of the payload field.
const MARKDOWN_BOLD_RE = /\*\*([^*]+?)\*\*/g;

// Track tags mark which CV bullets belong to which target track in cv.md
// (`[data] Built the weekly orders report…`). They are an authoring aid for
// selecting bullets, never part of the sentence — a rendered CV that opens a
// bullet with "[data]" reads as a formatting bug to a recruiter and as noise to
// an ATS keyword extractor. Only a tag at the START of the bullet is removed,
// and only from the closed set (lib/cv/track-tags.mjs): a mid-sentence bracket ("[sic]", "[1]")
// and an unknown tag are ordinary text and are left exactly as written.
//
// The set is closed on purpose, and it is the ONLY thing standing between a new
// tag in cv.md and a CV that ships "[frontend]" to a recruiter — nothing else on
// the path notices (the builder exits 0, the fact gate sees a bracket rather
// than a claim, and the PDF looks fine until someone reads it). So a track
// added to cv.md must be added to TRACK_TAGS in the same change, and
// scripts/onboard/check.mjs names any tag outside the set; `frontend`, `swe`
// and `ref` were the three that had accumulated by 2026-09-06.

/**
 * Drop a leading track tag from a bullet, if present.
 *
 * @param {string} text raw bullet text from the payload
 * @returns {string} the bullet without its leading `[track] ` marker
 */
function stripTrackTag(text) {
  return typeof text === 'string' ? text.replace(TRACK_TAG_RE, '') : text;
}

// ── ASCII normalization: the LaTeX twin of normalizeTextForATS ───────────────
//
// generate-pdf.mjs folds em/en dashes, smart quotes, ellipses, zero-width
// characters, nbsp, arrows, middot/bullet glyphs and the two unambiguous
// currency symbols to ASCII before rendering, because ATS text extractors
// mangle or drop them. The LaTeX path had no equivalent, so the SAME payload
// shipped an ATS-safe hyphen through generate-pdf.mjs and a raw U+2014 through
// this builder — and pdfLaTeX's OT1 encoding then rendered several of them as
// the wrong glyph or dropped them outright.
//
// Two deliberate differences from the HTML twin:
//
//   1. No `**…**` -> bold conversion here. That is a rendering decision, not a
//      character fold, and it already has its own gate (escapeLatexBullet)
//      which must run AFTER escaping. Folding it in here would bold every
//      field, widening a gate that modes/latex.md documents as bullet-scoped.
//   2. U+2192 never reaches escapeLatex() any more. That escaper maps it to
//      `$\rightarrow$`, a math-mode arrow; ATS extractors routinely drop it, so
//      the spelled-out " to " the HTML path emits is the safer output. The
//      escaper keeps its mapping for callers that do not normalize first.
//
// Non-strings pass through untouched: #2641 made numeric scalars (`dates: 2024`)
// reach escapeLatex() intact, and a String() here would be harmless today but
// would silently take over that coercion.
function normalizeAscii(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\u2014/g, '-')                        // em dash
    .replace(/\u2013/g, '-')                        // en dash
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')    // smart double quotes
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")   // smart single quotes
    .replace(/\u2026/g, '...')                      // ellipsis
    .replace(/[\u200B\u200C\u200D\u2060\uFEFF]/g, '') // zero-width
    .replace(/\u00A0/g, ' ')                        // nbsp
    .replace(/\s*\u2192\s*/g, ' to ')               // right arrow
    .replace(/\s*\u2190\s*/g, ' from ')             // left arrow
    .replace(/\s*[\u2191\u2193]\s*/g, ' ')          // vertical arrows
    .replace(/\s*\u00B7\s*/g, ' | ')                // middot
    .replace(/\s*\u2022\s*/g, ' | ')                // bullet glyph
    .replace(/\u20AC/g, 'EUR ')                     // euro
    .replace(/\u00A3/g, 'GBP ');                    // pound
}

// The header's item separator. The template uses the same bytes between its own
// items; the builder needs it here because two header values are assembled
// rather than substituted — `contact_line` carries its own internal bars, and
// the optional portfolio link has to bring its trailing separator with it so an
// absent link leaves no dangling `$|$` behind. Thin spaces (`\,`) rather than
// interword ones: see the comment block in templates/cv-template.tex.
const HEADER_SEP = '\\,$|$\\,';

// A plain ` | ` inside `contact_line`, which the payload supplies as plain text
// ("Boulder, CO | (555) 010-0100"). escapeLatex() turns a bare `|` into
// \textbar{}, an ordinary text glyph, so the bars the CANDIDATE wrote rendered
// visibly narrower and lighter than the ones the TEMPLATE draws between the
// links — one header line, two kinds of bar. Splitting on the separator and
// rejoining with HEADER_SEP makes every bar on the line the same object.
//
// Spaces on both sides are required: a bare `|` with no surrounding space is
// left as \textbar{}, because that is a character the candidate wrote inside a
// word, not a separator.
const CONTACT_SEP_RE = / +\| +/g;

// jakegut (and every resume layout descended from sb2nov) renders a date RANGE
// with an en dash, which in LaTeX source is `--`. A single `-` is a hyphen, and
// at 10pt the difference is visible enough that a reviewer reads it as sloppy
// typesetting. Payloads are authored as plain text ("Jun 2024 - Sep 2024") and
// normalizeAscii() has already folded any real U+2013 to a hyphen by the time
// we get here, so the fold has to happen on the ASCII form.
//
// Scoped to `dates` fields ONLY — never bullets. A hyphen surrounded by spaces
// is a range in a date field and an ordinary dash-as-punctuation everywhere
// else ("we shipped it - twice"), and turning that into an en dash would be
// rewriting the candidate's prose.
//
// Idempotent: ` -- ` has no space between its two hyphens, so an already-folded
// range does not match.
const DATE_RANGE_DASH_RE = / +- +/g;

/**
 * Normalize payload text to ASCII, then escape it for LaTeX.
 *
 * Every payload string this builder emits goes through here. URLs do not: they
 * are validated by sanitizeUrl() and passed to escapeLatex(url, 'url'), which
 * deliberately leaves them byte-identical.
 *
 * @param {string} text raw payload text, not yet escaped
 * @returns {string} ASCII-folded, LaTeX-safe text
 */
function escapeLatexText(text) {
  return escapeLatex(normalizeAscii(text));
}

/**
 * Escape bullet text, then restore markdown bold as \textbf.
 *
 * Use this for every value that ends up inside a \resumeItem; use
 * escapeLatexText directly everywhere else, where `**` is meant to stay literal.
 *
 * @param {string} text raw payload text, not yet escaped
 * @returns {string} LaTeX-safe text with `**…**` spans rendered as \textbf{…}
 */
function escapeLatexBullet(text) {
  // Replacer FUNCTION, not a string: escaped text is full of `\$` and `\&`, and a
  // string replacement would reinterpret `$&` and friends as match references
  // (same trap the render path documents below).
  return escapeLatexText(stripTrackTag(text)).replace(MARKDOWN_BOLD_RE, (_, inner) => `\\textbf{${inner}}`);
}

/**
 * Normalize, en-dash and escape a `dates` field.
 *
 * Non-strings pass straight through to escapeLatex(), which coerces them —
 * #2641's numeric scalars (`dates: 2024`) must keep reaching the .tex.
 *
 * @param {string|number} value raw `dates` value from the payload
 * @returns {string} LaTeX-safe date text with ` - ` rendered as an en dash
 */
function escapeLatexDates(value) {
  const normalized = normalizeAscii(value);
  if (typeof normalized !== 'string') return escapeLatex(normalized);
  return escapeLatex(normalized.replace(DATE_RANGE_DASH_RE, ' -- '));
}

/**
 * Render `contact_line` with its plain-text bars promoted to header separators.
 *
 * Each segment is escaped on its own, so a `|` the candidate wrote INSIDE a
 * segment still becomes \textbar{} — only the separators are reinterpreted.
 *
 * @param {string|number} value raw `contact_line` from the payload
 * @returns {string} LaTeX for the contact line
 */
function buildContactLine(value) {
  const normalized = normalizeAscii(value);
  if (typeof normalized !== 'string') return escapeLatex(normalized);
  return normalized.split(CONTACT_SEP_RE).map((part) => escapeLatex(part)).join(HEADER_SEP);
}

/**
 * Render one optional header link as `\href{url}{\underline{display}}`.
 *
 * Returns '' when there is no usable URL, which is what lets the caller drop the
 * separator too. `display` falls back to the URL, mirroring how the email link
 * falls back to its address.
 *
 * @param {{url?: string, display?: string}|undefined} link
 * @returns {string} the rendered link, or '' when absent
 */
function buildHeaderLink(link) {
  const url = sanitizeUrl(link?.url || '');
  if (!url) return '';
  return `\\href{${escapeLatex(url, 'url')}}{\\underline{${escapeLatexText(link?.display || url)}}}`;
}

/**
 * Render the Education section as \resumeSubheading blocks.
 *
 * An entry's optional `coursework` becomes a single \resumeItem line, which is
 * why it goes through escapeLatexBullet rather than escapeLatexText.
 *
 * Header shape is institution-first: `{institution}{location}` on the bold row,
 * `{degree}{dates}` on the italic row. Experience is the mirror image of this
 * (role-first) — see buildExperience.
 *
 * @param {Array<object>} entries `education[]` from the payload
 * @returns {string} LaTeX for the section body, or '' when there is nothing to render
 */
function buildEducation(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const blocks = [];
  for (const e of entries) {
    if (!e) continue;
    let block = `    \\resumeSubheading\n      {${escapeLatexText(e.institution)}}{${escapeLatexText(e.location)}}\n      {${escapeLatexText(e.degree)}}{${escapeLatexDates(e.dates)}}`;
    if (Array.isArray(e.coursework) && e.coursework.length > 0) {
      const courses = e.coursework.map(c => escapeLatexBullet(c)).join(', ');
      block += `\n        \\resumeItemListStart\n            \\resumeItem{\\textbf{Coursework:} ${courses}}\n        \\resumeItemListEnd`;
    }
    blocks.push(block);
  }
  return blocks.join('\n\n');
}

/**
 * Render one experience entry's extra dated titles as \resumeSubSubheading lines.
 *
 * The case this exists for is one employer with two titles — an internship that
 * converted to a full-time role, most often. Listing the company twice reads as
 * two jobs and inflates the CV; a second dated title under the same employer is
 * the honest shape, and \resumeSubSubheading is the macro the template already
 * carries for it (italic title left, italic dates right, no bold employer row).
 *
 * Rendered BETWEEN the employer row and the entry's bullet list, so the two
 * titles stack under one employer and the bullets follow both — the jakegut
 * convention, and the shape the user asked for on 2026-09-06 after the line
 * rendered after the bullets and read as a heading for the NEXT employer. The
 * macro emits its own `\item`, which belongs to the OUTER
 * \resumeSubHeadingListStart list — still the open list at this point, since
 * \resumeItemListStart has not yet opened the inner bullet itemize.
 *
 * @param {Array<object>} entries `experience[].subroles` from the payload
 * @returns {string} newline-prefixed LaTeX lines, or '' when there are none
 */
function buildSubroles(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const lines = entries
    .filter(Boolean)
    .map(s => `      \\resumeSubSubheading{${escapeLatexText(s.role)}}{${escapeLatexDates(s.dates)}}`);
  return lines.length > 0 ? `\n${lines.join('\n')}` : '';
}

/**
 * Render an entry's `links` (`[{url, display}]`) as underlined links joined by
 * ` $|$ `, the separator the project heading already uses. Links with no usable
 * URL are dropped.
 *
 * @param {Array<object>} links `experience[].links` or `projects[].links`
 * @returns {string} LaTeX for the links, or '' when there are none
 */
function buildLinkList(links) {
  if (!Array.isArray(links)) return '';
  return links.map(buildHeaderLink).filter(Boolean).join(' $|$ ');
}

/**
 * Render the Work Experience section as \resumeSubheading blocks.
 *
 * ROLE-FIRST: `\resumeSubheading{role}{dates}{company}{location}`, so the bold
 * top-left cell is the job title and the italic row beneath it is the employer.
 * The template's macro bolds argument 1 and italicises argument 3, and a
 * recruiter scanning a stack of CVs is looking for the title, not the company —
 * this is the jakegut convention the canonical template adopted on 2026-09-04.
 * Education stays institution-first (buildEducation), which is the same
 * convention read the other way: there the school is the recognisable name.
 *
 * @param {Array<object>} entries `experience[]` from the payload
 * @returns {string} LaTeX for the section body, or '' when there is nothing to render
 */
function buildExperience(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const blocks = [];
  for (const e of entries) {
    if (!e) continue;
    const bullets = Array.isArray(e.bullets) ? e.bullets.map(b => `            \\resumeItem{${escapeLatexBullet(b)}}`).join('\n') : '';
    // Links share the italic employer row, so they cost no vertical space.
    const links = buildLinkList(e.links);
    const company = escapeLatexText(e.company) + (links ? ` $|$ ${links}` : '');
    blocks.push(`    \\resumeSubheading\n      {${escapeLatexText(e.role)}}{${escapeLatexDates(e.dates)}}\n      {${company}}{${escapeLatexText(e.location)}}${buildSubroles(e.subroles)}\n      \\resumeItemListStart\n${bullets}\n      \\resumeItemListEnd`);
  }
  return blocks.join('\n\n');
}

/**
 * Render the Projects section as \resumeProjectHeading blocks.
 *
 * A valid `url` turns the project name into an \href link (#3198); the name
 * itself stays escaped either way.
 *
 * The link is nested INSIDE the \textbf, wrapped in \underline, so a linked
 * project name looks the same as the header links (bold name, underlined, same
 * weight) instead of a bold run that happens to be clickable. With \href on the
 * outside the underline was absent and nothing on the printed page said the
 * name was a link at all. An absent or unsafe `url` renders exactly the plain
 * `\textbf{Name}` it always did - sanitizeUrl() decides, and it returns '' for
 * anything that is not mailto:/http:/https:.
 *
 * @param {Array<object>} entries `projects[]` from the payload
 * @returns {string} LaTeX for the section body, or '' when there is nothing to render
 */
function buildProjects(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const blocks = [];
  for (const e of entries) {
    if (!e) continue;
    const context = e.context ? ` \\emph{$|$ ${escapeLatexText(e.context)}}` : '';
    // The heading row is full, so links get their own italic row above the bullets.
    // When that row exists it carries the links, and the name stays plain bold.
    const links = buildLinkList(e.links);
    const url = links ? '' : sanitizeUrl(e.url);
    const nameFormatted = url
      ? `\\textbf{\\href{${escapeLatex(url, 'url')}}{\\underline{${escapeLatexText(e.name)}}}}`
      : `\\textbf{${escapeLatexText(e.name)}}`;
    const bullets = Array.isArray(e.bullets) ? e.bullets.map(b => `            \\resumeItem{${escapeLatexBullet(b)}}`).join('\n') : '';
    const linksRow = links ? `\n      \\resumeLinks{${links}}` : '';
    blocks.push(`    \\resumeProjectHeading\n      {${nameFormatted}${context}}{${escapeLatexDates(e.dates || '')}}${linksRow}\n      \\resumeItemListStart\n${bullets}\n      \\resumeItemListEnd`);
  }
  return blocks.join('\n\n');
}

// Awards are one line each — no bullet list — so they reuse
// \resumeProjectHeading (bold left column, year right) rather than
// \resumeSubheading, which would leave an empty second row. The issuing body
// follows the title in the same $|$ style buildProjects() uses for context.
function buildAwards(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const blocks = [];
  for (const e of entries) {
    if (!e) continue;
    const org = e.org ? ` \\emph{$|$ ${escapeLatexText(e.org)}}` : '';
    blocks.push(`    \\resumeProjectHeading\n      {\\textbf{${escapeLatexText(e.title)}}${org}}{${escapeLatexText(e.year)}}`);
  }
  return blocks.join('\n\n');
}

function buildSkills(categories) {
  if (!Array.isArray(categories) || categories.length === 0) return '';
  return categories.map(c => {
    if (!c) return '';
    const items = Array.isArray(c.items) ? c.items.join(', ') : (c.items || '');
    return `        \\textbf{${escapeLatexText(c.category)}}{: ${escapeLatexText(items)}} \\\\`;
  }).filter(Boolean).join('\n');
}

/**
 * Build the full `{{PLACEHOLDER}}` -> value map for one payload.
 *
 * ONE definition, shared by the render path and the self-test. They used to
 * carry two copies of this object, so adding a placeholder to the template made
 * `--test` fail with "unresolved placeholders" long after the real path was
 * fixed — or, worse, the other way round.
 *
 * @param {object} payload the parsed CV JSON
 * @returns {Record<string, string>} placeholder name (no braces) -> LaTeX
 */
function buildSubstitutions(payload) {
  const emailUrl = sanitizeUrl(payload.email?.url || '');
  const emailDisplay = payload.email?.display || emailUrl;
  const linkedinUrl = sanitizeUrl(payload.linkedin?.url || '');
  const linkedinDisplay = payload.linkedin?.display || '';
  const githubUrl = sanitizeUrl(payload.github?.url || '');
  const githubDisplay = payload.github?.display || '';

  // The portfolio item carries its own trailing separator, so an absent
  // `portfolio` collapses the whole item AND its bar to nothing. The template
  // cannot express that; see the PORTFOLIO_LINK note in cv-template.tex.
  const portfolioLink = buildHeaderLink(payload.portfolio);

  return {
    NAME: escapeLatexText(payload.name || ''),
    SUMMARY: escapeLatexText(payload.summary || ''),
    CONTACT_LINE: buildContactLine(payload.contact_line || ''),
    EMAIL_URL: emailUrl,
    EMAIL_DISPLAY: escapeLatexText(emailDisplay),
    PORTFOLIO_LINK: portfolioLink ? `${portfolioLink}${HEADER_SEP}` : '',
    LINKEDIN_URL: linkedinUrl,
    LINKEDIN_DISPLAY: escapeLatexText(linkedinDisplay),
    GITHUB_URL: githubUrl,
    GITHUB_DISPLAY: escapeLatexText(githubDisplay),
    EDUCATION: buildEducation(payload.education),
    EXPERIENCE: buildExperience(payload.experience),
    PROJECTS: buildProjects(payload.projects),
    AWARDS: buildAwards(payload.awards),
    SKILLS: buildSkills(payload.skills),
  };
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help')) {
    console.error('Usage:');
    console.error('  node scripts/cv/build-cv-latex.mjs <input.json> <output.tex> [--template=<name>]');
    console.error('  node scripts/cv/build-cv-latex.mjs --test');
    process.exit(1);
  }

  if (args.includes('--test')) {
    await runSelfTest();
    return;
  }

  const positional = args.filter((a) => !a.startsWith('--'));

  const [inputPath, outputPath] = positional;

  if (!inputPath || !outputPath) {
    console.error('Usage: node scripts/cv/build-cv-latex.mjs <input.json> <output.tex> [--template=<name>]');
    process.exit(1);
  }

  const absInput = resolve(inputPath);
  const absOutput = resolve(outputPath);
  const outDir = dirname(absOutput);

  if (!existsSync(absInput)) {
    console.error(`Input file not found: ${absInput}`);
    process.exit(1);
  }

  let payload;
  try {
    const raw = await readFile(absInput, 'utf-8');
    payload = JSON.parse(raw);
  } catch (err) {
    console.error(`Failed to parse input JSON: ${err.message}`);
    process.exit(1);
  }

  // Honor a selected .tex template variant (cv.template default or --template=<name>),
  // falling back to the base cv-template.tex when no variant exists.
  const texName = (process.argv.find((a) => a.startsWith('--template=')) || '').split('=')[1];
  let TEMPLATE_PATH_RESOLVED;
  try {
    TEMPLATE_PATH_RESOLVED = resolveTemplate('cv', texName, { format: 'tex', fallback: true });
  } catch {
    TEMPLATE_PATH_RESOLVED = TEMPLATE_PATH;
  }

  if (!existsSync(TEMPLATE_PATH_RESOLVED)) {
    console.error(`Template not found: ${TEMPLATE_PATH_RESOLVED}`);
    process.exit(1);
  }

  let template = await readFile(TEMPLATE_PATH_RESOLVED, 'utf-8');

  // Drop the optional sections (projects, education) that have no entries, so
  // an absent one leaves no bare header behind. See cv-sections-core.mjs.
  template = stripEmptySections(template, payload, 'tex');

  const substitutions = buildSubstitutions(payload);

  // Replacer FUNCTION, not a string: escapeLatex turns `$` into `\$` but leaves
  // the next character alone, so a bullet containing `$'` survives as the JS
  // replacement pattern meaning "everything after the match" and splices the
  // rest of the template into the document — silently, with a valid-looking
  // exit 0. A replacer function's return value is inserted literally.
  for (const [key, value] of Object.entries(substitutions)) {
    template = template.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), () => value);
  }

  const unresolved = template.match(PLACEHOLDER_RE);
  if (unresolved) {
    console.error(`Unresolved placeholders: ${[...new Set(unresolved)].join(', ')}`);
    process.exit(1);
  }

  if (!existsSync(outDir)) {
    const { mkdirSync } = await import('fs');
    mkdirSync(outDir, { recursive: true });
  }

  await writeFile(absOutput, template, 'utf-8');

  const fileInfo = await stat(absOutput);
  const sizeKB = (fileInfo.size / 1024).toFixed(1);

  const report = {
    file: basename(absOutput),
    path: absOutput,
    sizeKB: parseFloat(sizeKB),
    counts: {
      educationEntries: (payload.education || []).length,
      experienceEntries: (payload.experience || []).length,
      projectEntries: (payload.projects || []).length,
      awardEntries: (payload.awards || []).length,
      skillCategories: (payload.skills || []).length,
      totalBullets: (() => {
        const ex = Array.isArray(payload.experience) ? payload.experience.flatMap(e => Array.isArray(e?.bullets) ? e.bullets : []) : [];
        const pr = Array.isArray(payload.projects) ? payload.projects.flatMap(p => Array.isArray(p?.bullets) ? p.bullets : []) : [];
        return ex.length + pr.length;
      })(),
    },
    valid: true,
  };

  const repeats = repeatedOpeners(payload);
  if (repeats.length) {
    report.repeatedOpeners = repeats;
    for (const r of repeats) console.error(`⚠️  ${r.count} bullets open with "${r.word}" — give each bullet on the page its own first word`);
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

/**
 * First words shared by two or more rendered bullets (user 2026-09-23: three
 * bullets opening with "Built" read as careless). Case-insensitive; the track
 * tag is stripped first, so `[swe] Built` and `[core] Built` count as the same.
 *
 * @param {object} payload render payload
 * @returns {{word: string, count: number}[]}
 */
function repeatedOpeners(payload) {
  const bullets = [...(payload.experience || []), ...(payload.projects || [])]
    .flatMap((e) => (Array.isArray(e?.bullets) ? e.bullets : []));
  const counts = new Map();
  for (const b of bullets) {
    const word = String(stripTrackTag(b) || '').trim().split(/[\s,:;]+/)[0];
    if (!word) continue;
    const key = word.toLowerCase();
    const hit = counts.get(key) || { word, count: 0 };
    hit.count++;
    counts.set(key, hit);
  }
  return [...counts.values()].filter((h) => h.count > 1);
}

async function runSelfTest() {
  const sample = {
    name: 'Test Candidate',
    contact_line: 'City, State | +1 234 567 8900',
    email: { url: 'test@example.com', display: 'test@example.com' },
    portfolio: { url: 'https://example.com', display: 'example.com' },
    linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
    github: { url: 'https://github.com/test', display: 'github.com/test' },
    education: [{
      institution: 'Test University',
      location: 'City, State',
      degree: 'Bachelor of Science in Testing',
      dates: '2020 - 2024',
      coursework: ['Data Structures', 'Algorithms', 'Machine Learning'],
    }],
    experience: [{
      company: 'Test Corp',
      role: 'Test Engineer',
      location: 'Remote',
      dates: 'June 2024 - Present',
      bullets: [
        'Built automated testing pipelines with CI/CD integration',
        'Reduced regression test time by 60% through parallel execution',
      ],
      subroles: [{ role: 'Test Engineering Intern', dates: 'Jun 2023 - Aug 2023' }],
    }],
    projects: [{
      name: 'Test Project',
      url: 'https://github.com/test/project',
      context: 'Python, FastAPI, Docker',
      dates: '2024',
      bullets: [
        'Built a REST API with automated test coverage exceeding 90%',
      ],
    }],
    awards: [
      { title: 'Gold Medal, International Olympiad in Informatics', org: 'IOI', year: '2023' },
      { title: "Dean's List", org: 'Test University', year: '2022' },
    ],
    skills: [
      { category: 'Languages', items: 'Python, JavaScript, TypeScript' },
      { category: 'Frameworks', items: 'FastAPI, React, PyTorch' },
    ],
  };

  const testOutput = join(tmpdir(), 'build-cv-latex-test.tex');
  const raw = JSON.stringify(sample, null, 2);
  const tmpInput = join(tmpdir(), 'build-cv-latex-test-input.json');
  await writeFile(tmpInput, raw, 'utf-8');

  const absInput = resolve(tmpInput);
  const absOutput = resolve(testOutput);

  if (!existsSync(TEMPLATE_PATH)) {
    console.error(`Self-test failed: template not found at ${TEMPLATE_PATH}`);
    process.exit(1);
  }

  let template = await readFile(TEMPLATE_PATH, 'utf-8');

  const substitutions = buildSubstitutions(sample);

  // Replacer function, same reason as the render path above.
  for (const [key, value] of Object.entries(substitutions)) {
    template = template.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), () => value);
  }

  const unresolved = template.match(PLACEHOLDER_RE);
  if (unresolved) {
    console.error(`Self-test failed: unresolved placeholders: ${[...new Set(unresolved)].join(', ')}`);
    process.exit(1);
  }

  const outDir = dirname(absOutput);
  if (!existsSync(outDir)) {
    const { mkdirSync } = await import('fs');
    mkdirSync(outDir, { recursive: true });
  }

  await writeFile(absOutput, template, 'utf-8');

  const fileInfo = await stat(absOutput);
  const sizeKB = (fileInfo.size / 1024).toFixed(1);

  const report = {
    status: 'self-test-passed',
    file: basename(absOutput),
    path: absOutput,
    sizeKB: parseFloat(sizeKB),
    counts: {
      educationEntries: sample.education.length,
      experienceEntries: sample.experience.length,
      projectEntries: sample.projects.length,
      awardEntries: sample.awards.length,
      skillCategories: sample.skills.length,
      totalBullets: (() => {
        const ex = Array.isArray(sample.experience) ? sample.experience.flatMap(e => Array.isArray(e?.bullets) ? e.bullets : []) : [];
        const pr = Array.isArray(sample.projects) ? sample.projects.flatMap(p => Array.isArray(p?.bullets) ? p.bullets : []) : [];
        return ex.length + pr.length;
      })(),
    },
  };

  console.log(JSON.stringify(report, null, 2));

  await import('fs/promises').then(fs =>
    Promise.all([
      fs.rm(tmpInput).catch(() => {}),
      fs.rm(testOutput).catch(() => {}),
    ])
  );

  process.exit(0);
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`build-cv-latex: ${String(err?.message || err).split('\n')[0]}`);
    process.exit(1);
  });
}
