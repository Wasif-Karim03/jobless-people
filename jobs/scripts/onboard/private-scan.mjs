#!/usr/bin/env node
// Lists every line of a repo's tracked files that holds a private term (a name, a place, an employer):
// the check that nothing of the person's own is committed.
//
//   node scripts/onboard/private-scan.mjs [--repo <dir>] [--terms <file>]
//   node scripts/onboard/private-scan.mjs --text [<file>...] [--terms <file>]
//
// --text scans text outside the tracked files instead: the files named, or stdin (a PR's title and body, a
// commit message), printed as `<file or ->:line term`.
// --repo defaults to the repo this script lives in; --terms to data/private-terms.txt under the root
// (JOB_SEARCH_ROOT, or this checkout), never the working directory's. One term per line; # comments and
// blank lines are skipped. Prints `file:line term` per hit; exit 1 on any hit, 2 when the terms file is missing.

import { spawnSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { paths } from '../../lib/root.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function readTerms(file) {
  return readFileSync(file, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
}

// One literal, case-insensitive git grep per term over the tracked files (-I skips binaries).
export function scanTerms({ repo, terms }) {
  const hits = [];
  terms.forEach((term, order) => {
    const r = spawnSync('git', ['-C', repo, '-c', 'core.quotePath=false', 'grep', '-n', '-i', '-F', '-I', '-z', '-e', term], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.status > 1) throw new Error(`git grep failed in ${repo}: ${r.stderr.trim()}`);
    for (const row of r.stdout.split('\n')) {
      if (!row) continue;
      const [file, line] = row.split('\0');
      hits.push({ file, line: Number(line), term, order });
    }
  });
  hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.order - b.order);
  return hits.map(({ file, line, term }) => ({ file, line, term }));
}

// The same check on any text: every line holding a term, case-insensitive and literal.
export function scanText({ text, terms, name = '-' }) {
  const hits = [];
  text.split('\n').forEach((row, i) => {
    const lower = row.toLowerCase();
    for (const term of terms) if (lower.includes(term.toLowerCase())) hits.push({ file: name, line: i + 1, term });
  });
  return hits;
}

function main(argv) {
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
  const repo = resolve(opt('--repo') || REPO);
  const termsFile = resolve(opt('--terms') || paths().privateTerms);
  if (!existsSync(termsFile)) { console.error(`no terms file: ${termsFile}`); process.exit(2); }
  const terms = readTerms(termsFile);
  const named = argv.filter((a, i) => !a.startsWith('--') && !['--repo', '--terms'].includes(argv[i - 1]));
  const hits = !argv.includes('--text') ? scanTerms({ repo, terms })
    : named.length ? named.flatMap(file => scanText({ text: readFileSync(file, 'utf8'), terms, name: file }))
    : scanText({ text: readFileSync(0, 'utf8'), terms });
  for (const h of hits) console.log(`${h.file}:${h.line} ${h.term}`);
  process.exit(hits.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
