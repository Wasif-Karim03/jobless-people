// Narrow before/after protection for a single claim. This supplements, not replaces, source fact checks.
import { createHash } from 'node:crypto';
import { stripMarkup, foldDigits, factClaims, metricClaims } from '../../scripts/cv/verify-cv-facts.mjs';
import { reviewWriting } from './writing-review.mjs';
const hash = text => createHash('sha256').update(text).digest('hex');
const plain = text => stripMarkup(foldDigits(text)).replace(/[’]/g, "'").toLowerCase();
const tokenBag = tokens => {
  const bag = new Map();
  for (const t of tokens) bag.set(t, (bag.get(t) || 0) + 1);
  return bag;
};
const delta = (left, right) => [...left].flatMap(([token,count]) => count > (right.get(token)||0) ? [{token, count: count-(right.get(token)||0)}] : []);
const numbers = text => [...text.matchAll(/(?<![\p{L}\p{N}])(?:(?:[$€£]|usd|eur|gbp|cad|aud|nzd|jpy|inr|cny|chf|sgd|hkd)\s*)?[+-]?\d+(?:,\d{3})*(?:\.\d+)?(?:\s?(?:%|[kmb]\b))?/giu)].map(m => m[0].replace(/[,\s]/g, '').toLowerCase());
const negations = text => [...text.matchAll(/\b(?:no|not|never|without|cannot|can't|didn't|don't|doesn't|wasn't|weren't|isn't|aren't|haven't|hasn't|hadn't|won't|wouldn't|couldn't|shouldn't)\b/gi)].map(m => m[0]);
const ownership = text => [...text.matchAll(/\b(?:support(?:ed|ing|s)?|assist(?:ed|ing|s)?|help(?:ed|ing|s)?|contribut(?:e|ed|ing|es)|participat(?:e|ed|ing|es)|co-led|co-lead(?:ing|s)?|led|lead(?:ing|s)?|own(?:ed|ing|s)?|manag(?:e|ed|ing|es)|direct(?:ed|ing|s)?|supervis(?:e|ed|ing|es)|found(?:ed|ing|s))\b/gi)].map(m => m[0]);
const COMMON_TOOLS = ['SQL', 'Python', 'Rust', 'Java', 'JavaScript', 'TypeScript', 'C++', 'C#', 'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'React', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Snowflake', 'Databricks', 'PyTorch', 'TensorFlow'];
const currencies = text => [...text.matchAll(/[$€£]|\b(?:usd|eur|gbp|cad|aud|nzd|jpy|inr|cny|chf|sgd|hkd)(?=\b|\d)/gi)].map(m=>m[0]);
const qualifiers = text => [...text.matchAll(/\b(?:approximately|about|roughly|estimated|up to|at least|at most|more than|less than|over|under)\b/gi)].map(m => m[0]);
// Aggregate tokens alone miss role/negation relocation. Conservatively freeze the
// normalized wording of clauses containing these protected claims; valid rewordings
// can therefore require manual factual review rather than automatic acceptance.
function protectedClauses(text) {
  return text.split(/[.;!?\n]+|\b(?:but|while|whereas|although|and)\b/iu)
    .map(clause => clause.match(/[\p{L}\p{N}'+#-]+/gu)?.join(' ') || '')
    .filter(clause => ownership(clause).length || negations(clause).length || qualifiers(clause).length);
}
function changes(label, before, after) {
  const a=tokenBag(before), b=tokenBag(after);
  return [...delta(a,b).map(x=>({ rule: `${label}-removed`, ...x })), ...delta(b,a).map(x=>({ rule: `${label}-added`, ...x }))];
}
export function verifyRevision(before, after, { knownTerms = [], genre = 'resume' } = {}) {
  if (typeof before !== 'string' || typeof after !== 'string' || !before.trim() || !after.trim()) throw new Error('before and after must be nonempty strings for a single claim');
  if (!Array.isArray(knownTerms) || knownTerms.some(x => typeof x !== 'string' || !x.trim())) throw new Error('knownTerms must be nonempty strings');
  const a=plain(before), b=plain(after);
  const findings=[
    ...changes('number',numbers(a),numbers(b)),
    ...changes('metric',metricClaims(before),metricClaims(after)),
    ...changes('currency',currencies(a),currencies(b)),
    ...changes('protected-clause',protectedClauses(a),protectedClauses(b)),
    ...changes('negation',negations(a),negations(b)),
    ...changes('ownership',ownership(a),ownership(b)),
    ...changes('qualifier',qualifiers(a),qualifiers(b)),
    ...changes('fact',factClaims(before).filter(x=>x.kind!=='tool').map(x=>`${x.kind}:${x.value}`),factClaims(after).filter(x=>x.kind!=='tool').map(x=>`${x.kind}:${x.value}`)),
  ];
  if (JSON.stringify(numbers(a)) !== JSON.stringify(numbers(b)) && numbers(a).length && numbers(b).length) {
    findings.push({rule:'number-sequence-changed',message:'Numeric order or attachment changed; review the affected claim.'});
  }
  const extractedTools = [...factClaims(before),...factClaims(after)].filter(x=>x.kind==='tool').map(x=>x.value);
  for (const term of new Set([...COMMON_TOOLS, ...knownTerms, ...extractedTools])) {
    const escaped=term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const expression=new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu');
    const count=text=>[...text.matchAll(expression)].length;
    if(count(a)!==count(b)) findings.push({rule:'known-term-changed',token:term});
  }
  return { version: 1, verdict: findings.length ? 'block' : 'pass', beforeSha256: hash(before), afterSha256: hash(after), findings,
    writing: reviewWriting(after,{genre}),
    limitations: ['English lexical preservation only; a pass is not proof of semantic equivalence or factual truth.', 'Clauses with ownership, negation or qualifiers are conservatively frozen; valid rewordings can require manual factual review.', 'Common tool names and configured/extracted terms are protected; other names and credentials require source validation and review.', 'Check each edited claim separately; do not compare a full master CV to a deliberately shorter tailored resume.', 'Run source fact validation and owner review after accepting an edit.'] };
}
// All-or-nothing text replacement prevents partial application of a rejected batch.
export function applyVerifiedRevisions(document, edits, options = {}) {
  if (typeof document !== 'string' || !Array.isArray(edits) || !edits.length) throw new Error('document and nonempty edits array required');
  let candidate=document;
  const results=[];
  for (const edit of edits) {
    if (!edit || typeof edit.before!=='string' || typeof edit.after!=='string') throw new Error('each edit needs before and after strings');
    const first=candidate.indexOf(edit.before);
    const result=verifyRevision(edit.before,edit.after,options);
    if(first<0 || candidate.indexOf(edit.before,first+1)>=0) {
      result.verdict='block'; result.findings.push({rule:'ambiguous-or-missing-original'});
    }
    results.push(result);
    if(result.verdict==='pass') candidate=candidate.slice(0,first)+edit.after+candidate.slice(first+edit.before.length);
  }
  const accepted=results.every(x=>x.verdict==='pass');
  return {version:1,verdict:accepted?'pass':'block',document:accepted?candidate:document,results,
    beforeSha256:hash(document),afterSha256:hash(accepted?candidate:document)};
}
