import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { validateDocument, verifyDocumentManifest, comparePdfText, extractPdf } from '../lib/cv/document-validation.mjs';
import { job } from '../bin/job.mjs';
import { preflight } from '../scripts/pipeline/preflight.mjs';
import { chromium } from 'playwright';
import { importJobSpy } from '../lib/hunt/jobspy-import.mjs';
import { diagnoseFit } from '../lib/hunt/fit-diagnostics.mjs';
import { legacyApplicationsPolicy, prepared, Q } from './fixtures/jobs-env.mjs';
import { doAct, hashOf } from '../lib/jobs/acts.mjs';
import { readGrant, readJob } from '../lib/jobs/store.mjs';
import { resolveJob } from '../lib/apply/jobs.mjs';
import { validateSendGrant } from '../lib/apply/send-authorization.mjs';

const text = 'Built reporting tools using SQL and saved 20 hours for the team.';
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'validated-doc-'));
  mkdirSync(join(root, 'config'));mkdirSync(join(root, 'modes'));
  writeFileSync(join(root, 'cv.md'), text);
  writeFileSync(join(root, 'config/cv-facts.json'), JSON.stringify({ allow_metrics: [], allow_facts: [], forbidden_phrases: [], warn_phrases: [] }));
  writeFileSync(join(root, 'config/document-policy.json'), '{"requireValidatedPdf":true}');
  const source = join(root, 'letter.html'), pdf = join(root, 'letter.pdf');
  writeFileSync(source, `<p>${text}</p>`);writeFileSync(pdf, '%PDF-synthetic');
  const make = () => validateDocument({ root, kind: 'letter', source, pdf, extract: () => ({ text, engine: 'synthetic-fixture' }) });
  return { root, source, pdf, make, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}
test('round trip blocks missing metrics and rasterized/empty text, reports skipped checks', () => {
  assert.equal(comparePdfText(text, text).ok, true);
  assert.equal(comparePdfText(text, 'Built reporting tools using SQL for the team.').ok, false);
  assert.equal(comparePdfText(text, '').ok, false);
  assert.ok(comparePdfText(text, text).skipped.includes('Hyperlink destinations'));
});
test('manifest binds candidate evidence and same-path source/PDF bytes', () => {
  const f = fixture();try {
    const m = f.make();assert.equal(m.ok, true);assert.equal(verifyDocumentManifest(m, { root: f.root, kind: 'letter' }), true);
    writeFileSync(f.pdf, '%PDF-changed');assert.throws(() => verifyDocumentManifest(m), /pdf changed/);
    writeFileSync(f.pdf, '%PDF-synthetic');writeFileSync(f.source, '<p>changed</p>');assert.throws(() => verifyDocumentManifest(m), /source changed/);
    writeFileSync(f.source, `<p>${text}</p>`);writeFileSync(join(f.root, 'cv.md'), text + ' Changed.');assert.throws(() => verifyDocumentManifest(m), /evidence changed/);
  } finally { f.cleanup(); }
});
test('unpassed, missing-evidence and wrong-kind manifests are rejected', () => {
  const f = fixture();try {
    const m = f.make();assert.throws(() => verifyDocumentManifest({ ...m, ok: false }), /not passed/);
    assert.throws(() => verifyDocumentManifest({ ...m, evidence: [] }), /evidence is missing/);
    assert.throws(() => verifyDocumentManifest(m, { kind: 'resume' }), /kind mismatch/);
    rmSync(join(f.root, 'cv.md'));assert.throws(f.make, /evidence missing/);
  } finally { f.cleanup(); }
});
test('strict PDF filing refuses missing/stale manifest and accepts exact checked artifact', async () => {
  const f = fixture();try {
    const report = join(f.root, 'report.md');writeFileSync(report, '# Report\n\n## Machine Summary\n\n```yaml\ncompany: Co\nrole: Analyst\nscore: 4\nfinal_decision: Consider\n```\n');
    assert.equal((await job(['add','--url','https://example.com/job','--company','Co','--role','Analyst','--report',report], { root: f.root })).code, 0);
    assert.equal((await job(['file','1','letter',f.source], { root: f.root })).code, 0);
    assert.match((await job(['file','1','letter',f.pdf], { root: f.root })).stderr, /requires --validation/);
    const manifest = join(f.root, 'manifest.json');writeFileSync(manifest, JSON.stringify(f.make()));
    assert.equal((await job(['file','1','letter',f.pdf,'--validation',manifest], { root: f.root })).code, 0);
    assert.ok(existsSync(join(f.root, 'data/jobs/1/letter.validation.json')));
    writeFileSync(f.pdf, '%PDF-substituted');
    assert.match((await job(['file','1','letter',f.pdf,'--validation',manifest], { root: f.root })).stderr, /pdf changed/);
    assert.equal(readFileSync(join(f.root, 'data/jobs/1/letter.pdf'), 'utf8'), '%PDF-synthetic');
  } finally { f.cleanup(); }
});
test('preflight reports blocked prerequisites without printing personal contents', () => {
  const f = fixture();try {
    const secret = 'SENSITIVE-CANDIDATE-CONTENT';writeFileSync(join(f.root, 'cv.md'), secret);
    const out = preflight({ root: f.root, companionHome: join(f.root, 'companion'), available: () => false });
    assert.equal(out.readyForLocalPreparation, false);assert.equal(JSON.stringify(out).includes(secret), false);
    assert.equal(out.stages.find(s => s.name === 'live-connectivity').status, 'not-tested');
  } finally { f.cleanup(); }
});
test('synthetic discovery -> fit -> real PDF -> checked filing -> review/Send preflight; no live submission', async () => {
  const f = fixture();let browser;legacyApplicationsPolicy(f.root); // the legacy Send preflight path must opt in explicitly
  try {
    browser = await chromium.launch({ headless: true });const page = await browser.newPage();
    await page.setContent(`<html><body><p>${text}</p></body></html>`);await page.pdf({ path: f.pdf });
    const extraction = extractPdf(f.pdf);assert.ok(extraction.text.includes('20'));
    const result = validateDocument({ root: f.root, source: f.source, pdf: f.pdf, kind: 'letter' });assert.equal(result.ok, true, JSON.stringify(result));
    const discovery = importJobSpy(JSON.stringify([{ company: 'Co', title: 'Analyst', job_url: 'https://example.test/job/1', description: 'SQL reporting' }]), { observedAt: '2026-11-09T12:00:00Z' });
    const candidate = discovery.jobs[0];
    const fit = diagnoseFit({ facts: [{ id: 'cv-reporting', text, approved: true }], requirements: [{ id: 'sql', text: candidate.description, terms: ['SQL'] }] });
    assert.equal(fit.requirements[0].status, 'literal_coverage');
    const report = join(f.root, 'report.md');writeFileSync(report, '# Synthetic evaluation fixture\n\n## Machine Summary\n\n```yaml\ncompany: Co\nrole: Analyst\nscore: 4\nfinal_decision: Consider\n```\n');
    assert.equal((await job(['add', '--url', candidate.url, '--company', candidate.company, '--role', candidate.title, '--report', report], { root: f.root })).code, 0);
    assert.equal((await job(['file', '1', 'letter', f.source], { root: f.root })).code, 0);
    const manifest = join(f.root, 'manifest.json');writeFileSync(manifest, JSON.stringify(result));
    assert.equal((await job(['file', '1', 'letter', f.pdf, '--validation', manifest], { root: f.root })).code, 0);
    assert.equal((await job(['check'], { root: f.root })).code, 0);
    prepared(f.root, 1, [Q.first]);
    assert.equal(doAct('send', { nums: [1], sheet: hashOf(1, f.root) }, { root: f.root, key: '9'.repeat(64) }).ok, true);
    const check = () => validateSendGrant(readGrant(1, f.root), readJob(1, f.root), resolveJob('1', { root: f.root }), { root: f.root });
    assert.equal(check().ok, true, JSON.stringify(check()));
    writeFileSync(join(f.root, 'data/jobs/1/letter.pdf'), '%PDF-replaced-after-review');assert.equal(check().ok, false);
    writeFileSync(f.source, `<p>${text.replace('20', '90')}</p>`);
    const changed = validateDocument({ root: f.root, source: f.source, pdf: f.pdf, kind: 'letter' });assert.equal(changed.ok, false);
  } finally { if (browser) await browser.close();f.cleanup(); }
});

test('PDF-only invented achievements block even when all source terms survive', () => {
  const f = fixture();try {
    const result = validateDocument({ root: f.root, source: f.source, pdf: f.pdf, kind: 'letter', extract: () => ({ text: text + ' I led 50 engineers and saved $900000.', engine: 'synthetic' }) });
    assert.equal(result.pdf.coverage, 1);assert.equal(result.ok, false);assert.equal(result.pdf.facts.verdict, 'block');
  } finally { f.cleanup(); }
});
test('flipping top-level ok cannot turn a failed check manifest into a pass', () => {
  const f = fixture();try {
    const m = f.make();m.pdf.ok = false;m.pdf.errors.push('missing text');m.stages[2].status = 'blocked';m.ok = true;
    assert.throws(() => verifyDocumentManifest(m), /incomplete or blocked/);
  } finally { f.cleanup(); }
});
test('malformed personal YAML errors never include input values', () => {
  const f = fixture();try {
    const secret = 'SENSITIVE-CANDIDATE-CONTENT';writeFileSync(join(f.root, 'config/profile.yml'), `candidate: !${secret} x`);
    const report = preflight({ root: f.root, companionHome: join(f.root, 'companion'), available: () => false });
    assert.equal(JSON.stringify(report).includes(secret), false);assert.equal(report.readyForLocalPreparation, false);
  } finally { f.cleanup(); }
});

test('manifest CLI confines output away from candidate facts/protected store and follows symlinks', async () => {
  const { safeManifestOutput } = await import('../scripts/cv/validate-document.mjs');
  const { symlinkSync } = await import('node:fs');
  const f = fixture();try {
    assert.throws(() => safeManifestOutput(join(f.root, 'cv.md'), f.root), /inside data\/work/);
    assert.throws(() => safeManifestOutput(join(f.root, 'data/jobs/1/job.json'), f.root), /inside data\/work/);
    mkdirSync(join(f.root, 'data/work'), { recursive: true });symlinkSync(join(f.root, 'config'), join(f.root, 'data/work/escape'));
    assert.throws(() => safeManifestOutput(join(f.root, 'data/work/escape/cv-facts.json'), f.root), /inside data\/work/);
    assert.equal(safeManifestOutput(join(f.root, 'data/work/1/manifest.json'), f.root), join(f.root, 'data/work/1/manifest.json'));
  } finally { f.cleanup(); }
});
