// tests/onboard-private-scan.test.mjs — the scan for terms that must never be committed (scripts/onboard/private-scan.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanTerms, scanText } from '../scripts/onboard/private-scan.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'onboard', 'private-scan.mjs');

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'private-scan-'));
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe' });
  git('init', '-q');
  writeFileSync(join(dir, 'a.txt'), 'nothing here\nwritten by ALEX MORENO\n');
  writeFileSync(join(dir, 'b.md'), 'Went to Elmridge once\n');
  writeFileSync(join(dir, 'c.txt'), 'a.b is literal; axb is not\n');
  writeFileSync(join(dir, 'pic.png'), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), Buffer.from('Alex Moreno')]));
  git('add', 'a.txt', 'b.md', 'c.txt', 'pic.png');
  writeFileSync(join(dir, 'untracked.txt'), 'Alex Moreno elmridge\n');
  return dir;
}

test('scanTerms: tracked files only, case-insensitive', () => {
  const hits = scanTerms({ repo: repo(), terms: ['Alex Moreno', 'elmridge'] });
  assert.deepEqual(hits.map(h => [h.file, h.line, h.term]), [['a.txt', 2, 'Alex Moreno'], ['b.md', 1, 'elmridge']]);
});

test('scanTerms: a term with regex characters matches literally', () => {
  const dir = repo();
  assert.deepEqual(scanTerms({ repo: dir, terms: ['a.b'] }).map(h => [h.file, h.line]), [['c.txt', 1]]);
  assert.deepEqual(scanTerms({ repo: dir, terms: ['x.b'] }), []);
});

test('scanTerms: a binary tracked file is skipped', () => {
  const hits = scanTerms({ repo: repo(), terms: ['Alex Moreno'] });
  assert.equal(hits.some(h => h.file === 'pic.png'), false);
});

test('CLI: exit 2 when the terms file is missing', () => {
  const r = spawnSync(process.execPath, [SCRIPT, '--repo', repo(), '--terms', join(tmpdir(), 'nowhere-private-terms.txt')], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no terms file/);
});

test('CLI: prints file:line term per hit and exits 1; comments and blank lines are not terms', () => {
  const dir = repo();
  const terms = join(mkdtempSync(join(tmpdir(), 'terms-')), 'terms.txt');
  writeFileSync(terms, '# their names\n\nelmridge\n');
  const r = spawnSync(process.execPath, [SCRIPT, '--repo', dir, '--terms', terms], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(r.stdout, 'b.md:1 elmridge\n');
  writeFileSync(terms, 'nobody at all\n');
  assert.equal(spawnSync(process.execPath, [SCRIPT, '--repo', dir, '--terms', terms]).status, 0);
});

test('scanText: every line holding a term, case-insensitive and literal', () => {
  const text = 'Fixed the form\nThanks to alex moreno at Elmridge\naxb\n';
  assert.deepEqual(scanText({ text, terms: ['Alex Moreno', 'elmridge', 'a.b'], name: 'pr' }).map(h => [h.file, h.line, h.term]),
    [['pr', 2, 'Alex Moreno'], ['pr', 2, 'elmridge']]);
  assert.deepEqual(scanText({ text: 'nothing', terms: ['elmridge'] }), []);
});

test('CLI --text: reads stdin, or the files named; exit 1 on a hit, 0 on none', () => {
  const dir = mkdtempSync(join(tmpdir(), 'terms-'));
  const terms = join(dir, 'terms.txt');
  writeFileSync(terms, 'elmridge\n');
  const stdin = spawnSync(process.execPath, [SCRIPT, '--text', '--terms', terms], { input: 'title\nAt Elmridge today\n', encoding: 'utf8' });
  assert.equal(stdin.status, 1);
  assert.equal(stdin.stdout, '-:2 elmridge\n');
  const body = join(dir, 'body.md');
  writeFileSync(body, 'one\ntwo\nelmridge\n');
  const file = spawnSync(process.execPath, [SCRIPT, '--terms', terms, '--text', body], { encoding: 'utf8' });
  assert.equal(file.status, 1);
  assert.equal(file.stdout, `${body}:3 elmridge\n`);
  assert.equal(spawnSync(process.execPath, [SCRIPT, '--text', '--terms', terms], { input: 'clean\n' }).status, 0);
});
