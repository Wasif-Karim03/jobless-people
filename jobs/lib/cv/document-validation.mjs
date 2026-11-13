// Source/final-PDF evidence bound to exact bytes. This is not semantic truth verification.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { stripMarkup, verifyFacts } from '../../scripts/cv/verify-cv-facts.mjs';
import { reviewWriting } from './writing-review.mjs';
import { latexVisibleText } from './latex-visible.mjs';

export const DOCUMENT_VALIDATION_RULES = 'scope-v2';
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const fingerprint = path => ({ path: resolve(path), sha256: digest(readFileSync(path)) });
const normalize = text => String(text).normalize('NFKC').replace(/[\u2010-\u2015]/g, '-').toLowerCase();
const tokens = text => normalize(text).match(/[\p{L}\p{N}]+(?:[.,][\p{N}]+)*/gu) || [];

export function extractPdf(path, { run = spawnSync, platform = process.platform } = {}) {
  const pdftotext = run('pdftotext', ['-layout', resolve(path), '-'], { encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
  let textOnly = null;
  if (!pdftotext.error && pdftotext.status === 0) {
    const info = run('pdfinfo', [resolve(path)], { encoding: 'utf8', timeout: 30000 });
    const count = info.status === 0 ? info.stdout.match(/^Pages:\s+(\d+)/m) : null;
    const pages = count ? Number(count[1]) : null;
    if (Number.isInteger(pages) && pages > 0) return { text: pdftotext.stdout, engine: 'pdftotext', pages };
    textOnly = { text: pdftotext.stdout, engine: 'pdftotext', pages: null };
  }
  // A usable text extractor does not establish the page limit. If pdfinfo is
  // absent/broken, use the supported macOS backend before reporting an unknown count.
  if (platform === 'darwin') {
    const script = resolve(dirname(fileURLToPath(import.meta.url)), '../../..', 'tools/pdf_text.swift');
    const result = run('/usr/bin/swift', [script, resolve(path)], { encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
    if (!result.error && result.status === 0) {
      try {
        const parsed = JSON.parse(result.stdout);
        if (typeof parsed.text === 'string' && Number.isInteger(parsed.pages) && parsed.pages > 0) return parsed;
      } catch { /* Keep text-only result; the page-policy stage will explicitly block it. */ }
    }
  }
  if (textOnly) return textOnly;
  throw new Error('Final-PDF text extraction unavailable or failed; install pdftotext or use macOS PDFKit/Swift. This check cannot be marked passed.');
}

export function comparePdfText(source, extracted) {
  const expected = tokens(/\\documentclass|\\begin\{document\}/.test(source) ? latexVisibleText(source) : stripMarkup(source));
  const actual = tokens(extracted);
  const available = new Set(actual);
  // Text presence checks are deliberately distinct from semantic or geometric reading-order checks.
  const meaningful = [...new Set(expected.filter(t => t.length >= 3 || /\d/.test(t)))];
  const missing = meaningful.filter(t => !available.has(t));
  const missingNumbers = missing.filter(t => /\d/.test(t));
  const coverage = meaningful.length ? (meaningful.length - missing.length) / meaningful.length : 0;
  const counts = values => values.reduce((m, value) => (m.set(value, (m.get(value) || 0) + 1), m), new Map());
  const expectedCounts = counts(expected), actualCounts = counts(actual);
  const protectedWords = new Set(['no', 'not', 'never', 'without', 'staging', 'prototype', 'pretrained', 'approximate', 'approximately', 'independent', 'intern', 'internship', 'existing']);
  const missingProtected = [...protectedWords].filter(word => (actualCounts.get(word) || 0) < (expectedCounts.get(word) || 0));
  // Employment basis is material even though its words are too short for the
  // distinct-term coverage check. Count complete phrases, preserving repeats.
  for (const phrase of ['part time', 'full time']) {
    const words = phrase.split(' ');
    const countPhrase = values => values.reduce((n, _, i) => n + Number(words.every((word, offset) => values[i + offset] === word)), 0);
    if (countPhrase(actual) < countPhrase(expected)) missingProtected.push(phrase);
  }
  const unexpected = [...new Set(actual.filter(word => !expectedCounts.has(word)))];
  const extraOccurrences = [...actualCounts].filter(([word, n]) => n > (expectedCounts.get(word) || 0)).map(([word, n]) => ({ word, extra: n - (expectedCounts.get(word) || 0) }));
  const occurrences = values => values.map((word, i) => /\d/.test(word) ? values.slice(Math.max(0, i - 1), i + 3).join(' ') : null).filter(Boolean);
  const expectedContexts = counts(occurrences(expected)), actualContexts = counts(occurrences(actual));
  const changedNumberContexts = [...expectedContexts].filter(([context, n]) => (actualContexts.get(context) || 0) < n).map(([context]) => context);
  const meaningfulOccurrences = expected.filter(word => word.length >= 3 || /\d/.test(word));
  const retained = [...counts(meaningfulOccurrences)].reduce((n, [word, count]) => n + Math.min(count, actualCounts.get(word) || 0), 0);
  const occurrenceCoverage = meaningfulOccurrences.length ? retained / meaningfulOccurrences.length : 0;
  const errors = [];
  if (missingProtected.length) errors.push('Protected negation or scope qualifier is missing from final PDF');
  if (changedNumberContexts.length) errors.push('Numeric text context differs between source and final PDF');
  if (extraOccurrences.length) errors.push('Final PDF contains extra word occurrences requiring review');
  if (unexpected.length) errors.push('Final PDF contains unexpected terms requiring review');
  if (occurrenceCoverage < 0.95) errors.push('Final PDF retains less than 95% of source word occurrences');
  if (actual.length < 5) errors.push('PDF has insufficient extractable text');
  if (!meaningful.length) errors.push('Source has insufficient text for comparison');
  if (missingNumbers.length) errors.push('Numbers present in source are missing from final PDF');
  if (coverage < 0.95) errors.push('Final PDF retains less than 95% of distinct source terms');
  return { ok: errors.length === 0, coverage, occurrenceCoverage, missing, missingNumbers, missingProtected, changedNumberContexts, unexpected, extraOccurrences, errors,
    skipped: ['Visual layout and geometric reading order', 'Hyperlink destinations', 'Semantic claim entailment'] };
}

export function validateDocument({ root, source, pdf, kind = 'resume', extract = extractPdf, now = new Date() }) {
  if (!['resume', 'letter'].includes(kind)) throw new Error('kind must be resume or letter');
  const policyPath = join(root, 'config/document-policy.json');
  const policy = existsSync(policyPath) ? JSON.parse(readFileSync(policyPath, 'utf8')) : {};
  const pageLimit = kind === 'resume' ? policy.maxResumePages : policy.maxLetterPages;
  if (pageLimit != null && (!Number.isInteger(pageLimit) || pageLimit < 1)) throw new Error('Document page limit must be a positive integer');
  const evidence = [join(root, 'cv.md'), join(root, 'config/cv-facts.json')];
  if (existsSync(join(root, 'article-digest.md'))) evidence.push(join(root, 'article-digest.md'));
  for (const path of evidence) if (!existsSync(path)) throw new Error(`Required candidate evidence missing: ${path}`);
  const sourceBytes = readFileSync(source), pdfBytes = readFileSync(pdf);
  if (!pdfBytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error('Artifact is not a PDF');
  const facts = verifyFacts(sourceBytes.toString('utf8'), { cwd: root, sourcePaths: evidence.filter(p => !p.endsWith('.json')), configPath: evidence[1] });
  const extracted = extract(pdf);
  if (!extracted || typeof extracted.text !== 'string') throw new Error('Extractor did not return text');
  const pdfFacts = verifyFacts(extracted.text, { cwd: root, sourcePaths: evidence.filter(p => !p.endsWith('.json')), configPath: evidence[1] });
  const roundTrip = comparePdfText(sourceBytes.toString('utf8'), extracted.text);
  const pageErrors = [];
  if (pageLimit != null && (!Number.isInteger(extracted.pages) || extracted.pages < 1)) pageErrors.push('PDF page count unavailable under page-limit policy');
  else if (pageLimit != null && extracted.pages > pageLimit) pageErrors.push('PDF exceeds configured page limit');
  return { version: 2, validationRules: DOCUMENT_VALIDATION_RULES, kind, createdAt: now.toISOString(), policy: existsSync(policyPath) ? fingerprint(policyPath) : null, ok: facts.verdict === 'pass' && pdfFacts.verdict === 'pass' && roundTrip.ok && !pageErrors.length,
    artifacts: { source: { path: resolve(source), sha256: digest(sourceBytes) }, pdf: { path: resolve(pdf), sha256: digest(pdfBytes) } },
    evidence: evidence.map(fingerprint), facts, writing: reviewWriting(stripMarkup(sourceBytes.toString('utf8')), { genre: kind }), pdf: { engine: extracted.engine, pages: extracted.pages ?? null, pageLimit: pageLimit ?? null, pageErrors, facts: pdfFacts, ...roundTrip },
    stages: [{ name: 'candidate-facts', status: facts.verdict === 'pass' ? 'passed' : 'blocked' }, { name: 'final-pdf-facts', status: pdfFacts.verdict === 'pass' ? 'passed' : 'blocked' }, { name: 'final-pdf-text', status: roundTrip.ok ? 'passed' : 'blocked' }, { name: 'final-pdf-pages', status: pageErrors.length ? 'blocked' : 'passed' }],
    limitations: ['Lexical evidence checks do not prove every claim', 'Manifest is integrity evidence, not a signature or authorization'] };
}

export function verifyDocumentManifest(manifest, { source, pdf, root, kind } = {}) {
  if (manifest?.version !== 2 || manifest.validationRules !== DOCUMENT_VALIDATION_RULES || manifest.ok !== true || !['resume', 'letter'].includes(manifest.kind)) throw new Error('Document validation has not passed');
  if (manifest.facts?.verdict !== 'pass' || manifest.pdf?.facts?.verdict !== 'pass' || manifest.pdf?.ok !== true ||
      !Array.isArray(manifest.pdf.errors) || manifest.pdf.errors.length || !Array.isArray(manifest.pdf.pageErrors) || manifest.pdf.pageErrors.length ||
      !Array.isArray(manifest.pdf.missingNumbers) || manifest.pdf.missingNumbers.length || !Array.isArray(manifest.pdf.missingProtected) || manifest.pdf.missingProtected.length || !Array.isArray(manifest.pdf.changedNumberContexts) || manifest.pdf.changedNumberContexts.length || !Array.isArray(manifest.pdf.unexpected) || manifest.pdf.unexpected.length || !Array.isArray(manifest.pdf.extraOccurrences) || manifest.pdf.extraOccurrences.length || !Number.isFinite(manifest.pdf.occurrenceCoverage) || manifest.pdf.occurrenceCoverage < 0.95 || manifest.pdf.occurrenceCoverage > 1 || !Number.isFinite(manifest.pdf.coverage) || manifest.pdf.coverage < 0.95 || manifest.pdf.coverage > 1 ||
      !Array.isArray(manifest.stages) || !['candidate-facts', 'final-pdf-facts', 'final-pdf-text', 'final-pdf-pages'].every(name =>
        manifest.stages.some(stage => stage.name === name && stage.status === 'passed')) || manifest.stages.some(stage => stage.status !== 'passed')) {
    throw new Error('Document validation checks are incomplete or blocked');
  }
  if (manifest.policy && (!existsSync(manifest.policy.path) || digest(readFileSync(manifest.policy.path)) !== manifest.policy.sha256)) throw new Error('Document policy changed since validation');
  if (manifest.pdf.pageLimit != null && (!Number.isInteger(manifest.pdf.pageLimit) || manifest.pdf.pageLimit < 1 || !Number.isInteger(manifest.pdf.pages) || manifest.pdf.pages < 1 || manifest.pdf.pages > manifest.pdf.pageLimit)) throw new Error('PDF page limit has not passed');
  if (kind && manifest.kind !== kind) throw new Error('Document validation kind mismatch');
  if (!Array.isArray(manifest.evidence) || manifest.evidence.length < 2) throw new Error('Document validation evidence is missing');
  if (root) {
    const policyPath = join(root, 'config/document-policy.json');
    if (existsSync(policyPath)) {
      if (!manifest.policy || resolve(manifest.policy.path) !== resolve(policyPath) || manifest.policy.sha256 !== digest(readFileSync(policyPath))) throw new Error('Document policy changed since validation');
      const currentPolicy = JSON.parse(readFileSync(policyPath, 'utf8'));
      const expectedLimit = manifest.kind === 'resume' ? currentPolicy.maxResumePages : currentPolicy.maxLetterPages;
      if ((expectedLimit ?? null) !== manifest.pdf.pageLimit) throw new Error('Document page policy mismatch');
    } else if (manifest.policy) throw new Error('Document policy changed since validation');
    const requiredEvidence = [join(root, 'cv.md'), join(root, 'config/cv-facts.json'), ...(existsSync(join(root, 'article-digest.md')) ? [join(root, 'article-digest.md')] : [])].map(p => resolve(p));
    if (manifest.evidence.length !== requiredEvidence.length || requiredEvidence.some(p => !manifest.evidence.some(x => resolve(x.path) === p))) throw new Error('Candidate evidence set changed since document validation');
    for (const required of [join(root, 'cv.md'), join(root, 'config/cv-facts.json')]) {
      if (!manifest.evidence.some(x => resolve(x.path) === resolve(required))) throw new Error('Document validation uses different candidate evidence');
    }
  }
  for (const record of manifest.evidence) if (digest(readFileSync(record.path)) !== record.sha256) throw new Error('Candidate evidence changed since document validation');
  for (const [key, path] of Object.entries({ source, pdf })) {
    const record = manifest.artifacts?.[key];
    if (!record || digest(readFileSync(path || record.path)) !== record.sha256) throw new Error(`${key} changed since document validation`);
  }
  return true;
}
